from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required

from .models import Command


commands_bp = Blueprint("commands", __name__, url_prefix="/api/commands")


@commands_bp.get("")
@jwt_required()
def list_commands():
    items = [item.to_dict() for item in Command.query.filter_by(is_active=True).order_by(Command.name.asc()).all()]
    return jsonify({"items": items})
