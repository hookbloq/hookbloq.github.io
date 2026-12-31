-- ============================================================
-- Endurece RPC publicas de formularios:
-- 1) IP confiable (cf-connecting-ip; fallback ultimo salto XFF)
-- 2) Limites de longitud en todos los campos
-- 3) Validacion de cf-ipcountry
-- Firma publica sin cambios; grants existentes se conservan.
-- ============================================================

create or replace function public.create_consultation(
  p_name text,
  p_email text,
  p_country text default null,
  p_phone text default null,
  p_company_name text default null,
  p_employee_count text default null,
  p_automation_type text default null,
  p_social_media text default null,
  p_current_automation text default null,
  p_referral_source text default null,
  p_urgency text default null,
  p_message text default null
)
returns table(tracking_id uuid)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_tracking_id uuid;
  v_name text := nullif(btrim(p_name), '');
  v_email text := nullif(lower(btrim(p_email)), '');
  v_headers json;
  v_client_inet inet;
  v_user_agent text;
  v_cf_country text;
  v_ip_count integer;
  v_domain text;
  v_in_blacklist boolean := false;
begin
  -- Validaciones basicas
  if v_name is null then
    raise exception 'El nombre es obligatorio' using errcode = '23502';
  end if;
  if v_email is null then
    raise exception 'El email es obligatorio' using errcode = '23502';
  end if;
  if v_email !~ '^[^@]+@[^@]+\.[^@]+$' then
    raise exception 'El email no es valido' using errcode = '23505';
  end if;
  if length(v_name) > 255 then
    raise exception 'El nombre es demasiado largo (max 255)' using errcode = '22001';
  end if;
  if length(v_email) > 255 then
    raise exception 'El email es demasiado largo (max 255)' using errcode = '22001';
  end if;

  -- Limites de longitud para todos los campos
  if char_length(coalesce(p_country, '')) > 100
     or char_length(coalesce(p_phone, '')) > 50
     or char_length(coalesce(p_company_name, '')) > 255
     or char_length(coalesce(p_employee_count, '')) > 100
     or char_length(coalesce(p_automation_type, '')) > 255
     or char_length(coalesce(p_social_media, '')) > 255
     or char_length(coalesce(p_current_automation, '')) > 255
     or char_length(coalesce(p_referral_source, '')) > 255
     or char_length(coalesce(p_urgency, '')) > 100
     or char_length(coalesce(p_message, '')) > 5000 then
    raise exception 'Uno o mas campos son demasiado largos' using errcode = '22001';
  end if;

  -- Captura de metadata de request.headers
  begin
    v_headers := current_setting('request.headers', true)::json;
  exception when others then
    v_headers := null;
  end;

  if v_headers is not null then
    -- IP confiable: Cloudflare fija cf-connecting-ip; fallback al ultimo salto XFF
    begin
      v_client_inet := nullif(btrim(coalesce(v_headers->>'cf-connecting-ip', '')), '')::inet;
    exception when others then
      v_client_inet := null;
    end;
    if v_client_inet is null then
      begin
        v_client_inet := nullif(
          btrim(regexp_replace(coalesce(v_headers->>'x-forwarded-for', ''), '^.*,', '')),
          ''
        )::inet;
      exception when others then
        v_client_inet := null;
      end;
    end if;

    v_user_agent := left(v_headers->>'user-agent', 500);
    v_cf_country := upper(btrim(coalesce(v_headers->>'cf-ipcountry', '')));
    if v_cf_country !~ '^[A-Z]{2}$' then
      v_cf_country := null;
    end if;
  end if;

  -- Rate limit: max 3 INSERTs por IP en 24h
  if v_client_inet is not null then
    select count(*) into v_ip_count
    from public.consultation_bookings
    where client_ip = v_client_inet
      and created_at > (now() - interval '24 hours');

    if v_ip_count >= 3 then
      raise exception 'Has alcanzado el limite de 3 consultas por dia desde tu IP. Intenta manana.'
        using errcode = 'P0002';
    end if;
  end if;

  -- Blacklist de dominios de email descartables
  v_domain := split_part(v_email, '@', 2);
  if v_domain is not null and v_domain <> '' then
    select exists(
      select 1 from public.email_blacklist
      where domain = v_domain
      limit 1
    ) into v_in_blacklist;

    if v_in_blacklist then
      raise exception 'No aceptamos correos de dominios temporales (@%). Usa un email real para que podamos contactarte.', v_domain
        using errcode = 'P0003';
    end if;
  end if;

  -- INSERT
  insert into public.consultation_bookings (
    name, email, country, phone, company_name, employee_count,
    automation_type, social_media, current_automation,
    referral_source, urgency, message,
    client_ip, user_agent, cf_country
  ) values (
    v_name, v_email,
    nullif(btrim(p_country), ''),
    nullif(btrim(p_phone), ''),
    nullif(btrim(p_company_name), ''),
    nullif(btrim(p_employee_count), ''),
    nullif(btrim(p_automation_type), ''),
    nullif(btrim(p_social_media), ''),
    nullif(btrim(p_current_automation), ''),
    nullif(btrim(p_referral_source), ''),
    nullif(btrim(p_urgency), ''),
    nullif(btrim(p_message), ''),
    v_client_inet,
    v_user_agent,
    v_cf_country
  )
  returning consultation_bookings.tracking_id into v_tracking_id;

  return query select v_tracking_id;
