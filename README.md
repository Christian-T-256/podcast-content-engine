# Podcast Content Engine

Turn one podcast episode into a full, on-brand content suite — automatically. Drop in an RSS feed or an audio file and the pipeline transcribes it, finds the clip-worthy moments, and writes platform-ready posts in **the show's own voice**, then hands them to a review dashboard for one-click approval and publishing.

One 45-minute episode → ~20+ drafts (LinkedIn posts & carousels, tweets, threads, a newsletter, show notes, a YouTube description, a blog post, and per-clip descriptions) plus scored video-clip candidates — in a single background job.

> A full-stack AI SaaS: Next.js + Supabase + Trigger.dev, with Claude doing the language work, Deepgram doing transcription, and Cloudflare R2 holding the audio. Ships with a synthetic sample transcript and `.env.example`; no secrets in the repo.

---

## Architecture

```mermaid
flowchart TD
    A[RSS poll / audio upload] --> B[(R2: store audio)]
    B --> C["Trigger.dev job: process-episode"]
    C --> D["Transcribe · Deepgram<br/>word-level timestamps + diarization"]
    D --> E["Extract episode structure · Claude"]
    E --> F1["Score clip-worthy moments · Claude"]
    E --> F2["Generate 8 content types · Claude<br/>per-show voice profile + prompt templates"]
    F1 --> G[(Supabase: clip_candidates)]
    F2 --> H[(Supabase: content_pieces — draft)]
    H --> I[Dashboard: review / edit / batch-approve]
    I --> J["Regenerate with feedback · new version"]
    I --> K["Publish · LinkedIn / X / newsletter"]
    C --> L[Slack / SMS notifications at each step]
```

The whole thing runs as one **idempotent, retrying Trigger.dev task** ([`process-episode.ts`](src/trigger/process-episode.ts)) so a 10-minute transcription + multi-model generation never blocks a web request, and a failure resumes instead of restarting from zero.

| Stage | Engine | What happens |
|---|---|---|
| Ingest | RSS poll / upload → R2 | New episodes detected or uploaded; audio stored in object storage |
| Transcribe | Deepgram (Whisper-local fallback) | Word-level timestamps + speaker diarization |
| Extract | Claude | Structured episode model: themes, quotes, clip candidates |
| Score moments | Claude | Ranks clip-worthy segments; persisted as candidates |
| Generate | Claude | 8 content types, in the show's voice, from custom templates |
| Review | Next.js dashboard | Edit, regenerate-with-feedback, batch-approve |
| Publish | LinkedIn / X / newsletter | Approved drafts go out |

---

## The decisions that matter

**Parallel fan-out, with non-fatal scoring.** Clip-moment scoring runs *concurrently* with the 8 content-generation calls (`Promise.all`), and the eight generators run concurrently with each other. Clip scoring is explicitly non-fatal — if it throws, the text content still ships and the episode still completes. Slow, optional work never holds the critical path hostage. ([`process-episode.ts`](src/trigger/process-episode.ts))

**Voice profiles + a template override hierarchy.** Every show carries a `voice_profile`, and every content type resolves a prompt template with **global defaults overridden by show-specific templates** — so output reads like *that host*, not like generic AI, and a power user can tune any single content type without forking the engine. ([`generate.ts`](src/lib/anthropic/generate.ts))

**Versioned, feedback-driven regeneration.** A bad draft isn't discarded — `regenerateContent` takes free-text feedback, generates a new version, and stores it with a `parent_id` back to the original. You get an auditable lineage of drafts, not a destructive overwrite.

**Word-level timestamps as a forward-compatible substrate.** Transcription keeps word-level timing and speaker labels, which lets clip cuts snap to word boundaries (and drives karaoke-style captions for video rendering) — captured at transcription time so the data is there when the clip-rendering stage needs it.

**Provider-isolated integrations.** Each external service lives behind its own module ([`lib/anthropic`](src/lib/anthropic/), [`lib/deepgram`](src/lib/deepgram/), [`lib/r2`](src/lib/r2/), [`lib/transcription`](src/lib/transcription/) with a local-Whisper fallback) so any one provider can be swapped without touching the pipeline.

---

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js (App Router) + TypeScript |
| Database / Auth | Supabase (Postgres + Row Level Security), NextAuth |
| Background jobs | Trigger.dev v3 |
| LLM | Anthropic Claude (extraction, moment-scoring, generation) |
| Transcription | Deepgram (+ local WhisperX fallback) |
| Object storage | Cloudflare R2 (S3-compatible) |
| Notifications | Slack, Twilio SMS |

## Data model

Core tables ([`supabase/migrations`](supabase/migrations/)): `shows` (voice profile, cadence), `episodes` (status state-machine: ingested → transcribing → extracting → generating → generated → published), `content_pieces` (typed, versioned drafts with parent lineage + feedback), `clip_candidates` (scored moments), `prompt_templates` (global + per-show). Generated TypeScript types in [`src/types/database.ts`](src/types/database.ts).

## Local development

```bash
npm install
cp .env.example .env.local        # fill in keys (see .env.example)
supabase db push                  # apply migrations
npm run dev                       # http://localhost:3000

# Prove the AI pipeline end-to-end against the DB, no Trigger.dev needed:
npx tsx scripts/score-and-store.ts scripts/sample-transcript.txt demo-show
```

## Project layout

```
src/
  trigger/        background jobs — process-episode, publish-content, rss-poll
  lib/
    anthropic/    extract · score-moments · generate (the AI core)
    transcription/  deepgram + local-whisper fallback behind one interface
    rss/  r2/  supabase/  notifications/
  app/
    (dashboard)/  shows, episodes, content review, settings
    api/          shows, episodes/upload, content/regenerate, batch-approve, ...
  types/          generated database types
supabase/migrations/   schema
scripts/               local pipeline runners + a synthetic sample transcript
```

## License

MIT — see [LICENSE](LICENSE).
