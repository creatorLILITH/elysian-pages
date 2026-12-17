import {
  FIRST_CHUNK_CHARS,
  MAX_CHUNK_CHARS,
  splitIntoChunks,
} from "./narrationChunks";

/*
 * The narration endpoint rejects requests above 2000 characters, so the
 * chunker is what keeps the reader from sending an invalid request. These
 * tests pin that contract and the fast-start behaviour.
 */

const sentence = "The quick brown fox jumps over the lazy dog. ";

describe("splitIntoChunks", () => {
  test("returns nothing for blank input", () => {
    expect(splitIntoChunks("")).toEqual([]);
    expect(splitIntoChunks("   \n\t ")).toEqual([]);
    expect(splitIntoChunks(null)).toEqual([]);
  });

  test("keeps every chunk inside the API limit", () => {
    const text = sentence.repeat(400);

    const chunks = splitIntoChunks(text);

    expect(chunks.length).toBeGreaterThan(1);

    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(MAX_CHUNK_CHARS);
      expect(chunk.length).toBeGreaterThan(0);
    }
  });

  test("keeps the opening chunk short so speech starts quickly", () => {
    const text = sentence.repeat(100);

    const [first] = splitIntoChunks(text);

    expect(first.length).toBeLessThanOrEqual(FIRST_CHUNK_CHARS);
  });

  test("hard splits a single sentence that exceeds the limit", () => {
    const words = Array.from({ length: 600 }, (_, index) => `word${index}`);
    const chunks = splitIntoChunks(words.join(" "));

    expect(chunks.length).toBeGreaterThan(1);

    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(MAX_CHUNK_CHARS);
    }

    expect(chunks.join(" ").split(/\s+/)).toHaveLength(words.length);
  });

  test("does not drop or duplicate words", () => {
    const words = Array.from({ length: 900 }, (_, index) => `w${index}`);
    const text = words.join(" ");

    const chunks = splitIntoChunks(text);
    const rejoined = chunks
      .join(" ")
      .split(/\s+/)
      .filter(Boolean);

    expect(rejoined).toHaveLength(words.length);
    expect(rejoined[0]).toBe("w0");
    expect(rejoined[rejoined.length - 1]).toBe("w899");
  });

  test("keeps a short passage in one chunk", () => {
    const text = "A short passage. Two sentences only.";

    expect(splitIntoChunks(text)).toEqual([text]);
  });
});
