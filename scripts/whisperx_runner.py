#!/usr/bin/env python3
"""
WhisperX runner — transcribe + word-level align (+ optional diarization).

Invoked as a subprocess by src/lib/transcription/whisper-local.ts. Reads an
audio file, writes a single JSON object to --output:

  {
    "language": "en",
    "duration": 173.2,
    "segments": [{"start","end","text","speaker"?}],
    "words":    [{"word","start","end","speaker"?,"score"?}]
  }

Setup (run on the GPU/Apple-Silicon box):
  python3 -m venv .venv-whisperx && source .venv-whisperx/bin/activate
  pip install -r scripts/requirements-whisperx.txt

Notes:
- On NVIDIA: device=cuda, compute_type=float16 — fast.
- On Apple Silicon (M-series): faster-whisper/CTranslate2 has no Metal backend,
  so it runs on CPU (device=cpu, compute_type=int8). Still works; just slower.
  For max speed on Apple Silicon, whisper.cpp (Metal) is the alternative engine —
  the Node interface is identical, so swapping later is trivial.
- Diarization needs a Hugging Face token with access to pyannote models.
"""
import argparse
import json
import sys


def pick_device(requested: str):
    if requested and requested != "auto":
        return requested
    try:
        import torch

        if torch.cuda.is_available():
            return "cuda"
    except Exception:
        pass
    return "cpu"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--audio", required=True)
    ap.add_argument("--output", required=True)
    ap.add_argument("--model", default="large-v3")
    ap.add_argument("--language", default=None)
    ap.add_argument("--device", default="auto")
    ap.add_argument("--compute-type", default=None)
    ap.add_argument("--batch-size", type=int, default=16)
    ap.add_argument("--diarize", action="store_true")
    ap.add_argument("--hf-token", default=None)
    args = ap.parse_args()

    import whisperx

    device = pick_device(args.device)
    compute_type = args.compute_type or ("float16" if device == "cuda" else "int8")

    # 1. transcribe
    model = whisperx.load_model(
        args.model, device, compute_type=compute_type, language=args.language
    )
    audio = whisperx.load_audio(args.audio)
    result = model.transcribe(audio, batch_size=args.batch_size)
    language = result.get("language", args.language or "en")

    # 2. word-level alignment
    align_model, metadata = whisperx.load_align_model(
        language_code=language, device=device
    )
    result = whisperx.align(
        result["segments"],
        align_model,
        metadata,
        audio,
        device,
        return_char_alignments=False,
    )

    # 3. optional diarization
    if args.diarize and args.hf_token:
        try:
            diarize_model = whisperx.DiarizationPipeline(
                use_auth_token=args.hf_token, device=device
            )
            diarize_segments = diarize_model(audio)
            result = whisperx.assign_word_speakers(diarize_segments, result)
        except Exception as e:  # diarization is best-effort; don't fail the run
            print(f"diarization skipped: {e}", file=sys.stderr)

    # 4. flatten to our schema
    segments, words, text_parts = [], [], []
    for seg in result.get("segments", []):
        seg_text = (seg.get("text") or "").strip()
        if seg_text:
            text_parts.append(seg_text)
        segments.append(
            {
                "start": seg.get("start"),
                "end": seg.get("end"),
                "text": seg_text,
                "speaker": seg.get("speaker"),
            }
        )
        for w in seg.get("words", []):
            words.append(
                {
                    "word": (w.get("word") or "").strip(),
                    "start": w.get("start"),
                    "end": w.get("end"),
                    "speaker": w.get("speaker"),
                    "score": w.get("score"),
                }
            )

    out = {
        "language": language,
        "duration": float(len(audio)) / 16000.0,  # whisperx loads at 16kHz
        "segments": segments,
        "words": words,
        "transcript": " ".join(text_parts).strip(),
    }
    with open(args.output, "w") as f:
        json.dump(out, f)
    print(f"wrote {len(segments)} segments / {len(words)} words to {args.output}", file=sys.stderr)


if __name__ == "__main__":
    main()
