-- Elysian Pages — public schema for Supabase project elysian-pages-app (xhvxqxoyiqlyswxpxcpn)
-- Derived from the code in server/index.js and client/src (no schema existed in the repo,
-- and the two older Supabase projects are paused, so this could not be dumped from them).
-- Idempotent: safe to re-run.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- profiles : per-user app data. Source of truth for `role` (client + server).
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  username   text,
  avatar     text,
  role       text not null default 'user',
  created_at timestamptz not null default now()
);

-- security definer so profile policies can check role without recursing.
create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p where p.id = uid and p.role = 'admin'
  );
$$;

alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
  for insert to authenticated
  with check (id = auth.uid());

drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Every new auth user gets a profile row (username from signUp metadata).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, username, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'username', ''), split_part(new.email, '@', 1)),
    'user'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for users that signed up before the trigger existed.
insert into public.profiles (id, username, role)
select
  u.id,
  coalesce(nullif(u.raw_user_meta_data ->> 'username', ''), split_part(u.email, '@', 1)),
  'user'
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- users : legacy bcrypt table used by server /signup & /login and Login.js.
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id         bigserial primary key,
  username   text,
  email      text not null unique,
  password   text,
  role       text not null default 'user',
  created_at timestamptz not null default now()
);

alter table public.users enable row level security;

-- Login.js looks up its own row by email right after sign-in.
drop policy if exists users_select_self on public.users;
create policy users_select_self on public.users
  for select to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- ---------------------------------------------------------------------------
-- books : legacy upload route (server POST /upload).
-- ---------------------------------------------------------------------------
create table if not exists public.books (
  id         bigserial primary key,
  title      text,
  author     text,
  category   text,
  genre      text,
  cover_url  text,
  file_url   text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- library_books : the public library served by GET /books.
-- ---------------------------------------------------------------------------
create table if not exists public.library_books (
  id          bigserial primary key,
  title       text,
  author      text,
  category    text,
  subcategory text,
  genre_tags  text[] not null default '{}',
  file_url    text,
  cover_url   text,
  uploaded_by uuid references auth.users (id) on delete set null,
  is_public   boolean not null default true,
  is_archived boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table public.library_books enable row level security;

drop policy if exists library_books_public_read on public.library_books;
create policy library_books_public_read on public.library_books
  for select to anon, authenticated
  using (is_public and not is_archived);

drop policy if exists library_books_admin_all on public.library_books;
create policy library_books_admin_all on public.library_books
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- genre_tag_catalog : approved tags, read by GET /genre-tags.
-- The old project is paused, so the approved tag list could not be recovered.
-- Seed this table before uploading tagged books.
-- ---------------------------------------------------------------------------
create table if not exists public.genre_tag_catalog (
  id        bigserial primary key,
  name      text not null unique,
  tag_group text
);

alter table public.genre_tag_catalog enable row level security;

drop policy if exists genre_tag_catalog_read on public.genre_tag_catalog;
create policy genre_tag_catalog_read on public.genre_tag_catalog
  for select to anon, authenticated
  using (true);

drop policy if exists genre_tag_catalog_admin_all on public.genre_tag_catalog;
create policy genre_tag_catalog_admin_all on public.genre_tag_catalog
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- user_library : legacy join table (server POST /add-to-library, unused by client).
-- ---------------------------------------------------------------------------
create table if not exists public.user_library (
  id         bigserial primary key,
  user_id    uuid references auth.users (id) on delete cascade,
  book_id    bigint references public.library_books (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, book_id)
);

-- ---------------------------------------------------------------------------
-- private_books : per-user bookshelf metadata, written by the server with the
-- service-role key (bypasses RLS). Owner policies added for direct reads.
-- ---------------------------------------------------------------------------
create table if not exists public.private_books (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  title        text,
  author       text,
  file_name    text,
  storage_path text not null,
  file_type    text,
  file_size    bigint,
  created_at   timestamptz not null default now()
);

create index if not exists private_books_user_id_created_at_idx
  on public.private_books (user_id, created_at desc);

alter table public.private_books enable row level security;

drop policy if exists private_books_owner_all on public.private_books;
create policy private_books_owner_all on public.private_books
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Storage buckets used by server/index.js.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('elysian-books', 'elysian-books', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('private-books', 'private-books', false)
on conflict (id) do nothing;

drop policy if exists elysian_books_public_read on storage.objects;
create policy elysian_books_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'elysian-books');

drop policy if exists private_books_own_objects on storage.objects;
create policy private_books_own_objects on storage.objects
  for select to authenticated
  using (
    bucket_id = 'private-books'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
