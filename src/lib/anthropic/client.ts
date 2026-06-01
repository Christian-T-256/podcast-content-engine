import Anthropic from "@anthropic-ai/sdk";

// Shared Anthropic client + model routing for all lib/anthropic modules.
// (extract.ts / generate.ts predate this and keep local copies; fold them in
// during a later cleanup pass — not worth the churn mid-phase.)
//
// Lazily constructed: building the SDK client reads ANTHROPIC_API_KEY from the
// env, so we must not do it at import time — standalone scripts load .env after
// importing. getAnthropic() defers construction to first use.
let _client: Anthropic | null = null;
export function getAnthropic(): Anthropic {
  if (!_client) _client = new Anthropic();
  return _client;
}

export const MODELS = {
  opus: "claude-opus-4-8",
  sonnet: "claude-sonnet-4-6",
  haiku: "claude-haiku-4-5-20251001",
} as const;

export type ModelKey = keyof typeof MODELS;

// Pulls a forced tool_use input out of a message. Throws loudly if the model
// didn't call the tool — a hard failure beats a silently malformed result.
export function extractToolInput<T>(
  message: Anthropic.Message,
  toolName: string
): T {
  for (const block of message.content) {
    if (block.type === "tool_use" && block.name === toolName) {
      return block.input as T;
    }
  }
  throw new Error(
    `Model did not call tool "${toolName}" (stop_reason: ${message.stop_reason})`
  );
}
