-- ============================================
-- CLIP CANDIDATES
-- ============================================
-- Scored short-form clip moments produced by the moment-scorer
-- (src/lib/anthropic/score-moments.ts). One row per candidate clip.
-- Distinct from content_pieces (which are text outputs) — these carry a
-- time window, axis scores, and the visual brief needed to render the clip.

create type clip_status as enum (
  'candidate', 'approved', 'rejected', 'rendering', 'rendered', 'published'
);

create table clip_candidates (
  id uuid primary key default uuid_generate_v4(),
  episode_id uuid not null references episodes(id) on delete cascade,
  show_id uuid not null references shows(id) on delete cascade,
  title text not null,
  start_time text not null,            -- MM:SS (word-aligned once WhisperX lands)
  end_time text not null,              -- MM:SS
  transcript_excerpt text not null,
  scores jsonb not null default '{}'::jsonb,  -- { hook, emotion, controversy, humor, payoff, standalone, quotability }
  overall integer not null default 0,         -- weighted 0-100, computed in code
  rationale text,
  caption_emphasis text[] not null default '{}',
  broll_prompts text[] not null default '{}',
  status clip_status not null default 'candidate',
  model text,                          -- which model scored it (sonnet / opus)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_clip_candidates_episode on clip_candidates(episode_id);
create index idx_clip_candidates_show on clip_candidates(show_id);
create index idx_clip_candidates_overall on clip_candidates(overall desc);

-- ============================================
-- ROW LEVEL SECURITY (mirrors content_pieces)
-- ============================================
alter table clip_candidates enable row level security;

create policy "clips_select" on clip_candidates for select using (
  show_id in (
    select id from shows where owner_id = auth.uid()
    union
    select show_id from show_users where user_id = auth.uid()
  )
);
create policy "clips_update" on clip_candidates for update using (
  show_id in (
    select id from shows where owner_id = auth.uid()
    union
    select show_id from show_users where user_id = auth.uid()
  )
);

-- Service role (Trigger.dev jobs + API routes) bypasses RLS, same as elsewhere.

create trigger clip_candidates_updated_at before update on clip_candidates
  for each row execute function update_updated_at();
