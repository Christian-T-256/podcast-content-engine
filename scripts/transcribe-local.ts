/**
 * Manual test for the transcription layer. Run on the box that has WhisperX
 * installed (the M5 Max), pointing at a local audio file:
 *
 *   npx tsx scripts/transcribe-local.ts path/to/audio.mp3
 *
 * Reads provider/model/token config from .env.local. Defaults to WhisperX.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { transcribe } from "../src/lib/transcription";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvLocal() {
  const p = resolve(projectRoot, ".env.local");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}

async function main() {
  loadEnvLocal();
  const audio = process.argv[2];
  if (!audio) {
    console.error("Usage: npx tsx scripts/transcribe-local.ts <audioPathOrUrl>");
    process.exit(1);
  }

  console.log(`Transcribing ${audio} via ${process.env.TRANSCRIPTION_PROVIDER || "whisperx"}...\n`);
  const t0 = Date.now();
  const result = await transcribe(audio);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);

  console.log(`provider:  ${result.provider}`);
  console.log(`duration:  ${result.duration.toFixed(1)}s of audio`);
  console.log(`took:      ${secs}s wall`);
  console.log(`segments:  ${result.segments.length}`);
  console.log(`words:     ${result.words.length}`);
  console.log(`\ntranscript (first 300 chars):\n${result.transcript.slice(0, 300)}…`);
  console.log(`\nfirst 12 words with timestamps:`);
  for (const w of result.words.slice(0, 12)) {
    const sp = w.speaker ? ` [${w.speaker}]` : "";
    console.log(`  ${w.start.toFixed(2)} to ${w.end.toFixed(2)}  ${w.text}${sp}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
