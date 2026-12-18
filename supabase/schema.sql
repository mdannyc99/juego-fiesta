-- ============================================================================
-- Script SQL para Supabase: Tabla `questions` + Políticas RLS públicas (MVP)
-- ============================================================================

-- 1. Crear la tabla `questions`
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(trim(text)) > 0),
  created_at timestamptz not null default now()
);

-- Índice para ordenar rápidamente por fecha de creación descendente
create index if not exists questions_created_at_idx
  on public.questions (created_at desc);

-- 2. Permisos de tabla para los roles públicos de la API (necesario si no se activó "Grant API access automatically")
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.questions to anon, authenticated;

-- 3. Habilitar Row Level Security (RLS)
alter table public.questions enable row level security;

-- 4. Políticas públicas para el MVP sin autenticación (rol anon / authenticated)
create policy "Permitir lectura pública de preguntas"
  on public.questions
  for select
  to anon, authenticated
  using (true);

create policy "Permitir creación pública de preguntas"
  on public.questions
  for insert
  to anon, authenticated
  with check (char_length(trim(text)) > 0);

create policy "Permitir actualización pública de preguntas"
  on public.questions
  for update
  to anon, authenticated
  using (true)
  with check (char_length(trim(text)) > 0);

create policy "Permitir borrado público de preguntas"
  on public.questions
  for delete
  to anon, authenticated
  using (true);

-- (Opcional) Preguntas iniciales de ejemplo para probar el mazo al instante:
-- insert into public.questions (text) values
--   ('¿Cuál ha sido tu mayor locura en una noche de fiesta que nadie de aquí sabe?'),
--   ('¿A quién de este grupo le darías tu móvil desbloqueado durante 10 minutos y a quién ni loco?'),
--   ('Cuenta un secreto o un "tierra trágame" romántico que todavía te dé vergüenza.');
