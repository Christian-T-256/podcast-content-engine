import { schedules, task } from "@trigger.dev/sdk/v3";
import { createServiceClient } from "@/lib/supabase/server";
import { notifyAll } from "@/lib/notifications/notify";
import { slack } from "@/lib/notifications/slack";

// ============================================
// SCHEDULED PUBLISHING: Check every 5 min for content due to publish
// ============================================

export const publishScheduledContent = schedules.task({
  id: "publish-scheduled-content",
  cron: "*/5 * * * *",
  run: async () => {
    const supabase = createServiceClient();
    const now = new Date().toISOString();

    // Find all content pieces that are scheduled and due
    const { data: dueContent } = await supabase
      .from("content_pieces")
      .select("*, episodes(title, show_id, shows(id, name))")
      .eq("status", "scheduled")
      .lte("scheduled_at", now)
      .order("scheduled_at", { ascending: true });

    if (!dueContent || dueContent.length === 0) return { published: 0 };

    let published = 0;

    for (const piece of dueContent) {
      const show = piece.episodes.shows;
      const platform = getPlatformForType(piece.type);

      try {
        const postId = await publishToPlatform(piece);

        await supabase
          .from("content_pieces")
          .update({
            status: "published",
            published_at: new Date().toISOString(),
            platform_post_id: postId,
          })
          .eq("id", piece.id);

        await notifyAll({
          showId: show.id,
          showName: show.name,
          episodeTitle: piece.episodes.title,
          event: "published",
          platform,
          pieceCount: 1,
        });

        published++;
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);

        // Mark as failed after checking retry count in metadata
        const retries = (piece.metadata?.publish_retries as number) || 0;

        if (retries >= 3) {
          await supabase
            .from("content_pieces")
            .update({
              status: "failed",
              metadata: { ...piece.metadata, publish_error: errorMsg },
            })
            .eq("id", piece.id);

          await notifyAll({
            showId: show.id,
            showName: show.name,
            episodeTitle: piece.episodes.title,
            event: "failed",
            platform,
            error: errorMsg,
          });
        } else {
          // Increment retry count, keep as scheduled
          await supabase
            .from("content_pieces")
            .update({
              metadata: {
                ...piece.metadata,
                publish_retries: retries + 1,
                last_error: errorMsg,
              },
            })
            .eq("id", piece.id);
        }
      }
    }

    return { published };
  },
});

function getPlatformForType(type: string): string {
  if (type.startsWith("linkedin")) return "LinkedIn";
  if (type === "tweet" || type === "thread") return "X/Twitter";
  if (type === "newsletter") return "Newsletter";
  if (type === "blog_post") return "Blog";
  if (type === "youtube_description") return "YouTube";
  if (type === "show_notes") return "Show Notes";
  return "Unknown";
}

// ============================================
// PLATFORM PUBLISHING IMPLEMENTATIONS
// ============================================

async function publishToPlatform(
  piece: Record<string, unknown>
): Promise<string | null> {
  const type = piece.type as string;

  switch (type) {
    case "linkedin_post":
    case "linkedin_carousel":
      return publishToLinkedIn(piece);
    case "tweet":
      return publishToTwitter(piece);
    case "thread":
      return publishTwitterThread(piece);
    case "newsletter":
      return publishNewsletter(piece);
    default:
      // For types without auto-publish (show_notes, youtube_description, blog_post, clip_description),
      // mark as published since the content is generated and approved
      return null;
  }
}

async function publishToLinkedIn(
  piece: Record<string, unknown>
): Promise<string> {
  // LinkedIn API integration
  // Requires OAuth token stored per-show in metadata
  const metadata = piece.metadata as Record<string, unknown>;
  const accessToken = metadata?.linkedin_access_token as string;

  if (!accessToken) {
    throw new Error("LinkedIn access token not configured for this show");
  }

  const response = await fetch("https://api.linkedin.com/v2/ugcPosts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
    },
    body: JSON.stringify({
      author: metadata.linkedin_author_urn,
      lifecycleState: "PUBLISHED",
      specificContent: {
        "com.linkedin.ugc.ShareContent": {
          shareCommentary: { text: piece.body as string },
          shareMediaCategory: "NONE",
        },
      },
      visibility: {
        "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC",
      },
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`LinkedIn API error: ${error}`);
  }

  const data = await response.json();
  return data.id;
}

async function publishToTwitter(
  piece: Record<string, unknown>
): Promise<string> {
  // Twitter/X API v2
  const metadata = piece.metadata as Record<string, unknown>;
  const accessToken = metadata?.twitter_access_token as string;

  if (!accessToken) {
    throw new Error("Twitter access token not configured for this show");
  }

  const response = await fetch("https://api.twitter.com/2/tweets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text: piece.body as string }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Twitter API error: ${error}`);
  }

  const data = await response.json();
  return data.data.id;
}

async function publishTwitterThread(
  piece: Record<string, unknown>
): Promise<string> {
  const metadata = piece.metadata as Record<string, unknown>;
  const accessToken = metadata?.twitter_access_token as string;

  if (!accessToken) {
    throw new Error("Twitter access token not configured for this show");
  }

  // Split thread into individual tweets
  const body = piece.body as string;
  const tweets = body
    .split(/\n\d+\/\s*/)
    .map((t) => t.trim())
    .filter(Boolean);

  let previousTweetId: string | null = null;

  for (const tweetText of tweets) {
    const payload: Record<string, unknown> = { text: tweetText };
    if (previousTweetId) {
      payload.reply = { in_reply_to_tweet_id: previousTweetId };
    }

    const response = await fetch("https://api.twitter.com/2/tweets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Twitter thread API error: ${error}`);
    }

    const data = await response.json();
    previousTweetId = data.data.id;
  }

  return previousTweetId || "";
}

async function publishNewsletter(
  piece: Record<string, unknown>
): Promise<string | null> {
  const metadata = piece.metadata as Record<string, unknown>;
  const provider = metadata?.newsletter_provider as string;

  switch (provider) {
    case "beehiiv": {
      const apiKey = metadata.beehiiv_api_key as string;
      const publicationId = metadata.beehiiv_publication_id as string;

      // Split body: first line is subject, rest is content
      const body = piece.body as string;
      const [subject, ...contentLines] = body.split("\n");

      const response = await fetch(
        `https://api.beehiiv.com/v2/publications/${publicationId}/posts`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: subject.trim(),
            subtitle: "",
            content: contentLines.join("\n"),
            status: "confirmed",
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`Beehiiv API error: ${await response.text()}`);
      }

      const data = await response.json();
      return data.data.id;
    }
    default:
      // For unsupported providers, just mark as published
      // Content is ready in the dashboard for manual send
      return null;
  }
}
