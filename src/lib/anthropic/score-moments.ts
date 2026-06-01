import type Anthropic from "@anthropic-ai/sdk";
import { getAnthropic, MODELS, extractToolInput } from "./client";
import type { ModelKey } from "./client";

// ============================================
// MOMENT SCORER
// ============================================
// Reasons over a (eventually word-timestamped) transcript to find the segments
// most likely to perform as short-form video: the funny, polarizing, emotionally
// charged, scroll-stopping moments. This is the default shipping selector;
// Tribe v2 / Neurons layer on top later (see the plan). Schema-enforced tool-use
// so the output is always well-typed — no JSON.parse guessing.

export interface MomentScores {
  /** Strength of the first ~2 seconds — does it stop the scroll? Weighted highest. */
  hook: number;
  /** Intensity of emotional response (joy, anger, awe, sadness, surprise). */
  emotion: number;
  /** Polarization — does it take a side people will argue about? */
  controversy: number;
  /** Is it actually funny / does it land a laugh? */
  humor: number;
  /** Does it resolve into a satisfying or loopable payoff? */
  payoff: number;
  /** Does it make sense with zero episode context? */
  standalone: number;
  /** Is there a screenshot-worthy, repeatable line? */
  quotability: number;
}

export interface ScoredMoment {
  /** Clip start, MM:SS (snaps to word boundaries once WhisperX lands). */
  start: string;
  /** Clip end, MM:SS. */
  end: string;
  /** Short human label for the clip in the review UI. */
  title: string;
  /** The actual transcript lines this clip covers. */
  transcript_excerpt: string;
  scores: MomentScores;
  /** One line: why this performs. Shown to the human reviewer. */
  rationale: string;
  /** Words to emphasize in karaoke captions. */
  caption_emphasis: string[];
  /** 1-3 visual prompts for B-roll / AI-generated visuals over this segment. */
  broll_prompts: string[];
  /** 0-100, computed in code from `scores` with the weights below. */
  overall: number;
}

// Hook is king on short-form — the first 2s decide the scroll. Emotion + payoff
// next. Weights sum to 1.0; tune here as we learn what actually performs.
const SCORE_WEIGHTS: Record<keyof MomentScores, number> = {
  hook: 0.3,
  emotion: 0.2,
  payoff: 0.15,
  controversy: 0.12,
  humor: 0.1,
  quotability: 0.08,
  standalone: 0.05,
};

function computeOverall(scores: MomentScores): number {
  let total = 0;
  for (const key of Object.keys(SCORE_WEIGHTS) as (keyof MomentScores)[]) {
    total += (scores[key] ?? 0) * SCORE_WEIGHTS[key];
  }
  return Math.round(total);
}

const SCORE_AXIS_SCHEMA = {
  type: "integer" as const,
  minimum: 0,
  maximum: 100,
};

const MOMENT_TOOL: Anthropic.Tool = {
  name: "save_scored_moments",
  description:
    "Save the ranked list of clip-worthy moments found in the transcript. Call exactly once.",
  input_schema: {
    type: "object",
    properties: {
      moments: {
        type: "array",
        description:
          "The strongest candidate clips, most clip-worthy first. Do not pad with filler.",
        items: {
          type: "object",
          properties: {
            start: { type: "string", description: "Clip start, MM:SS" },
            end: { type: "string", description: "Clip end, MM:SS" },
            title: {
              type: "string",
              description: "Short label for the clip (3-7 words)",
            },
            transcript_excerpt: {
              type: "string",
              description: "The verbatim transcript lines this clip covers",
            },
            scores: {
              type: "object",
              properties: {
                hook: SCORE_AXIS_SCHEMA,
                emotion: SCORE_AXIS_SCHEMA,
                controversy: SCORE_AXIS_SCHEMA,
                humor: SCORE_AXIS_SCHEMA,
                payoff: SCORE_AXIS_SCHEMA,
                standalone: SCORE_AXIS_SCHEMA,
                quotability: SCORE_AXIS_SCHEMA,
              },
              required: [
                "hook",
                "emotion",
                "controversy",
                "humor",
                "payoff",
                "standalone",
                "quotability",
              ],
            },
            rationale: {
              type: "string",
              description: "One sentence: why this clip performs on the algorithm",
            },
            caption_emphasis: {
              type: "array",
              items: { type: "string" },
              description: "Key words/phrases to visually emphasize in captions",
            },
            broll_prompts: {
              type: "array",
              items: { type: "string" },
              description:
                "1-3 short visual prompts for B-roll or AI-generated visuals over this segment",
            },
          },
          required: [
            "start",
            "end",
            "title",
            "transcript_excerpt",
            "scores",
            "rationale",
            "caption_emphasis",
            "broll_prompts",
          ],
        },
      },
    },
    required: ["moments"],
  },
};

