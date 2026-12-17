import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../supabase";

/*
 * Reader narration (text to speech).
 *
 * The browser never sees the Deepgram key: every chunk of text goes to
 * POST /tts on our own backend, which streams the synthesized MP3 back.
 * Text is split into sentence chunks so the first words start playing after
 * roughly a second, and each following chunk is fetched while the previous
 * one is still being spoken.
 *
 * Preferred playback uses Media Source Extensions, so audio starts on the
 * first bytes that arrive. Browsers without MP3 support in MSE fall back to
 * waiting for one chunk at a time, still with a lookahead fetch running.
 */

export const API_BASE_URL =
  process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === "production"
    ? "https://elysian-pages.onrender.com"
    : "http://localhost:5000");

/* Deepgram rejects batch requests above 2000 characters. */
const MAX_CHUNK_CHARS = 1500;

/* The opening chunk is deliberately short so speech starts quickly. */
const FIRST_CHUNK_CHARS = 220;

const MSE_MIME = "audio/mpeg";

/* Keep the media buffer from growing without limit across a long book. */
const PRUNE_AFTER_SECONDS = 90;
const PRUNE_KEEP_SECONDS = 45;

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

/* Split a passage into chunks that stay under the API limit. */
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

function supportsMediaSource() {
  return (
    typeof window !== "undefined" &&
    typeof window.MediaSource !== "undefined" &&
    typeof window.MediaSource.isTypeSupported === "function" &&
    window.MediaSource.isTypeSupported(MSE_MIME)
  );
}

function appendBuffer(sourceBuffer, bytes) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      sourceBuffer.removeEventListener("updateend", handleEnd);
      sourceBuffer.removeEventListener("error", handleError);
    };

    const handleEnd = () => {
      cleanup();
      resolve();
    };

    const handleError = () => {
      cleanup();
      reject(new Error("The narration audio could not be buffered."));
    };

    sourceBuffer.addEventListener("updateend", handleEnd);
    sourceBuffer.addEventListener("error", handleError);

    try {
      sourceBuffer.appendBuffer(bytes);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

function removeBuffer(sourceBuffer, start, end) {
  return new Promise((resolve) => {
    const handle = () => {
      sourceBuffer.removeEventListener("updateend", handle);
      resolve();
    };

    sourceBuffer.addEventListener("updateend", handle);

    try {
      sourceBuffer.remove(start, end);
    } catch {
      sourceBuffer.removeEventListener("updateend", handle);
      resolve();
    }
  });
}

function waitForSourceOpen(mediaSource) {
  if (mediaSource.readyState === "open") {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    mediaSource.addEventListener("sourceopen", resolve, { once: true });
  });
}

/*
 * The player lives in the document so it keeps playing while the tab is
 * backgrounded, and so it can be inspected from DevTools.
 */
function createAudioElement() {
  const audio = new Audio();
  audio.preload = "auto";
  audio.style.display = "none";
  audio.setAttribute("data-narration-player", "true");
  document.body.appendChild(audio);

  return audio;
}

/*
 * Resolve once the buffered audio finishes playing. Polling keeps user pauses
 * (which must not advance the queue) and stop() calls easy to tell apart.
 */
function waitForPlaybackEnd(runId, runIdRef, audioRef) {
  return new Promise((resolve) => {
    const tick = () => {
      const audio = audioRef.current;

      if (runId !== runIdRef.current) {
        resolve("cancelled");
        return;
      }

      if (!audio) {
        resolve("cancelled");
        return;
      }

      if (audio.ended) {
        resolve("ended");
        return;
      }

      if (
        Number.isFinite(audio.duration) &&
        audio.duration > 0 &&
        audio.currentTime >= audio.duration - 0.05
      ) {
        resolve("ended");
        return;
      }

      setTimeout(tick, 200);
    };

    tick();
  });
}

