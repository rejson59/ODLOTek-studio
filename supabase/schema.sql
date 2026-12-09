-- =============================================================================
--  ODLOTek Studio — pełny schemat bazy Supabase
--  Projekt: hzbqzfimtroixnldzjeq (region eu-central-1)
--
--  Ten plik jest ŹRÓDŁEM PRAWDY dla struktury bazy. Odtworzenie projektu od
--  zera = utworzenie projektu w Supabase + uruchomienie tego skryptu +
--  ustawienie zmiennych środowiskowych (patrz .env.example).
--
--  Idempotentny: można uruchamiać wielokrotnie (if not exists / drop+add
--  dla ograniczeń). NIE kasuje danych.
--
--  Uwaga: aplikacja łączy się wyłącznie kluczem service_role po stronie
--  serwera (api/*.js). Klient nigdy nie dotyka bazy bezpośrednio, dlatego
--  RLS jest włączone, a polityki celowo nie istnieją (deny-all dla anon).
-- =============================================================================

create extension if not exists "pgcrypto";

-- =============================================================================
-- 1. WORKSPACE — jeden wiersz z całym projektem studia
-- =============================================================================
create table if not exists public.odlotek_workspace (
  id                text primary key default 'main',
  revision          bigint      not null default 1,
  updated_at        timestamptz not null default now(),
  updated_by        text,
  client_id         text,
  polish_rev        integer     not null default 1,
  active_episode_id text,
  characters        jsonb       not null default '[]'::jsonb,
  episodes          jsonb       not null default '[]'::jsonb,
  thumbnail         jsonb       not null default '{}'::jsonb,
  branding          jsonb       not null default '{}'::jsonb,
  audio_manifest    jsonb       not null default '[]'::jsonb,
  summary           jsonb       not null default '{}'::jsonb,
  constraint odlotek_workspace_singleton check (id = 'main')
);

comment on table  public.odlotek_workspace is
  'Cały projekt studia w jednym wierszu. revision rośnie przy każdym zapisie (optymistyczne blokady 409).';
comment on column public.odlotek_workspace.polish_rev is
  'Wersja migracji treści (applyRev* w App.tsx). NIE podnosić bez nowej migracji.';
comment on column public.odlotek_workspace.audio_manifest is
  'Lista ID nagrań (audioId) używanych przez sceny — do synchronizacji Storage.';

-- =============================================================================
-- 2. SNAPSHOTS — kopie projektu (auto co 5 min, ręczne, przed migracją)
-- =============================================================================
create table if not exists public.odlotek_workspace_snapshots (
  id           uuid        primary key default gen_random_uuid(),
  workspace_id text        not null default 'main',
  revision     bigint      not null,
  created_at   timestamptz not null default now(),
  label        text,
  summary      jsonb       not null default '{}'::jsonb,
  payload      jsonb       not null default '{}'::jsonb
);

create index if not exists odlotek_workspace_snapshots_created_idx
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
  category        text,
  title           text        not null,
  content         text        not null,
  consent_youtube boolean     not null default false,
  status          text        not null default 'new',
  admin_note      text,
  ip_hash         text,
  public_title    text,
  video_url       text,
  constraint odlotek_stories_status_check
    check (status in ('new', 'planned', 'processing', 'recorded', 'rejected'))
);

create index if not exists odlotek_stories_created_idx on public.odlotek_stories (created_at desc);
create index if not exists odlotek_stories_ip_idx      on public.odlotek_stories (ip_hash);
create index if not exists odlotek_stories_status_idx  on public.odlotek_stories (status);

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
  handle           text,
  status           text        not null default 'disconnected',
  token_enc        text,
  last_sync_at     timestamptz,
  last_sync_source text,
  last_error       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint odlotek_social_accounts_platform_check
    check (platform in ('youtube', 'tiktok', 'instagram'))
);

comment on table  public.odlotek_social_accounts is
  'Konta OAuth. token_enc to koperta AES-256-GCM (v2.<iv>.<tag>.<ct>) z api/_lib/crypto.js — nigdy nie wraca do przeglądarki.';
comment on column public.odlotek_social_accounts.last_sync_at is
  'UWAGA: kolumna nazywa się last_sync_at, NIE last_synced_at. Pomyłka dawała pustą datę w kolejce publikacji.';

-- =============================================================================
-- 5. SOCIAL SNAPSHOTS — dzienne migawki statystyk (wykres w panelu)
-- =============================================================================
create table if not exists public.odlotek_social_snapshots (
  id             uuid        primary key default gen_random_uuid(),
  platform       text        not null,
  snapshot_date  date        not null default current_date,
  followers      bigint      not null default 0,
  views          bigint      not null default 0,
  likes          bigint      not null default 0,
  comments       bigint      not null default 0,
  shares         bigint      not null default 0,
  videos_count   integer     not null default 0,
  created_at     timestamptz not null default now(),
  unique (platform, snapshot_date)
);

create index if not exists odlotek_social_snapshots_lookup_idx
  on public.odlotek_social_snapshots (platform, snapshot_date desc);

-- =============================================================================
-- 6. SOCIAL VIDEOS — pojedyncze filmy z ich statystykami
-- =============================================================================
create table if not exists public.odlotek_social_videos (
  id           uuid        primary key default gen_random_uuid(),
  platform     text        not null,
  external_id  text        not null,
  title        text,
  episode_key  text,
  published_at timestamptz,
  views        bigint      not null default 0,
  likes        bigint      not null default 0,
  comments     bigint      not null default 0,
  shares       bigint      not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (platform, external_id)
);

create index if not exists odlotek_social_videos_platform_idx
  on public.odlotek_social_videos (platform, published_at desc);

comment on column public.odlotek_social_videos.episode_key is
  'Powiązanie z odcinkiem studia — pozwala pokazać „ten film to odcinek X”.';

-- =============================================================================
-- 7. PUBLISH QUEUE — kolejka publikacji (ręczna i automatyczna)
-- =============================================================================
create table if not exists public.odlotek_publish_queue (
  id               uuid        primary key default gen_random_uuid(),
  platform         text        not null,
  kind             text        not null default 'full',
  status           text        not null default 'idea',
  episode_id       text,
  title            text,
  description      text,
  tags             text[],
  visibility       text        not null default 'private',
  media_path       text,
  media_filename   text,
  media_size_bytes bigint,
  thumb_path       text,
  remote_id        text,
  remote_url       text,
  remote_status    text,
  published_at     timestamptz,
  last_error       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists odlotek_publish_queue_updated_idx
  on public.odlotek_publish_queue (updated_at desc);

comment on table  public.odlotek_publish_queue is
  'Kolejka publikacji. Pliki leżą w Storage (media_path); przeglądarka wysyła je bezpośrednio signed URL-em, omijając limit 4,5 MB Vercela.';

-- =============================================================================
-- 8. ADMIN SETTINGS — klucz/wartość (hasło studia, konfiguracja OAuth)
-- =============================================================================
create table if not exists public.odlotek_admin_settings (
  key        text        primary key,
  value_json jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.odlotek_admin_settings is
  'Ustawienia serwerowe: studio_auth (hash hasła scrypt + odcisk hasła z env), klucze OAuth aplikacji.';

-- =============================================================================
-- STORAGE — buckety na nagrania i materiały wideo
-- =============================================================================
insert into storage.buckets (id, name, public)
values
  ('odlotek-audio', 'odlotek-audio', false),
  ('odlotek-media', 'odlotek-media', false)
on conflict (id) do nothing;

-- =============================================================================
-- RLS — wszystko zamknięte; dostęp tylko przez service_role na serwerze
-- =============================================================================
alter table public.odlotek_workspace            enable row level security;
alter table public.odlotek_workspace_snapshots  enable row level security;
alter table public.odlotek_stories              enable row level security;
alter table public.odlotek_social_accounts      enable row level security;
alter table public.odlotek_social_snapshots     enable row level security;
alter table public.odlotek_social_videos        enable row level security;
alter table public.odlotek_publish_queue        enable row level security;
alter table public.odlotek_admin_settings       enable row level security;

-- Brak polityk = brak dostępu dla anon/authenticated.
-- service_role omija RLS (tak działa Supabase), a klucz service_role istnieje
-- wyłącznie w zmiennych środowiskowych Vercela — nigdy w kodzie klienta.

-- =============================================================================
-- SEED — pusty workspace, żeby pierwszy zapis miał dokąd trafić
-- =============================================================================
insert into public.odlotek_workspace (id) values ('main')
on conflict (id) do nothing;
