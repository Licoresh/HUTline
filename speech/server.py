"""HUTline local speech server: Bisaya and Tagalog speaking, English/Tagalog/Bisaya listening.

Run (from the hutline folder):   npm run speech
Listens on 127.0.0.1:8765; the Vite dev server proxies it at /speech.

  GET  /speech/health
  POST /speech/stt?lang=ceb|fil|en|auto  body: audio bytes (wav/webm/ogg)  -> {"text": "...", "ms": 840}
  POST /speech/tts                      body: {"text": "...", "lang": "ceb|fil"}  -> audio/wav

Models run on this machine only. Nothing is sent anywhere. The MMS voices are CC-BY-NC 4.0 (non-commercial use).
"""
import io
import os
import sys
import tempfile
import time
import wave
from pathlib import Path

import numpy as np
from fastapi import FastAPI, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

MODELS = Path(os.environ.get("HUTLINE_MODELS", Path.home() / "hutline-speech" / "models"))
VOICES = {"ceb": "mms-tts-ceb", "fil": "mms-tts-tgl"}  # app language -> voice folder
# Whisper has no Cebuano; Tagalog is the closest language it knows, so Bisaya is decoded with the Tagalog setting.
WHISPER_LANG = {"en": "en", "fil": "tl", "ceb": "tl"}
# Words HUTTIE hears most, plus every barangay name, so "Tibanga" is not heard as "tibay". Whisper uses this as a vocabulary hint.
def _barangay_names() -> str:
    import json
    try:
        data = json.loads((Path(__file__).resolve().parent.parent / "src" / "data" / "barangays.json").read_text(encoding="utf-8"))
        return ", ".join(b["name"] for b in data)
    except Exception:
        return "Tibanga, Suarez, Pala-o, Mahayahay, Poblacion"


_NAMES = _barangay_names()
# Whisper copies sentence-like prompts back into its output when the audio is unclear, so only a short list of words is given as hotwords.
HOTWORDS = f"Purok, HUTTIE, {_NAMES}"
PROMPT = {"en": None, "fil": None, "ceb": None}

app = FastAPI(title="HUTline speech")
app.add_middleware(CORSMiddleware, allow_origin_regex=r"https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?", allow_methods=["*"], allow_headers=["*"])

_stt: dict = {}
_tts: dict = {}


STT_BASE = MODELS / "faster-whisper-base"  # English, and a fast fallback (CPU)
STT_CEB = MODELS / "whisper-ceb"  # Whisper turbo fine-tuned on Cebuano; also much better at Tagalog (GPU)
_ceb_broken = False

# The GPU model needs NVIDIA's cuBLAS (pip: nvidia-cublas-cu12); make its DLLs findable if it is installed in this environment.
_cublas = Path(sys.prefix) / "Lib" / "site-packages" / "nvidia" / "cublas" / "bin"
if _cublas.exists():
    os.add_dll_directory(str(_cublas))
    os.environ["PATH"] = str(_cublas) + os.pathsep + os.environ["PATH"]


_last_use = time.time()
IDLE_UNLOAD_S = int(os.environ.get("HUTLINE_IDLE_UNLOAD_S", "600"))


def _touch() -> None:
    global _last_use
    _last_use = time.time()


def _idle_watch() -> None:
    """Frees the big model's video memory after a quiet spell; it reloads (a few seconds) on the next sentence."""
    import gc
    while True:
        time.sleep(60)
        if "ceb" in _stt and time.time() - _last_use > IDLE_UNLOAD_S:
            _stt.pop("ceb", None)
            gc.collect()


