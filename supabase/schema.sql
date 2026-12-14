-- =============================================================================
--  ODLOTek Studio — pełny schemat bazy Supabase
--  Projekt: hzbqzfimtroixnldzjeq (region eu-central-1)
--
--  Ten plik jest ŹRÓDŁEM PRAWDY dla struktury bazy. Został odtworzony
--  z żywej bazy 2026-12-09 (information_schema + pg_constraint + pg_indexes
--  + storage.buckets), więc nazwy kolumn, typy, wartości domyślne, ograniczenia
--  i indeksy odpowiadają produkcji 1:1.
--
--  Odtworzenie projektu od zera = nowy projekt Supabase + ten skrypt +
--  zmienne środowiskowe (patrz .env.example).
--
--  Idempotentny: można uruchamiać wielokrotnie. NIE kasuje danych.
--
--  Uwaga: aplikacja łączy się wyłącznie kluczem service_role po stronie
--  serwera (api/*.js). Klient nigdy nie dotyka bazy bezpośrednio, dlatego
--  RLS jest włączone, a polityki celowo nie istnieją (deny-all dla anon).
-- =============================================================================

create extension if not exists "pgcrypto" with schema extensions;

-- =============================================================================
-- 1. WORKSPACE — jeden wiersz z całym projektem studia
-- =============================================================================
create table if not exists public.odlotek_workspace (
  id                text        primary key default 'main',
  revision          bigint      not null default 1,
  updated_at        timestamptz not null default now(),
  updated_by        text        not null default 'studio',
  client_id         text,
  polish_rev        integer     not null default 13,
  active_episode_id text,
  characters        jsonb       not null default '[]'::jsonb,
  episodes          jsonb       not null default '[]'::jsonb,
  thumbnail         jsonb       not null default '{}'::jsonb,
  branding          jsonb       not null default '{}'::jsonb,
  audio_manifest    jsonb       not null default '[]'::jsonb,
  summary           jsonb       not null default '{}'::jsonb
);

alter table public.odlotek_workspace
  add column if not exists polish_rev integer not null default 13,
  add column if not exists summary    jsonb   not null default '{}'::jsonb;

comment on table  public.odlotek_workspace is
  'Cały projekt studia w jednym wierszu. revision rośnie przy każdym zapisie (blokada optymistyczna → HTTP 409).';
comment on column public.odlotek_workspace.polish_rev is
  'Wersja migracji treści (applyRev* w App.tsx). NIE podnosić bez nowej migracji.';
comment on column public.odlotek_workspace.audio_manifest is
  'Lista ID nagrań (audioId) używanych przez sceny — do synchronizacji Storage.';

-- =============================================================================
-- 2. SNAPSHOTS — kopie projektu (auto co 5 min, ręczne, przed migracją)
-- =============================================================================
create table if not exists public.odlotek_workspace_snapshots (
  id           uuid        primary key default gen_random_uuid(),
  workspace_id text        not null default 'main'
                           references public.odlotek_workspace (id) on delete cascade,
  revision     bigint      not null,
  created_at   timestamptz not null default now(),
  label        text        not null default 'Auto-zapis',
  summary      jsonb       not null default '{}'::jsonb,
  payload      jsonb       not null
);

create index if not exists idx_odlotek_ws_snap_created
  on public.odlotek_workspace_snapshots (workspace_id, created_at desc);

comment on table public.odlotek_workspace_snapshots is
  'Migawki projektu. API trzyma maks. 20 najnowszych (starsze usuwa przy zapisie).';

-- =============================================================================
-- 3. STORIES — historia wysłana przez widza (publiczna jest tylko projekcja)
-- =============================================================================
create table if not exists public.odlotek_stories (
  id              uuid        primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  story_type      text        not null,
  is_anonymous    boolean     not null default true,
  author_name     text,
  category        text        not null default 'codziennosc',
  title           text        not null,
  content         text        not null,
  consent_youtube boolean     not null default true,
  status          text        not null default 'new',
  ip_hash         text,
  admin_note      text,
  public_title    text,
  video_url       text,
  constraint odlotek_stories_story_type_check check (story_type in ('real', 'fiction')),
  constraint odlotek_stories_category_check
    check (category in ('codziennosc', 'sklep', 'szkola_praca', 'znajomi', 'przypal', 'inne')),
  constraint odlotek_stories_title_check check (char_length(title) >= 3 and char_length(title) <= 120),
  constraint odlotek_stories_content_check
    check (char_length(content) >= 30 and char_length(content) <= 6000),
  constraint odlotek_stories_status_check
    check (status in ('new', 'planned', 'processing', 'recorded', 'rejected'))
);

-- Migracja z 20261209 (publiczna tabela historii) — bezpieczna do powtórzenia.
alter table public.odlotek_stories
  add column if not exists public_title text,
  add column if not exists video_url    text,
  -- Ręczna kolejność na stronie głównej (mniejsza liczba = wyżej).
  -- NULL = automat: to się robi → plany → nowe.
  add column if not exists sort_order   integer;

create index if not exists idx_odlotek_stories_created_at
  on public.odlotek_stories (created_at desc);
create index if not exists idx_odlotek_stories_ip_created
  on public.odlotek_stories (ip_hash, created_at desc);
create index if not exists idx_odlotek_stories_status
  on public.odlotek_stories (status, created_at desc);
create index if not exists idx_odlotek_stories_sort_order
  on public.odlotek_stories (sort_order asc nulls last);

comment on table  public.odlotek_stories is
  'Zgłoszenia widzów. Treść i podpis są PRYWATNE — publicznie wychodzi wyłącznie public_title/status/video_url przez api/_lib/publicStories.js.';
comment on column public.odlotek_stories.public_title is
  'Tytuł opublikowany tylko po jawnej zgodzie autora (publishTitle=true). NULL = historia niewidoczna publicznie.';
comment on column public.odlotek_stories.ip_hash is
  'HMAC z adresu IP (sól: STORY_IP_SALT / STUDIO_SESSION_SECRET). Służy tylko limitowi 5 zgłoszeń/godzinę.';

-- =============================================================================
-- 4. SOCIAL ACCOUNTS — podłączone konta (tokeny ZASZYFROWANE)
-- =============================================================================
create table if not exists public.odlotek_social_accounts (
  platform         text        primary key,
  status           text        not null default 'disconnected',
  handle           text        not null default '',
  display_name     text,
  avatar_url       text,
  external_id      text,
  token_enc        text,
  followers        bigint      not null default 0,
  total_views      bigint      not null default 0,
  total_likes      bigint      not null default 0,
  total_comments   bigint      not null default 0,
  video_count      integer     not null default 0,
  last_sync_at     timestamptz,
  last_sync_source text,
  last_error       text,
  updated_at       timestamptz not null default now(),
  constraint odlotek_social_accounts_platform_check
    check (platform in ('youtube', 'tiktok', 'instagram')),
  constraint odlotek_social_accounts_status_check
    check (status in ('disconnected', 'connected', 'manual', 'error'))
);

comment on table  public.odlotek_social_accounts is
  'Konta OAuth. token_enc to koperta AES-256-GCM z api/_lib/crypto.js — v1 (klucz z sesji/hasła) lub v2 (SOCIAL_TOKEN_SECRET). Szyfrogram nigdy nie wraca do przeglądarki.';
comment on column public.odlotek_social_accounts.last_sync_at is
  'UWAGA: kolumna nazywa się last_sync_at, NIE last_synced_at. Pomyłka dawała pustą datę w kolejce publikacji.';

-- =============================================================================
-- 5. SOCIAL SNAPSHOTS — dzienne migawki statystyk (wykres w panelu)
-- =============================================================================
create table if not exists public.odlotek_social_snapshots (
  id             bigint      primary key generated always as identity,
  platform       text        not null,
  snapshot_date  date        not null default current_date,
  followers      bigint      not null default 0,
  total_views    bigint      not null default 0,
  total_likes    bigint      not null default 0,
  total_comments bigint      not null default 0,
  video_count    integer     not null default 0,
  source         text        not null default 'manual',
  created_at     timestamptz not null default now(),
  constraint odlotek_social_snapshots_platform_check
    check (platform in ('youtube', 'tiktok', 'instagram')),
  constraint odlotek_social_snapshots_platform_snapshot_date_key unique (platform, snapshot_date)
);

create index if not exists idx_odlotek_social_snapshots_date
  on public.odlotek_social_snapshots (snapshot_date desc, platform);

-- =============================================================================
-- 6. SOCIAL VIDEOS — pojedyncze filmy z ich statystykami
-- =============================================================================
create table if not exists public.odlotek_social_videos (
  id            text        primary key,
  platform      text        not null,
  external_id   text,
  episode_key   text,
  title         text        not null,
  url           text,
  thumbnail_url text,
  published_at  timestamptz,
  views         bigint      not null default 0,
  likes         bigint      not null default 0,
  comments      bigint      not null default 0,
  shares        bigint      not null default 0,
  duration_sec  integer,
  source        text        not null default 'manual',
  updated_at    timestamptz not null default now(),
  constraint odlotek_social_videos_platform_check
    check (platform in ('youtube', 'tiktok', 'instagram'))
);

create index if not exists idx_odlotek_social_videos_platform_views
  on public.odlotek_social_videos (platform, views desc);

comment on column public.odlotek_social_videos.episode_key is
  'Powiązanie z odcinkiem studia — pozwala pokazać „ten film to odcinek X”.';

-- =============================================================================
-- 7. PUBLISH QUEUE — kolejka publikacji (ręczna i automatyczna)
-- =============================================================================
create table if not exists public.odlotek_publish_queue (
  id               text        primary key,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       text        not null default 'owner',
  platform         text        not null,
  kind             text        not null default 'video',
  status           text        not null default 'idea',
  episode_id       text,
  part_label       text        not null default '',
  title            text        not null default '',
  caption          text        not null default '',
  pinned_comment   text        not null default '',
  tags             text        not null default '',
  visibility       text        not null default 'private',
  scheduled_for    timestamptz,
  media_path       text,
  media_filename   text,
  media_size_bytes bigint,
  thumb_path       text,
  remote_id        text,
  remote_url       text,
  last_error       text,
  notes            text        not null default '',
  constraint odlotek_publish_queue_platform_check
    check (platform in ('youtube', 'tiktok', 'instagram')),
  constraint odlotek_publish_queue_kind_check
    check (kind in ('video', 'short', 'part', 'teaser', 'reel')),
  constraint odlotek_publish_queue_status_check
    check (status in ('idea', 'draft', 'ready', 'scheduled', 'uploading', 'sent_draft', 'published', 'failed')),
  constraint odlotek_publish_queue_visibility_check
    check (visibility in ('private', 'unlisted', 'public', 'draft')),
  constraint odlotek_publish_queue_created_by_check
    check (created_by in ('owner', 'agent'))
);

create index if not exists idx_odlotek_publish_queue_status
  on public.odlotek_publish_queue (status, updated_at desc);

comment on table  public.odlotek_publish_queue is
  'Kolejka publikacji. Pliki leżą w Storage (media_path); przeglądarka wysyła je bezpośrednio signed URL-em, omijając limit 4,5 MB Vercela.';
comment on column public.odlotek_publish_queue.id is
  'TEXT (nie uuid) — identyfikator tworzony po stronie klienta przy dodawaniu wpisu.';
comment on column public.odlotek_publish_queue.tags is
  'TEXT (nie text[]) — tagi trzymane jako jeden string rozdzielany przecinkami.';

-- =============================================================================
-- 8. ADMIN SETTINGS — klucz/wartość (hasło studia, konfiguracja OAuth)
-- =============================================================================
create table if not exists public.odlotek_admin_settings (
  key        text        primary key,
  value_json jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.odlotek_admin_settings is
  'Ustawienia serwerowe: studio_auth (hash hasła scrypt, sessionVersion, envFingerprint), klucze OAuth aplikacji.';

-- =============================================================================
-- STORAGE — buckety na nagrania i materiały wideo (oba prywatne)
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('odlotek-audio', 'odlotek-audio', false, 15728640, null),
  ('odlotek-media', 'odlotek-media', false, 157286400,
   array['video/mp4', 'video/webm', 'video/quicktime', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

comment on table storage.buckets is
  'odlotek-audio: 15 MB/plik (API i tak tnie do 4,2 MB przez limit ciała żądania Vercela). odlotek-media: 150 MB/plik na MP4 i miniatury.';

-- =============================================================================
-- RLS — wszystko zamknięte; dostęp tylko przez service_role na serwerze
-- =============================================================================
alter table public.odlotek_workspace           enable row level security;
alter table public.odlotek_workspace_snapshots enable row level security;
alter table public.odlotek_stories             enable row level security;
alter table public.odlotek_social_accounts     enable row level security;
alter table public.odlotek_social_snapshots    enable row level security;
alter table public.odlotek_social_videos       enable row level security;
alter table public.odlotek_publish_queue       enable row level security;
alter table public.odlotek_admin_settings      enable row level security;

-- Brak polityk = brak dostępu dla anon/authenticated.
-- service_role omija RLS (tak działa Supabase), a klucz service_role istnieje
-- wyłącznie w zmiennych środowiskowych Vercela — nigdy w kodzie klienta.

-- =============================================================================
-- SEED — pusty workspace, żeby pierwszy zapis miał dokąd trafić
-- =============================================================================
insert into public.odlotek_workspace (id) values ('main')
on conflict (id) do nothing;

-- Prywatne scenariusze historii (tabela zweryfikowana w istniejącej bazie).
-- Private, independently revisioned screenplay; removing the submission removes its draft.
create table if not exists public.odlotek_story_screenplays (
  story_id uuid primary key references public.odlotek_stories(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  payload jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.odlotek_story_screenplays enable row level security;
revoke all on public.odlotek_story_screenplays from anon, authenticated;
