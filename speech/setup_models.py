"""Downloads the small speech models HUTTIE uses, into ~/hutline-speech/models (outside OneDrive).

  facebook/mms-tts-ceb   Cebuano (Bisaya) voice        ~145 MB   CC-BY-NC 4.0
  facebook/mms-tts-tgl   Tagalog voice                 ~145 MB   CC-BY-NC 4.0
  Systran/faster-whisper-base  listening (English)     ~145 MB   MIT
  arrow2026/whisper-turbo-cebuano-epoch1-ct2  listening (Bisaya, Tagalog; GPU)  ~1.6 GB  Whisper turbo fine-tune; no license declared on the model card (base model: MIT)
  hexgrad Kokoro-82M (int8 ONNX + voices)  English voice  ~120 MB   Apache-2.0  (github.com/thewh1teagle/kokoro-onnx, model-files-v1.0)

The MMS models are licensed for non-commercial use only.
"""
import os
import urllib.request
from pathlib import Path

from huggingface_hub import snapshot_download

MODELS = Path(os.environ.get("HUTLINE_MODELS", Path.home() / "hutline-speech" / "models"))
MODELS.mkdir(parents=True, exist_ok=True)

for repo, name in [("facebook/mms-tts-ceb", "mms-tts-ceb"), ("facebook/mms-tts-tgl", "mms-tts-tgl")]:
    print("downloading", repo)
    snapshot_download(repo, local_dir=MODELS / name, allow_patterns=["*.json", "model.safetensors", "*.txt"])

print("downloading arrow2026/whisper-turbo-cebuano-epoch1-ct2 (1.6 GB, needs an NVIDIA GPU; skip with HUTLINE_SKIP_CEB=1)")
if not os.environ.get("HUTLINE_SKIP_CEB"):
    snapshot_download("arrow2026/whisper-turbo-cebuano-epoch1-ct2", local_dir=MODELS / "whisper-ceb")

print("downloading Systran/faster-whisper-base")
snapshot_download("Systran/faster-whisper-base", local_dir=MODELS / "faster-whisper-base")

KOKORO = MODELS / "kokoro"
KOKORO.mkdir(exist_ok=True)
for f in ("kokoro-v1.0.int8.onnx", "voices-v1.0.bin"):
    if not (KOKORO / f).exists():
        print("downloading", f)
        urllib.request.urlretrieve(f"https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/{f}", KOKORO / f)

for p in sorted(MODELS.iterdir()):
    size = sum(f.stat().st_size for f in p.rglob("*") if f.is_file()) / 1e6
    print(f"{p.name:24s} {size:7.1f} MB")
