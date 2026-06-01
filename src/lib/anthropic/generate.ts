import Anthropic from "@anthropic-ai/sdk";
import {
  ContentType,
  EpisodeExtraction,
  VoiceProfile,
} from "@/types/database";

const client = new Anthropic();

// Model routing: cheap for bulk, premium for long-form
const MODEL_MAP: Record<string, string> = {
  opus: "claude-opus-4-8",
  sonnet: "claude-sonnet-4-6",
  haiku: "claude-haiku-4-5-20251001",
};

// Default model per content type
const CONTENT_TYPE_MODELS: Record<ContentType, string> = {
  linkedin_post: "sonnet",
  linkedin_carousel: "sonnet",
  tweet: "haiku",
  thread: "sonnet",
  newsletter: "opus",
  show_notes: "sonnet",
  youtube_description: "haiku",
  clip_description: "haiku",
  blog_post: "opus",
};

// Default quantities per content type
export const CONTENT_TYPE_QUANTITIES: Record<ContentType, number> = {
  linkedin_post: 5,
  linkedin_carousel: 2,
  tweet: 8,
  thread: 2,
  newsletter: 1,
  show_notes: 1,
  youtube_description: 1,
  clip_description: 0, // depends on clip_candidates count
  blog_post: 1,
};

function buildVoiceSystemPrompt(voiceProfile: VoiceProfile): string {
  const parts: string[] = [
    "You are a content writer who perfectly matches a specific voice and style.",
  ];

  if (voiceProfile.tone_descriptors.length > 0) {
    parts.push(
      `Tone: ${voiceProfile.tone_descriptors.join(", ")}`
    );
  }

  if (voiceProfile.words_to_use.length > 0) {
    parts.push(
      `Preferred words/phrases: ${voiceProfile.words_to_use.join(", ")}`
    );
  }

  if (voiceProfile.words_to_avoid.length > 0) {
    parts.push(
      `Words/phrases to NEVER use: ${voiceProfile.words_to_avoid.join(", ")}`
    );
  }

  if (voiceProfile.example_posts.length > 0) {
    parts.push("Here are examples of this person's writing style:");
    voiceProfile.example_posts.forEach((post, i) => {
      parts.push(`\nExample ${i + 1}:\n${post}`);
    });
  }

  parts.push(
    "\nMatch this voice exactly. Do not sound generic or corporate. Every piece of content should sound like this person wrote it themselves."
  );

  return parts.join("\n");
}

interface GenerateContentOptions {
  contentType: ContentType;
  extraction: EpisodeExtraction;
  voiceProfile: VoiceProfile;
  showName: string;
  episodeTitle: string;
  promptTemplate?: string;
  quantity?: number;
  feedback?: string;
  modelOverride?: string;
}