def stt_model(kind: str = "base"):
    """'base' = English (CPU). 'ceb' = Bisaya and Tagalog (GPU). Falls back to base if the big model can't run on this machine."""
    global _ceb_broken
    if kind == "ceb" and (_ceb_broken or not STT_CEB.exists()):
        kind = "base"
    if kind not in _stt:
        from faster_whisper import WhisperModel
        if kind == "ceb":
            try:
                m = WhisperModel(str(STT_CEB), device="cuda", compute_type="int8_float16")
                segs, _ = m.transcribe(np.zeros(16000, dtype=np.float32), language="tl")
                list(segs)  # fails here, not later, if the GPU libraries are missing
                _stt[kind] = m
            except Exception as e:  # no GPU, or cuBLAS missing
                print("Bisaya model needs a CUDA GPU; using the base model instead:", e)
                _ceb_broken = True
                return stt_model("base")
        else:
            _stt[kind] = WhisperModel(str(STT_BASE), device="cpu", compute_type="int8")
    return _stt[kind]


def tts_model(lang: str):
    if lang not in VOICES:
        raise HTTPException(404, f"No voice for '{lang}'")
    if lang not in _tts:
        folder = MODELS / VOICES[lang]
        if not folder.exists():
            raise HTTPException(503, f"Voice {VOICES[lang]} is not installed. Run setup_models.py")
        import torch
        from transformers import AutoTokenizer, VitsModel
        model = VitsModel.from_pretrained(folder).eval()
        _tts[lang] = (AutoTokenizer.from_pretrained(folder), model, torch)
    return _tts[lang]


def wav_bytes(samples: np.ndarray, rate: int) -> bytes:
    pcm = (np.clip(samples, -1, 1) * 32767).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(pcm.tobytes())
    return buf.getvalue()


@app.get("/speech/health")
def health():
    return {
        "ok": True,
        "stt": STT_BASE.exists(),
        "sttModels": {"en": "whisper-base (CPU)", "fil": "whisper-ceb (GPU)" if (STT_CEB.exists() and not _ceb_broken) else "whisper-base (CPU)", "ceb": "whisper-ceb (GPU)" if (STT_CEB.exists() and not _ceb_broken) else "whisper-base (CPU)"},
        "tts": [l for l, d in VOICES.items() if (MODELS / d).exists()] + (["en"] if KOKORO_OK else []),
        "ttsEngines": {"en": "kokoro" if KOKORO_OK else None, "fil": "edge" if _edge("fil") else "mms", "ceb": "edge" if _edge("ceb") else "mms"},
        "note": "Bisaya listening uses a Cebuano fine-tune of Whisper turbo on the GPU (Tagalog setting); without a CUDA GPU it falls back to the base model.",
    }


_ECHO = {"water", "no", "truck", "leak", "report", "supply", "schedule", "ration", "purok", "huttie", "iligan", "city", "barangay", "barangays", "of"}


def _tidy(text: str) -> str:
    """Throws away looping output and collapses repeated words, so noise never turns into a long fake sentence."""
    import re
    import zlib
    if not text:
        return ""
    words = text.split()
    if len(words) > 6 and len(text.encode()) / max(1, len(zlib.compress(text.encode()))) > 2.4:
        return ""  # highly repetitive: a hallucination
    text = re.sub(r"(\b[\w'-]+(?:\s+[\w'-]+){0,3}?)(?:\s+\1\b){2,}", r"\1", text, flags=re.I)  # "x x x x" -> "x"
    if len(words) >= 3 and all(w.strip(".,!?").lower() in _ECHO for w in words):
        return ""  # the model read the hotwords back instead of the speech
    return text if len(text.split()) <= 60 else ""


