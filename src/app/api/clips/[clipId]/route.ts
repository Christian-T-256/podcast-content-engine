import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

// Update a clip candidate (approve / reject, and later edit the window or brief)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ clipId: string }> }
) {
  const { clipId } = await params;
  const supabase = createServiceClient();
  const body = await request.json();

  const allowedFields = [
    "status",
    "title",
    "start_time",
    "end_time",
    "caption_emphasis",
    "broll_prompts",
  ];

  const updates: Record<string, unknown> = {};
  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      updates[field] = body[field];
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields to update" },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("clip_candidates")
    .update(updates)
    .eq("id", clipId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: `Update failed: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json(data);
}
