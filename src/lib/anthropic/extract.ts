import Anthropic from "@anthropic-ai/sdk";
import { EpisodeExtraction } from "@/types/database";

const client = new Anthropic();

// Schema-enforced structured output via tool-use. Replaces the legacy
// "Return ONLY the JSON object" + JSON.parse pattern, which is banned in this
// workspace (it produced a ~1% parse-error rate that shipped as silent
// failures). The model is forced to call this tool, so the response is always
// a well-typed object matching EpisodeExtraction — no markdown stripping, no
// json.loads guessing.
const EXTRACTION_TOOL: Anthropic.Tool = {
  name: "save_episode_extraction",
  description:
    "Save the structured extraction from a podcast transcript. Call this exactly once with all fields populated.",
  input_schema: {
    type: "object",
    properties: {
      episode_summary: {
        type: "string",
        description: "2-3 sentence summary of the episode",
      },
      key_topics: {
        type: "array",
        items: { type: "string" },
        description: "The main topics covered",
      },
      quotable_moments: {
        type: "array",
        description:
          "3-8 of the most impactful, shareable quotes from the episode",
        items: {
          type: "object",
          properties: {
            quote: { type: "string", description: "The exact quote" },
            speaker: {
              type: "string",
              description: "Speaker name, or 'Speaker 1' / 'Speaker 2' etc.",
            },
            timestamp: { type: "string", description: "MM:SS" },
            context: { type: "string", description: "Brief context" },
          },
          required: ["quote", "speaker", "timestamp", "context"],
        },
      },
      controversial_or_hot_takes: {
        type: "array",
        items: { type: "string" },
        description: "Polarizing or contrarian statements made in the episode",
      },
      actionable_advice: {
        type: "array",
        items: { type: "string" },
        description: "Concrete, actionable takeaways for the audience",
      },
      guest_info: {
        type: ["object", "null"],
        description:
          "The guest's details, or null if the episode has no guest (e.g. a solo or co-host episode).",
        properties: {
          name: { type: "string" },
          title: { type: "string" },
          company: { type: "string" },
        },
        required: ["name", "title", "company"],
      },
      clip_candidates: {
        type: "array",
        description:
          "3-5 self-contained segments that work as standalone short-form video",
        items: {
          type: "object",
          properties: {
            start: { type: "string", description: "MM:SS" },
            end: { type: "string", description: "MM:SS" },
            hook: {
              type: "string",
              description: "Why this segment is clip-worthy",
            },
            topic: { type: "string" },
          },
          required: ["start", "end", "hook", "topic"],
        },
      },
    },
    required: [
      "episode_summary",
      "key_topics",
      "quotable_moments",
      "controversial_or_hot_takes",
      "actionable_advice",
      "guest_info",
      "clip_candidates",
    ],
  },
};

// Pulls the forced tool_use input out of a message. Throws loudly if the model
// somehow didn't call the tool — better a hard failure than a silent bad row.
function extractToolInput<T>(message: Anthropic.Message, toolName: string): T {
  for (const block of message.content) {
    if (block.type === "tool_use" && block.name === toolName) {
      return block.input as T;
    }
  }
  throw new Error(
    `Model did not call tool "${toolName}" (stop_reason: ${message.stop_reason})`
  );
}

export async function extractFromTranscript(
  transcript: string,
  showName: string
): Promise<EpisodeExtraction> {
  const message = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 4096,
    tools: [EXTRACTION_TOOL],
    tool_choice: { type: "tool", name: EXTRACTION_TOOL.name },
    messages: [
      {
        role: "user",
        content: `You are analyzing a podcast transcript from "${showName}". Extract structured data and save it via the save_episode_extraction tool.

Guidelines:
- Extract 3-8 quotable moments (the most impactful, shareable quotes)
- Identify 3-5 clip candidates (self-contained segments that work as short-form video)
- Be specific with timestamps (MM:SS)
- If there is no guest, set guest_info to null

TRANSCRIPT:
${transcript}`,
      },
    ],
  });

  const extraction = extractToolInput<EpisodeExtraction>(
    message,
    EXTRACTION_TOOL.name
  );

  // Normalize: the schema permits null, but guard against the model omitting it.
  if (!extraction.guest_info) {
    extraction.guest_info = null;
  }

  return extraction;
}
