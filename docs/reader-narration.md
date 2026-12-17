# Reader narration (text to speech)

The reader has a floating mic button that reads the book aloud with
[Deepgram Flux TTS](https://developers.deepgram.com/docs/flux-tts/overview)
(`/v2/speak`). It reads the chapter that is on screen (EPUB) or the page that is on
screen (PDF), and keeps going chapter by chapter until the end of the book.

| Control | Behaviour |
| --- | --- |
| Press the mic | Starts narration from the current chapter / page |
| Press while reading | Pauses; the queue and buffered audio are kept |
| Press while paused | Resumes from the exact position |
| `Stop` in the status pill | Ends the session and releases the player |

## Data flow

```mermaid
sequenceDiagram
    autonumber
    participant U as Reader (browser)
    participant H as useNarration hook
    participant S as Express POST /tts
    participant D as Deepgram /v2/speak

    U->>H: click mic
    H->>H: getText() → split into sentence chunks
    H->>S: POST /tts {text: chunk 1} + Supabase access token
    S->>S: verify token (requireSupabaseUser)
    S->>D: speak.v2.audio.generate({model, text, encoding: "mp3"})
    D-->>S: MP3 bytes (streamed as synthesized)
    S-->>H: same bytes, chunked transfer (no buffering)
    H->>H: append to MediaSource, start playback on first bytes
    H->>S: POST /tts {text: chunk 2} while chunk 1 is still playing
    Note over H,S: one request per chunk, always one chunk ahead
    H->>H: chunks exhausted → getNextText() → next chapter / page
```

The Deepgram API key is only ever read on the server. The browser talks to
`POST /tts` with the user's Supabase access token, so the endpoint cannot be used
by anonymous visitors and the key never ships in the JS bundle.

## Why it feels instant

Three separate things remove the usual delay:

1. **Streaming pass-through.** Deepgram starts returning audio before synthesis
   finishes, and `server/index.js` pipes those bytes straight to the client
   (`pipeline(Readable.fromWeb(audio.stream()), res)` with
   `Transfer-Encoding: chunked` and `X-Accel-Buffering: no`). Nothing is buffered
   in a variable first.
2. **Media Source Extensions.** The client appends each arriving byte range to a
   single `SourceBuffer` and calls `play()` on the first appended bytes, so
   playback begins long before the chunk is complete. Measured on the dev
   machine: first audio roughly 1.6 s after the click, with the buffer staying
   about 1–3 s ahead of the play head.
3. **Short first chunk.** Text is split at sentence boundaries into chunks of at
   most 1500 characters, except the first chunk of each chapter, which is capped
   at 220 characters so the model has less to synthesize before the first sound.

Chunk sizes are chosen so that synthesis (seconds) is far shorter than playback
of the chunk (tens of seconds), which is what keeps the queue ahead without any
parallel request scheduling.

Measured on the reference machine against `/v2/speak` with `flux-cole-en`:

| Measurement | Value |
| --- | --- |
| Deepgram time to first byte, warm | 0.35–0.44 s |
| Deepgram time to first byte, first request | ~1.0 s |
| `POST /tts` time to first byte (30-word sentence) | 1.77 s of an 8.76 s full response |
| Browser: click → first audio | ~1.6 s |
| Output format | MPEG layer III, 24 kHz, mono, 48 kbps |

## Files

| File | Role |
| --- | --- |
| `server/index.js` | `POST /tts` route: auth, validation, rate limit, Deepgram call, byte streaming |
| `client/src/utils/narrationChunks.js` | Pure sentence chunker (unit tested) |
| `client/src/hooks/useNarration.js` | Fetching, MSE player, blob fallback, pause/resume/stop |
| `client/src/components/NarrationButton.js` | Floating mic button and status pill |
| `client/src/pages/Reader.js` | Owns the narration text sources, renders the button |
| `client/src/components/EPUBViewer.js` | Reports the epub.js `rendition` upwards |
| `client/src/components/PDFViewer.js` | `forwardRef` offering page text and page advance |

## Server: `POST /tts`

Authentication: `Authorization: Bearer <supabase access token>` — reuses the
existing `requireSupabaseUser` middleware, so it behaves like the private-books
routes.

Request:

```json
{ "text": "The first sentence of the chapter.", "speed": 1 }
```

* `text` — required, trimmed, at most 2000 characters (Deepgram's batch limit;
  the client only sends up to 1500).
* `speed` — optional, 0.5–1.5 in 0.05 steps. Values outside the range fall back
  to `DEEPGRAM_TTS_SPEED`.

Response: `200` with `Content-Type: audio/mpeg`, streamed in chunks.

| Status | Meaning |
| --- | --- |
| `400` | Empty `text` |
| `401` | Missing or expired Supabase session |
| `413` | `text` longer than 2000 characters |
| `429` | Per-user narration budget exhausted; the response carries `Retry-After` |
| `502` | Deepgram rejected the request (bad model string, quota, outage) |
| `503` | `DEEPGRAM_API_KEY` is not set on the server |

`GET` on the route is not defined; only `POST` is served.

### Abuse protection

`/tts` spends money on every call, so the route counts requests per signed-in
user in memory: `TTS_RATE_MAX` requests per `TTS_RATE_WINDOW_MS` (default 60 per
5 minutes). One request is one short chunk of speech — tens of seconds of audio —
so the default allowance is far above real reading while capping what a single
account can spend. Expired windows are pruned once the map grows past 1000 users.
Exceeding the budget returns `429` and the client shows the server's message in
the status pill.

`CORS_ORIGINS` is a comma-separated allow-list for the API. When it is **unset**
the middleware keeps the previous permissive behaviour, so adding the variable
cannot break an existing deployment; set it (for example
`CORS_ORIGINS=https://elysian-pages.netlify.app,http://localhost:3000`) to restrict
which browsers may call the API.

## Configuration

`server/.env.local` (see `server/.env.example`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `DEEPGRAM_API_KEY` | — | Required. Server-side only, never in the client. |
| `DEEPGRAM_TTS_MODEL` | `flux-cole-en` | Any `flux-{voice}-{language}` string, e.g. `flux-sienna-en`, `flux-warren-en`. |
| `DEEPGRAM_TTS_SPEED` | `1` | Speech rate, 0.5–1.5. |
| `DEEPGRAM_TTS_EXPRESSIVITY` | `0` | Delivery register, `-2` calm to `2` animated. |
| `TTS_RATE_MAX` | `60` | Narration requests allowed per user per window. |
| `TTS_RATE_WINDOW_MS` | `300000` | Length of that window in milliseconds. |
| `CORS_ORIGINS` | unset | Comma-separated allowed browser origins. Unset keeps the previous permissive behaviour. |

`client/.env.local` (see `client/.env.example`):

| Variable | Purpose |
| --- | --- |
| `REACT_APP_API_URL` | Backend that serves `/tts`. Defaults to `http://localhost:5000` in development and `https://elysian-pages.onrender.com` in a production build. |

Changing the voice is a one-line change to `DEEPGRAM_TTS_MODEL` plus a server
restart; the [voice catalogue](https://developers.deepgram.com/docs/flux-tts/voices)
lists every `flux-*` model.

`@deepgram/sdk` is a server dependency only (`server/package.json`). The browser
never imports it.

## Client: narration text sources

`Reader.js` decides what to read and hands two functions to the button:

* `getText()` — EPUB: `rendition.getContents()` → every rendered content
  document's `body.innerText`, joined. PDF: the current page's text from pdf.js
  (`page.getTextContent()`). Neither: the stored `book.content` text.
* `getNextText()` — called when the current text has been read to the end.
  EPUB: `rendition.next()`, then poll until the rendered text changes (or 2.5 s
  elapses) and return it. PDF: advance one page through the viewer's imperative
  handle and return that page's text. Returns `null` at the end of the book,
  which stops narration after the buffered audio drains.

Plumbing:

* `EPUBViewer` calls the `onRenditionReady(rendition)` prop from inside
  react-reader's `getRendition`, and calls it with `null` on unmount, so the
  reader always holds an up-to-date rendition.
* `PDFViewer` is wrapped in `forwardRef` and exposes `getText()` and `nextText()`
  through `useImperativeHandle`; it keeps the pdf.js document proxy and the
  current page in refs so the imperative calls never read stale state. `nextText`
  also mirrors the page change into the viewer's own state and `localStorage`.

## Client: playback

`useNarration({ getText, getNextText })` returns
`{ status, error, start, pause, resume, stop, toggle }` where `status` is one of
`idle`, `preparing`, `playing`, `paused`, `error`.

The chunker lives in `client/src/utils/narrationChunks.js` and is covered by
`narrationChunks.test.js` (`npm test` in `client/`), which pins the contract the
API enforces: no chunk above `MAX_CHUNK_CHARS` (1500, under Deepgram's 2000 limit),
a short `FIRST_CHUNK_CHARS` opening chunk, and no dropped or duplicated words
when a sentence has to be hard split.

*MP3 in MSE path* (`MediaSource.isTypeSupported("audio/mpeg")`):

1. A hidden `<audio>` element (`data-narration-player`) is created and attached
   to the document — hidden players keep playing when the tab is backgrounded and
   stay inspectable in DevTools.
2. `MediaSource` → `sourceopen` → one `appendBuffer("audio/mpeg")` source buffer
   for the whole session, so chapter-to-chapter audio stays gapless.
3. Each chunk's `response.body` is read with a `ReadableStream` reader; every
   byte range is appended and awaited through the `updateend` event.
4. `play()` is called once, on the first appended bytes.
5. Buffered audio older than the play head is pruned (`remove()` once playback is
   past 90 s, keeping the last 45 s) so a long book cannot exhaust the media
   buffer quota.
6. At the end of the book the media duration is set to the buffered end and
   `endOfStream()` is called, then playback is polled until `ended`.

*Fallback path* (browsers without MP3 support in MSE, e.g. Safari): each chunk is
fetched as a Blob and played through an object URL, with the next chunk fetched
while the current one plays.

Stop semantics: `stop()` invalidates the current run (`runIdRef`), aborts the
in-flight fetch with an `AbortController`, clears and removes the audio element,
and resets the state. Every asynchronous step re-checks the run id, so a stop
during a fetch, an append, or a pause cannot leave a stray player behind.

Pause semantics: `pause()` pauses the element (the fetch/append loop keeps
buffering ahead), `resume()` calls `play()` again. `waitForPlaybackEnd` polls
element state rather than listening for `pause`, so a user pause never advances
the queue.

## Browser notes

* Playback starts from a real user gesture. A click delivered by script (or by a
  test harness) does not grant autoplay permission, so the status can read
  "Reading aloud" while the element stays paused — that is a browser policy, not
  a bug in the feature.
* MP3 inside Media Source Extensions is supported by Chrome and Firefox; Safari
  uses the blob fallback path.
* No text is sent anywhere except `POST /tts` on your own backend.

## Not implemented

* Word-level highlighting that follows the audio.
* Barge-in / interruptions and cross-turn prosody. That requires the streaming
  WebSocket transport (`deepgram.speak.v2.createConnection()` on `wss://api.deepgram.com/v2/speak`)
  and raw `linear16` audio decoded through the Web Audio API; batch REST is the
  documented choice for narration, and chunked prefetch already gives gapless
  playback.
* Pre-generated audio caching. Every press re-synthesizes.

## Verifying by hand

```bash
# 1. Start the backend (holds the Deepgram key)
cd server && npm start

# 2. Make sure .env.local has DEEPGRAM_API_KEY, then check the route directly.
#    Grab a real access token from the running app (DevTools console):
#      (await (await fetch('http://localhost:5000/tts', {method:'POST'})).json())
#    or call it with a session token:
curl -X POST http://localhost:5000/tts \
  -H "Authorization: Bearer <supabase access token>" \
  -H "Content-Type: application/json" \
  -d '{"text":"Testing narration."}' --output /tmp/tts.mp3 -D -
# Expect: 200, Content-Type: audio/mpeg, Transfer-Encoding: chunked
file /tmp/tts.mp3   # MPEG ADTS, layer III
```

In the app: open a book, press the mic, and watch
`document.querySelector('audio[data-narration-player]')` — `currentTime` advances
while `buffered.end(0)` stays ahead of it.

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| Pill shows "Please sign in to listen to this book." | No Supabase session; sign in or refresh |
| Pill shows "Narration is not configured on the server." | `DEEPGRAM_API_KEY` missing from the server process (restart after editing `.env.local`) |
| Pill shows "Could not generate narration for this passage." | Deepgram rejected the request: check the model string, key validity, or quota |
| Pill shows "Narration limit reached. Try again in N seconds." | Per-user budget hit; raise `TTS_RATE_MAX`/`TTS_RATE_WINDOW_MS` on the server if the default is too strict |
| Pill shows "Narration is unavailable right now." | Backend unreachable or returned a non-JSON error; check `REACT_APP_API_URL` and that the server is running |
| Nothing happens on click, no status pill | Text source is empty for that view; try a text page or chapter |
| Status reads "Reading aloud" but there is no sound | Autoplay blocked because playback was not started by a real click; press the button again |
| Narration stops at the end of a chapter | `getNextText()` found no new text: `rendition.next()` failed or the next page is the last one |
