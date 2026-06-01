interface SlackMessage {
  text: string;
  blocks?: Record<string, unknown>[];
}

type Urgency = "info" | "warning" | "error";

const URGENCY_EMOJI: Record<Urgency, string> = {
  info: ":white_check_mark:",
  warning: ":warning:",
  error: ":rotating_light:",
};

export async function sendSlackNotification(
  message: string,
  urgency: Urgency = "info",
  dashboardUrl?: string
) {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL;
  if (!webhookUrl) return;

  const blocks: Record<string, unknown>[] = [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `${URGENCY_EMOJI[urgency]} ${message}`,
      },
    },
  ];

  if (dashboardUrl) {
    blocks.push({
      type: "actions",
      elements: [
        {
          type: "button",
          text: { type: "plain_text", text: "Open Dashboard" },
          url: dashboardUrl,
          style: urgency === "error" ? "danger" : "primary",
        },
      ],
    });
  }

  const payload: SlackMessage = {
    text: message,
    blocks,
  };

  await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

// Convenience methods for pipeline events
export const slack = {
  episodeDetected: (showName: string, episodeTitle: string) =>
    sendSlackNotification(
      `*${showName}* — New episode detected: "${episodeTitle}"`,
      "info"
    ),

  transcriptionComplete: (showName: string, episodeTitle: string) =>
    sendSlackNotification(
      `*${showName}* — Transcription complete for "${episodeTitle}"`,
      "info"
    ),

  contentGenerated: (
    showName: string,
    episodeTitle: string,
    pieceCount: number,
    dashboardUrl: string
  ) =>
    sendSlackNotification(
      `*${showName}* — ${pieceCount} content pieces generated for "${episodeTitle}". Ready for review.`,
      "info",
      dashboardUrl
    ),

  contentApproved: (showName: string, episodeTitle: string, pieceCount: number) =>
    sendSlackNotification(
      `*${showName}* — ${pieceCount} pieces approved for "${episodeTitle}"`,
      "info"
    ),

  contentPublished: (
    showName: string,
    platform: string,
    episodeTitle: string
  ) =>
    sendSlackNotification(
      `*${showName}* — Content published to ${platform} for "${episodeTitle}"`,
      "info"
    ),

  publishingFailed: (
    showName: string,
    platform: string,
    error: string,
    dashboardUrl: string
  ) =>
    sendSlackNotification(
      `*${showName}* — Publishing to ${platform} FAILED: ${error}`,
      "error",
      dashboardUrl
    ),

  reviewReminder: (showName: string, episodeTitle: string, dashboardUrl: string) =>
    sendSlackNotification(
      `*${showName}* — Content for "${episodeTitle}" hasn't been reviewed in 48 hours`,
      "warning",
      dashboardUrl
    ),

  pipelineError: (showName: string, stage: string, error: string) =>
    sendSlackNotification(
      `*${showName}* — Pipeline error at ${stage}: ${error}`,
      "error"
    ),
};
