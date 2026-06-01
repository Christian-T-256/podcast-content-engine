import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ episodeId: string }> }
) {
  const { episodeId } = await params;
  const supabase = createServiceClient();

  const { data: episode, error } = await supabase
    .from("episodes")
    .select("*, shows(id, name, slug, brand_colors, logo_url)")
    .eq("id", episodeId)
    .single();

  if (error || !episode) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }

  // Get all content pieces for this episode
  const { data: contentPieces } = await supabase
    .from("content_pieces")
    .select("*")
    .eq("episode_id", episodeId)
    .order("type")
    .order("version", { ascending: false });

  // Get scored clip candidates, best first
  const { data: clipCandidates } = await supabase
    .from("clip_candidates")
    .select("*")
    .eq("episode_id", episodeId)
    .order("overall", { ascending: false });

  return NextResponse.json({ episode, contentPieces, clipCandidates });
}
