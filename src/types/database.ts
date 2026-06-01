export type EpisodeStatus =
  | "ingested"
  | "processing"
  | "transcribing"
  | "extracting"
  | "generating"
  | "generated"
  | "published";

export type ContentType =
  | "linkedin_post"
  | "linkedin_carousel"
  | "tweet"
  | "thread"
  | "newsletter"
  | "show_notes"
  | "youtube_description"
  | "clip_description"
  | "blog_post";

export type ContentStatus =
  | "draft"
  | "approved"
  | "scheduled"
  | "published"
  | "failed";

export type UserRole = "owner" | "editor";

export interface Show {
  id: string;
  name: string;
  slug: string;
  brand_colors: { primary: string; secondary: string; accent: string };
  logo_url: string | null;
  voice_profile: VoiceProfile;
  rss_feed_url: string | null;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

export interface VoiceProfile {
  tone_descriptors: string[];
  example_posts: string[];
  words_to_use: string[];
  words_to_avoid: string[];
  formatting_preferences: Record<string, string>;
}

export interface Episode {
  id: string;
  show_id: string;
  title: string;
  audio_url: string;
  duration_seconds: number | null;
  transcript: string | null;
  extraction: EpisodeExtraction | null;
  status: EpisodeStatus;
  created_at: string;
  updated_at: string;
}

export interface EpisodeExtraction {
  episode_summary: string;
  key_topics: string[];
  quotable_moments: {
    quote: string;
    speaker: string;
    timestamp: string;
    context: string;
  }[];
  controversial_or_hot_takes: string[];
  actionable_advice: string[];
  guest_info: {
    name: string;
    title: string;
    company: string;
  } | null;
  clip_candidates: {
    start: string;
    end: string;
    hook: string;
    topic: string;
  }[];
}

export interface ContentPiece {
  id: string;
  episode_id: string;
  show_id: string;
  type: ContentType;
  body: string;
  metadata: Record<string, unknown>;
  status: ContentStatus;
  scheduled_at: string | null;
  published_at: string | null;
  platform_post_id: string | null;
  version: number;
  parent_id: string | null;
  feedback: string | null;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  notification_preferences: NotificationPreferences;
  created_at: string;
}

export interface NotificationPreferences {
  phone: string | null;
  email_notifications: boolean;
  sms_notifications: boolean;
  notify_on: ("generated" | "approved" | "published" | "failed")[];
}

export interface ShowUser {
  user_id: string;
  show_id: string;
  role: UserRole;
}

export interface PromptTemplate {
  id: string;
  show_id: string | null; // null = global default
  content_type: ContentType;
  template: string;
  model: "opus" | "sonnet" | "haiku";
  created_at: string;
  updated_at: string;
}

export type ClipStatus =
  | "candidate"
  | "approved"
  | "rejected"
  | "rendering"
  | "rendered"
  | "published";

// The 7 short-form performance axes scored by the moment-scorer.
// Structurally identical to MomentScores in lib/anthropic/score-moments.ts.
export interface ClipScores {
  hook: number;
  emotion: number;
  controversy: number;
  humor: number;
  payoff: number;
  standalone: number;
  quotability: number;
}

export interface ClipCandidate {
  id: string;
  episode_id: string;
  show_id: string;
  title: string;
  start_time: string; // MM:SS
  end_time: string; // MM:SS
  transcript_excerpt: string;
  scores: ClipScores;
  overall: number; // weighted 0-100
  rationale: string | null;
  caption_emphasis: string[];
  broll_prompts: string[];
  status: ClipStatus;
  model: string | null;
  created_at: string;
  updated_at: string;
}
