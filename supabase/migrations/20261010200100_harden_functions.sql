-- ============================================================
-- harden_functions
-- 1) Fija search_path de funciones trigger.
-- 2) Revoca EXECUTE a PUBLIC y otorga permisos de minimo privilegio.
-- 3) Quita TRUNCATE a anon/authenticated (defensa en profundidad).
-- Las funciones de la app local de clipboard quedan fuera de alcance.
-- ============================================================

-- ---------- search_path ----------
alter function public.set_updated_at() set search_path = '';

-- ---------- revocar EXECUTE a PUBLIC en todas las funciones publicas propias ----------
revoke execute on function public.create_consultation(text, text, text, text, text, text, text, text, text, text, text, text) from public;
revoke execute on function public.create_contact_message(text, text, text, text, text) from public;
revoke execute on function public.get_consultation_status(uuid) from public;
revoke execute on function public.check_duplicate_consultation() from public;
revoke execute on function public.is_admin() from public;
revoke execute on function public.set_updated_at() from public;
revoke execute on function public.set_updated_at_blacklist() from public;
revoke execute on function public.set_updated_at_consultation() from public;

-- ---------- grants explicitos (API publica intencional) ----------
grant execute on function public.create_consultation(text, text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated, service_role;
grant execute on function public.create_contact_message(text, text, text, text, text) to anon, authenticated, service_role;
grant execute on function public.get_consultation_status(uuid) to anon, authenticated, service_role;

-- is_admin() lo invocan las politicas RLS de anon/authenticated.
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- NOTA: check_duplicate_consultation(), set_updated_at(),
-- set_updated_at_blacklist() y set_updated_at_consultation() quedan sin
-- EXECUTE para roles de cliente: solo las invocan triggers/RPC internas.

-- ---------- quitar TRUNCATE a roles de cliente ----------
revoke truncate on all tables in schema public from anon, authenticated;
