import uuid
from datetime import datetime, time, timezone
from pathlib import Path

from flask import Blueprint, current_app, jsonify, request, send_from_directory
from flask_jwt_extended import get_jwt, get_jwt_identity, jwt_required
from sqlalchemy import or_
from werkzeug.utils import secure_filename

from .extensions import db
from .models import Command, Transcription, User
from .services.asr import ensure_directory, transcribe_audio
from .services.commands import get_command_catalog
from .services.noise_reduction import denoise_audio_with_rnnoise
from .services.parser import extract_command_data


transcriptions_bp = Blueprint("transcriptions", __name__, url_prefix="/api/transcriptions")


def _parse_iso_date(value: str | None, is_end: bool = False):
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        try:
            parsed = datetime.combine(datetime.strptime(value, "%Y-%m-%d").date(), time.max if is_end else time.min)
        except ValueError:
            return None

    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def _is_admin() -> bool:
    claims = get_jwt()
    return claims.get("role") == "admin"


@transcriptions_bp.get("")
@jwt_required()
def list_transcriptions():
    user_id = int(get_jwt_identity())
    query = Transcription.query.order_by(Transcription.created_at.desc())
    if not _is_admin():
        query = query.filter_by(user_id=user_id)

    command = (request.args.get("command") or "").strip().lower()
    parameters = (request.args.get("parameters") or "").strip().lower()
    operator = (request.args.get("operator") or "").strip().lower()
    date_from = request.args.get("dateFrom")
    date_to = request.args.get("dateTo")

    if command:
        query = query.filter(Transcription.command.ilike(f"%{command}%"))
    if parameters:
        query = query.filter(
            or_(
                Transcription.parameters.ilike(f"%{parameters}%"),
                Transcription.recognized_text.ilike(f"%{parameters}%"),
                Transcription.edited_text.ilike(f"%{parameters}%"),
            )
        )
    if operator:
        query = query.join(User, Transcription.user_id == User.id).filter(User.username.ilike(f"%{operator}%"))
    parsed_date_from = _parse_iso_date(date_from)
    parsed_date_to = _parse_iso_date(date_to, is_end=True)
    if parsed_date_from:
        query = query.filter(Transcription.created_at >= parsed_date_from)
    if parsed_date_to:
        query = query.filter(Transcription.created_at <= parsed_date_to)

    items = [item.to_dict() for item in query.limit(100).all()]
    return jsonify({"items": items})


@transcriptions_bp.post("")
@jwt_required()
def create_transcription():
    if "audio" not in request.files:
        return jsonify({"message": "Audio file is required."}), 400

    user = User.query.get_or_404(int(get_jwt_identity()))
    audio = request.files["audio"]
    confirmed = request.form.get("confirmed", "false").lower() == "true"

    upload_dir = Path(current_app.config["UPLOAD_FOLDER"])
    ensure_directory(str(upload_dir))

    original_name = secure_filename(audio.filename or "recording.webm")
    filename = f"{uuid.uuid4().hex}-{original_name}"
    file_path = upload_dir / filename
    audio.save(file_path)

    processed_path = str(file_path)

    try:
        command_catalog = get_command_catalog()
        command_variants = []
        for entry in command_catalog:
            command_variants.append(entry["name"])
            command_variants.extend(entry.get("variants", []))

        processed_path = denoise_audio_with_rnnoise(
            str(file_path),
            current_app.config["RNNOISE_BINARY_PATH"],
            current_app.config["ENABLE_AUDIO_DENOISE"],
        )
        recognized_text = transcribe_audio(
            processed_path,
            current_app.config["VOSK_MODEL_PATH"],
            current_app.config["PHONETIC_DICTIONARY_PATH"],
            command_variants,
        )
    except FileNotFoundError as exc:
        return jsonify({"message": str(exc)}), 500
    except Exception as exc:
        return jsonify({"message": f"Speech recognition failed: {exc}"}), 500

    parsed = extract_command_data(recognized_text, current_app.config["PHONETIC_DICTIONARY_PATH"], command_catalog)

    final_recognized_text = parsed["normalizedText"] or recognized_text or ""

    transcription = Transcription(
        user_id=user.id,
        command_id=parsed["commandId"],
        recognized_text=final_recognized_text,
        command=parsed["command"],
        parameters=parsed["parameters"],
        audio_path=f"/api/transcriptions/audio/{filename}",
        confirmed=confirmed,
        edited_text=final_recognized_text if confirmed else None,
        confirmed_at=datetime.now(timezone.utc) if confirmed else None,
        confirmed_by_user_id=user.id if confirmed else None,
    )
    db.session.add(transcription)
    db.session.commit()

    return jsonify({"item": transcription.to_dict()}), 201


@transcriptions_bp.get("/<int:transcription_id>")
@jwt_required()
def get_transcription(transcription_id: int):
    user_id = int(get_jwt_identity())
    item = Transcription.query.get_or_404(transcription_id)
    if not _is_admin() and item.user_id != user_id:
        return jsonify({"message": "Access denied."}), 403
    return jsonify({"item": item.to_dict()})


@transcriptions_bp.put("/<int:transcription_id>")
@jwt_required()
def update_transcription(transcription_id: int):
    user_id = int(get_jwt_identity())
    item = Transcription.query.get_or_404(transcription_id)
    if not _is_admin() and item.user_id != user_id:
        return jsonify({"message": "Access denied."}), 403

    payload = request.get_json() or {}
    edited_text = (payload.get("editedText") or "").strip()
    confirmed = bool(payload.get("confirmed", False))
    manual_command_id = payload.get("commandId")
    manual_command = (payload.get("command") or "").strip().lower() or None
    manual_parameters = (payload.get("parameters") or "").strip() or None

    source_text = edited_text or item.edited_text or item.recognized_text
    parsed = extract_command_data(source_text, current_app.config["PHONETIC_DICTIONARY_PATH"], get_command_catalog())
    command_ref = Command.query.get(int(manual_command_id)) if manual_command_id not in (None, "") else None

    item.edited_text = edited_text or None
    item.command_id = command_ref.id if command_ref else (None if manual_command else parsed["commandId"])
    item.command = command_ref.name if command_ref else manual_command or parsed["command"]
    item.parameters = manual_parameters if manual_parameters is not None else parsed["parameters"]
    item.confirmed = confirmed
    item.confirmed_at = datetime.now(timezone.utc) if confirmed else None
    item.confirmed_by_user_id = user_id if confirmed else None

    db.session.commit()
    return jsonify({"item": item.to_dict()})


@transcriptions_bp.delete("/<int:transcription_id>")
@jwt_required()
def delete_transcription(transcription_id: int):
    user_id = int(get_jwt_identity())
    item = Transcription.query.get_or_404(transcription_id)
    if not _is_admin() and item.user_id != user_id:
        return jsonify({"message": "Access denied."}), 403

    db.session.delete(item)
    db.session.commit()
    return jsonify({"message": "Record deleted."})


@transcriptions_bp.get("/audio/<path:filename>")
@jwt_required()
def download_audio(filename: str):
    user_id = int(get_jwt_identity())
    record = Transcription.query.filter_by(audio_path=f"/api/transcriptions/audio/{filename}").first_or_404()
    if not _is_admin() and record.user_id != user_id:
        return jsonify({"message": "Access denied."}), 403
    return send_from_directory(current_app.config["UPLOAD_FOLDER"], filename, as_attachment=False)
