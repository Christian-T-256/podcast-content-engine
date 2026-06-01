import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { uploadAudio } from "@/lib/r2/storage";

export async function POST(request: NextRequest) {
  const supabase = createServiceClient();

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const showId = formData.get("showId") as string | null;
  const title = formData.get("title") as string | null;

  if (!file || !showId || !title) {
    return NextResponse.json(
      { error: "Missing required fields: file, showId, title" },
      { status: 400 }
    );
  }

  // Validate file type
  const allowedTypes = [
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/mp4",
    "audio/aac",
    "video/mp4",
    "audio/ogg",
  ];
  if (!allowedTypes.includes(file.type)) {
    return NextResponse.json(
      { error: `Invalid file type: ${file.type}. Allowed: ${allowedTypes.join(", ")}` },
      { status: 400 }
    );
  }

  // Verify show exists
  const { data: show } = await supabase
    .from("shows")
    .select("id, name")
    .eq("id", showId)
    .single();

  if (!show) {
    return NextResponse.json({ error: "Show not found" }, { status: 404 });
  }

  // Upload to R2
  const buffer = Buffer.from(await file.arrayBuffer());
  const audioUrl = await uploadAudio(buffer, file.name, file.type);

  // Create episode record
  const { data: episode, error } = await supabase
    .from("episodes")
    .insert({
      show_id: showId,
      title,
      audio_url: audioUrl,
      status: "ingested",
    })
    .select("id")
    .single();

  if (error) {
    return NextResponse.json(
      { error: `Failed to create episode: ${error.message}` },
      { status: 500 }
    );
  }

  // Trigger the processing pipeline via Trigger.dev
  // Import dynamically to avoid issues in edge runtime
  const { processEpisode } = await import("@/trigger/process-episode");
  await processEpisode.trigger({ episodeId: episode.id });

  return NextResponse.json({
    episodeId: episode.id,
    message: "Episode uploaded. Processing pipeline started.",
  });
}
