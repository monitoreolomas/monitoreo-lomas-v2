-- ════════════════════════════════════════════════════════════════════════════
-- 0001 · Roles, perfiles y funciones de permisos
-- ════════════════════════════════════════════════════════════════════════════
-- Cada persona que usa las apps tiene una cuenta en Supabase Auth (la crea el
-- administrador) y una fila en `perfiles` con su rol. Los permisos de todas las
-- tablas se resuelven con las funciones de este archivo.
--
-- Inicio de sesión con usuario y contraseña, sin correos reales: la cuenta de
-- Auth usa el correo ficticio <usuario>@monitoreo-lomas.local y las apps
-- solo le piden al usuario su nombre de usuario.

-- Esquema privado: las funciones de permisos no se exponen por la API.
create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

create type public.rol_app as enum (
  'operador_alertas',
  'encargado_alertas',
  'operador_tarima',
  'encargado_tarima',
  'direccion',
  'admin'
);

create table public.perfiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  nombre      text not null check (length(trim(nombre)) > 0),
  rol         public.rol_app not null,
  activo      boolean not null default true,
  creado_en   timestamptz not null default now()
);
comment on table public.perfiles is 'Usuarios de las apps y su rol. Los crea el administrador.';

-- ── Funciones de permisos ──────────────────────────────────────────────────
-- security definer: leen `perfiles` aunque el usuario no tenga permiso directo.
-- Un perfil inactivo no tiene ningún permiso.

create or replace function privado.rol_actual()
returns public.rol_app
language sql stable security definer set search_path = ''
as $$
  select p.rol from public.perfiles p where p.id = auth.uid() and p.activo
$$;

create or replace function privado.puede_cargar_alertas()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(privado.rol_actual() in ('operador_alertas', 'encargado_alertas', 'admin'), false) $$;

create or replace function privado.puede_ver_reporte_alertas()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(privado.rol_actual() in ('encargado_alertas', 'direccion', 'admin'), false) $$;

create or replace function privado.puede_cargar_tarima()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(privado.rol_actual() in ('operador_tarima', 'encargado_tarima', 'admin'), false) $$;

create or replace function privado.puede_ver_reporte_tarima()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(privado.rol_actual() in ('encargado_tarima', 'direccion', 'admin'), false) $$;

create or replace function privado.es_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce(privado.rol_actual() = 'admin', false) $$;

-- Hoy y comienzo de mes en hora Argentina (la base corre en UTC).
create or replace function privado.hoy_ar()
returns date language sql stable set search_path = ''
as $$ select (now() at time zone 'America/Argentina/Buenos_Aires')::date $$;

create or replace function privado.inicio_mes_ar()
returns date language sql stable set search_path = ''
as $$ select date_trunc('month', now() at time zone 'America/Argentina/Buenos_Aires')::date $$;

revoke all on all functions in schema privado from public, anon;
grant execute on all functions in schema privado to authenticated;

-- ── Permisos de perfiles ───────────────────────────────────────────────────
alter table public.perfiles enable row level security;
revoke all on public.perfiles from anon, authenticated;
grant select on public.perfiles to authenticated;

-- Cada uno ve su propio perfil (las apps lo usan para saber qué mostrar).
-- El administrador ve todos. Altas y cambios: solo desde el panel de Supabase.
create policy "ver perfil propio o todos si es admin"
  on public.perfiles for select to authenticated
  using (id = auth.uid() or privado.es_admin());
