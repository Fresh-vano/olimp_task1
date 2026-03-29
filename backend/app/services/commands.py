from ..models import Command


DEFAULT_COMMANDS = [
    "запустить",
    "остановить",
    "открыть",
    "закрыть",
    "проверить",
    "подтвердить",
    "отменить",
    "выдать",
]


def get_command_catalog() -> list[dict]:
    commands = Command.query.filter_by(is_active=True).order_by(Command.name.asc()).all()
    catalog = []
    for command in commands:
        catalog.append(
            {
                "id": command.id,
                "name": command.name,
                "variants": [alias.value for alias in command.aliases],
            }
        )
    return catalog
