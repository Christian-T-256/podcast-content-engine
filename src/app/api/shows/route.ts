import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

// List all shows for the authenticated user
export async function GET() {
  const supabase = createServiceClient();

  const { data: shows, error } = await supabase
    .from("shows")
    .select(
      `
      id, name, slug, brand_colors, logo_url, rss_feed_url, created_at,
      episodes(count)
    `
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(shows);
}

// Create a new show
export async function POST(request: NextRequest) {
  const supabase = createServiceClient();
  const body = await request.json();

  const { name, rssFeedUrl, ownerId } = body;

  if (!name || !ownerId) {
    return NextResponse.json(
      { error: "name and ownerId are required" },
      { status: 400 }
    );
  }

  // Generate slug from name
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const { data: show, error } = await supabase
    .from("shows")
    .insert({
      name,
      slug,
      rss_feed_url: rssFeedUrl || null,
      owner_id: ownerId,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: `Failed to create show: ${error.message}` },
      { status: 500 }
    );
  }

  // Also add owner to show_users
  await supabase.from("show_users").insert({
    user_id: ownerId,
    show_id: show.id,
    role: "owner",
  });

  return NextResponse.json(show, { status: 201 });
}
