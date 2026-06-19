-- Cority GovCon Scanner — Supabase schema
-- Run this once in Supabase → SQL Editor → New query → Run.

-- 1) Opportunities (one row per SAM.gov Notice ID = the dedup key)
create table if not exists opportunities (
  notice_id            text primary key,
  title                text,
  notice_type          text,
  department           text,
  office               text,
  naics                text,
  psc                  text,
  set_aside            text,
  posted_date          date,
  response_deadline    timestamptz,
  days_until_due       int,
  active               text,
  award_amount         numeric,
  awardee              text,
  awardee_location     text,
  award_number         text,
  award_date           date,
  place_of_performance text,
  contact_name         text,
  contact_email        text,
  contact_phone        text,
  relevance_score      int,
  matched_keywords     text,
  sam_link             text,
  description_link     text,
  first_seen           timestamptz default now(),
  status               text default 'New'
);
create index if not exists idx_opp_posted on opportunities (posted_date desc);
create index if not exists idx_opp_seen on opportunities (first_seen desc);

-- 2) Editable settings (single row, id = 1)
create table if not exists settings (
  id                  int primary key default 1,
  keywords            text,
  naics               text,
  lookback_days       int default 1,
  recipients          text default '',
  mode                text default 'send',   -- 'send' (email via Resend) or 'off'
  top_n               int default 5,
  max_pages_per_naics int default 5,
  updated_at          timestamptz default now()
);

insert into settings (id, keywords, naics)
values (
  1,
  'environmental, environmental management system, emissions, air quality, greenhouse gas, sustainability, esg, hazardous material, hazmat, waste management, remediation, spill, stormwater, environmental compliance, occupational health, industrial hygiene, medical surveillance, health surveillance, exposure monitoring, ergonomics, safety management, occupational safety, incident management, health and safety, ehs, environment health and safety, safety software, safety data sheet, sds, risk management software, quality management, quality assurance, iso 9001, nonconformance, corrective action, capa, audit management, compliance management',
  '541620, 541690, 562910, 621999, 541380, 511210, 541511, 541512, 541513, 541519'
)
on conflict (id) do nothing;

-- 3) Run history
create table if not exists runs (
  id             bigserial primary key,
  ran_at         timestamptz default now(),
  new_added      int,
  duplicates     int,
  awards         int,
  total          int,
  top_notice_ids text,
  notes          text
);

-- 4) Duplicate log (audit trail: nothing posted twice)
create table if not exists dedup_log (
  id          bigserial primary key,
  scan_at     timestamptz default now(),
  notice_id   text,
  title       text,
  reason      text,
  posted_date date
);

-- Note: the app uses the SERVICE ROLE key on the server, which bypasses RLS.
-- Tables are not exposed to the public anon key. Leave RLS default (off) unless
-- you intend to read these tables directly from a browser with the anon key.
