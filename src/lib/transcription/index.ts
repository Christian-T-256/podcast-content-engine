import { Transcription, TranscribeOptions } from "./types";
import { transcribeWithWhisperX } from "./whisper-local";
import { transcribeWithDeepgram } from "./deepgram";

export * from "./types";

// Engine selection. Defaults to local WhisperX (free, word-level timestamps,
// runs on the local box). Set TRANSCRIPTION_PROVIDER=deepgram to fall back to
// the cloud engine. Diarization defaults on but is a no-op without a HF token.
export async function transcribe(
  audioUrl: string,
  opts: TranscribeOptions = {}
): Promise<Transcription> {
  const provider = process.env.TRANSCRIPTION_PROVIDER || "whisperx";
  const merged: TranscribeOptions = {
    diarize: opts.diarize ?? process.env.TRANSCRIPTION_DIARIZE !== "false",
    ...opts,
  };

  if (provider === "deepgram") {
    return transcribeWithDeepgram(audioUrl);
  }
  return transcribeWithWhisperX(audioUrl, merged);
}
