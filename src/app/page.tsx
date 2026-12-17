"use client";

import Link from "next/link";
import { useState } from "react";
import type { Match } from "@/lib/types";

export default function SearchPage() {
  const [input, setInput] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [videoId, setVideoId] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) return setError(data.error ?? "Something went wrong");
    setMatches(data.matches);
    setVideoId(data.videoId);
  }

  return (
    <main className="mx-auto min-h-dvh w-full max-w-md bg-paper p-4 text-ink md:max-w-2xl xl:max-w-5xl xl:px-8 xl:py-12">
      <h1 className="text-2xl font-bold xl:text-4xl">Kashi</h1>
      <p className="text-sm text-muted xl:text-base">
        Learn Japanese one song at a time
      </p>

      <form onSubmit={search} className="mt-4 flex gap-2 xl:mt-8 xl:max-w-2xl">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Song name or YouTube link"
          className="flex-1 rounded-xl border border-line bg-card px-4 py-3 text-base text-ink placeholder:text-muted xl:text-lg"
        />
        <button
          disabled={loading}
          className="rounded-xl bg-accent px-4 font-medium text-on-accent disabled:opacity-60 xl:px-6 xl:text-lg"
        >
          {loading ? "..." : "Search"}
        </button>
      </form>

      {error && <p className="mt-3 text-sm text-accent">{error}</p>}

      {/* One column on phones, two on tablets, three on large screens */}
      <ul className="mt-4 grid gap-2 md:grid-cols-2 xl:mt-8 xl:grid-cols-3 xl:gap-4">
        {matches.map((m) => (
          <li key={m.id}>
            <Link
              href={videoId ? `/song/${m.id}?v=${videoId}` : `/song/${m.id}`}
              className="flex items-center gap-3 rounded-xl border border-line bg-card p-3 hover:border-accent"
            >
              {m.artwork && (
                <img
                  src={m.artwork}
                  alt=""
                  className="h-12 w-12 rounded-lg xl:h-16 xl:w-16"
                />
              )}
              <span>
                <span className="block font-medium text-ink">{m.title}</span>
                <span className="text-sm text-muted">{m.artist}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
