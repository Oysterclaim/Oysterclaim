-- Step 1B starter: track top unmapped HIBP breaches for settlement backfill.
-- This creates an operational queue so legal/research + engineering can
-- convert high-frequency breaches into verified settlement rows systematically.

begin;

create table if not exists public.hibp_settlement_backfill_queue (
  id uuid primary key default gen_random_uuid(),
  hibp_name text not null check (length(trim(hibp_name)) > 0),
  hibp_domain text null,
  hibp_pwn_count bigint not null check (hibp_pwn_count >= 0),
  hibp_rank_by_pwn integer not null check (hibp_rank_by_pwn > 0),
  status text not null default 'pending_research'
    check (status in (
      'pending_research',
      'researching',
      'verified_settlement_found',
      'no_active_settlement',
      'seeded_aliases',
      'seeded_forms'
    )),
  candidate_claim_id text null references public.claim_catalog(claim_id) on delete set null,
  source_url text null,
  notes text null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint hibp_backfill_queue_name_domain_unique unique (hibp_name, hibp_domain)
);

create index if not exists idx_hibp_backfill_queue_status_rank
  on public.hibp_settlement_backfill_queue (status, hibp_rank_by_pwn);

create index if not exists idx_hibp_backfill_queue_domain
  on public.hibp_settlement_backfill_queue (hibp_domain);

create or replace function public.touch_hibp_backfill_queue_updated_at()
returns trigger as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_hibp_backfill_queue_updated_at on public.hibp_settlement_backfill_queue;
create trigger trg_hibp_backfill_queue_updated_at
before update on public.hibp_settlement_backfill_queue
for each row execute function public.touch_hibp_backfill_queue_updated_at();

-- Seed from HIBP global breach corpus ranked by pwn count (snapshot: March 3, 2026).
-- Only unmapped top cohort is queued for Step 1B research.
insert into public.hibp_settlement_backfill_queue (
  hibp_name,
  hibp_domain,
  hibp_pwn_count,
  hibp_rank_by_pwn,
  status,
  notes
)
values
  ('SynthientCredentialStuffingThreatData', null, 1957476021, 1, 'pending_research', 'Top HIBP breach by pwn count; verify if claimable settlement path exists.'),
  ('Collection1', null, 772904991, 2, 'pending_research', 'Credential collection dataset; likely no direct claim path, requires legal validation.'),
  ('VerificationsIO', 'verifications.io', 763117241, 3, 'pending_research', null),
  ('OnlinerSpambot', null, 711477622, 4, 'pending_research', null),
  ('PDL', null, 622161052, 5, 'pending_research', null),
  ('ExploitIn', null, 593427119, 6, 'pending_research', null),
  ('Facebook', 'facebook.com', 509458528, 7, 'pending_research', null),
  ('AntiPublic', null, 457962538, 8, 'pending_research', null),
  ('RiverCityMedia', 'rivercitymediaonline.com', 393430309, 9, 'pending_research', null),
  ('TelegramCombolists', null, 361468099, 10, 'pending_research', null),
  ('MySpace', 'myspace.com', 359420698, 11, 'pending_research', null),
  ('AlienStealerLogs', null, 284132969, 12, 'pending_research', null),
  ('NotSOCRadar', null, 282478425, 13, 'pending_research', null),
  ('Wattpad', 'wattpad.com', 268765495, 14, 'pending_research', null),
  ('NetEase', '163.com', 234842089, 15, 'pending_research', null),
  ('Deezer', 'deezer.com', 229037936, 16, 'pending_research', null),
  ('Cit0day', 'cit0day.in', 226883414, 17, 'pending_research', null),
  ('Twitter200M', 'twitter.com', 211524284, 18, 'pending_research', null),
  ('SynthientStealerLogThreatData', null, 182962095, 19, 'pending_research', null),
  ('Zynga', 'zynga.com', 172869660, 20, 'pending_research', null),
  ('AdultFriendFinder2016', 'adultfriendfinder.com', 169746810, 21, 'pending_research', null),
  ('LinkedIn', 'linkedin.com', 164611595, 22, 'pending_research', null),
  ('Dubsmash', 'dubsmash.com', 161749950, 23, 'pending_research', null),
  ('Adobe', 'adobe.com', 152445165, 24, 'pending_research', null),
  ('MyFitnessPal', 'myfitnesspal.com', 143606147, 25, 'pending_research', null),
  ('Canva', 'canva.com', 137272116, 26, 'pending_research', null),
  ('NationalPublicData', null, 133957569, 27, 'pending_research', null),
  ('Exactis', 'exactis.com', 131577763, 28, 'pending_research', null),
  ('Apollo', 'apollo.io', 125929660, 29, 'pending_research', null),
  ('LinkedInScrape', 'linkedin.com', 125698496, 30, 'pending_research', null)
on conflict (hibp_name, hibp_domain) do update
set
  hibp_pwn_count = excluded.hibp_pwn_count,
  hibp_rank_by_pwn = excluded.hibp_rank_by_pwn,
  status = case
    when public.hibp_settlement_backfill_queue.status in ('seeded_aliases', 'seeded_forms') then public.hibp_settlement_backfill_queue.status
    else excluded.status
  end,
  notes = coalesce(public.hibp_settlement_backfill_queue.notes, excluded.notes),
  updated_at = timezone('utc', now());

comment on table public.hibp_settlement_backfill_queue is
  'Step 1B queue for converting high-frequency HIBP breaches into verified settlement mappings.';

commit;
