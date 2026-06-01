import { NextRequest, NextResponse } from "next/server";
import Parser from "rss-parser";

const parser = new Parser();

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url");

  if (!url) {
    return NextResponse.json({ error: "url parameter required" }, { status: 400 });
  }

  try {
    const feed = await parser.parseURL(url);
    return NextResponse.json({
      valid: true,
      title: feed.title,
      description: feed.description,
      episodeCount: feed.items.length,
      latestEpisode: feed.items[0]?.title || null,
    });
  } catch {
    return NextResponse.json({ valid: false }, { status: 400 });
  }
}
