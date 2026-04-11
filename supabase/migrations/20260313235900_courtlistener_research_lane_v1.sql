begin;

create table if not exists public.settlement_source_runs (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  trigger_type text not null
    check (trigger_type in ('cron', 'manual', 'backfill')),
  started_at timestamptz not null default timezone('utc', now()),
  finished_at timestamptz null,
  status text not null default 'running'
    check (status in ('running', 'success', 'partial', 'failed')),
  fetched_count integer not null default 0 check (fetched_count >= 0),
  upserted_count integer not null default 0 check (upserted_count >= 0),
  skipped_count integer not null default 0 check (skipped_count >= 0),
  failed_count integer not null default 0 check (failed_count >= 0),
  error_summary text null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_settlement_source_runs_source_started
  on public.settlement_source_runs (source_name, started_at desc);

create table if not exists public.settlement_source_failures (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.settlement_source_runs(id) on delete cascade,
  source_record_key text null,
  source_url text null,
  error_code text null,
  error_message text null,
  occurred_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_settlement_source_failures_run
  on public.settlement_source_failures (run_id, occurred_at desc);

create table if not exists public.settlement_sources (
  id uuid primary key default gen_random_uuid(),
  claim_id text null references public.claim_catalog(claim_id) on delete set null,
  source_class text not null
    check (source_class in ('admin_site', 'court', 'regulator', 'manual', 'crawler')),
  source_name text not null,
  source_url text not null,
  source_record_key text not null,
  trust_score numeric(5,4) not null default 0.5
    check (trust_score >= 0 and trust_score <= 1),
  fetched_at timestamptz not null default timezone('utc', now()),
  raw_payload jsonb null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (source_name, source_record_key)
);

create index if not exists idx_settlement_sources_claim_id
  on public.settlement_sources (claim_id);

create index if not exists idx_settlement_sources_source_name
  on public.settlement_sources (source_name, fetched_at desc);

create or replace function public.touch_settlement_sources_updated_at()
returns trigger as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_settlement_sources_updated_at on public.settlement_sources;
create trigger trg_settlement_sources_updated_at
before update on public.settlement_sources
for each row execute function public.touch_settlement_sources_updated_at();

create table if not exists public.courtlistener_research_leads (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.settlement_source_runs(id) on delete cascade,
  backfill_queue_id uuid not null references public.hibp_settlement_backfill_queue(id) on delete cascade,
  claim_id text null references public.claim_catalog(claim_id) on delete set null,
  source_record_key text not null,
  hibp_name text not null,
  hibp_domain text null,
  search_query text not null,
  courtlistener_cluster_id bigint null,
  courtlistener_docket_id bigint null,
  case_name text not null,
  docket_number text null,
  court text null,
  court_id text null,
  date_filed date null,
  absolute_url text not null,
  snippet text null,
  confidence_score numeric(5,4) not null default 0
    check (confidence_score >= 0 and confidence_score <= 1),
  confidence_band text not null default 'low'
    check (confidence_band in ('high', 'medium', 'low')),
  match_reasons text[] not null default '{}',
  status text not null default 'pending_review'
    check (status in ('pending_review', 'seeded_aliases', 'seeded_claim', 'rejected')),
  raw_payload jsonb null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_courtlistener_research_leads_unique_source
  on public.courtlistener_research_leads (backfill_queue_id, source_record_key);

create index if not exists idx_courtlistener_research_leads_queue_confidence
  on public.courtlistener_research_leads (backfill_queue_id, confidence_score desc, created_at desc);

create index if not exists idx_courtlistener_research_leads_status
  on public.courtlistener_research_leads (status, created_at desc);

create or replace function public.touch_courtlistener_research_leads_updated_at()
returns trigger as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_courtlistener_research_leads_updated_at on public.courtlistener_research_leads;
create trigger trg_courtlistener_research_leads_updated_at
before update on public.courtlistener_research_leads
for each row execute function public.touch_courtlistener_research_leads_updated_at();

comment on table public.settlement_source_runs is
  'Operational run log for settlement ingestion connectors such as CourtListener.';

comment on table public.settlement_source_failures is
  'Per-record ingestion failures attached to a settlement source run.';

comment on table public.settlement_sources is
  'Canonical source-backed records for settlements and related legal leads.';

comment on table public.courtlistener_research_leads is
  'CourtListener research leads produced from unmapped HIBP incidents before claim-catalog promotion.';

commit;