const SYSTEM_PROMPT = `You are a short-form video editor who has cut thousands of viral clips from long-form podcasts and conversations for TikTok, Reels, and YouTube Shorts. Your job: read a transcript and find the segments that would perform best as standalone short clips.

You are NOT summarizing. You are hunting for the handful of moments that make someone stop scrolling, react, and share. The best clips are usually one of: a genuinely funny exchange, a contrarian or polarizing take, a surprisingly vulnerable or emotional beat, a counterintuitive insight with a clean payoff, or a quotable one-liner.

Score each candidate 0-100 on every axis. Be honest and spread your scores — most of a transcript is filler and should not be returned at all. A 90+ on an axis means it is exceptional on that axis specifically:
- hook: would the first ~2 seconds stop a scroll on their own?
- emotion: how strong is the emotional response (laughter, anger, awe, sadness, surprise)?
- controversy: how polarizing is it — will people take sides and argue in the comments?
- humor: is it actually funny?
- payoff: does it resolve into something satisfying or loopable, not a dangling thought?
- standalone: does it make sense to someone who never heard the episode?
- quotability: is there a screenshot-worthy, repeatable line?

For each moment also give:
- a tight clip window (start/end, MM:SS) that captures the moment with a clean in and out — clips should usually be 15-60 seconds,
- the verbatim transcript excerpt,
- a one-sentence rationale for WHY it performs,
- the words to emphasize in karaoke captions,
- 1-3 short B-roll / AI-visual prompts that would make the clip more watchable (literal or clever/figurative — e.g. for an abstract point, a vivid metaphorical visual).

Return only real candidates via the save_scored_moments tool. Quality over quantity — 3 great clips beat 8 mediocre ones.`;

export interface ScoreMomentsOptions {
  transcript: string;
  showName?: string;
  /** Soft cap on how many candidates to return. */
  maxCandidates?: number;
  /** Default sonnet; use opus for a higher-quality final ranking pass. */
  model?: ModelKey;
}

export async function scoreMoments(
  options: ScoreMomentsOptions
): Promise<ScoredMoment[]> {
  const { transcript, showName, maxCandidates = 8, model = "sonnet" } = options;

  const message = await getAnthropic().messages.create({
    model: MODELS[model],
    max_tokens: 8192,
    system: SYSTEM_PROMPT,
    tools: [MOMENT_TOOL],
    tool_choice: { type: "tool", name: MOMENT_TOOL.name },
    messages: [
      {
        role: "user",
        content: `${showName ? `Show: ${showName}\n\n` : ""}Find up to ${maxCandidates} of the most clip-worthy moments in this transcript and save them via save_scored_moments.

TRANSCRIPT:
${transcript}`,
      },
    ],
  });

  const { moments } = extractToolInput<{ moments: Omit<ScoredMoment, "overall">[] }>(
    message,
    MOMENT_TOOL.name
  );

  return moments
    .map((m) => ({ ...m, overall: computeOverall(m.scores) }))
    .sort((a, b) => b.overall - a.overall);
}

// Maps scored moments into clip_candidates insert rows. `status` defaults to
// 'candidate' in the DB. Shared by the pipeline and the score-and-store script.
export function toClipRows(
  moments: ScoredMoment[],
  episodeId: string,
  showId: string,
  model: ModelKey
) {
  return moments.map((m) => ({
    episode_id: episodeId,
    show_id: showId,
    title: m.title,
    start_time: m.start,
    end_time: m.end,
    transcript_excerpt: m.transcript_excerpt,
    scores: m.scores,
    overall: m.overall,
    rationale: m.rationale,
    caption_emphasis: m.caption_emphasis,
    broll_prompts: m.broll_prompts,
    model,
  }));
}
