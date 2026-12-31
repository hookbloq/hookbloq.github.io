-- Hardening de tablas IG con RLS desactivado (token de Instagram y memoria de chat)
alter table public.hookbloq_ig_tokens enable row level security;
alter table public.hookbloq_ig_chat_memory enable row level security;

-- Sin acceso para roles de la API: solo dueno/conexion directa (n8n)
revoke all on table public.hookbloq_ig_tokens from anon, authenticated, public;
revoke all on table public.hookbloq_ig_chat_memory from anon, authenticated, public;

comment on table public.hookbloq_ig_tokens is 'Tokens IG - acceso solo service_role/Postgres directo; RLS forzada por seguridad';
comment on table public.hookbloq_ig_chat_memory is 'Memoria de chat IG - acceso solo service_role/Postgres directo; RLS forzada por seguridad';
