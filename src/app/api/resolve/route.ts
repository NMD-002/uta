import { NextResponse } from "next/server";
import {
  isYoutubeLink,
  searchTermFromYoutube,
  searchCatalog,
  youtubeId,
} from "@/lib/identify";

export async function POST(req: Request) {
  const { input } = (await req.json()) as { input?: string };
  if (!input?.trim()) {
    return NextResponse.json(
      { error: "Enter a song name or YouTube link" },
      { status: 400 },
    );
  }
  try {
    const term = isYoutubeLink(input)
      ? await searchTermFromYoutube(input)
      : input;
    const matches = await searchCatalog(term);
    // When the user pasted a YouTube link, pass the video along so the song page can play it
    return NextResponse.json({ matches, videoId: youtubeId(input) });
  } catch (error) {
    console.error("resolve failed:", error);
    return NextResponse.json(
      { error: (error as Error).message || "An error occurred" },
      { status: 502 },
    );
  }
}
