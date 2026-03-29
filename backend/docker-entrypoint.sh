#!/bin/sh
set -e

MODEL_DIR="${VOSK_MODEL_PATH:-/app/models/vosk-ru}"
MODEL_PARENT="$(dirname "$MODEL_DIR")"

mkdir -p "$MODEL_PARENT" /app/uploads

if [ ! -f "$MODEL_DIR/am/final.mdl" ]; then
  echo "Downloading Russian VOSK model..."
  mkdir -p /tmp/vosk
  wget -q -O /tmp/vosk/model.zip https://alphacephei.com/vosk/models/vosk-model-small-ru-0.22.zip
  unzip -q /tmp/vosk/model.zip -d /tmp/vosk
  rm -rf "$MODEL_DIR"
  mv /tmp/vosk/vosk-model-small-ru-0.22 "$MODEL_DIR"
  rm -rf /tmp/vosk
fi

exec "$@"
