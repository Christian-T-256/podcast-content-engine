import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { VoiceProfile } from "@/types/database";

// Get voice profile for a show
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ showId: string }> }
) {
  const { showId } = await params;
  const supabase = createServiceClient();

  const { data: show } = await supabase
    .from("shows")
    .select("voice_profile")
    .eq("id", showId)
    .single();

  if (!show) {
    return NextResponse.json({ error: "Show not found" }, { status: 404 });
  }

  return NextResponse.json(show.voice_profile);
}

// Update voice profile for a show
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ showId: string }> }
) {
  const { showId } = await params;
  const supabase = createServiceClient();
  const voiceProfile: VoiceProfile = await request.json();

  // Validate structure
  if (!voiceProfile.tone_descriptors || !Array.isArray(voiceProfile.tone_descriptors)) {
    return NextResponse.json(
      { error: "tone_descriptors must be an array" },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("shows")
    .update({ voice_profile: voiceProfile as unknown as Record<string, unknown> })
    .eq("id", showId)
    .select("voice_profile")
    .single();

  if (error) {
    return NextResponse.json(
      { error: `Failed to update voice profile: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json(data.voice_profile);
}
