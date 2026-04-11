begin;

insert into public.hibp_settlement_backfill_queue (
  hibp_name,
  hibp_domain,
  hibp_pwn_count,
  hibp_rank_by_pwn,
  status,
  notes
)
values
  ('QuestionPro', 'questionpro.com', 22229637, 9001, 'pending_research', 'Seeded from live HIBP debug on 2026-03-14. Unmapped in Claimly but plausibly researchable.'),
  ('Trello', 'trello.com', 15111945, 9002, 'pending_research', 'Seeded from live HIBP debug on 2026-03-14. Unmapped in Claimly and may need entity/case research.'),
  ('Zacks2024', 'zacks.com', 11994223, 9003, 'pending_research', 'Seeded from live HIBP debug on 2026-03-14. Unmapped in Claimly and likely worth direct settlement research.'),
  ('WIRED', 'wired.com', 2364431, 9004, 'pending_research', 'Seeded from live HIBP debug on 2026-03-14. Unmapped in Claimly; verify if any actionable settlement path exists.'),
  ('Instagram', 'instagram.com', 6215150, 9005, 'pending_research', 'Seeded from live HIBP debug on 2026-03-14. Check Meta-related entity coverage versus active claim pathways.'),
  ('UnderArmour', 'underarmour.com', 72742892, 9006, 'pending_research', 'Seeded from live HIBP debug on 2026-03-14. Unmapped in Claimly but likely researchable.'),
  ('Eye4Fraud', 'eye4fraud.com', 16000591, 9007, 'pending_research', 'Seeded from live HIBP debug on 2026-03-14. Unmapped in Claimly; check for claimable settlement status.'),
  ('Earth2', 'earth2.io', 420961, 9008, 'pending_research', 'Seeded from live HIBP debug on 2026-03-14. Lower-scale but explicit unmapped breach worth triage.'),
  ('1win', '1win.com', 96166543, 9009, 'pending_research', 'Seeded from live HIBP debug on 2026-03-14. Unmapped in Claimly and likely needs legal/research review.')
on conflict (hibp_name, hibp_domain) do update
set
  notes = coalesce(public.hibp_settlement_backfill_queue.notes, excluded.notes),
  updated_at = timezone('utc', now());

commit;
