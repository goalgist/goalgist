export type Chunk = { text: string; timestampSec: number | null };

const TARGET_CHARS = 2000; // roughly 500 tokens
const OVERLAP_CHARS = 200;

/** Splits page text into ~2,000-character chunks on paragraph or sentence boundaries, with a small overlap. */
export function chunkText(text: string): Chunk[] {
  const pieces = text
    .split(/\n{2,}/)
    .flatMap((p) => (p.length > TARGET_CHARS ? p.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [p] : [p]))
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: Chunk[] = [];
  let current = "";
  for (const piece of pieces) {
    if (current && current.length + piece.length + 1 > TARGET_CHARS) {
      chunks.push({ text: current, timestampSec: null });
      current = current.slice(-OVERLAP_CHARS).replace(/^\S*\s/, "");
    }
    // A single piece longer than the target (no sentence breaks) is cut hard.
    for (let i = 0; i < piece.length; i += TARGET_CHARS) {
      const part = piece.slice(i, i + TARGET_CHARS);
      current = current ? `${current}\n${part}` : part;
      if (current.length >= TARGET_CHARS) {
        chunks.push({ text: current, timestampSec: null });
        current = "";
      }
    }
  }
  if (current.trim()) chunks.push({ text: current, timestampSec: null });
  return chunks;
}

const LINE = /^\[(\d{1,2}(?::\d{2}){1,2})\]\s*(.*)$/;

function toSec(t: string): number {
  return t.split(":").reduce((acc, n) => acc * 60 + Number(n), 0);
}

/**
 * Splits a saved transcript ("[m:ss] text" per line) into ~2,000-character chunks.
 * Each chunk keeps the start time of its first line, so answers can cite the video timestamp.
 */
export function chunkTranscript(text: string): Chunk[] {
  const chunks: Chunk[] = [];
  let current = "";
  let start: number | null = null;
  for (const raw of text.split("\n")) {
    const match = LINE.exec(raw.trim());
    const line = match ? match[2]! : raw.trim();
    if (!line) continue;
    if (current && current.length + line.length + 1 > TARGET_CHARS) {
      chunks.push({ text: current, timestampSec: start });
      current = "";
      start = null;
    }
    if (start === null) start = match ? toSec(match[1]!) : 0;
    current = current ? `${current} ${line}` : line;
  }
  if (current) chunks.push({ text: current, timestampSec: start });
  return chunks;
}
