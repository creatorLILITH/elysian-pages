# Elysian Pages
A modern digital library and eBook reader built using React, Node.js, Express, and PostgreSQL.

# Features
-User Authentication
-EPUB Reader
-Personal Library
-Public Library (Selected catalogue of books that are avalible free on the internet)
-Listen to a book (text to speech with a floating mic button in the reader)

# Docs
-[Reader narration](docs/reader-narration.md) — Deepgram Flux TTS mic button, streaming playback, configuration, troubleshooting
-[Supabase setup](docs/supabase-setup.md) — project, schema migration, RLS policies, environment files

# Checks
-Server: `cd server && npm run lint` (ESLint 9 flat config) and `npm start`
-Client: `cd client && npm test` for unit tests, and `CI=true npm run build` — the same gate the Netlify build uses, where warnings fail the build

# Project Status
This project is currently under active development.