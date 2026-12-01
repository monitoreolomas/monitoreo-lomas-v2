-- ════════════════════════════════════════════════════════════════════════════
-- 0008 · Zona de vecinos y sirenas según la localidad de Novit, e historial de
--        sirenas con la hora real del cambio
-- ════════════════════════════════════════════════════════════════════════════
-- La función `sincronizar-novit` guarda la localidad tal como viene de Novit
-- (`localidad_novit`) y la base le asigna la zona (CGM):
--   1. si coincide con el nombre de una zona (sin importar tildes, mayúsculas ni espacios), o
--   2. si figura en `cgm_equivalencias` (por ejemplo, Novit dice "Lomas").
-- Si aparece una localidad nueva sin zona, se agrega una fila en `cgm_equivalencias`
-- desde el panel; se aplica en la próxima sincronización.

-- ── Equivalencias ──────────────────────────────────────────────────────────
create or replace function privado.normalizar_texto(texto text)
returns text language sql immutable set search_path = ''
as $$
  select nullif(
    regexp_replace(lower(translate(trim(texto), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')), '\s+', ' ', 'g'),
    ''
  )
$$;

create table public.cgm_equivalencias (
  texto_novit  text primary key check (texto_novit = privado.normalizar_texto(texto_novit)),
  cgm          text not null references public.cgm (nombre) on update cascade
);
comment on table public.cgm_equivalencias is
  'Nombres de localidad de Novit que no coinciden con el de la zona. texto_novit va en minúsculas y sin tildes.';

-- Las mismas equivalencias que se usaron para el histórico de alertas.
insert into public.cgm_equivalencias (texto_novit, cgm) values
  ('lomas', 'Lomas de Zamora'),
  ('budge', 'Ingeniero Budge'),
  ('ing. budge', 'Ingeniero Budge'),
  ('ing budge', 'Ingeniero Budge'),
  ('fiorito', 'Villa Fiorito'),
  ('centenario', 'Villa Centenario'),
  ('albertina', 'Villa Albertina'),
  ('lamadrid', 'Villa Lamadrid'),
  ('baron', 'Parque Barón');

alter table public.cgm_equivalencias enable row level security;
revoke all on public.cgm_equivalencias from anon, authenticated;
grant select on public.cgm_equivalencias to authenticated;
create policy "leer catálogo con perfil activo" on public.cgm_equivalencias
  for select to authenticated using (privado.rol_actual() is not null);

create or replace function privado.cgm_de_localidad(localidad text)
returns text language sql stable set search_path = ''
as $$
  select coalesce(
    (select c.nombre from public.cgm c
      where privado.normalizar_texto(c.nombre) = privado.normalizar_texto(localidad)),
    (select e.cgm from public.cgm_equivalencias e
      where e.texto_novit = privado.normalizar_texto(localidad))
  )
$$;

-- ── Asignación automática de la zona ───────────────────────────────────────
create or replace function privado.asignar_cgm()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.localidad_novit := nullif(trim(new.localidad_novit), '');
  new.cgm := privado.cgm_de_localidad(new.localidad_novit);
  return new;
end $$;

create trigger vecinos_asignar_cgm
  before insert or update on public.vecinos
  for each row execute function privado.asignar_cgm();

create trigger sirenas_asignar_cgm
  before insert or update on public.sirenas
  for each row execute function privado.asignar_cgm();

-- ── Historial de sirenas con la hora del cambio informada por Novit ────────
-- Reemplaza la versión de la 0004, que usaba la hora de la sincronización.
-- Usa fechaOnline / fechaOffline de Novit; si falta o no es creíble (futura o
-- anterior al tramo abierto), usa la hora actual.
create or replace function privado.registrar_cambio_sirena()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  momento timestamptz;
  desde_abierto timestamptz;
begin
  if tg_op = 'UPDATE' and new.online is not distinct from old.online then
    return new;
  end if;

  momento := case when new.online then new.ultima_vez_online else new.ultima_vez_offline end;
  select h.desde into desde_abierto
  from public.sirenas_historial h
  where h.sirena_id = new.novit_id and h.hasta is null;
  if momento is null or momento > now() or (desde_abierto is not null and momento < desde_abierto) then
    momento := now();
  end if;

  update public.sirenas_historial set hasta = momento
  where sirena_id = new.novit_id and hasta is null;
  insert into public.sirenas_historial (sirena_id, online, desde) values (new.novit_id, new.online, momento);
  return new;
end $$;

-- Ninguna de estas funciones se usa desde las apps. Los triggers corren como dueño
-- (security definer) porque la sincronización escribe como service_role, que no
-- tiene acceso al esquema privado.
revoke all on function privado.normalizar_texto(text), privado.cgm_de_localidad(text),
  privado.asignar_cgm(), privado.registrar_cambio_sirena() from public, anon, authenticated;

-- ── Resumen de cada sincronización ─────────────────────────────────────────
alter table public.sync_ejecuciones add column if not exists detalle text;
comment on column public.sync_ejecuciones.detalle is 'Resumen de la corrida (por ejemplo, cuántas sirenas cambiaron).';
