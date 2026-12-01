-- ════════════════════════════════════════════════════════════════════════════
-- 0002 · Catálogos (opciones de los formularios)
-- ════════════════════════════════════════════════════════════════════════════
-- Las tablas de datos referencian los catálogos por nombre, con
-- `on update cascade`: si se corrige un nombre acá, se corrige en todos los
-- registros. Para dar de baja una opción se usa `activo = false`, nunca delete.

create table public.cgm (
  nombre   text primary key,
  geojson  jsonb,              -- polígono de la zona para el mapa
  orden    smallint not null default 0,
  activo   boolean not null default true
);
comment on table public.cgm is 'Zonas (Centros de Gestión Municipal) de Lomas de Zamora.';

create table public.categorias_alerta (
  nombre  text primary key,
  orden   smallint not null default 0,
  activo  boolean not null default true
);

create table public.comisarias (
  nombre  text primary key,
  orden   smallint not null default 0,
  activo  boolean not null default true
);

create table public.categorias_tarima (
  nombre  text primary key,
  riesgo  smallint not null default 1 check (riesgo between 1 and 5),  -- peso para el índice de riesgo
  orden   smallint not null default 0,
  activo  boolean not null default true
);

create table public.subcategorias_tarima (
  categoria  text not null references public.categorias_tarima (nombre) on update cascade,
  nombre     text not null,
  orden      smallint not null default 0,
  activo     boolean not null default true,
  primary key (categoria, nombre)
);

-- ── Permisos: cualquier usuario con sesión y perfil activo puede leerlos ────
do $$
declare t text;
begin
  foreach t in array array['cgm', 'categorias_alerta', 'comisarias', 'categorias_tarima', 'subcategorias_tarima'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format(
      'create policy "leer catálogo con perfil activo" on public.%I for select to authenticated using (privado.rol_actual() is not null)',
      t
    );
  end loop;
end $$;
