-- ============================================================================
-- Script SQL para Supabase: Grupos privados con PIN + Tabla `categories` + RPCs
-- ============================================================================

-- 1. Extensión para hashear PINs con bcrypt (en Supabase suele vivir en `extensions`)
create extension if not exists pgcrypto with schema extensions;

-- 2. Tabla de categorías normalizada (`id`, `name`)
create table if not exists public.categories (
  id smallint primary key,
  name text not null unique check (char_length(trim(name)) > 0)
);

insert into public.categories (id, name) values
  (1, 'Suave'),
  (2, 'Picante'),
  (3, 'Guarro')
on conflict (id) do nothing;

-- 3. Tabla de grupos con código fijo único y PIN hasheado
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9._-]{2,20}$'),
  pin_hash text not null,
  created_at timestamptz not null default now()
);

-- 4. Tabla de preguntas vinculada a `groups.id` y `categories.id`
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade,
  category_id smallint not null default 2 references public.categories(id),
  text text not null check (char_length(trim(text)) > 0),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- MIGRACIÓN AUTOMÁTICA SI YA TENÍAS `questions` DE VERSIONES ANTERIORES:
-- ============================================================================
alter table public.questions
  add column if not exists group_id uuid references public.groups(id) on delete cascade;

alter table public.questions
  add column if not exists category_id smallint references public.categories(id);

do $$
declare
  v_general_id uuid;
begin
  -- Vincular preguntas antiguas sin grupo a `general` (PIN 0000)
  if exists (select 1 from public.questions where group_id is null) then
    insert into public.groups (code, pin_hash)
    values ('general', extensions.crypt('0000', extensions.gen_salt('bf')))
    on conflict (code) do nothing;

    select id into v_general_id from public.groups where code = 'general';

    update public.questions
    set group_id = v_general_id
    where group_id is null;
  end if;

  -- Migrar la columna antigua `category` (text) a `category_id` (smallint) si existe
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'questions'
      and column_name = 'category'
  ) then
    execute $sql$
      update public.questions
      set category_id = case lower(trim(category))
        when 'suave' then 1
        when 'guarro' then 3
        else 2
      end
      where category_id is null
    $sql$;

    alter table public.questions drop column category;
  end if;
end $$;

update public.questions
set category_id = 2
where category_id is null;

alter table public.questions
  alter column group_id set not null;

alter table public.questions
  alter column category_id set default 2;

alter table public.questions
  alter column category_id set not null;

create index if not exists questions_group_id_created_idx
  on public.questions (group_id, created_at desc);

-- ============================================================================
-- 5. SEGURIDAD REAL: Bloquear acceso directo a las tablas para `anon` / `authenticated`
-- ============================================================================
alter table public.categories enable row level security;
alter table public.groups enable row level security;
alter table public.questions enable row level security;

drop policy if exists "Permitir lectura pública de preguntas" on public.questions;
drop policy if exists "Permitir creación pública de preguntas" on public.questions;
drop policy if exists "Permitir actualización pública de preguntas" on public.questions;
drop policy if exists "Permitir borrado público de preguntas" on public.questions;

revoke all on table public.categories from anon, authenticated;
revoke all on table public.groups from anon, authenticated;
revoke all on table public.questions from anon, authenticated;

-- ============================================================================
-- 6. FUNCIONES RPC SEGURAS (SECURITY DEFINER)
-- ============================================================================

drop function if exists public.get_categories();
drop function if exists public.get_group_questions(text, text);
drop function if exists public.add_group_question(text, text, text);
drop function if exists public.add_group_question(text, text, text, text);
drop function if exists public.add_group_question(text, text, text, smallint);
drop function if exists public.update_group_question(text, text, uuid, text);
drop function if exists public.update_group_question(text, text, uuid, text, text);
drop function if exists public.update_group_question(text, text, uuid, text, smallint);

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

-- Listar categorías disponibles
create or replace function public.get_categories()
returns table (id smallint, name text)
language sql
security definer
set search_path = public, extensions
as $$
  select c.id, c.name
  from public.categories c
  order by c.id asc;
$$;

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

-- Obtener preguntas del grupo (incluye `category_id`)
create or replace function public.get_group_questions(p_code text, p_pin text)
returns table (id uuid, text text, category_id smallint, created_at timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_group_id uuid;
begin
  v_group_id := public._resolve_group_id(p_code, p_pin);

  return query
  select q.id, q.text, q.category_id, q.created_at
  from public.questions q
  where q.group_id = v_group_id
  order by q.created_at desc;
end;
$$;

-- Añadir pregunta al grupo con `category_id`
create or replace function public.add_group_question(
  p_code text,
  p_pin text,
  p_text text,
  p_category_id smallint default 2
)
returns table (id uuid, text text, category_id smallint, created_at timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_group_id uuid;
  v_clean_text text := trim(coalesce(p_text, ''));
  v_category_id smallint := coalesce(p_category_id, 2);
begin
  v_group_id := public._resolve_group_id(p_code, p_pin);

  if char_length(v_clean_text) = 0 then
    raise exception 'EMPTY_TEXT';
  end if;

  if not exists (select 1 from public.categories c where c.id = v_category_id) then
    raise exception 'INVALID_CATEGORY';
  end if;

  return query
  insert into public.questions (group_id, text, category_id)
  values (v_group_id, v_clean_text, v_category_id)
  returning questions.id, questions.text, questions.category_id, questions.created_at;
end;
$$;

-- Editar pregunta del grupo (texto y `category_id`)
create or replace function public.update_group_question(
  p_code text,
  p_pin text,
  p_question_id uuid,
  p_text text,
  p_category_id smallint default 2
)
returns table (id uuid, text text, category_id smallint, created_at timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_group_id uuid;
  v_clean_text text := trim(coalesce(p_text, ''));
  v_category_id smallint := coalesce(p_category_id, 2);
begin
  v_group_id := public._resolve_group_id(p_code, p_pin);

  if char_length(v_clean_text) = 0 then
    raise exception 'EMPTY_TEXT';
  end if;

  if not exists (select 1 from public.categories c where c.id = v_category_id) then
    raise exception 'INVALID_CATEGORY';
  end if;

  return query
  update public.questions q
  set text = v_clean_text,
      category_id = v_category_id
  where q.id = p_question_id
    and q.group_id = v_group_id
  returning q.id, q.text, q.category_id, q.created_at;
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
grant execute on function public.get_categories() to anon, authenticated;
grant execute on function public.create_group(text, text) to anon, authenticated;
grant execute on function public.verify_group_access(text, text) to anon, authenticated;
grant execute on function public.get_group_questions(text, text) to anon, authenticated;
grant execute on function public.add_group_question(text, text, text, smallint) to anon, authenticated;
grant execute on function public.update_group_question(text, text, uuid, text, smallint) to anon, authenticated;
grant execute on function public.delete_group_question(text, text, uuid) to anon, authenticated;
