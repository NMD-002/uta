export function splitSections(raw: string) {
  const blocks = raw
    .trim()
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split(/\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    );

  const counts = new Map<string, number>();
  for (const block of blocks) {
    counts.set(block.join("\n"), (counts.get(block.join("\n")) ?? 0) + 1);
  }
  let verse = 0;
  return blocks.map((block) => ({
    label:
      (counts.get(block.join("\n")) ?? 0) > 1 ? `Chorus` : `Verse ${++verse}`,
    lines: block,
  }));
}