def _transcribe(data: bytes, lang: str, hint: str = "", barge: bool = False) -> dict:
    from faster_whisper.audio import decode_audio
    t0 = time.time()
    with tempfile.NamedTemporaryFile(suffix=".bin", delete=False) as f:
        f.write(data); path = f.name
    try:
        audio = decode_audio(path, sampling_rate=16000)
    finally:
        os.unlink(path)
    if len(audio) < 16000 * 0.3:
        return {"text": "", "ms": 0, "lang": lang, "confidence": -9.0, "no_speech_probability": 1.0}
    def run(model, code: str, prompt: str):
        # Guards against Whisper's habit of looping ("sa tubig sa tubig ...") on noise or long audio: retry hotter, drop repeats.
        segs, _ = model.transcribe(
            audio, language=code, initial_prompt=prompt, hotwords=HOTWORDS,
            beam_size=5, vad_filter=True, condition_on_previous_text=False,
            temperature=[0.0, 0.2], compression_ratio_threshold=2.0, log_prob_threshold=-1.0, no_speech_threshold=0.6,
            repetition_penalty=1.15, no_repeat_ngram_size=4,
        )
        segs = [x for x in segs if x.no_speech_prob < (0.45 if barge else 0.7)]
        text = _tidy(" ".join(x.text.strip() for x in segs).strip())
        score = sum(x.avg_logprob for x in segs) / len(segs) if segs else -9.0
        no_speech = sum(x.no_speech_prob for x in segs) / len(segs) if segs else 1.0
        return text, score, no_speech

    # Quiet microphones: bring the level up so the model hears the same thing a louder microphone would.
    peak = float(np.max(np.abs(audio))) or 1.0
    audio = (audio * min(0.9 / peak, 20.0)).astype(np.float32)

    big = stt_model("ceb")
    if big is _stt.get("ceb"):
        _touch()
        # One pass in the language the person set (their app language). A second pass in the other language only runs when the first
        # was unsure, so most sentences cost one decode. English is Whisper's strength, Bisaya/Tagalog use the Tagalog setting.
        first = "en" if lang in ("en", "auto") and hint in ("", "en") else "tl"
        text, score, no_speech = run(big, first, PROMPT["en"] if first == "en" else PROMPT["ceb" if hint != "fil" else "fil"])
        used = "en" if first == "en" else (hint if hint in ("fil", "ceb") else "ceb")
        if lang == "auto" and (not text or score < (-0.75 if barge else -0.85)):
            other = "tl" if first == "en" else "en"
            t2, s2, n2 = run(big, other, PROMPT["en"] if other == "en" else PROMPT["ceb"])
            if t2 and s2 > score + 0.05:
                text, score, no_speech = t2, s2, n2
                used = "en" if other == "en" else (hint if hint in ("fil", "ceb") else "ceb")
        return {"text": text, "ms": int((time.time() - t0) * 1000), "lang": used, "confidence": score, "no_speech_probability": no_speech}

    # No GPU: the small base model only knows English well, so choose between it and the Tagalog setting.
    base = stt_model("base")
    automatic = lang == "auto"
    if automatic:
        # Start with the selected app language. Short, accented phrases make language detection unreliable.
        lang = hint if hint in ("en", "fil", "ceb") else "en"
    code = "en" if lang == "en" else "tl"
    text, score, no_speech = run(base, code, PROMPT.get(lang))
    if automatic and (not text or score < (-0.75 if barge else -0.85)):
        other_lang = "fil" if code == "en" else "en"
        other_code = "tl" if code == "en" else "en"
        t2, s2, n2 = run(base, other_code, PROMPT[other_lang])
        if t2 and s2 > score + 0.05:
            text, score, no_speech, lang = t2, s2, n2, other_lang
    return {"text": text, "ms": int((time.time() - t0) * 1000), "lang": lang, "confidence": score, "no_speech_probability": no_speech}


@app.post("/speech/stt")
async def stt(request: Request, lang: str = "auto", hint: str = "", barge: bool = False):
    data = await request.body()
    if len(data) < 1500:
        return {"text": "", "ms": 0, "lang": lang, "confidence": -9.0, "no_speech_probability": 1.0}
    return await run_in_threadpool(_transcribe, data, lang, hint, barge)