export async function generateContent(
  options: GenerateContentOptions
): Promise<string[]> {
  const {
    contentType,
    extraction,
    voiceProfile,
    showName,
    episodeTitle,
    promptTemplate,
    quantity = CONTENT_TYPE_QUANTITIES[contentType] || 1,
    feedback,
    modelOverride,
  } = options;

  const modelKey = modelOverride || CONTENT_TYPE_MODELS[contentType];
  const model = MODEL_MAP[modelKey] || MODEL_MAP.sonnet;

  const systemPrompt = buildVoiceSystemPrompt(voiceProfile);

  const userPrompt = buildUserPrompt(
    contentType,
    extraction,
    showName,
    episodeTitle,
    quantity,
    promptTemplate,
    feedback
  );

  const message = await client.messages.create({
    model,
    max_tokens: contentType === "blog_post" || contentType === "newsletter" ? 8192 : 4096,
    system: systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
  });

  const text =
    message.content[0].type === "text" ? message.content[0].text : "";

  // Parse multiple pieces separated by ---
  const pieces = text
    .split(/\n---\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return pieces.length > 0 ? pieces : [text.trim()];
}

function buildUserPrompt(
  contentType: ContentType,
  extraction: EpisodeExtraction,
  showName: string,
  episodeTitle: string,
  quantity: number,
  customTemplate?: string,
  feedback?: string
): string {
  const context = `
Show: ${showName}
Episode: ${episodeTitle}
Summary: ${extraction.episode_summary}
Key Topics: ${extraction.key_topics.join(", ")}
Quotable Moments:
${extraction.quotable_moments.map((q) => `- "${q.quote}" — ${q.speaker} (${q.context})`).join("\n")}
Actionable Advice:
${extraction.actionable_advice.map((a) => `- ${a}`).join("\n")}
${extraction.guest_info ? `Guest: ${extraction.guest_info.name}, ${extraction.guest_info.title} at ${extraction.guest_info.company}` : ""}
Hot Takes:
${extraction.controversial_or_hot_takes.map((t) => `- ${t}`).join("\n")}
`.trim();

  if (customTemplate) {
    let prompt = customTemplate
      .replace("{{context}}", context)
      .replace("{{quantity}}", String(quantity))
      .replace("{{show_name}}", showName)
      .replace("{{episode_title}}", episodeTitle);
    if (feedback) {
      prompt += `\n\nADDITIONAL FEEDBACK FROM THE CLIENT: ${feedback}`;
    }
    return prompt;
  }

  const templates: Record<ContentType, string> = {
    linkedin_post: `Based on this podcast episode, write ${quantity} distinct LinkedIn posts.

Each post should:
- Open with a hook (first line gets the click)
- Be 150-300 words
- Include line breaks for readability
- End with a question or call to action
- Reference specific insights from the episode
- NOT use hashtags unless the voice profile does

Separate each post with ---

${context}`,

    linkedin_carousel: `Based on this podcast episode, create ${quantity} LinkedIn carousel outlines.

Each carousel should:
- Have a scroll-stopping title slide
- Include 6-10 content slides
- Each slide: one key idea, under 30 words
- End with a CTA slide
- Be based on a specific topic or framework from the episode

Format each carousel as:
TITLE: [carousel title]
SLIDE 1: [text]
SLIDE 2: [text]
...
CTA: [call to action]

Separate each carousel with ---

${context}`,

    tweet: `Based on this podcast episode, write ${quantity} standalone tweets.

Each tweet should:
- Be under 280 characters
- Be punchy and self-contained (no threads)
- Reference a specific insight, quote, or hot take
- Work without any context about the episode

Separate each tweet with ---

${context}`,

    thread: `Based on this podcast episode, write ${quantity} Twitter/X threads.

Each thread should:
- Start with a hook tweet that makes people want to read more
- Be 5-10 tweets long
- Each tweet should stand on its own but flow as a narrative
- End with a summary or CTA
- Number each tweet (1/, 2/, etc.)

Separate each thread with ---

${context}`,

    newsletter: `Based on this podcast episode, write a newsletter draft.

The newsletter should:
- Have an engaging subject line (first line)
- Open with a personal hook (not "In this week's episode...")
- Summarize the key insights in a conversational way
- Include 2-3 direct quotes from the episode
- Be 500-800 words
- End with a CTA to listen to the full episode
- Include a P.S. line

${context}`,

    show_notes: `Based on this podcast episode, write comprehensive show notes.

Format:
# [Episode Title]

## Overview
[2-3 sentence summary]

## Key Takeaways
[Bullet points of main insights]

## Topics Covered
[Timestamped topic list: MM:SS - Topic]

## Notable Quotes
[2-3 best quotes with attribution]

## Resources Mentioned
[Any tools, books, or resources referenced]

## About the Guest
[If applicable]

${context}`,

    youtube_description: `Based on this podcast episode, write a YouTube video description.

Include:
- Engaging first 2 lines (shown before "Show More")
- Episode summary
- Timestamped chapters (00:00 - Topic)
- Links placeholder section
- Subscribe CTA

Keep under 5000 characters.

${context}`,

    clip_description: `Based on this podcast episode clip, write a short-form video description.

Keep it:
- Under 150 characters
- Punchy, curiosity-driven
- Works for TikTok, Reels, Shorts

${context}`,

    blog_post: `Based on this podcast episode, write a full blog post.

The blog post should:
- Have an SEO-friendly title (H1)
- Include an engaging intro paragraph
- Use H2 subheadings for main sections
- Be 1500-2500 words
- Include direct quotes from the episode
- Have a conclusion with CTA
- Be written for web readability (short paragraphs, subheadings, bold key points)

${context}`,
  };

  let prompt = templates[contentType] || templates.linkedin_post;

  if (feedback) {
    prompt += `\n\nADDITIONAL FEEDBACK FROM THE CLIENT: ${feedback}`;
  }

  return prompt;
}