end;
$function$;


create or replace function public.create_contact_message(
  p_name text,
  p_email text,
  p_country text default null,
  p_phone text default null,
  p_message text default null
)
returns table(id bigint)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id bigint;
  v_name text := nullif(btrim(p_name), '');
  v_email text := nullif(lower(btrim(p_email)), '');
  v_headers json;
  v_client_inet inet;
  v_user_agent text;
  v_cf_country text;
  v_ip_count integer;
  v_domain text;
begin
  -- Validaciones basicas
  if v_name is null then
    raise exception 'El nombre es obligatorio' using errcode = '23502';
  end if;
  if v_email is null then
    raise exception 'El email es obligatorio' using errcode = '23502';
  end if;
  if v_email !~ '^[^@]+@[^@]+\.[^@]+$' then
    raise exception 'El email no es valido' using errcode = '23505';
  end if;
  if length(v_name) > 255 then
    raise exception 'El nombre es demasiado largo (max 255)' using errcode = '22001';
  end if;
  if length(v_email) > 255 then
    raise exception 'El email es demasiado largo (max 255)' using errcode = '22001';
  end if;

  -- Limites de longitud para todos los campos
  if char_length(coalesce(p_country, '')) > 100
     or char_length(coalesce(p_phone, '')) > 50
     or char_length(coalesce(p_message, '')) > 5000 then
    raise exception 'Uno o mas campos son demasiado largos' using errcode = '22001';
  end if;

  -- Duplicado por email en 30 minutos
  if exists (
    select 1 from public.contact_messages
    where email = v_email
      and created_at > (now() - interval '30 minutes')
    limit 1
  ) then
    raise exception 'Ya recibimos tu mensaje. Por favor espera 30 minutos antes de enviar otro.'
      using errcode = 'P0001';
  end if;

  -- Captura IP y metadata de request.headers
  begin
    v_headers := current_setting('request.headers', true)::json;
  exception when others then
    v_headers := null;
  end;

  if v_headers is not null then
    -- IP confiable: Cloudflare fija cf-connecting-ip; fallback al ultimo salto XFF
    begin
      v_client_inet := nullif(btrim(coalesce(v_headers->>'cf-connecting-ip', '')), '')::inet;
    exception when others then
      v_client_inet := null;
    end;
    if v_client_inet is null then
      begin
        v_client_inet := nullif(
          btrim(regexp_replace(coalesce(v_headers->>'x-forwarded-for', ''), '^.*,', '')),
          ''
        )::inet;
      exception when others then
        v_client_inet := null;
      end;
    end if;

    v_user_agent := left(v_headers->>'user-agent', 500);
    v_cf_country := upper(btrim(coalesce(v_headers->>'cf-ipcountry', '')));
    if v_cf_country !~ '^[A-Z]{2}$' then
      v_cf_country := null;
    end if;
  end if;

  -- Rate limit: max 5 mensajes por IP en 24h
  if v_client_inet is not null then
    select count(*) into v_ip_count
    from public.contact_messages
    where client_ip = v_client_inet
      and created_at > (now() - interval '24 hours');

    if v_ip_count >= 5 then
      raise exception 'Has alcanzado el limite de 5 mensajes por dia desde tu IP. Intenta manana o contactanos directamente por WhatsApp.'
        using errcode = 'P0002';
    end if;
  end if;

  -- Blacklist de dominios descartables
  v_domain := split_part(v_email, '@', 2);
  if v_domain is not null and v_domain <> '' then
    if exists (
      select 1 from public.email_blacklist
      where domain = v_domain
      limit 1
    ) then
      raise exception 'No aceptamos correos de dominios temporales (@%). Usa un email real para que podamos responderte.', v_domain
        using errcode = 'P0003';
    end if;
  end if;

  -- INSERT
  insert into public.contact_messages (
    name, email, phone, country, message, is_read,
    client_ip, user_agent, cf_country
  ) values (
    v_name, v_email,
    nullif(btrim(p_phone), ''),
    nullif(btrim(p_country), ''),
    nullif(btrim(p_message), ''),
    false,
    v_client_inet,
    v_user_agent,
    v_cf_country
  )
  returning contact_messages.id into v_id;

  return query select v_id;
end;
$function$;
