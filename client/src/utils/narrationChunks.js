/*
 * Text chunking for reader narration.
 *
 * Deepgram's batch TTS endpoint rejects requests above 2000 characters, so a
 * chapter is split at sentence boundaries into chunks that stay under that
 * limit. The first chunk of a passage is deliberately short: the model has less
 * to synthesize before the reader hears the first words.
 *
 * Kept free of React and Supabase imports so it can be unit tested.
 */

export const MAX_CHUNK_CHARS = 1500;
export const FIRST_CHUNK_CHARS = 220;

function splitSentences(text) {
  const matches = text.match(/[^.!?…]+[.!?…]+[")'\]”’]*\s*/g);

  if (!matches) {
    return [text];
  }

  const matched = matches.join("");
  const remainder = text.slice(matched.length);

  return remainder.trim() ? [...matches, remainder] : matches;
}

function hardSplit(sentence, maxChars) {
  const pieces = [];
  let current = "";

  for (const word of sentence.split(" ")) {
    if (current && current.length + word.length + 1 > maxChars) {
      pieces.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }

  if (current) {
    pieces.push(current);
  }

  return pieces;
}

export function splitIntoChunks(text, firstChunkChars = FIRST_CHUNK_CHARS) {
  const normalized = String(text || "")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return [];
  }

  const chunks = [];
  let current = "";
  let limit = firstChunkChars;

  const push = () => {
    if (current.trim()) {
      chunks.push(current.trim());
    }

    current = "";
    limit = MAX_CHUNK_CHARS;
  };

  for (const sentence of splitSentences(normalized)) {
    const trimmed = sentence.trim();

    if (!trimmed) {
      continue;
    }

    if (trimmed.length > MAX_CHUNK_CHARS) {
      push();

      for (const piece of hardSplit(trimmed, MAX_CHUNK_CHARS)) {
        if (current && current.length + piece.length + 1 > limit) {
          push();
        }

        current = current ? `${current} ${piece}` : piece;
      }

      continue;
    }

    if (current && current.length + trimmed.length + 1 > limit) {
      push();
    }

    current = current ? `${current} ${trimmed}` : trimmed;

    if (current.length >= limit) {
      push();
    }
  }

  push();

  return chunks;
}
