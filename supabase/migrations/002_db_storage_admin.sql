-- 002: store signed PDFs inside Supabase Postgres, idempotent submissions,
-- admin-login rate limiting. Safe to re-run.

alter table public.agreements add column if not exists pdf_data      bytea;
alter table public.agreements add column if not exists signature_png bytea;
alter table public.agreements add column if not exists pdf_size      integer;
alter table public.agreements add column if not exists submission_id text;
alter table public.agreements alter column pdf_path drop not null;

create unique index if not exists agreements_submission_id_key
  on public.agreements (submission_id) where submission_id is not null;

alter table public.rate_limit_events drop constraint if exists rate_limit_events_kind_check;
alter table public.rate_limit_events
  add constraint rate_limit_events_kind_check check (kind in ('sign', 'download', 'admin_login'));

-- RLS stays ON with no policies: anon/authenticated (the public Data API) see nothing.
alter table public.agreements        enable row level security;
alter table public.rate_limit_events enable row level security;
revoke all on public.agreements        from anon, authenticated;
revoke all on public.rate_limit_events from anon, authenticated;
