-- MOMAR Partner Agreements — initial schema
-- Run once in the Supabase SQL editor (or `psql -f`). Safe to re-run.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Signed agreements
-- ---------------------------------------------------------------------------
create table if not exists public.agreements (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique
                    check (code ~ '^MOMAR-PA-[0-9]{4}-[A-HJ-NP-Z2-9]{6}$'),
  template_version  text not null,
  partner_name      text not null,
  partner_role      text not null,
  partner_company   text not null,
  partner_country   text not null,
  partner_email     text,                       -- optional, only to send / re-download their copy
  partnership_type  text not null,
  rendered_text     text not null,              -- exact text that was signed
  signature_method  text not null default 'drawn' check (signature_method in ('drawn', 'typed')),
  signature_text    text,                       -- typed signatures only
  signature_path    text,                       -- drawn signatures only (PNG in the private bucket)
  pdf_path          text not null,
  document_sha256   text not null,              -- SHA-256 of the signed PDF file
  content_sha256    text,                       -- SHA-256 of code + text + signature + time (printed in the PDF)
  signed_at         timestamptz not null default now(),
  user_agent        text,
  ip_hash           text,                       -- SHA-256(secret salt + IP); the raw IP is never stored
  status            text not null default 'signed' check (status in ('signed', 'revoked')),
  created_at        timestamptz not null default now()
);

create index if not exists agreements_signed_at_idx on public.agreements (signed_at desc);

comment on table public.agreements is
  'Partner Collaboration Letters of Intent signed at partners.momar.si. Server access only (service role).';

-- ---------------------------------------------------------------------------
-- Rate limiting (5 signatures / 10 downloads per hashed IP per hour)
-- ---------------------------------------------------------------------------
create table if not exists public.rate_limit_events (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('sign', 'download')),
  ip_hash     text not null,
  created_at  timestamptz not null default now()
);

create index if not exists rate_limit_events_lookup_idx
  on public.rate_limit_events (kind, ip_hash, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security: ON, with NO policies → anon/authenticated get nothing.
-- The Next.js server uses the service role key, which bypasses RLS.
-- ---------------------------------------------------------------------------
alter table public.agreements        enable row level security;
alter table public.rate_limit_events enable row level security;

revoke all on public.agreements        from anon, authenticated;
revoke all on public.rate_limit_events from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Private storage bucket for signature PNGs and signed PDFs
-- (storage.objects already has RLS enabled by Supabase; we add no policies,
-- so only the service role can read or write.)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agreements', 'agreements', false, 10485760, array['application/pdf', 'image/png'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Housekeeping: old rate-limit rows are useless after an hour.
-- (Optional) schedule with pg_cron:
--   select cron.schedule('purge-rate-limits', '0 * * * *',
--     $$delete from public.rate_limit_events where created_at < now() - interval '1 day'$$);
