-- Prywatny, niezależnie wersjonowany scenariusz; usunięcie historii usuwa jej szkic.
create table if not exists public.odlotek_story_screenplays (
  story_id uuid primary key references public.odlotek_stories(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  payload jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.odlotek_story_screenplays enable row level security;
revoke all on public.odlotek_story_screenplays from anon, authenticated;
