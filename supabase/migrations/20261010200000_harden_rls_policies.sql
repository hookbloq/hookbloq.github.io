-- ============================================================
-- harden_rls_policies
-- Restringe el acceso de usuarios autenticados a datos sensibles
-- al rol admin (is_admin()) y cierra el INSERT anon directo para
-- forzar el uso de las RPC (rate-limit / blacklist / dedup).
-- ============================================================

-- ---------- consultation_bookings ----------
drop policy if exists auth_select_consultation on public.consultation_bookings;
create policy auth_select_consultation on public.consultation_bookings
  for select to authenticated using (is_admin());

drop policy if exists auth_update_consultation on public.consultation_bookings;
create policy auth_update_consultation on public.consultation_bookings
  for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists auth_delete_consultation on public.consultation_bookings;
create policy auth_delete_consultation on public.consultation_bookings
  for delete to authenticated using (is_admin());

-- El insert publico ocurre solo via RPC create_consultation (SECURITY DEFINER).
drop policy if exists anon_insert_consultation on public.consultation_bookings;

-- ---------- contact_messages ----------
drop policy if exists messages_auth_select on public.contact_messages;
create policy messages_auth_select on public.contact_messages
  for select to authenticated using (is_admin());

-- El insert publico ocurre solo via RPC create_contact_message (SECURITY DEFINER).
drop policy if exists messages_anon_insert on public.contact_messages;

-- ---------- email_blacklist ----------
drop policy if exists auth_select_blacklist on public.email_blacklist;
create policy auth_select_blacklist on public.email_blacklist
  for select to authenticated using (is_admin());

drop policy if exists auth_insert_blacklist on public.email_blacklist;
create policy auth_insert_blacklist on public.email_blacklist
  for insert to authenticated with check (is_admin());

drop policy if exists auth_update_blacklist on public.email_blacklist;
create policy auth_update_blacklist on public.email_blacklist
  for update to authenticated using (is_admin()) with check (is_admin());

drop policy if exists auth_delete_blacklist on public.email_blacklist;
create policy auth_delete_blacklist on public.email_blacklist
  for delete to authenticated using (is_admin());

-- ---------- articles (borradores solo admin; anon sigue viendo publicados) ----------
drop policy if exists articles_auth_select on public.articles;
create policy articles_auth_select on public.articles
  for select to authenticated using (is_admin());

-- ---------- links (admin ve todo; anon solo activos) ----------
drop policy if exists links_auth_select on public.links;
create policy links_auth_select on public.links
  for select to authenticated using (is_admin());
