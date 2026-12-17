import { connection } from "next/server";
import { Suspense } from "react";
import { getSong } from "@/lib/pipeline";
import LyricsView from "./LyricsView";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ v?: string }>; // ?v= YouTube video id, when the user searched with a link
};

// The page shell shows at once; the lyrics stream in when the pipeline finishes
export default function SongPage({ params, searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <p className="mx-auto max-w-md p-4 text-muted xl:max-w-6xl">
          Preparing lyrics...
        </p>
      }
    >
      <SongContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SongContent({ params, searchParams }: Props) {
  // Wait for a real visitor: the song is looked up, translated and saved only at request time,
  // never while Next.js prerenders or prefetches the page
  await connection();
  const { id } = await params;
  const { v } = await searchParams;
  const song = await getSong(id);
  // A pasted link wins over a video found by search
  const videoId = v && /^[\w-]{11}$/.test(v) ? v : song.videoId;
  return <LyricsView song={song} videoId={videoId} />;
}
