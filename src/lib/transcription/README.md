# Transcription layer

Engine-agnostic transcription. The pipeline calls `transcribe(audioUrl)` and
gets back a unified [`Transcription`](./types.ts): `transcript`, `duration`,
**word-level `words`** (the key capability for clip cuts + captions), and
`segments`, regardless of which engine ran.

## Engines

| Provider | When | Notes |
|---|---|---|
| **`whisperx`** (default) | Local box with the WhisperX venv installed | Free, word-level alignment, optional diarization. The Node side ([whisper-local.ts](./whisper-local.ts)) shells out to [`scripts/whisperx_runner.py`](../../../scripts/whisperx_runner.py). |
| `deepgram` | Cloud-only / no local GPU | Set `TRANSCRIPTION_PROVIDER=deepgram`. Costs per minute. Fallback only. |

## Setup (on the GPU / Apple-Silicon box)

```bash
python3 -m venv .venv-whisperx && source .venv-whisperx/bin/activate
pip install -r scripts/requirements-whisperx.txt
```

Then point the app at that interpreter and try it:

```bash
# in .env.local
WHISPERX_PYTHON=/abs/path/to/.venv-whisperx/bin/python
WHISPERX_MODEL=large-v3        # optional (default large-v3)
WHISPERX_DEVICE=auto           # auto | cuda | cpu
HUGGINGFACE_TOKEN=hf_xxx       # only needed for diarization
# TRANSCRIPTION_DIARIZE=false  # to turn diarization off

npx tsx scripts/transcribe-local.ts path/to/episode.mp3
```

## Env vars

| Var | Default | Purpose |
|---|---|---|
| `TRANSCRIPTION_PROVIDER` | `whisperx` | `whisperx` or `deepgram` |
| `WHISPERX_PYTHON` | `python3` | interpreter (point at the venv) |
| `WHISPERX_RUNNER` | `./scripts/whisperx_runner.py` | runner path |
| `WHISPERX_MODEL` | `large-v3` | whisper model size |
| `WHISPERX_DEVICE` | `auto` | `auto`/`cuda`/`cpu` |
| `TRANSCRIPTION_DIARIZE` | on | set `false` to skip diarization |
| `HUGGINGFACE_TOKEN` | none | required for pyannote diarization |

## Apple Silicon (M-series) note

faster-whisper/CTranslate2 has no Metal backend, so WhisperX runs on **CPU**
there (functional, slower). For max speed on Apple Silicon, whisper.cpp (Metal)
is the alternative engine. Drop in a `whisper-cpp.ts` that returns the same
`Transcription` shape and the rest of the pipeline is unchanged.

## How it flows

`transcribe()` → `Transcription.transcript` feeds `extractFromTranscript` +
`scoreMoments` (already wired in [process-episode.ts](../../trigger/process-episode.ts)).
`Transcription.words` is the Phase-2 input for snapping clip windows to word
boundaries and rendering karaoke captions in Remotion.
