import json
import re
from functools import lru_cache
from pathlib import Path


@lru_cache(maxsize=1)
def load_phonetic_dictionary(dictionary_path: str) -> dict:
    path = Path(dictionary_path)
    if not path.exists():
        return {"phrase_hints": [], "aliases": {}}

    with path.open("r", encoding="utf-8") as file:
        data = json.load(file)

    return {
        "phrase_hints": data.get("phrase_hints", []) or [],
        "aliases": data.get("aliases", {}) or {},
    }


def normalize_with_phonetics(text: str, dictionary_path: str) -> str:
    normalized = re.sub(r"\s+", " ", (text or "").strip().lower())
    dictionary = load_phonetic_dictionary(dictionary_path)
    aliases = dictionary.get("aliases", {})

    if not normalized or not aliases:
        return normalized

    words = normalized.split(" ")
    replaced = [aliases.get(word, word) for word in words]
    return " ".join(replaced)


def build_phrase_hints(dictionary_path: str, known_commands: list[str], command_variants: list[str] | None = None) -> list[str]:
    dictionary = load_phonetic_dictionary(dictionary_path)
    hints = set(known_commands)
    hints.update(command_variants or [])
    hints.update(dictionary.get("phrase_hints", []))
    hints.update(dictionary.get("aliases", {}).keys())
    hints.update(dictionary.get("aliases", {}).values())
    return sorted(hint for hint in hints if hint)
