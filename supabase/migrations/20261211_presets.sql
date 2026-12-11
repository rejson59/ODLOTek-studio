-- Presety w chmurze (#28).
-- Jedna spłaszczona tabela: payload trzyma sekcje `staging`, `voice`, `series`.
-- Dostęp tylko przez `/api/presets` (service_role), więc RLS zostaje włączone
-- bez żadnej polityki dla anon/authenticated.
create table if not exists public.odlotek_presets (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.odlotek_presets enable row level security;

comment on table public.odlotek_presets is
  'Presety studia (ustawienie sceny, brzmienie głosu, serie) — dostęp tylko przez API z service_role.';
