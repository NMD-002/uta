"use client";

import type { Word } from "@/lib/types";

// Bottom sheet on phones, a floating card at the bottom right on large screens
export default function WordCard({
  word,
  romaji,
  onClose,
}: {
  word: Word;
  romaji: string;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-label={`Meaning of ${word.surface}`}
      className="fixed inset-x-0 bottom-0 z-30 max-h-[60dvh] overflow-y-auto rounded-t-2xl border-t border-line bg-card p-5 text-ink shadow-2xl xl:inset-x-auto xl:right-8 xl:bottom-24 xl:w-96 xl:rounded-2xl xl:border"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-3xl font-bold">{word.surface}</p>
          <p className="text-muted">
            {word.reading}
            {romaji && <> · {romaji}</>}
          </p>
          {word.base !== word.surface && (
            <p className="text-sm text-muted">Dictionary form {word.base}</p>
          )}
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="rounded-full border border-line px-3 py-1 text-sm"
        >
          Close
        </button>
      </div>

      <p className="mt-3 inline-block rounded-full bg-paper px-3 py-1 text-xs font-medium text-muted">
        {word.pos}
      </p>

      {word.entries.length ? (
        <ol className="mt-3 space-y-3">
          {word.entries.map((e, i) => (
            <li key={i}>
              {word.entries.length > 1 && (
                <p className="text-sm font-medium text-muted">{e.reading}</p>
              )}
              <ol className="list-decimal space-y-1 pl-5">
                {e.meanings.map((m, j) => (
                  <li key={j}>{m}</li>
                ))}
              </ol>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-muted">No dictionary entry for this word.</p>
      )}
    </div>
  );
}
