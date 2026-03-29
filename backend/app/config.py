import os
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent.parent


class Config:
    SQLALCHEMY_DATABASE_URI = os.getenv(
        "DATABASE_URL",
        "postgresql://postgres:postgres@db:5432/transcriber",
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "change-me")
    UPLOAD_FOLDER = os.getenv("UPLOAD_FOLDER", str(BASE_DIR / "uploads"))
    VOSK_MODEL_PATH = os.getenv("VOSK_MODEL_PATH", str(BASE_DIR / "models" / "vosk-ru"))
    PHONETIC_DICTIONARY_PATH = os.getenv(
        "PHONETIC_DICTIONARY_PATH",
        str(BASE_DIR / "app" / "data" / "phonetic_dictionary.json"),
    )
    RNNOISE_BINARY_PATH = os.getenv("RNNOISE_BINARY_PATH", "/usr/local/bin/rnnoise_demo")
    ENABLE_AUDIO_DENOISE = os.getenv("ENABLE_AUDIO_DENOISE", "true").lower() == "true"
    MAX_CONTENT_LENGTH = 50 * 1024 * 1024
    CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://frontend:80").split(",")
