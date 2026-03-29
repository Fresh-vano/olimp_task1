from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token, get_jwt, get_jwt_identity, jwt_required

from .extensions import db
from .models import User


auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.post("/register")
@jwt_required()
def register():
    if get_jwt().get("role") != "admin":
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


@auth_bp.post("/login")
def login():
    payload = request.get_json() or {}
    username = (payload.get("username") or "").strip()
    password = payload.get("password") or ""

    user = User.query.filter_by(username=username).first()
    if not user or not user.check_password(password):
        return jsonify({"message": "Invalid credentials."}), 401

    token = create_access_token(identity=str(user.id), additional_claims={"role": user.role, "username": user.username})
    return jsonify({"accessToken": token, "user": user.to_dict()})


@auth_bp.get("/me")
@jwt_required()
def me():
    user = User.query.get_or_404(int(get_jwt_identity()))
    return jsonify({"user": user.to_dict()})
