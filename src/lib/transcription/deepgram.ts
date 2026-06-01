import { DeepgramClient } from "@deepgram/sdk";
import {
  Transcription,
  TranscriptSegment,
  TranscriptWord,
} from "./types";

// Deepgram fallback. Retained for cloud-only environments (no local GPU). Maps
// nova-2 output into the unified Transcription shape, including word-level
// timestamps from `alternative.words`. The plan is to default to local
// WhisperX; this is the escape hatch.
export async function transcribeWithDeepgram(
  audioUrl: string
): Promise<Transcription> {
  const deepgram = new DeepgramClient({ apiKey: process.env.DEEPGRAM_API_KEY! });

  const response = await deepgram.listen.v1.media.transcribeUrl({
    url: audioUrl,
    model: "nova-2",
    smart_format: true,
    diarize: true,
    paragraphs: true,
    utterances: true,
    punctuate: true,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = response as any;
  const channels = result.results?.channels ?? result.body?.results?.channels;
  const alternative = channels[0].alternatives[0];

  const transcript: string = alternative.transcript ?? "";

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const words: TranscriptWord[] = (alternative.words ?? []).map((w: any) => ({
    text: w.punctuated_word ?? w.word,
    start: w.start,
    end: w.end,
    speaker: w.speaker != null ? `SPEAKER_${String(w.speaker).padStart(2, "0")}` : undefined,
  }));

  type DgParagraph = {
    sentences: { text: string }[];
    start: number;
    end: number;
    speaker?: number;
  };
  const paragraphs: DgParagraph[] = alternative.paragraphs?.paragraphs ?? [];
  const segments: TranscriptSegment[] = paragraphs.map((p) => ({
    text: p.sentences.map((s) => s.text).join(" "),
    start: p.start,
    end: p.end,
    speaker:
      p.speaker != null
        ? `SPEAKER_${String(p.speaker).padStart(2, "0")}`
        : undefined,
  }));

  const metadata = result.metadata ?? result.body?.metadata;
  const duration: number = metadata?.duration ?? 0;

  return { transcript, duration, words, segments, provider: "deepgram" };
}
