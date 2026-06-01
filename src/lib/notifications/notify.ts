import { createServiceClient } from "@/lib/supabase/server";
import { slack } from "./slack";
import { sms } from "./sms";
import { NotificationPreferences } from "@/types/database";

// Unified notification dispatcher — handles both operator (Slack) and client (SMS/email) notifications

interface NotifyOptions {
  showId: string;
  showName: string;
  episodeTitle: string;
  event: "generated" | "approved" | "published" | "failed";
  platform?: string;
  pieceCount?: number;
  error?: string;
  dashboardUrl?: string;
}

export async function notifyAll(options: NotifyOptions) {
  const {
    showId,
    showName,
    episodeTitle,
    event,
    platform,
    pieceCount = 0,
    error,
    dashboardUrl = process.env.NEXT_PUBLIC_APP_URL,
  } = options;

  // Always notify operator via Slack
  switch (event) {
    case "generated":
      await slack.contentGenerated(showName, episodeTitle, pieceCount, dashboardUrl!);
      break;
    case "approved":
      await slack.contentApproved(showName, episodeTitle, pieceCount);
      break;
    case "published":
      await slack.contentPublished(showName, platform || "unknown", episodeTitle);
      break;
    case "failed":
      await slack.publishingFailed(
        showName,
        platform || "unknown",
        error || "Unknown error",
        dashboardUrl!
      );
      break;
  }

  // Notify show members based on their preferences
  const supabase = createServiceClient();

  // Get all users associated with this show
  const { data: showUsers } = await supabase
    .from("show_users")
    .select("user_id")
    .eq("show_id", showId);

  const { data: show } = await supabase
    .from("shows")
    .select("owner_id")
    .eq("id", showId)
    .single();

  const userIds = new Set<string>();
  if (show?.owner_id) userIds.add(show.owner_id);
  showUsers?.forEach((su) => userIds.add(su.user_id));

  if (userIds.size === 0) return;

  const { data: users } = await supabase
    .from("users")
    .select("id, notification_preferences")
    .in("id", Array.from(userIds));

  if (!users) return;

  for (const user of users) {
    const prefs = user.notification_preferences as NotificationPreferences;
    if (!prefs.notify_on.includes(event)) continue;

    if (prefs.sms_notifications && prefs.phone) {
      try {
        switch (event) {
          case "generated":
            await sms.contentReady(
              prefs.phone,
              showName,
              episodeTitle,
              pieceCount,
              `${dashboardUrl}/episodes`
            );
            break;
          case "published":
            await sms.contentPublished(prefs.phone, showName, platform || "unknown", pieceCount);
            break;
          case "failed":
            await sms.publishingFailed(prefs.phone, showName, platform || "unknown");
            break;
        }
      } catch (e) {
        console.error(`SMS notification failed for user ${user.id}:`, e);
      }
    }
  }
}
