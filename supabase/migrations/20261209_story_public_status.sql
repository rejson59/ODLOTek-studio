-- Existing stories remain private: no previously submitted title or content is published.
alter table public.odlotek_stories add column if not exists public_title text;
alter table public.odlotek_stories add column if not exists video_url text;
alter table public.odlotek_stories drop constraint if exists odlotek_stories_status_check;
alter table public.odlotek_stories add constraint odlotek_stories_status_check check (status in ('new', 'planned', 'processing', 'recorded', 'rejected'));
