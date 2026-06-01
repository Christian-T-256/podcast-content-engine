import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { notifyAll } from "@/lib/notifications/notify";

export async function POST(request: NextRequest) {
  const supabase = createServiceClient();
  const { episodeId, schedulingStrategy = "spread" } = await request.json();

  if (!episodeId) {
    return NextResponse.json(
      { error: "episodeId is required" },
      { status: 400 }
    );
  }

  // Get all draft content for this episode
  const { data: drafts } = await supabase
    .from("content_pieces")
    .select("id, type")
    .eq("episode_id", episodeId)
    .eq("status", "draft");

  if (!drafts || drafts.length === 0) {
    return NextResponse.json({ message: "No drafts to approve" });
  }

  // Calculate scheduled times based on strategy
  const now = new Date();
  const schedules = calculateSchedule(drafts, now, schedulingStrategy);

  // Update all pieces
  for (const { id, scheduledAt } of schedules) {
    await supabase
      .from("content_pieces")
      .update({
        status: scheduledAt ? "scheduled" : "approved",
        scheduled_at: scheduledAt?.toISOString() || null,
      })
      .eq("id", id);
  }

  // Load episode + show for notification
  const { data: episode } = await supabase
    .from("episodes")
    .select("title, show_id, shows(id, name)")
    .eq("id", episodeId)
    .single();

  if (episode) {
    const showData = episode.shows as unknown as { id: string; name: string } | { id: string; name: string }[];
    const show = Array.isArray(showData) ? showData[0] : showData;
    await notifyAll({
      showId: show.id,
      showName: show.name,
      episodeTitle: episode.title,
      event: "approved",
      pieceCount: drafts.length,
    });
  }

  return NextResponse.json({
    approved: drafts.length,
    scheduled: schedules.filter((s) => s.scheduledAt).length,
  });
}

function calculateSchedule(
  pieces: { id: string; type: string }[],
  startDate: Date,
  strategy: string
): { id: string; scheduledAt: Date | null }[] {
  if (strategy === "immediate") {
    return pieces.map((p) => ({ id: p.id, scheduledAt: null }));
  }

  // "spread" strategy: distribute posts across the next 7 days
  // LinkedIn posts: 1 per day at 8am
  // Tweets: 2-3 per day at 9am, 12pm, 5pm
  // Newsletter: next day at 10am
  // Everything else: approved but not scheduled

  const result: { id: string; scheduledAt: Date | null }[] = [];

  const linkedinPosts = pieces.filter(
    (p) => p.type === "linkedin_post" || p.type === "linkedin_carousel"
  );
  const tweets = pieces.filter(
    (p) => p.type === "tweet" || p.type === "thread"
  );
  const newsletters = pieces.filter((p) => p.type === "newsletter");
  const others = pieces.filter(
    (p) =>
      !linkedinPosts.includes(p) &&
      !tweets.includes(p) &&
      !newsletters.includes(p)
  );

  // Schedule LinkedIn: 1 per day at 8am starting tomorrow
  linkedinPosts.forEach((p, i) => {
    const date = new Date(startDate);
    date.setDate(date.getDate() + 1 + i);
    date.setHours(8, 0, 0, 0);
    result.push({ id: p.id, scheduledAt: date });
  });

  // Schedule tweets: 3 per day at 9am, 12pm, 5pm
  const tweetTimes = [9, 12, 17];
  tweets.forEach((p, i) => {
    const dayOffset = Math.floor(i / 3) + 1;
    const timeIndex = i % 3;
    const date = new Date(startDate);
    date.setDate(date.getDate() + dayOffset);
    date.setHours(tweetTimes[timeIndex], 0, 0, 0);
    result.push({ id: p.id, scheduledAt: date });
  });

  // Schedule newsletter: next day at 10am
  newsletters.forEach((p) => {
    const date = new Date(startDate);
    date.setDate(date.getDate() + 1);
    date.setHours(10, 0, 0, 0);
    result.push({ id: p.id, scheduledAt: date });
  });

  // Others: approve but don't schedule
  others.forEach((p) => {
    result.push({ id: p.id, scheduledAt: null });
  });

  return result;
}
