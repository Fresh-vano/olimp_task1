from .extensions import db
from .models import Command, CommandAlias, User
from .services.commands import DEFAULT_COMMANDS


def seed_admin() -> None:
    if User.query.filter_by(username="admin").first():
        return

    admin = User(username="admin", role="admin")
    admin.set_password("admin123")
    db.session.add(admin)
    db.session.commit()


def seed_commands() -> None:
    existing = {item.name for item in Command.query.all()}
    created = False

    for name in DEFAULT_COMMANDS:
        if name in existing:
            continue
        command = Command(name=name, description=f"Системная команда: {name}", is_active=True)
        command.aliases.append(CommandAlias(value=name))
        db.session.add(command)
        created = True

    if created:
        db.session.commit()
