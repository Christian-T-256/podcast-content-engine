import { schedules, task } from "@trigger.dev/sdk/v3";
import { createServiceClient } from "@/lib/supabase/server";
import { fetchNewEpisodes } from "@/lib/rss/parser";
import { slack } from "@/lib/notifications/slack";
import { processEpisode } from "./process-episode";

// ============================================
// RSS POLLING: Check all shows for new episodes every 30 min
// ============================================

export const pollAllRSSFeeds = schedules.task({
  id: "poll-all-rss-feeds",
  // Runs every 30 minutes
  cron: "*/30 * * * *",
  run: async () => {
    const supabase = createServiceClient();

    // Get all shows with RSS feeds
    const { data: shows } = await supabase
      .from("shows")
      .select("id, name, rss_feed_url")
      .not("rss_feed_url", "is", null);

    if (!shows || shows.length === 0) return { checked: 0, newEpisodes: 0 };

    let totalNew = 0;

    for (const show of shows) {
      if (!show.rss_feed_url) continue;

      try {
        // Get existing episode GUIDs for this show
        const { data: existing } = await supabase
          .from("episodes")
          .select("rss_guid")
          .eq("show_id", show.id)
          .not("rss_guid", "is", null);

        const knownGuids = new Set(
          existing?.map((e) => e.rss_guid).filter(Boolean) as string[]
        );

        const newEpisodes = await fetchNewEpisodes(
          show.rss_feed_url,
          knownGuids
        );

        for (const ep of newEpisodes) {
          // Insert the episode
          const { data: inserted } = await supabase
            .from("episodes")
            .insert({
              show_id: show.id,
              title: ep.title,
              description: ep.description,
              audio_url: ep.audioUrl,
              rss_guid: ep.guid,
              published_at_rss: ep.publishedAt.toISOString(),
              status: "ingested",
            })
            .select("id")
            .single();

          if (inserted) {
            await slack.episodeDetected(show.name, ep.title);

            // Trigger the full processing pipeline
            await processEpisode.trigger({ episodeId: inserted.id });

            totalNew++;
          }
        }
      } catch (error) {
        await slack.pipelineError(
          show.name,
          "rss-poll",
          error instanceof Error ? error.message : String(error)
        );
      }
    }

    return { checked: shows.length, newEpisodes: totalNew };
  },
});

// ============================================
// REVIEW REMINDER: Check for unreviewed content (daily)
// ============================================

export const reviewReminder = schedules.task({
  id: "review-reminder",
  cron: "0 10 * * *", // Daily at 10 AM
  run: async () => {
    const supabase = createServiceClient();

    // Find episodes that have been in "generated" status for > 48 hours
    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

    const { data: staleEpisodes } = await supabase
      .from("episodes")
      .select("id, title, show_id, shows(name), updated_at")
      .eq("status", "generated")
      .lt("updated_at", cutoff);

    if (!staleEpisodes || staleEpisodes.length === 0) return { reminded: 0 };

    for (const ep of staleEpisodes) {
      const showData = ep.shows as unknown as { name: string } | { name: string }[];
      const show = Array.isArray(showData) ? showData[0] : showData;
      const dashboardUrl = `${process.env.NEXT_PUBLIC_APP_URL}/episodes/${ep.id}`;
      await slack.reviewReminder(show.name, ep.title, dashboardUrl);
    }

    return { reminded: staleEpisodes.length };
  },
});
