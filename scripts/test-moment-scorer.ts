/**
 * Manual test harness for the moment-scorer.
 *
 *   npx tsx scripts/test-moment-scorer.ts [transcriptPath] [model]
 *
 * Defaults to scripts/sample-transcript.txt and the sonnet model.
 * Reads ANTHROPIC_API_KEY from the environment, falling back to .env.local.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { scoreMoments } from "../src/lib/anthropic/score-moments";
import type { ModelKey } from "../src/lib/anthropic/client";

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(here, "..");

// Minimal .env.local loader so the script "just works" without a global export.
function loadEnvLocal() {
  if (process.env.ANTHROPIC_API_KEY) return;
  const envPath = resolve(projectRoot, ".env.local");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

async function main() {
  loadEnvLocal();

  if (!process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY.startsWith("your_")) {
    console.error(
      "No real ANTHROPIC_API_KEY found (env or .env.local). Set it and re-run."
    );
    process.exit(1);
  }

  const transcriptPath = resolve(
    process.cwd(),
    process.argv[2] || "scripts/sample-transcript.txt"
  );
  const model = (process.argv[3] as ModelKey) || "sonnet";
  const transcript = readFileSync(transcriptPath, "utf8");

  console.log(`\nScoring moments from ${transcriptPath} (model: ${model})...\n`);
  const moments = await scoreMoments({ transcript, model });

  moments.forEach((m, i) => {
    const s = m.scores;
    console.log(
      `#${i + 1}  [${m.overall}]  ${m.title}   (${m.start} to ${m.end})`
    );
    console.log(
      `     hook ${s.hook} · emo ${s.emotion} · contro ${s.controversy} · humor ${s.humor} · payoff ${s.payoff} · standalone ${s.standalone} · quote ${s.quotability}`
    );
    console.log(`     why: ${m.rationale}`);
    console.log(`     captions: ${m.caption_emphasis.join(", ")}`);
    console.log(`     b-roll: ${m.broll_prompts.join(" | ")}`);
    console.log("");
  });

  console.log(`Returned ${moments.length} candidate clips.\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
