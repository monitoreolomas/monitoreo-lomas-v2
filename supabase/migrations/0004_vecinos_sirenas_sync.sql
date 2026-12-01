-- ════════════════════════════════════════════════════════════════════════════
-- 0004 · Vecinos, sirenas y registro de sincronizaciones
-- ════════════════════════════════════════════════════════════════════════════
-- Estas tablas las escriben solo las tareas automáticas (con la clave de
-- servicio, que nunca sale de Supabase). Las apps solo leen.

-- ── Vecinos ────────────────────────────────────────────────────────────────
-- Sin nombre, email, DNI, teléfono ni dirección (Ley 25.326: datos mínimos).
create table public.vecinos (
  novit_id         text primary key,     -- identificador interno de Novit, para actualizar sin duplicar
  anio_nacimiento  smallint check (anio_nacimiento between 1900 and 2100),
  sexo             text check (sexo in ('Masculino', 'Femenino')),
  cgm              text references public.cgm (nombre) on update cascade,
  localidad_novit  text,                 -- nombre tal como viene de Novit, para revisar equivalencias
  barrio           text,
  dni_escaneado    boolean not null default false,
  plataforma       text,                 -- android, ios, web
  activo           boolean not null default true,
  fecha_alta       timestamptz,
  sincronizado_en  timestamptz not null default now()
);
create index vecinos_cgm_idx on public.vecinos (cgm) where activo;
create index vecinos_alta_idx on public.vecinos (fecha_alta);

-- ── Sirenas: estado actual ─────────────────────────────────────────────────
create table public.sirenas (
  novit_id             text primary key,
  chip_id              text,
  modelo               text,
  cgm                  text references public.cgm (nombre) on update cascade,
  localidad_novit      text,
  direccion            text,
  lat                  double precision,
  lng                  double precision,
  online               boolean not null default false,
  activa               boolean not null default true,
  rssi                 smallint,
  error_sd             boolean not null default false,
  error_actualizacion  boolean not null default false,
  ultima_vez_online    timestamptz,
  ultima_vez_offline   timestamptz,
  sincronizado_en      timestamptz not null default now()
);
create index sirenas_cgm_idx on public.sirenas (cgm);

-- ── Sirenas: historial de cambios de estado ────────────────────────────────
-- Un tramo por cada período online u offline. El tramo abierto tiene hasta = null.
-- Permite calcular la disponibilidad (% de tiempo online) de cada sirena.
create table public.sirenas_historial (
  id         bigint generated always as identity primary key,
  sirena_id  text not null references public.sirenas (novit_id) on delete cascade,
  online     boolean not null,
  desde      timestamptz not null,
  hasta      timestamptz,
  constraint tramo_valido check (hasta is null or hasta >= desde)
);
create index sirenas_hist_idx on public.sirenas_historial (sirena_id, desde);
create unique index sirenas_hist_un_abierto on public.sirenas_historial (sirena_id) where hasta is null;

-- La base registra los cambios sola: la tarea de sincronización solo actualiza `sirenas`.
create or replace function privado.registrar_cambio_sirena()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.sirenas_historial (sirena_id, online, desde) values (new.novit_id, new.online, now());
  elsif new.online is distinct from old.online then
    update public.sirenas_historial set hasta = now() where sirena_id = new.novit_id and hasta is null;
    insert into public.sirenas_historial (sirena_id, online, desde) values (new.novit_id, new.online, now());
  end if;
  return new;
end $$;

create trigger sirenas_registrar_cambio
  after insert or update of online on public.sirenas
  for each row execute function privado.registrar_cambio_sirena();

-- ── Registro de sincronizaciones ───────────────────────────────────────────
-- Cada ejecución de una tarea automática deja una fila. El reporte la usa para
-- mostrar "datos actualizados a las…" o un aviso si la última falló.
create table public.sync_ejecuciones (
  id             bigint generated always as identity primary key,
  tarea          text not null check (tarea in ('vecinos', 'sirenas')),
  inicio         timestamptz not null default now(),
  fin            timestamptz,
  estado         text not null default 'en_curso' check (estado in ('en_curso', 'ok', 'error')),
  filas          integer,
  mensaje_error  text
);
create index sync_tarea_inicio_idx on public.sync_ejecuciones (tarea, inicio desc);

-- ── Permisos: solo lectura, y solo para quienes ven el reporte de alertas ──
do $$
declare t text;
begin
  foreach t in array array['vecinos', 'sirenas', 'sirenas_historial', 'sync_ejecuciones'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format(
      'create policy "reporte de alertas puede leer" on public.%I for select to authenticated using (privado.puede_ver_reporte_alertas())',
      t
    );
  end loop;
end $$;

-- Estado de sirenas en vivo: el reporte recibe los cambios al instante (Supabase Realtime).
alter publication supabase_realtime add table public.sirenas;
