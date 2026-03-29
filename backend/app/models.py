from datetime import datetime, timezone

from werkzeug.security import check_password_hash, generate_password_hash

from .extensions import db


class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(64), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(32), nullable=False, default="operator")
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))

    transcriptions = db.relationship("Transcription", backref="user", lazy=True, foreign_keys="Transcription.user_id")

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "username": self.username,
            "role": self.role,
            "createdAt": self.created_at.isoformat(),
        }


class Command(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(128), unique=True, nullable=False, index=True)
    description = db.Column(db.String(255), nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    aliases = db.relationship("CommandAlias", backref="command", lazy=True, cascade="all, delete-orphan")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "isActive": self.is_active,
            "aliases": [alias.to_dict() for alias in self.aliases],
        }


class CommandAlias(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    command_id = db.Column(db.Integer, db.ForeignKey("command.id"), nullable=False)
    value = db.Column(db.String(128), nullable=False)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "value": self.value,
        }


class Transcription(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False)
    command_id = db.Column(db.Integer, db.ForeignKey("command.id"), nullable=True)
    recognized_text = db.Column(db.Text, nullable=False)
    edited_text = db.Column(db.Text, nullable=True)
    command = db.Column(db.String(128), nullable=True)
    parameters = db.Column(db.String(256), nullable=True)
    audio_path = db.Column(db.String(512), nullable=False)
    confirmed = db.Column(db.Boolean, nullable=False, default=False)
    confirmed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    confirmed_by_user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    confirmed_by = db.relationship("User", foreign_keys=[confirmed_by_user_id])
    command_ref = db.relationship("Command", foreign_keys=[command_id])

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "recognizedText": self.recognized_text,
            "editedText": self.edited_text,
            "displayText": self.edited_text or self.recognized_text,
            "commandId": self.command_id,
            "command": self.command,
            "parameters": self.parameters,
            "audioPath": self.audio_path,
            "confirmed": self.confirmed,
            "confirmedAt": self.confirmed_at.isoformat() if self.confirmed_at else None,
            "confirmedByUserId": self.confirmed_by_user_id,
            "confirmedBy": self.confirmed_by.to_dict() if self.confirmed_by else None,
            "createdAt": self.created_at.isoformat(),
            "user": self.user.to_dict() if self.user else None,
            "commandRef": self.command_ref.to_dict() if self.command_ref else None,
        }
