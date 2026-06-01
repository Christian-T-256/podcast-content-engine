import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  Transcription,
  TranscribeOptions,
  TranscriptSegment,
  TranscriptWord,
} from "./types";

// Configurable so the runtime can point at the venv interpreter / a deployed
// runner path without code changes.
const PYTHON = process.env.WHISPERX_PYTHON || "python3";
const RUNNER =
  process.env.WHISPERX_RUNNER ||
  join(process.cwd(), "scripts", "whisperx_runner.py");
const DEFAULT_MODEL = process.env.WHISPERX_MODEL || "large-v3";
const DEVICE = process.env.WHISPERX_DEVICE || "auto";
const HF_TOKEN = process.env.HUGGINGFACE_TOKEN;

interface RunnerOutput {
  language: string;
  duration: number;
  transcript: string;
  segments: {
    start: number;
    end: number;
    text: string;
    speaker?: string | null;
  }[];
  words: {
    word: string;
    start: number;
    end: number;
    speaker?: string | null;
    score?: number | null;
  }[];
}

// Pull audio to a local file if it's a URL; pass through local paths.
async function materializeAudio(audioUrl: string, workdir: string): Promise<string> {
  if (!/^https?:\/\//i.test(audioUrl)) return audioUrl;
  const res = await fetch(audioUrl);
  if (!res.ok) throw new Error(`Failed to download audio (${res.status}): ${audioUrl}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const ext = audioUrl.split("?")[0].split(".").pop()?.slice(0, 5) || "audio";
  const file = join(workdir, `input.${ext}`);
  await writeFile(file, buf);
  return file;
}

function runRunner(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(PYTHON, [RUNNER, ...args], { stdio: ["ignore", "inherit", "inherit"] });
    proc.on("error", reject);
    proc.on("close", (code) =>
      code === 0 ? resolve() : reject(new Error(`whisperx_runner exited ${code}`))
    );
  });
}

export async function transcribeWithWhisperX(
  audioUrl: string,
  opts: TranscribeOptions = {}
): Promise<Transcription> {
  const workdir = await mkdtemp(join(tmpdir(), "whisperx-"));
  const outPath = join(workdir, "result.json");
  try {
    const audioPath = await materializeAudio(audioUrl, workdir);

    const args = [
      "--audio", audioPath,
      "--output", outPath,
      "--model", opts.model || DEFAULT_MODEL,
      "--device", DEVICE,
    ];
    if (opts.language) args.push("--language", opts.language);
    if (opts.diarize && HF_TOKEN) args.push("--diarize", "--hf-token", HF_TOKEN);

    await runRunner(args);

    const raw = JSON.parse(await readFile(outPath, "utf8")) as RunnerOutput;

    const words: TranscriptWord[] = raw.words
      .filter((w) => w.word && w.start != null && w.end != null)
      .map((w) => ({
        text: w.word,
        start: w.start,
        end: w.end,
        speaker: w.speaker ?? undefined,
      }));

    const segments: TranscriptSegment[] = raw.segments.map((s) => ({
      text: s.text,
      start: s.start,
      end: s.end,
      speaker: s.speaker ?? undefined,
    }));

    return {
      transcript: raw.transcript,
      duration: raw.duration,
      words,
      segments,
      provider: "whisperx",
    };
  } finally {
    await rm(workdir, { recursive: true, force: true });
  }
}
