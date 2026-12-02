-- ════════════════════════════════════════════════════════════════════════════
-- 0018 · "Mi reporte": plantillas de reporte armadas por cada usuario
-- ════════════════════════════════════════════════════════════════════════════
-- Pedido del usuario (02/12/2026): que quien ve reportes (sobre todo el director) pueda armar
-- un PDF solo con los indicadores y gráficos que necesita, y guardarlo como plantilla para
-- reusarla (el período se elige al exportar).
--
-- Una plantilla guarda solo QUÉ bloques mostrar y en qué orden (identificadores como
-- "alertas.total" o "tarima.mapa_zonas"), nunca datos: los números se calculan al abrirla con
-- las mismas funciones reporte_* (y con los permisos de quien la abre).
--
-- Regla del proyecto: desde las apps solo se agrega (select + insert). Por eso cada vez que se
-- guarda una plantilla se agrega una VERSIÓN nueva, y "borrarla" es agregar una versión
-- marcada como borrada. public.mis_plantillas() devuelve la última versión de cada una.
-- Cada persona ve solo sus plantillas.

-- Bloques: una lista (hasta 60) de identificadores "modulo.bloque", por ejemplo "tarima.riesgo".
create or replace function privado.bloques_validos(b jsonb)
returns boolean language sql immutable set search_path = ''
as $$
  select jsonb_typeof(b) = 'array' and jsonb_array_length(b) <= 60
    and not exists (
      select 1 from jsonb_array_elements(b) e
      where jsonb_typeof(e) <> 'string' or (e #>> '{}') !~ '^[a-z]+\.[a-z0-9_]+$'
    )
$$;

create table public.plantillas_reporte (
  id         bigint generated always as identity primary key,
  plantilla  uuid not null,
  autor      uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  nombre     text not null check (char_length(btrim(nombre)) between 1 and 80),
  titulo     text not null default '' check (char_length(titulo) <= 120),
  bloques    jsonb not null default '[]'::jsonb check (privado.bloques_validos(bloques)),
  borrada    boolean not null default false,
  creado_en  timestamptz not null default now()
);
create index plantillas_reporte_autor_idx on public.plantillas_reporte (autor, plantilla, id desc);
comment on table public.plantillas_reporte is
  'Versiones de las plantillas de "Mi reporte" (qué bloques y en qué orden). Solo se agregan filas; la última versión de cada plantilla es la vigente.';

-- ¿La plantilla ya existe y es de otra persona? (mira todas las filas, no solo las visibles)
create or replace function privado.plantilla_de_otro(p uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.plantillas_reporte where plantilla = p and autor <> auth.uid())
$$;

revoke all on function privado.bloques_validos(jsonb), privado.plantilla_de_otro(uuid) from public, anon;
grant execute on function privado.bloques_validos(jsonb), privado.plantilla_de_otro(uuid) to authenticated;

alter table public.plantillas_reporte enable row level security;
revoke all on public.plantillas_reporte from anon, authenticated;
grant select, insert on public.plantillas_reporte to authenticated;

create policy "cada uno ve sus plantillas" on public.plantillas_reporte
  for select to authenticated
  using (autor = (select auth.uid()));

create policy "quien ve reportes guarda sus plantillas" on public.plantillas_reporte
  for insert to authenticated
  with check (
    autor = (select auth.uid())
    and ((select privado.puede_ver_reporte_alertas()) or (select privado.puede_ver_reporte_tarima()))
    -- Una plantilla es siempre del mismo autor: no se puede agregar versiones a la de otro.
    and not privado.plantilla_de_otro(plantilla)
  );

-- Última versión de cada plantilla propia que no esté borrada.
create or replace function public.mis_plantillas()
returns table (plantilla uuid, nombre text, titulo text, bloques jsonb, guardada timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select u.plantilla, u.nombre, u.titulo, u.bloques, u.creado_en
  from (
    select distinct on (p.plantilla) p.plantilla, p.nombre, p.titulo, p.bloques, p.borrada, p.creado_en
    from public.plantillas_reporte p
    where p.autor = (select auth.uid())
    order by p.plantilla, p.id desc
  ) u
  where not u.borrada
  order by lower(u.nombre)
$$;
revoke all on function public.mis_plantillas() from public, anon;
grant execute on function public.mis_plantillas() to authenticated;
