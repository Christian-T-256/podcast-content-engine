// Unified transcription shape, engine-agnostic. The headline addition over the
// old Deepgram-only result is `words` — word-level timestamps, which are what
// let clip windows snap to exact cut points and power karaoke captions in
// Remotion. Both the local WhisperX engine and the Deepgram fallback map into
// this type, so the pipeline never cares which produced it.

export type TranscriptionProvider = "whisperx" | "deepgram";

export interface TranscriptWord {
  text: string;
  start: number; // seconds
  end: number; // seconds
  speaker?: string; // e.g. "SPEAKER_00" (when diarization ran)
}

export interface TranscriptSegment {
  text: string;
  start: number; // seconds
  end: number; // seconds
  speaker?: string;
}

export interface Transcription {
  transcript: string; // full plain text
  duration: number; // seconds
  words: TranscriptWord[];
  segments: TranscriptSegment[];
  provider: TranscriptionProvider;
}

export interface TranscribeOptions {
  /** Whisper model size, e.g. "large-v3", "medium". Whisper engine only. */
  model?: string;
  /** Force language (skip detection), e.g. "en". */
  language?: string;
  /** Run speaker diarization (needs HF token for pyannote). Whisper engine only. */
  diarize?: boolean;
}
