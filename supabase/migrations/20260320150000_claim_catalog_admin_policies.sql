begin;

alter table public.claim_catalog enable row level security;

grant select, insert, update, delete on public.claim_catalog to authenticated;
grant select, insert, update, delete on public.claim_catalog to service_role;

drop policy if exists "dev claim_catalog write" on public.claim_catalog;

drop policy if exists "Admin read all claim_catalog" on public.claim_catalog;
create policy "Admin read all claim_catalog"
  on public.claim_catalog
  for select
  to authenticated
  using (public.current_user_is_admin());

drop policy if exists "Admin write claim_catalog" on public.claim_catalog;
create policy "Admin write claim_catalog"
  on public.claim_catalog
  for all
  to authenticated
  using (public.current_user_is_admin())
  with check (public.current_user_is_admin());

drop policy if exists "Service role full access claim_catalog" on public.claim_catalog;
create policy "Service role full access claim_catalog"
  on public.claim_catalog
  for all
  to service_role
  using (true)
  with check (true);

commit;
