from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt, jwt_required

from .extensions import db
from .models import Command, CommandAlias, Transcription, User


admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


def _is_admin() -> bool:
    return get_jwt().get("role") == "admin"


@admin_bp.post("/users")
@jwt_required()
def create_user():
    if not _is_admin():
        return jsonify({"message": "Admin access required."}), 403

    payload = request.get_json() or {}
    username = (payload.get("username") or "").strip()
    password = payload.get("password") or ""
    role = (payload.get("role") or "operator").strip() or "operator"

    if len(username) < 3 or len(password) < 6:
        return jsonify({"message": "Username must be at least 3 chars and password at least 6 chars."}), 400
    if role not in {"admin", "operator"}:
        return jsonify({"message": "Unsupported role."}), 400
    if User.query.filter_by(username=username).first():
        return jsonify({"message": "User already exists."}), 409

    user = User(username=username, role=role)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    return jsonify({"user": user.to_dict()}), 201


@admin_bp.get("/users")
@jwt_required()
def list_users():
    if not _is_admin():
        return jsonify({"message": "Admin access required."}), 403

    items = [item.to_dict() for item in User.query.order_by(User.created_at.desc()).all()]
    return jsonify({"items": items})


@admin_bp.delete("/users/<int:user_id>")
@jwt_required()
def delete_user(user_id: int):
    if not _is_admin():
        return jsonify({"message": "Admin access required."}), 403

    user = User.query.get_or_404(user_id)
    if user.username == "admin":
        return jsonify({"message": "Built-in admin cannot be deleted."}), 400

    Transcription.query.filter_by(user_id=user.id).delete()
    Transcription.query.filter_by(confirmed_by_user_id=user.id).update(
        {"confirmed_by_user_id": None, "confirmed": False, "confirmed_at": None}
    )
    db.session.delete(user)
    db.session.commit()
    return jsonify({"message": "User deleted."})


@admin_bp.get("/commands")
@jwt_required()
def list_commands_admin():
    if not _is_admin():
        return jsonify({"message": "Admin access required."}), 403
    items = [item.to_dict() for item in Command.query.order_by(Command.name.asc()).all()]
    return jsonify({"items": items})


@admin_bp.post("/commands")
@jwt_required()
def create_command():
    if not _is_admin():
        return jsonify({"message": "Admin access required."}), 403

    payload = request.get_json() or {}
    name = (payload.get("name") or "").strip().lower()
    description = (payload.get("description") or "").strip() or None
    aliases = payload.get("aliases") or []

    if len(name) < 2:
        return jsonify({"message": "Command name is required."}), 400
    if Command.query.filter_by(name=name).first():
        return jsonify({"message": "Command already exists."}), 409

    command = Command(name=name, description=description, is_active=True)
    normalized_aliases = {name}
    normalized_aliases.update((alias or "").strip().lower() for alias in aliases if (alias or "").strip())

    for alias in sorted(normalized_aliases):
        command.aliases.append(CommandAlias(value=alias))

    db.session.add(command)
    db.session.commit()
    return jsonify({"item": command.to_dict()}), 201


@admin_bp.delete("/commands/<int:command_id>")
@jwt_required()
def delete_command(command_id: int):
    if not _is_admin():
        return jsonify({"message": "Admin access required."}), 403

    command = Command.query.get_or_404(command_id)
    Transcription.query.filter_by(command_id=command.id).update({"command_id": None})
    db.session.delete(command)
    db.session.commit()
    return jsonify({"message": "Command deleted."})
