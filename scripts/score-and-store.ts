/**
 * Scores a transcript and stores the clip candidates in Supabase against a
 * show — proving the full pipeline DB round-trip without needing Trigger.dev.
 *
 *   npx tsx scripts/score-and-store.ts [transcriptPath] [showSlug]
 *
 * Defaults: scripts/sample-transcript.txt, show slug "demo-show".
 * Reads keys from .env.local.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { scoreMoments, toClipRows } from "../src/lib/anthropic/score-moments";
import { createServiceClient } from "../src/lib/supabase/server";

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(here, "..");

function loadEnvLocal() {
  const envPath = resolve(projectRoot, ".env.local");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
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
  const transcriptPath = resolve(
    process.cwd(),
    process.argv[2] || "scripts/sample-transcript.txt"
  );
  const showSlug = process.argv[3] || "demo-show";
  const transcript = readFileSync(transcriptPath, "utf8");
  const supabase = createServiceClient();

  // 1. resolve the show
  const { data: show, error: showErr } = await supabase
    .from("shows")
    .select("id, name")
    .eq("slug", showSlug)
    .single();
  if (showErr || !show) throw new Error(`Show "${showSlug}" not found: ${showErr?.message}`);
  console.log(`Show: ${show.name} (${show.id})`);

  // 2. create an episode to attach the clips to
  const { data: episode, error: epErr } = await supabase
    .from("episodes")
    .insert({
      show_id: show.id,
      title: `Test episode — ${new Date().toISOString().slice(0, 16)}`,
      audio_url: "manual://sample-transcript",
      transcript,
      status: "generated",
    })
    .select("id")
    .single();
  if (epErr || !episode) throw new Error(`Episode insert failed: ${epErr?.message}`);
  console.log(`Episode: ${episode.id}`);

  // 3. score + store
  console.log("\nScoring moments...");
  const moments = await scoreMoments({ transcript, showName: show.name });
  const { error: insErr } = await supabase
    .from("clip_candidates")
    .insert(toClipRows(moments, episode.id, show.id, "sonnet"));
  if (insErr) throw new Error(`Clip insert failed: ${insErr.message}`);
  console.log(`Inserted ${moments.length} clip candidates.`);

  // 4. read back from the DB to prove the round-trip
  const { data: stored } = await supabase
    .from("clip_candidates")
    .select("overall, title, start_time, end_time, status")
    .eq("episode_id", episode.id)
    .order("overall", { ascending: false });

  console.log("\nRead back from DB:");
  for (const c of stored ?? []) {
    console.log(`  [${c.overall}] ${c.title}  (${c.start_time}–${c.end_time})  · ${c.status}`);
  }
  console.log(`\n✓ Round-trip complete. View at /episodes/${episode.id} once the app is running.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
