import shutil
import subprocess
import tempfile
from pathlib import Path


def denoise_audio_with_rnnoise(file_path: str, rnnoise_binary_path: str, enabled: bool = True) -> str:
    if not enabled:
        return file_path

    if not shutil.which("ffmpeg"):
        return file_path

    rnnoise_binary = Path(rnnoise_binary_path)
    if not rnnoise_binary.exists():
        return file_path

    with tempfile.TemporaryDirectory() as temp_dir:
        temp_dir_path = Path(temp_dir)
        pcm_input = temp_dir_path / "input_48k.pcm"
        pcm_output = temp_dir_path / "output_48k.pcm"
        cleaned_wav = temp_dir_path / "cleaned.wav"

        convert_to_pcm = [
            "ffmpeg",
            "-y",
            "-loglevel",
            "quiet",
            "-i",
            file_path,
            "-ar",
            "48000",
            "-ac",
            "1",
            "-f",
            "s16le",
            str(pcm_input),
        ]
        subprocess.run(convert_to_pcm, check=True)

        subprocess.run(
            [str(rnnoise_binary), str(pcm_input), str(pcm_output)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        convert_to_wav = [
            "ffmpeg",
            "-y",
            "-loglevel",
            "quiet",
            "-f",
            "s16le",
            "-ar",
            "48000",
            "-ac",
            "1",
            "-i",
            str(pcm_output),
            str(cleaned_wav),
        ]
        subprocess.run(convert_to_wav, check=True)

        cleaned_copy = Path(file_path).with_name(f"{Path(file_path).stem}-denoised.wav")
        shutil.copyfile(cleaned_wav, cleaned_copy)
        return str(cleaned_copy)