export default function useNarration({ getText, getNextText }) {
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState(null);

  const audioRef = useRef(null);
  const mediaSourceRef = useRef(null);
  const sourceBufferRef = useRef(null);
  const runIdRef = useRef(0);
  const abortRef = useRef(null);

  const stop = useCallback(() => {
    runIdRef.current += 1;

    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    const audio = audioRef.current;

    if (audio) {
      audio.pause();
      audio.removeAttribute("src");

      try {
        audio.load();
      } catch {
        /* Nothing left to release. */
      }

      audio.remove();
    }

    mediaSourceRef.current = null;
    sourceBufferRef.current = null;
    setError(null);
    setStatus("idle");
  }, []);

  useEffect(() => () => stop(), [stop]);

  const loadAccessToken = useCallback(async () => {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      throw new Error("Please sign in to listen to this book.");
    }

    return session.access_token;
  }, []);

  const requestChunk = useCallback(async (text, token, signal) => {
    const response = await fetch(`${API_BASE_URL}/tts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text }),
      signal,
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));

      throw new Error(payload.error || "Narration is unavailable right now.");
    }

    return response;
  }, []);

  /* Streaming playback: append bytes as they arrive, never wait for a clip. */
  const playStreaming = useCallback(
    async (token, signal, runId) => {
      const audio = createAudioElement();
      audioRef.current = audio;

      const mediaSource = new MediaSource();
      mediaSourceRef.current = mediaSource;
      audio.src = URL.createObjectURL(mediaSource);

      let sourceBuffer = null;
      let started = false;

      const ensureSourceBuffer = async () => {
        if (sourceBuffer) {
          return sourceBuffer;
        }

        await waitForSourceOpen(mediaSource);

        sourceBuffer = mediaSource.addSourceBuffer(MSE_MIME);
        sourceBufferRef.current = sourceBuffer;

        return sourceBuffer;
      };

      const startPlayback = () => {
        if (started) {
          return;
        }

        started = true;
        setStatus("playing");
        /* Started from a click, so autoplay policy allows this. */
        audio.play().catch(() => {});
      };

      const pruneBuffer = async (buffer) => {
        if (audio.currentTime < PRUNE_AFTER_SECONDS) {
          return;
        }

        if (!buffer.buffered.length) {
          return;
        }

        const from = buffer.buffered.start(0);
        const to = audio.currentTime - PRUNE_KEEP_SECONDS;

        if (to > from) {
          await removeBuffer(buffer, from, to);
        }
      };

      let text = await getText();

      while (text && runId === runIdRef.current) {
        const chunks = splitIntoChunks(text);

        for (let index = 0; index < chunks.length; index += 1) {
          if (runId !== runIdRef.current) {
            return;
          }

          const response = await requestChunk(chunks[index], token, signal);
          const reader = response.body.getReader();
          const buffer = await ensureSourceBuffer();

          for (;;) {
            const { done, value } = await reader.read();

            if (runId !== runIdRef.current) {
              reader.cancel().catch(() => {});
              return;
            }

            if (done) {
              break;
            }

            if (value?.byteLength) {
              await appendBuffer(buffer, value);
              startPlayback();
            }
          }

          await pruneBuffer(buffer);
        }

        if (runId !== runIdRef.current) {
          return;
        }

        text = getNextText ? await getNextText() : null;
      }

      if (runId !== runIdRef.current) {
        return;
      }

      /* End of the book: let the buffered audio drain, then clean up. */
      if (started && mediaSource.readyState === "open") {
        try {
          if (sourceBuffer?.buffered.length) {
            mediaSource.duration = sourceBuffer.buffered.end(
              sourceBuffer.buffered.length - 1
            );
          }

          mediaSource.endOfStream();
        } catch {
          /* The stream was already closed. */
        }

        await waitForPlaybackEnd(runId, runIdRef, audioRef);
      }

      if (runId === runIdRef.current) {
        stop();
      }
    },
    [getText, getNextText, requestChunk, stop]
  );

  /* Fallback for browsers without MP3 support in MSE. */
  const playBuffered = useCallback(
    async (token, signal, runId) => {
      const audio = createAudioElement();
      audioRef.current = audio;

      const fetchBlob = async (text) => {
        const response = await requestChunk(text, token, signal);

        return response.blob();
      };

      let text = await getText();

      while (text && runId === runIdRef.current) {
        const chunks = splitIntoChunks(text);
        let nextBlob = chunks.length ? fetchBlob(chunks[0]) : null;

        for (let index = 0; index < chunks.length; index += 1) {
          if (runId !== runIdRef.current) {
            return;
          }

          const blob = await nextBlob;
          nextBlob =
            index + 1 < chunks.length ? fetchBlob(chunks[index + 1]) : null;

          if (runId !== runIdRef.current) {
            return;
          }

          const url = URL.createObjectURL(blob);
          audio.src = url;
          setStatus("playing");

          await audio.play();
          await waitForPlaybackEnd(runId, runIdRef, audioRef);
          URL.revokeObjectURL(url);

          if (runId !== runIdRef.current) {
            return;
          }
        }

        text = getNextText ? await getNextText() : null;
      }

      if (runId === runIdRef.current) {
        stop();
      }
    },
    [getText, getNextText, requestChunk, stop]
  );

  const start = useCallback(async () => {
    stop();

    setStatus("preparing");

    const runId = runIdRef.current;
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const token = await loadAccessToken();

      if (runId !== runIdRef.current) {
        return;
      }

      if (supportsMediaSource()) {
        await playStreaming(token, controller.signal, runId);
      } else {
        await playBuffered(token, controller.signal, runId);
      }
    } catch (caught) {
      if (runId !== runIdRef.current || caught?.name === "AbortError") {
        return;
      }

      console.error("Narration error:", caught);
      audioRef.current?.pause();
      setError(caught?.message || "Narration failed.");
      setStatus("error");
    }
  }, [loadAccessToken, playBuffered, playStreaming, stop]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
    setStatus("paused");
  }, []);

  const resume = useCallback(async () => {
    if (!audioRef.current) {
      return;
    }

    setStatus("playing");

    try {
      await audioRef.current.play();
    } catch (caught) {
      console.error("Narration resume error:", caught);
    }
  }, []);

  const toggle = useCallback(() => {
    if (status === "playing") {
      pause();
      return;
    }

    if (status === "paused") {
      resume();
      return;
    }

    start();
  }, [pause, resume, start, status]);

  return { status, error, start, pause, resume, stop, toggle };
}
