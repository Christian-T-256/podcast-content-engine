import Parser from "rss-parser";

const parser = new Parser({
  customFields: {
    item: [
      ["enclosure", "enclosure"],
      ["itunes:duration", "duration"],
      ["itunes:episode", "episodeNumber"],
    ],
  },
});

export interface RSSEpisode {
  guid: string;
  title: string;
  description: string;
  audioUrl: string;
  publishedAt: Date;
  duration: string | null;
}

export async function fetchNewEpisodes(
  feedUrl: string,
  knownGuids: Set<string>
): Promise<RSSEpisode[]> {
  const feed = await parser.parseURL(feedUrl);

  const newEpisodes: RSSEpisode[] = [];

  for (const item of feed.items) {
    const guid = item.guid || item.link || item.title || "";
    if (knownGuids.has(guid)) continue;

    // Find the audio enclosure
    const enclosure = item.enclosure as
      | { url?: string; type?: string }
      | undefined;
    const audioUrl = enclosure?.url;
    if (!audioUrl) continue;

    newEpisodes.push({
      guid,
      title: item.title || "Untitled Episode",
      description: item.contentSnippet || item.content || "",
      audioUrl,
      publishedAt: item.pubDate ? new Date(item.pubDate) : new Date(),
      duration: (item as unknown as Record<string, string>).duration || null,
    });
  }

  return newEpisodes;
}
