import { DeepgramClient } from "@deepgram/sdk";

interface TranscriptionResult {
  transcript: string;
  speakers: {
    speaker: number;
    text: string;
    start: number;
    end: number;
  }[];
  duration: number;
  paragraphs: {
    speaker: number;
    text: string;
    start: number;
    end: number;
  }[];
}

export async function transcribeEpisode(
  audioUrl: string
): Promise<TranscriptionResult> {
  const deepgram = new DeepgramClient({ apiKey: process.env.DEEPGRAM_API_KEY! });

  // Deepgram SDK v4: listen.v1.media.transcribeUrl with flat request object
  const response = await deepgram.listen.v1.media.transcribeUrl({
    url: audioUrl,
    model: "nova-2",
    smart_format: true,
    diarize: true,
    paragraphs: true,
    utterances: true,
    punctuate: true,
  });

  // response is ListenV1Response directly (or wrapped in HttpResponsePromise)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = response as any;

  const channels = result.results?.channels ?? result.body?.results?.channels;
  const channel = channels[0];
  const alternative = channel.alternatives[0];

  const transcript = alternative.transcript;

  const utterances = result.results?.utterances ?? result.body?.results?.utterances;
  const speakers = utterances?.map((u: any) => ({
    speaker: u.speaker,
    text: u.transcript,
    start: u.start,
    end: u.end,
  })) ?? [];

  const paragraphs = alternative.paragraphs?.paragraphs?.map((p: any) => ({
    speaker: p.speaker ?? 0,
    text: p.sentences.map((s: any) => s.text).join(" "),
    start: p.start,
    end: p.end,
  })) ?? [];

  const metadata = result.metadata ?? result.body?.metadata;
  const duration = metadata?.duration ?? 0;

  return {
    transcript,
    speakers,
    duration,
    paragraphs,
  };
}
