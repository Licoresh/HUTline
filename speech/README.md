# HUTline local speech (optional)

Lets HUTTIE **speak and understand Bisaya and Tagalog**. Without it, HUTTIE falls back to the browser's own voices
(English and Filipino speaking, no Bisaya voice, weaker Bisaya listening). Everything runs on this computer.

| Part | Model | Size | License |
|---|---|---|---|
| Bisaya voice | facebook/mms-tts-ceb | 145 MB | CC-BY-NC 4.0 (non-commercial) |
| Tagalog voice | facebook/mms-tts-tgl | 145 MB | CC-BY-NC 4.0 (non-commercial) |
| Listening, English | Systran/faster-whisper-base (int8, CPU) | 148 MB | MIT |
| Listening, Bisaya and Tagalog | arrow2026/whisper-turbo-cebuano-epoch1-ct2 (Whisper turbo fine-tuned on Cebuano; int8, GPU) | 1.6 GB | no license on the model card; derived from Whisper turbo (MIT). Check before any non-prototype use |
| English voice | Kokoro-82M, int8 ONNX, voice `af_heart` | 92 MB + 28 MB voices | Apache-2.0 |

### Listening accuracy (measured)

Real human read speech, 30 clips per language from FLEURS (`ceb_ph`, `fil_ph`), decoded with Whisper's Tagalog setting:

| Model | Bisaya WER / CER | Tagalog WER / CER | Speed per clip |
|---|---|---|---|
| whisper-base int8 (what shipped first) | 64.8% / 21.8% | 51.6% / 19.0% | 0.8-1.1 s (CPU) |
| whisper-small int8 (vanilla) | 55.6% / 16.4% | 31.7% / 9.8% | 2.0-2.2 s (CPU) |
| donnamae/whisper-finetuned-cebuano-accent (small, int8) | 53.8% / 16.4% | 35.0% / 10.6% | 2.2-2.4 s (CPU) |
| **whisper-ceb: turbo Cebuano fine-tune, int8, CPU** | 17.6% / 8.1% | 22.5% / 6.6% | 6-7 s (CPU, too slow) |
| **whisper-ceb on the GPU (int8_float16)** | **17.1% / 7.2%** | **22.5% / 6.7%** | **0.4-0.5 s (RTX 4060)** |
| + HUTTIE vocabulary prompt (kept) | 16.9% / 7.6% | 21.7% / 6.4% | 0.4 s |

The server uses `whisper-ceb` on the GPU for Bisaya and Tagalog, and `faster-whisper-base` for English. Without a CUDA GPU (or
without `nvidia-cublas-cu12`) it falls back to the base model, which is much less accurate for Bisaya. The test is read speech with
studio-like audio; phone microphones, noise and casual speech will score worse. `jiwer` WER/CER after lower-casing and removing punctuation.
Not tested: English with `whisper-ceb`, and any real microphone.

## Setup (once)

```powershell
python -m venv $HOME\hutline-speech\.venv
$HOME\hutline-speech\.venv\Scripts\pip install torch --index-url https://download.pytorch.org/whl/cpu
$HOME\hutline-speech\.venv\Scripts\pip install -r speech\requirements.txt
$HOME\hutline-speech\.venv\Scripts\python speech\setup_models.py     # downloads the models (~2 GB, mostly whisper-ceb) to ~/hutline-speech/models
"$HOME\hutline-speech\.venv\Scripts\python.exe" | Set-Content speech\python.path
```

## Run

```powershell
npm run speech      # server on 127.0.0.1:8765
npm run dev         # the app proxies /speech to it
```

Open HUTTIE and tap the waveform button. The voice screen shows "Bisaya & Tagalog" when the local engine is in use.
For phones on the same network, run the app with `--host`; the app reaches the speech server through its own address,
so only the app's port needs to be reachable.

## What HUTTIE does by voice

- **Full answers, read aloud until you interrupt:** today's truck trips, the whole rotation, one purok, one day, the priority
  refill, supply windows, notices, and the details of your reports. The same details are on screen as cards.
- **Interrupting:** talk over HUTTIE (local engine) or tap it. Saying only "stop" / "hunong" / "undang" just makes it stop.
- **Follow-ups:** "and purok 6?", "what about Friday?", "where are the stops?", "tell me more", "repeat that", and "read all my
  reports" use what was said earlier in the chat.
- **Reporting:** "report a leak" (or "naay tagas sa Tibanga") prepares a draft and shows it on screen. Say "use my current
  location" (or "gamita ang akong lokasyon"): the GPS fix is checked against the CCC_FINAL barangay boundaries, so only the
  five-second video is left. Say "record video" to open the camera, or tap Review and submit.
- **Lip-sync:** the mascot's mouth follows the local voice.

## Voices: what was tested

Measured by speaking sentences and having the local listener transcribe them back (similarity 0 to 1; this checks how clear
the speech is, it cannot judge how pleasant it sounds, and nobody has listened to these on speakers yet):

| Voice | Text | Clarity | Time to first audio |
|---|---|---|---|
| Kokoro `af_heart` / `af_bella` / `am_michael` / `bf_emma` | English | 0.94 / 0.94 / 0.96 / 0.95 | about 0.7 s per sentence |
| MMS Tagalog (offline) | Tagalog | 0.91 | 1.3 s |
| Edge `fil-PH-BlessicaNeural` (cloud) | Tagalog | 0.98 | 0.8 s |
| Edge `fil-PH-AngeloNeural` (cloud) | Tagalog | 0.95 | 0.7 s |
| MMS Cebuano (offline) | Bisaya | 0.92 | 1.3 s |
| Edge Blessica / Angelo reading Bisaya text | Bisaya | 0.93 / 0.93 | 0.8 s |

English uses Kokoro by default. Bisaya and Tagalog use the offline MMS voices by default. The app asks the server for one
sentence at a time, so the first sentence plays while the next is prepared.

### Optional: Microsoft Edge neural voice for Tagalog (and Bisaya read by the Tagalog voice)

Clearly clearer for Tagalog, a tie for Bisaya by this measure. It is off by default because:
- the **text of each answer is sent to Microsoft** to be spoken (reports and locations are not, only what HUTTIE says);
- `edge-tts` uses the Edge browser's speech service without an official public API, so it can stop working and its terms of
  use are a grey area for anything beyond a prototype;
- it needs internet. If it fails, the server falls back to the offline MMS voice automatically.

```powershell
$env:HUTLINE_TTS_FIL = "edge"      # Tagalog replies
$env:HUTLINE_TTS_CEB = "edge"      # Bisaya replies (read by the Filipino voice)
$env:HUTLINE_TTS_EDGE_VOICE = "fil-PH-BlessicaNeural"   # or fil-PH-AngeloNeural
$env:HUTLINE_TTS_EN_VOICE = "af_bella"                  # any Kokoro voice, default af_heart
npm run speech
```
There is no open-source or free Edge/Azure voice that actually speaks Cebuano; the MMS Cebuano voice is the only one that
pronounces Bisaya, and it is licensed non-commercial.

## Female Filipino and Bisaya voice (default)

Filipino and Bisaya answers are read by the Microsoft Edge neural voice `fil-PH-BlessicaNeural` (female); Bisaya text is read with the Filipino voice. The text of each answer is sent to Microsoft's speech service, and the audio comes back. If it is unreachable the offline MMS voices are used instead. To stay fully offline set `HUTLINE_TTS_FIL=local` and `HUTLINE_TTS_CEB=local` before `npm run speech`.
