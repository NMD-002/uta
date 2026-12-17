// Finds a YouTube video for a song with the YouTube Data API.
// Optional: needs YOUTUBE_API_KEY in .env.local. Each search uses 100 of the free 10,000 daily quota units.
export async function findVideo(title: string, artist: string): Promise<string | undefined> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return undefined;
  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    maxResults: "1",
    videoEmbeddable: "true",
    q: `${title} ${artist}`,
    key,
  });
  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`).catch(() => null);
  if (!res?.ok) {
    // Shows in the terminal running npm run dev, e.g. a bad key or the daily quota running out
    console.warn(`YouTube search failed (${res?.status ?? "network error"}):`, await res?.text().catch(() => ""));
    return undefined;
  }
  const data = (await res.json()) as { items?: { id: { videoId?: string } }[] };
  return data.items?.[0]?.id.videoId;
}