KOKORO = MODELS / "kokoro"
KOKORO_OK = (KOKORO / "kokoro-v1.0.int8.onnx").exists() and (KOKORO / "voices-v1.0.bin").exists()
EN_VOICE = os.environ.get("HUTLINE_TTS_EN_VOICE", "af_heart")
# Optional cloud engine (Microsoft Edge neural voices, via edge-tts): HUTLINE_TTS_FIL=edge and/or HUTLINE_TTS_CEB=edge.
# Cebuano text is read by the Filipino voice. The answer text is sent to Microsoft. Falls back to the offline MMS voices when offline.
EDGE_VOICE = os.environ.get("HUTLINE_TTS_EDGE_VOICE", "fil-PH-BlessicaNeural")
# Filipino and Bisaya are read by a female neural voice (Blessica) by default. Set HUTLINE_TTS_FIL=local / HUTLINE_TTS_CEB=local to stay fully offline.
_edge = lambda lang: os.environ.get(f"HUTLINE_TTS_{lang.upper()}", "edge").lower() == "edge"
_kokoro = None


def _tts_en(text: str) -> Response:
    global _kokoro
    if not KOKORO_OK:
        raise HTTPException(503, "English voice is not installed. Run setup_models.py")
    if _kokoro is None:
        from kokoro_onnx import Kokoro
        _kokoro = Kokoro(str(KOKORO / "kokoro-v1.0.int8.onnx"), str(KOKORO / "voices-v1.0.bin"))
    rate, chunks = 24000, []
    for part in [p.strip() for p in text.replace("\n", ". ").replace("; ", ". ").split(". ") if p.strip()]:
        audio, rate = _kokoro.create(part, voice=EN_VOICE, speed=1.0, lang="en-us")
        chunks += [audio.astype(np.float32), np.zeros(int(rate * 0.18), dtype=np.float32)]
    return Response(wav_bytes(np.concatenate(chunks) if chunks else np.zeros(1, dtype=np.float32), rate), media_type="audio/wav")


def _tts_edge(text: str) -> Response:
    import asyncio
    import edge_tts

    async def run() -> bytes:
        out = bytearray()
        async for ch in edge_tts.Communicate(text, EDGE_VOICE).stream():
            if ch["type"] == "audio":
                out += ch["data"]
        return bytes(out)

    return Response(asyncio.run(run()), media_type="audio/mpeg")


class TTSBody(BaseModel):
    text: str
    lang: str = "ceb"


@app.post("/speech/tts")
def tts(body: TTSBody):
    if body.lang == "en":
        return _tts_en(body.text.strip())
    if _edge(body.lang) and body.text.strip():
        try:
            return _tts_edge(body.text.strip())
        except Exception:
            pass  # offline or the service refused: use the local voice
    tok, model, torch = tts_model(body.lang)
    text = body.text.strip().lower()
    if not text:
        raise HTTPException(400, "Empty text")
    # Steadier, slightly slower delivery than the VITS defaults (0.667 / 0.8 / 1.0), same voice every time.
    model.noise_scale, model.noise_scale_duration, model.speaking_rate = 0.55, 0.7, 0.96
    rate = model.config.sampling_rate
    fade = np.linspace(0.0, 1.0, int(rate * 0.015), dtype=np.float32)
    chunks = []
    # Speak sentence by sentence: shorter inputs sound better with VITS and start playing sooner.
    for part in [p.strip() for p in text.replace("\n", ". ").split(".") if p.strip()]:
        inputs = tok(part, return_tensors="pt")
        torch.manual_seed(7)
        with torch.no_grad():
            piece = model(**inputs).waveform[0].cpu().numpy().astype(np.float32)
        if len(piece) > len(fade) * 2:
            piece[: len(fade)] *= fade
            piece[-len(fade):] *= fade[::-1]
        peak = float(np.max(np.abs(piece))) or 1.0
        chunks.append(piece * (0.89 / peak))  # even loudness from sentence to sentence
        chunks.append(np.zeros(int(rate * 0.2), dtype=np.float32))
    audio = np.concatenate(chunks) if chunks else np.zeros(1, dtype=np.float32)
    return Response(wav_bytes(audio, rate), media_type="audio/wav")


@app.on_event("startup")
def _warm():
    import threading
    threading.Thread(target=lambda: stt_model("ceb"), daemon=True).start()
    threading.Thread(target=_idle_watch, daemon=True).start()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=os.environ.get("HUTLINE_SPEECH_HOST", "127.0.0.1"), port=8765)
