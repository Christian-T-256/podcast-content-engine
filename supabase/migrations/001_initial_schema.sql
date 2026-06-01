-- Enable UUID generation
create extension if not exists "uuid-ossp";

-- ============================================
-- ENUMS
-- ============================================

create type episode_status as enum (
  'ingested', 'processing', 'transcribing', 'extracting', 'generating', 'generated', 'published'
);

create type content_type as enum (
  'linkedin_post', 'linkedin_carousel', 'tweet', 'thread',
  'newsletter', 'show_notes', 'youtube_description', 'clip_description', 'blog_post'
);

create type content_status as enum (
  'draft', 'approved', 'scheduled', 'published', 'failed'
);

create type user_role as enum ('owner', 'editor');

-- ============================================
-- TABLES
-- ============================================

create table users (
  id uuid primary key default uuid_generate_v4(),
  email text unique not null,
  name text not null,
  role user_role not null default 'owner',
  avatar_url text,
  notification_preferences jsonb not null default '{
    "phone": null,
    "email_notifications": true,
    "sms_notifications": false,
    "notify_on": ["generated", "published", "failed"]
  }'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table shows (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  slug text unique not null,
  brand_colors jsonb not null default '{"primary": "#000000", "secondary": "#ffffff", "accent": "#6366f1"}'::jsonb,
  logo_url text,
  voice_profile jsonb not null default '{
    "tone_descriptors": [],
    "example_posts": [],
    "words_to_use": [],
    "words_to_avoid": [],
    "formatting_preferences": {}
  }'::jsonb,
  rss_feed_url text,
  owner_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table show_users (
  user_id uuid not null references users(id) on delete cascade,
  show_id uuid not null references shows(id) on delete cascade,
  role user_role not null default 'editor',
  created_at timestamptz not null default now(),
  primary key (user_id, show_id)
);

create table episodes (
  id uuid primary key default uuid_generate_v4(),
  show_id uuid not null references shows(id) on delete cascade,
  title text not null,
  description text,
  audio_url text not null,
  duration_seconds integer,
  transcript text,
  extraction jsonb,
  status episode_status not null default 'ingested',
  rss_guid text, -- for deduplication when polling RSS
  published_at_rss timestamptz, -- original publish date from RSS
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table content_pieces (
  id uuid primary key default uuid_generate_v4(),
  episode_id uuid not null references episodes(id) on delete cascade,
  show_id uuid not null references shows(id) on delete cascade,
  type content_type not null,
  body text not null,
  metadata jsonb not null default '{}'::jsonb,
  status content_status not null default 'draft',
  scheduled_at timestamptz,
  published_at timestamptz,
  platform_post_id text,
  version integer not null default 1,
  parent_id uuid references content_pieces(id),
  feedback text, -- user feedback for regeneration
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table prompt_templates (
  id uuid primary key default uuid_generate_v4(),
  show_id uuid references shows(id) on delete cascade, -- null = global default
  content_type content_type not null,
  template text not null,
  model text not null default 'sonnet', -- opus, sonnet, haiku
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (show_id, content_type)
);

-- ============================================
-- INDEXES
-- ============================================

create index idx_episodes_show_id on episodes(show_id);
create index idx_episodes_status on episodes(status);
create index idx_content_pieces_episode_id on content_pieces(episode_id);
create index idx_content_pieces_show_id on content_pieces(show_id);
create index idx_content_pieces_status on content_pieces(status);
create index idx_content_pieces_scheduled on content_pieces(scheduled_at) where status = 'scheduled';
create index idx_episodes_rss_guid on episodes(rss_guid) where rss_guid is not null;
create index idx_show_users_user_id on show_users(user_id);

-- ============================================
-- ROW LEVEL SECURITY
-- ============================================

alter table users enable row level security;
alter table shows enable row level security;
alter table show_users enable row level security;
alter table episodes enable row level security;
alter table content_pieces enable row level security;
alter table prompt_templates enable row level security;

-- Users can read/update their own record
create policy "users_select_own" on users for select using (auth.uid() = id);
create policy "users_update_own" on users for update using (auth.uid() = id);

-- Shows: owners and members can see their shows
create policy "shows_select" on shows for select using (
  owner_id = auth.uid() or
  id in (select show_id from show_users where user_id = auth.uid())
);
create policy "shows_insert" on shows for insert with check (owner_id = auth.uid());
create policy "shows_update" on shows for update using (owner_id = auth.uid());
create policy "shows_delete" on shows for delete using (owner_id = auth.uid());

-- Show users: visible to show members
create policy "show_users_select" on show_users for select using (
  user_id = auth.uid() or
  show_id in (select id from shows where owner_id = auth.uid())
);
create policy "show_users_manage" on show_users for all using (
  show_id in (select id from shows where owner_id = auth.uid())
);

-- Episodes: visible to show members
create policy "episodes_select" on episodes for select using (
  show_id in (
    select id from shows where owner_id = auth.uid()
    union
    select show_id from show_users where user_id = auth.uid()
  )
);
create policy "episodes_insert" on episodes for insert with check (
  show_id in (select id from shows where owner_id = auth.uid())
);
create policy "episodes_update" on episodes for update using (
  show_id in (
    select id from shows where owner_id = auth.uid()
    union
    select show_id from show_users where user_id = auth.uid()
  )
);

-- Content pieces: same as episodes
create policy "content_select" on content_pieces for select using (
  show_id in (
    select id from shows where owner_id = auth.uid()
    union
    select show_id from show_users where user_id = auth.uid()
  )
);
create policy "content_update" on content_pieces for update using (
  show_id in (
    select id from shows where owner_id = auth.uid()
    union
    select show_id from show_users where user_id = auth.uid()
  )
);

-- Prompt templates: show owners or global (show_id is null)
create policy "templates_select" on prompt_templates for select using (
  show_id is null or
  show_id in (select id from shows where owner_id = auth.uid())
);
create policy "templates_manage" on prompt_templates for all using (
  show_id in (select id from shows where owner_id = auth.uid())
);

-- ============================================
-- SERVICE ROLE BYPASS (for Trigger.dev jobs)
-- ============================================
-- Trigger.dev jobs use the service_role key which bypasses RLS.
-- This is intentional — pipeline jobs need to read/write across all shows.

-- ============================================
-- UPDATED_AT TRIGGER
-- ============================================

create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger users_updated_at before update on users for each row execute function update_updated_at();
create trigger shows_updated_at before update on shows for each row execute function update_updated_at();
create trigger episodes_updated_at before update on episodes for each row execute function update_updated_at();
create trigger content_pieces_updated_at before update on content_pieces for each row execute function update_updated_at();
create trigger prompt_templates_updated_at before update on prompt_templates for each row execute function update_updated_at();
