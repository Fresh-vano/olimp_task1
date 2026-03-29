import re

from .phonetics import normalize_with_phonetics
from .postprocessing import text_to_id


def extract_command_data(text: str, dictionary_path: str | None = None, command_catalog: list[dict] | None = None) -> dict:
    normalized = re.sub(r"\s+", " ", (text or "").strip().lower())
    if dictionary_path:
        normalized = normalize_with_phonetics(normalized, dictionary_path)
    normalized = text_to_id(normalized)
    command = None
    command_id = None
    matched_phrase = None

    candidates = []
    for entry in command_catalog or []:
        name = (entry.get("name") or "").strip().lower()
        if name:
            candidates.append((name, entry.get("id"), name))
        for variant in entry.get("variants", []):
            variant_value = (variant or "").strip().lower()
            if variant_value:
                candidates.append((variant_value, entry.get("id"), name))

    candidates.sort(key=lambda item: len(item[0]), reverse=True)

    for candidate, candidate_id, canonical_name in candidates:
        if candidate and candidate in normalized:
            command = canonical_name
            command_id = candidate_id
            matched_phrase = candidate
            break

    parameters = normalized
    if matched_phrase:
        parameters = normalized.replace(matched_phrase, "", 1).strip(" ,.;:")

    return {
        "commandId": command_id,
        "command": command,
        "parameters": parameters or None,
        "normalizedText": normalized,
    }
