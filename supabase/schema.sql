-- ============================================================================
-- Script SQL para Supabase: Grupos privados con PIN hasheado + RPCs (Opción 1)
-- ============================================================================

-- 1. Extensión para hashear PINs con bcrypt (en Supabase suele vivir en `extensions`)
create extension if not exists pgcrypto with schema extensions;

-- 2. Tabla de grupos con código fijo único y PIN hasheado
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9._-]{2,20}$'),
  pin_hash text not null,
  created_at timestamptz not null default now()
);

-- 3. Tabla de preguntas vinculada a `groups.id`
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade,
  text text not null check (char_length(trim(text)) > 0),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- MIGRACIÓN AUTOMÁTICA SI YA TENÍAS `questions` DE LA VERSIÓN ANTERIOR:
-- Añade `group_id` si no existía y vincula preguntas antiguas a un grupo `general`
-- con PIN por defecto `0000` (puedes cambiarlo o borrarlo después).
-- ============================================================================
alter table public.questions
  add column if not exists group_id uuid references public.groups(id) on delete cascade;

do $$
declare
  v_general_id uuid;
begin
  if exists (select 1 from public.questions where group_id is null) then
    insert into public.groups (code, pin_hash)
    values ('general', extensions.crypt('0000', extensions.gen_salt('bf')))
    on conflict (code) do nothing;

    select id into v_general_id from public.groups where code = 'general';

    update public.questions
    set group_id = v_general_id
    where group_id is null;
  end if;
end $$;

alter table public.questions
  alter column group_id set not null;

create index if not exists questions_group_id_created_idx
  on public.questions (group_id, created_at desc);

-- ============================================================================
-- 4. SEGURIDAD REAL: Bloquear acceso directo a las tablas para `anon` / `authenticated`
-- Nadie podrá hacer SELECT/INSERT/UPDATE/DELETE directo con la anon key.
-- ============================================================================
alter table public.groups enable row level security;
alter table public.questions enable row level security;

drop policy if exists "Permitir lectura pública de preguntas" on public.questions;
drop policy if exists "Permitir creación pública de preguntas" on public.questions;
drop policy if exists "Permitir actualización pública de preguntas" on public.questions;
drop policy if exists "Permitir borrado público de preguntas" on public.questions;

revoke all on table public.groups from anon, authenticated;
revoke all on table public.questions from anon, authenticated;

-- ============================================================================
-- 5. FUNCIONES RPC SEGURAS (SECURITY DEFINER)
-- Verifican el código + PIN hasheado dentro de PostgreSQL antes de operar.
-- ============================================================================

-- Helper interno para validar credenciales y devolver el group_id
create or replace function public._resolve_group_id(p_code text, p_pin text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := lower(trim(coalesce(p_code, '')));
  v_pin text := trim(coalesce(p_pin, ''));
  v_group_id uuid;
begin
  select g.id
    into v_group_id
  from public.groups g
  where g.code = v_code
    and g.pin_hash = extensions.crypt(v_pin, g.pin_hash);

  if v_group_id is null then
    raise exception 'INVALID_CREDENTIALS';
  end if;

  return v_group_id;
end;
$$;

revoke all on function public._resolve_group_id(text, text) from public, anon, authenticated;

-- Crear un grupo nuevo (falla con GROUP_EXISTS si el código ya está cogido)
create or replace function public.create_group(p_code text, p_pin text)
returns table (id uuid, code text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := lower(trim(coalesce(p_code, '')));
  v_pin text := trim(coalesce(p_pin, ''));
begin
  if v_code !~ '^[a-z0-9._-]{2,20}$' then
    raise exception 'INVALID_CODE';
  end if;

  if v_pin !~ '^[0-9]{4,6}$' then
    raise exception 'INVALID_PIN';
  end if;

  if exists (select 1 from public.groups g where g.code = v_code) then
    raise exception 'GROUP_EXISTS';
  end if;

  return query
  insert into public.groups (code, pin_hash)
  values (v_code, extensions.crypt(v_pin, extensions.gen_salt('bf')))
  returning groups.id, groups.code;
end;
$$;

-- Verificar acceso a un grupo existente (Unirse)
create or replace function public.verify_group_access(p_code text, p_pin text)
returns table (id uuid, code text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_group_id uuid;
begin
  v_group_id := public._resolve_group_id(p_code, p_pin);

  return query
  select g.id, g.code
  from public.groups g
  where g.id = v_group_id;
end;
$$;

-- Obtener preguntas del grupo
create or replace function public.get_group_questions(p_code text, p_pin text)
returns table (id uuid, text text, created_at timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_group_id uuid;
begin
  v_group_id := public._resolve_group_id(p_code, p_pin);

  return query
  select q.id, q.text, q.created_at
  from public.questions q
  where q.group_id = v_group_id
  order by q.created_at desc;
end;
$$;

-- Añadir pregunta al grupo
create or replace function public.add_group_question(p_code text, p_pin text, p_text text)
returns table (id uuid, text text, created_at timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_group_id uuid;
  v_clean_text text := trim(coalesce(p_text, ''));
begin
  v_group_id := public._resolve_group_id(p_code, p_pin);

  if char_length(v_clean_text) = 0 then
    raise exception 'EMPTY_TEXT';
  end if;

  return query
  insert into public.questions (group_id, text)
  values (v_group_id, v_clean_text)
  returning questions.id, questions.text, questions.created_at;
end;
$$;

-- Editar pregunta del grupo
create or replace function public.update_group_question(
  p_code text,
  p_pin text,
  p_question_id uuid,
  p_text text
)
returns table (id uuid, text text, created_at timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_group_id uuid;
  v_clean_text text := trim(coalesce(p_text, ''));
begin
  v_group_id := public._resolve_group_id(p_code, p_pin);

  if char_length(v_clean_text) = 0 then
    raise exception 'EMPTY_TEXT';
  end if;

  return query
  update public.questions q
  set text = v_clean_text
  where q.id = p_question_id
    and q.group_id = v_group_id
  returning q.id, q.text, q.created_at;
end;
$$;

-- Eliminar pregunta del grupo
create or replace function public.delete_group_question(
  p_code text,
  p_pin text,
  p_question_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_group_id uuid;
  v_deleted integer;
begin
  v_group_id := public._resolve_group_id(p_code, p_pin);

  delete from public.questions q
  where q.id = p_question_id
    and q.group_id = v_group_id;

  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

-- Permisos de ejecución únicamente sobre las RPC públicas
grant usage on schema public to anon, authenticated;
grant execute on function public.create_group(text, text) to anon, authenticated;
grant execute on function public.verify_group_access(text, text) to anon, authenticated;
grant execute on function public.get_group_questions(text, text) to anon, authenticated;
grant execute on function public.add_group_question(text, text, text) to anon, authenticated;
grant execute on function public.update_group_question(text, text, uuid, text) to anon, authenticated;
grant execute on function public.delete_group_question(text, text, uuid) to anon, authenticated;
