-- ════════════════════════════════════════════════════════════════════════════
-- 0003 · Alertas y novedades de Tarima
-- ════════════════════════════════════════════════════════════════════════════
-- Reglas:
--   · Desde las apps solo se puede AGREGAR. No hay permiso de editar ni borrar.
--   · Las correcciones las hace el administrador desde el panel de Supabase,
--     preferentemente anulando (anulada = true + motivo) en lugar de borrar.
--   · Quién cargó y cuándo lo completa la base; la app no puede falsearlo.
--   · No se aceptan fechas ni horas futuras.

create table public.alertas (
  id                      bigint generated always as identity primary key,
  fecha                   date not null,
  horario                 time not null,
  tipo                    text not null check (tipo in ('WhatsApp', 'Botmarket', 'Sistema')),
  categoria               text not null references public.categorias_alerta (nombre) on update cascade,
  categoria_original      text,          -- si Novit la reclasificó
  cgm                     text references public.cgm (nombre) on update cascade,  -- null = sin zona
  estado                  text,          -- estado en Novit (solo histórico)
  prioridad               text,          -- categoría de prioridad en Novit (NORMAL, etc.)
  prioridad_nivel         smallint,
  tiempo_respuesta_seg    integer check (tiempo_respuesta_seg >= 0),
  tiempo_resolucion_seg   integer check (tiempo_resolucion_seg >= 0),
  origen                  text not null default 'manual' check (origen in ('historico', 'manual')),
  huella                  text unique,   -- evita importar dos veces la misma fila del histórico
  cargado_por             uuid references public.perfiles (id),
  cargado_en              timestamptz not null default now(),
  anulada                 boolean not null default false,
  motivo_anulacion        text,
  anulada_por             uuid references public.perfiles (id),
  anulada_en              timestamptz,
  constraint anulacion_con_motivo check (not anulada or length(trim(coalesce(motivo_anulacion, ''))) > 0)
);
comment on table public.alertas is 'Alertas de Sistema, WhatsApp y Botmarket. Histórico de Novit + carga manual.';

create index alertas_fecha_idx     on public.alertas (fecha);
create index alertas_cat_fecha_idx on public.alertas (categoria, fecha);
create index alertas_cgm_fecha_idx on public.alertas (cgm, fecha);

create table public.tarima_novedades (
  id                bigint generated always as identity primary key,
  fecha             date not null,
  horario           time not null,
  categoria         text not null references public.categorias_tarima (nombre) on update cascade,
  subcategoria      text not null,
  comisaria         text not null references public.comisarias (nombre) on update cascade,
  cgm               text references public.cgm (nombre) on update cascade,
  se_ve_por_camara  boolean not null,
  numero_camara     text,
  origen            text not null default 'manual' check (origen in ('historico', 'manual')),
  huella            text unique,
  cargado_por       uuid references public.perfiles (id),
  cargado_en        timestamptz not null default now(),
  anulada           boolean not null default false,
  motivo_anulacion  text,
  anulada_por       uuid references public.perfiles (id),
  anulada_en        timestamptz,
  constraint subcategoria_valida foreign key (categoria, subcategoria)
    references public.subcategorias_tarima (categoria, nombre) on update cascade,
  constraint anulacion_con_motivo check (not anulada or length(trim(coalesce(motivo_anulacion, ''))) > 0)
);
comment on table public.tarima_novedades is 'Novedades del Centro de Operaciones (Tarima). Histórico del Google Sheet + carga manual.';

create index tarima_fecha_idx     on public.tarima_novedades (fecha);
create index tarima_cat_fecha_idx on public.tarima_novedades (categoria, fecha);
create index tarima_com_fecha_idx on public.tarima_novedades (comisaria, fecha);

-- ── Control de la carga desde las apps ─────────────────────────────────────
-- Si el insert viene de un usuario de las apps (auth.uid() no es null), la base
-- fija quién y cuándo, marca origen manual y rechaza fechas futuras.
-- Las importaciones del histórico corren como administrador de la base y no pasan por acá.
create or replace function privado.controlar_carga()
returns trigger language plpgsql set search_path = ''
as $$
declare
  ahora_ar timestamp := now() at time zone 'America/Argentina/Buenos_Aires';
begin
  if auth.uid() is null then
    return new;
  end if;
  if (new.fecha + new.horario) > ahora_ar + interval '5 minutes' then
    raise exception 'La fecha y hora no pueden ser futuras (% %).', new.fecha, new.horario
      using errcode = 'check_violation';
  end if;
  new.cargado_por      := auth.uid();
  new.cargado_en       := now();
  new.origen           := 'manual';
  new.huella           := null;
  new.anulada          := false;
  new.motivo_anulacion := null;
  new.anulada_por      := null;
  new.anulada_en       := null;
  return new;
end $$;

create trigger alertas_controlar_carga
  before insert on public.alertas
  for each row execute function privado.controlar_carga();

-- Tarima: además, los campos que solo existen en Novit no se cargan a mano.
create trigger tarima_controlar_carga
  before insert on public.tarima_novedades
  for each row execute function privado.controlar_carga();

-- Alertas: los campos que solo vienen de Novit (estado, tiempos, prioridad)
-- no se pueden cargar a mano.
create or replace function privado.limpiar_campos_novit()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.estado := null; new.prioridad := null; new.prioridad_nivel := null;
    new.tiempo_respuesta_seg := null; new.tiempo_resolucion_seg := null;
    new.categoria_original := null;
  end if;
  return new;
end $$;

create trigger alertas_limpiar_campos_novit
  before insert on public.alertas
  for each row execute function privado.limpiar_campos_novit();

-- ── Permisos ───────────────────────────────────────────────────────────────
alter table public.alertas enable row level security;
alter table public.tarima_novedades enable row level security;

revoke all on public.alertas, public.tarima_novedades from anon, authenticated;
grant select, insert on public.alertas, public.tarima_novedades to authenticated;

-- Alertas: el reporte ve todo; quien carga ve lo del mes en curso (para evitar duplicados).
create policy "reporte de alertas ve todo"
  on public.alertas for select to authenticated
  using (privado.puede_ver_reporte_alertas());

create policy "carga de alertas ve el mes en curso"
  on public.alertas for select to authenticated
  using (privado.puede_cargar_alertas() and fecha >= privado.inicio_mes_ar());

create policy "carga de alertas puede agregar"
  on public.alertas for insert to authenticated
  with check (privado.puede_cargar_alertas());

-- Tarima: igual que alertas.
create policy "reporte de tarima ve todo"
  on public.tarima_novedades for select to authenticated
  using (privado.puede_ver_reporte_tarima());

create policy "carga de tarima ve el mes en curso"
  on public.tarima_novedades for select to authenticated
  using (privado.puede_cargar_tarima() and fecha >= privado.inicio_mes_ar());

create policy "carga de tarima puede agregar"
  on public.tarima_novedades for insert to authenticated
  with check (privado.puede_cargar_tarima());
