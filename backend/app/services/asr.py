import json
import os
import subprocess
from functools import lru_cache
from pathlib import Path

from vosk import KaldiRecognizer, Model, SetLogLevel

from .phonetics import build_phrase_hints
from .commands import DEFAULT_COMMANDS


SetLogLevel(-1)


@lru_cache(maxsize=1)
def load_model(model_path: str) -> Model:
    if not Path(model_path).exists():
        raise FileNotFoundError(f"VOSK model not found: {model_path}")
    return Model(model_path)


def transcribe_audio(
    file_path: str,
    model_path: str,
    dictionary_path: str | None = None,
    command_variants: list[str] | None = None,
) -> str:
    model = load_model(model_path)
    grammar = None
    if dictionary_path:
        phrase_hints = build_phrase_hints(dictionary_path, DEFAULT_COMMANDS, command_variants)
        if phrase_hints:
            grammar = json.dumps(phrase_hints, ensure_ascii=False)

    recognizer = KaldiRecognizer(model, 16000, grammar) if grammar else KaldiRecognizer(model, 16000)
    recognizer.SetWords(True)

    ffmpeg_command = [
        "ffmpeg",
        "-loglevel",
        "quiet",
        "-i",
        file_path,
        "-ar",
        "16000",
        "-ac",
        "1",
        "-f",
        "s16le",
        "-",
    ]

    process = subprocess.Popen(ffmpeg_command, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    final_text = []

    try:
        while True:
            data = process.stdout.read(4000)
            if not data:
                break
            if recognizer.AcceptWaveform(data):
                result = json.loads(recognizer.Result())
                if result.get("text"):
                    final_text.append(result["text"])

        tail = json.loads(recognizer.FinalResult())
        if tail.get("text"):
            final_text.append(tail["text"])
    finally:
        process.stdout.close()
        process.stderr.close()
        process.wait(timeout=10)

    return " ".join(part.strip() for part in final_text if part.strip())


def ensure_directory(path: str) -> None:
    os.makedirs(path, exist_ok=True)
