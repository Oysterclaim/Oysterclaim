begin;

with ranked as (
  select
    id,
    row_number() over (
      partition by lower(trim(hibp_name)), coalesce(lower(trim(hibp_domain)), '')
      order by
        case status
          when 'seeded_forms' then 1
          when 'verified_settlement_found' then 2
          when 'seeded_aliases' then 3
          when 'researching' then 4
          when 'no_active_settlement' then 5
          else 6
        end,
        updated_at desc,
        created_at desc
    ) as rn
  from public.hibp_settlement_backfill_queue
)
delete from public.hibp_settlement_backfill_queue q
using ranked
where q.id = ranked.id
  and ranked.rn > 1;

create unique index if not exists idx_hibp_backfill_queue_name_domain_nullsafe
  on public.hibp_settlement_backfill_queue (lower(trim(hibp_name)), coalesce(lower(trim(hibp_domain)), ''));

commit;
