from sqlalchemy import inspect, text

from .extensions import db


def ensure_runtime_schema_updates() -> None:
    inspector = inspect(db.engine)
    table_names = inspector.get_table_names()
    if "transcription" not in table_names:
        return

    columns = {column["name"] for column in inspector.get_columns("transcription")}
    statements = []

    if "edited_text" not in columns:
        statements.append("ALTER TABLE transcription ADD COLUMN edited_text TEXT")
    if "command_id" not in columns:
        statements.append("ALTER TABLE transcription ADD COLUMN command_id INTEGER REFERENCES command(id)")
    if "parameters" not in columns:
        statements.append("ALTER TABLE transcription ADD COLUMN parameters VARCHAR(256)")
    if "confirmed_at" not in columns:
        statements.append("ALTER TABLE transcription ADD COLUMN confirmed_at TIMESTAMPTZ")
    if "confirmed_by_user_id" not in columns:
        statements.append("ALTER TABLE transcription ADD COLUMN confirmed_by_user_id INTEGER REFERENCES \"user\"(id)")

    if "identifier" in columns and "parameters" in columns:
        statements.append("UPDATE transcription SET parameters = identifier WHERE parameters IS NULL AND identifier IS NOT NULL")

    for statement in statements:
        db.session.execute(text(statement))

    if statements:
        db.session.commit()
