from pathlib import Path

from flask import Flask, jsonify
from flask_cors import CORS

from .admin import admin_bp
from .auth import auth_bp
from .commands_api import commands_bp
from .config import Config
from .extensions import db, jwt, migrate
from .schema import ensure_runtime_schema_updates
from .seed import seed_admin, seed_commands
from .transcriptions import transcriptions_bp


def create_app() -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)

    Path(app.config["UPLOAD_FOLDER"]).mkdir(parents=True, exist_ok=True)

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    CORS(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}})

    app.register_blueprint(auth_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(commands_bp)
    app.register_blueprint(transcriptions_bp)

    with app.app_context():
        db.create_all()
        ensure_runtime_schema_updates()
        seed_admin()
        seed_commands()

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok"})

    return app
