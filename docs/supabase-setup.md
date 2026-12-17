# Supabase and environment setup

This documents the database project the app now points at, the environment files,
and the schema in `supabase/migrations/`.

## Project

| Field | Value |
| --- | --- |
| Name | `elysian-pages-app` |
| Ref | `xhvxqxoyiqlyswxpxcpn` |
| API URL | `https://xhvxqxoyiqlyswxpxcpn.supabase.co` |
| Region | `ap-south-1` |
| Direct DB host | `db.xhvxqxoyiqlyswxpxcpn.supabase.co:5432` |

Created with the Supabase CLI:

```bash
supabase projects create "elysian-pages-app" \
  --org-id <org-id> --region ap-south-1 \
  --db-password '<db-password>' --yes

supabase projects list -o json                          # find the ref
supabase projects api-keys --project-ref <ref> -o json  # anon + service_role keys
```

`supabase link` was never run, so the CLI stores nothing in this repo; the
project is addressed by `--project-ref` (or simply via `psql` with the DB
credentials).

## Environment files

Neither env file is committed — `.gitignore` ignores `.env`, `.env.local` and
`.env.*.local`, and keeps `!.env.example`.

| File | Contents |
| --- | --- |
| `server/.env.local` | `PORT`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DB_USER`, `DB_HOST`, `DB_NAME`, `DB_PASSWORD`, `DB_PORT`, `DEEPGRAM_*` |
| `server/.env.example` | Same keys with placeholders |
| `client/.env.local` | `REACT_APP_SUPABASE_URL`, `REACT_APP_SUPABASE_ANON_KEY`, `REACT_APP_API_URL` |
| `client/.env.example` | Same keys with placeholders |

Load order: `server/index.js` and `server/db.js` both call

```js
require("dotenv").config({ path: [path.join(__dirname, ".env.local"), path.join(__dirname, ".env")] });
```

so the app reads `.env.local` first (falling back to `.env`) and does not depend
on the working directory. `index.js` loads env before any module that reads it;
`db.js` loads it for scripts that require the pool directly.

The React client is CRA, which loads `.env.local` on its own. **Restart the dev
server after editing it** — CRA inlines `REACT_APP_*` values at start time.
Reusing an existing value from the shell wins over `.env.local` (dotenv does not
override already-exported variables), so a stale `DEEPGRAM_API_KEY` in your shell
will silently shadow the file.

## Schema

`supabase/migrations/20261217000000_init.sql` is the full public schema. It was
derived from the queries in `server/index.js` and the Supabase calls in
`client/src` — there was no schema file in the repo, and the two older projects
visible to the CLI were paused, so nothing could be dumped from them. It is
idempotent (`create table if not exists`, `drop policy if exists`), so it is safe
to re-run.

Apply it with:

```bash
psql "postgresql://postgres:<db-password>@db.<ref>.supabase.co:5432/postgres?sslmode=require" \
  -v ON_ERROR_STOP=1 -f supabase/migrations/20261217000000_init.sql
```

| Object | Used by |
| --- | --- |
| `profiles` (`id` → `auth.users`, `username`, `avatar`, `role`) | `Profile.js`, `AuthRedirect.js`, `AdminRoute.js`, `requireAdmin` |
| `users` (legacy bcrypt table) | `server` `/signup`, `/login`; `Login.js` role lookup |
| `books` | legacy `POST /upload` |
| `library_books` | `GET /books`, admin upload / tag / delete routes |
| `genre_tag_catalog` | `GET /genre-tags`, tag validation on upload |
| `user_library` | legacy `POST /add-to-library` (unused by the client) |
| `private_books` | private bookshelf routes |
| buckets `elysian-books` (public) and `private-books` (private) | public book files and covers, personal uploads |

### Row level security

| Table | Policy |
| --- | --- |
| `profiles` | Read own row or any row when admin; update own row; insert own row; admins manage all |
| `users` | Read own row by email (`auth.jwt() ->> 'email'`) |
| `library_books` | Public read where `is_public and not is_archived`; admins manage all |
| `genre_tag_catalog` | Public read; admins manage all |
| `private_books` | Owner only (`user_id = auth.uid()`) |
| `storage.objects` | `elysian-books` public read; `private-books` read scoped to `(storage.foldername(name))[1] = auth.uid()::text` |

Admin checks go through `public.is_admin(uid)` — a `security definer` function, so
a policy on `profiles` can read `profiles.role` without recursing. The server
always talks to Supabase with the **service role** key, which bypasses RLS; the
policies exist for the browser client.

### Profiles are created automatically

A trigger on `auth.users` fills in the profile row after every signup:

```sql
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
```

`handle_new_user()` inserts `(id, username, role)` using
`raw_user_meta_data->>'username'` (what `Signup.js` sends) and falls back to the
local part of the email; the role is `user`. The migration also backfills
profiles for accounts that existed before the trigger.

Prior to this, `Profile.js` fetched a row that did not exist and PostgREST
answered `404 relation "public.profiles" does not exist`, which the page swallowed
— the "profile not loading" symptom.

To promote someone:

```sql
update public.profiles set role = 'admin'
where id = '<auth user uuid>';
```

## Current data state

The new project has the schema but no content:

* `library_books`, `books`, `private_books`, and `genre_tag_catalog` are empty.
* The deployed backend at `https://elysian-pages.onrender.com/books` still serves
  15 books whose `file_url` / `cover_url` point at
  `https://hwanvsqkuvgwpuxziasc.supabase.co/storage/v1/object/public/elysian-books/...`
  — a different Supabase project, not one of the three visible to the CLI from
  this machine, and the source of the seeded catalogue.

So today: authentication, profiles and the reader narration live in
`xhvxqxoyiqlyswxpxcpn`, while the book catalogue is still served by the Render
deployment from the other project. Moving the catalogue means copying the
`library_books` rows (plus covers/book files into the `elysian-books` bucket) and
then repointing `REACT_APP_API_URL` / the deployed server env at the new project.
`genre_tag_catalog` has to be seeded by hand (or exported from the other project)
before admin uploads with genre tags will pass validation.

## Verifying the setup

```bash
# Tables, buckets, RLS flags
psql "$DATABASE_URL" -c '\dt public.*'

# REST is exposed (expect 200 with [] for an anonymous key, never 404)
curl -s -o /dev/null -w '%{http_code}\n' \
  -H "apikey: $ANON_KEY" \
  "https://<ref>.supabase.co/rest/v1/profiles?select=username,avatar,role"

# RLS as the owner (expect the row) and as a stranger (expect 0 rows)
psql "$DATABASE_URL" <<'SQL'
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<uuid>","email":"<email>","role":"authenticated"}';
select username, avatar, role from public.profiles;
rollback;
SQL
```
