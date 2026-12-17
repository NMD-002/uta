import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Piece } from "./types";

// Uses ANTHROPIC_API_KEY only, so a missing key gives a clear error instead of trying other sign-in methods
const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
if (!apiKey) console.error("ANTHROPIC_API_KEY is not set, so songs can't be translated. Add it to .env.local or the host's environment variables.");
const client = new Anthropic({ apiKey: apiKey || "missing-ANTHROPIC_API_KEY" });

// For each line: the English, split into pieces that point at the Japanese word they translate
const Translation = z.object({
  lines: z.array(
    z.object({
      en: z.string(),
      pieces: z.array(z.object({ text: z.string(), word: z.number().int().nullable() })),
    }),
  ),
});

export type LineInput = { jp: string; words: string[] };

export async function translateLines(title: string, artist: string, lines: LineInput[]) {
  // Streamed because the SDK rejects non-streaming requests with max_tokens this high
  const stream = client.messages.stream({
    model: "claude-opus-5-5",
    max_tokens: 32000,
    output_config: { effort: "medium", format: zodOutputFormat(Translation) },
    system:
      "You translate Japanese song lyrics into natural English for language learners, " +
      "and show which English words come from which Japanese word.",
    messages: [
      {
        role: "user",
        content:
          `Song: ${title} by ${artist}\n\n` +
          `Each line below is split into numbered Japanese words. For each line, return:\n` +
          `- en: a natural English translation\n` +
          `- pieces: en cut into consecutive pieces, in English order. Joined together, the pieces must spell en exactly, spaces included. ` +
          `Set word to the number of the Japanese word a piece translates. ` +
          `Use null for English with no single source word (articles, filler) and for particles you can't map cleanly.\n` +
          `Return exactly ${lines.length} lines, in order.\n\n` +
          lines
            .map((l, i) => `Line ${i + 1}: ${l.jp}\n` + l.words.map((w, j) => `  [${j}] ${w}`).join("\n"))
            .join("\n\n"),
      },
    ],
  });
  const response = await stream.finalMessage();

  const out = response.parsed_output?.lines ?? [];
  return lines.map((_, i) => {
    const r = out[i];
    if (!r) return { en: "", pieces: [] as Piece[] };
    // If the pieces don't spell the translation exactly, show it uncoloured instead
    const ok = r.pieces.map((p) => p.text).join("") === r.en;
    return { en: r.en, pieces: ok ? r.pieces : [{ text: r.en, word: null }] };
  });
}
