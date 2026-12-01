-- ════════════════════════════════════════════════════════════════════════════
-- 0010 · Feriados, turnos y reporte de alertas
-- ════════════════════════════════════════════════════════════════════════════
-- Turnos (mismo esquema que el sistema anterior, decisión del 01/12/2026):
--   · Lunes a viernes: Mañana 06–14, Tarde 14–22, Noche 22–06.
--   · Sábados, domingos, feriados y asuetos: Mañana 06–18, Noche 18–06.
-- Los feriados y asuetos con horario de fin de semana están en `feriados`.
-- Los feriados nacionales 2024–2027 vienen de api.argentinadatos.com (descargados el
-- 01/12/2026). Los asuetos (por ejemplo, municipales) los agrega el administrador
-- desde el panel: Table Editor → feriados → Insert row, con tipo 'asueto'.
-- Si un día no laborable (puente) NO usa horario de fin de semana, se pone
-- horario_finde = false.

create table public.feriados (
  fecha          date primary key,
  nombre         text not null check (length(trim(nombre)) > 0),
  tipo           text not null check (tipo in ('feriado', 'puente', 'asueto')),
  horario_finde  boolean not null default true
);
comment on table public.feriados is
  'Feriados, puentes y asuetos. Con horario_finde = true, los turnos de ese día son los del fin de semana.';

alter table public.feriados enable row level security;
revoke all on public.feriados from anon, authenticated;
grant select on public.feriados to authenticated;
create policy "leer catálogo con perfil activo" on public.feriados
  for select to authenticated using (privado.rol_actual() is not null);

insert into public.feriados (fecha, nombre, tipo) values
  ('2024-01-01', 'Año nuevo', 'feriado'),
  ('2024-02-12', 'Carnaval', 'feriado'),
  ('2024-02-13', 'Carnaval', 'feriado'),
  ('2024-03-24', 'Día Nacional de la Memoria por la Verdad y la Justicia', 'feriado'),
  ('2024-03-29', 'Viernes Santo', 'feriado'),
  ('2024-04-01', 'Feriado puente turístico', 'puente'),
  ('2024-04-02', 'Día del Veterano y de los Caídos en la Guerra de Malvinas', 'feriado'),
  ('2024-05-01', 'Día del Trabajador', 'feriado'),
  ('2024-05-25', 'Día de la Revolución de Mayo', 'feriado'),
  ('2024-06-17', 'Paso a la Inmortalidad del General Martín Güemes', 'feriado'),
  ('2024-06-20', 'Paso a la Inmortalidad del General Manuel Belgrano', 'feriado'),
  ('2024-06-21', 'Feriado puente turístico', 'puente'),
  ('2024-07-09', 'Día de la Independencia', 'feriado'),
  ('2024-08-17', 'Paso a la Inmortalidad del Gral. José de San Martín', 'feriado'),
  ('2024-10-11', 'Feriado puente turístico', 'puente'),
  ('2024-10-12', 'Día del Respeto a la Diversidad Cultural', 'feriado'),
  ('2024-11-18', 'Día de la Soberanía Nacional', 'feriado'),
  ('2024-12-08', 'Día de la Inmaculada Concepción de María', 'feriado'),
  ('2024-12-25', 'Navidad', 'feriado'),
  ('2025-01-01', 'Año nuevo', 'feriado'),
  ('2025-03-03', 'Carnaval', 'feriado'),
  ('2025-03-04', 'Carnaval', 'feriado'),
  ('2025-03-24', 'Día Nacional de la Memoria por la Verdad y la Justicia', 'feriado'),
  ('2025-04-02', 'Día del Veterano y de los Caídos en la Guerra de Malvinas', 'feriado'),
  ('2025-04-18', 'Viernes Santo', 'feriado'),
  ('2025-05-01', 'Día del Trabajador', 'feriado'),
  ('2025-05-02', 'Puente turístico no laborable', 'puente'),
  ('2025-05-25', 'Día de la Revolución de Mayo', 'feriado'),
  ('2025-06-16', 'Paso a la Inmortalidad del General Martín Güemes', 'feriado'),
  ('2025-06-20', 'Paso a la Inmortalidad del General Manuel Belgrano', 'feriado'),
  ('2025-07-09', 'Día de la Independencia', 'feriado'),
  ('2025-08-15', 'Puente turístico no laborable', 'puente'),
  ('2025-08-17', 'Paso a la Inmortalidad del Gral. José de San Martín', 'feriado'),
  ('2025-10-10', 'Puente turístico no laborable', 'puente'),
  ('2025-10-12', 'Día del Respeto a la Diversidad Cultural', 'feriado'),
  ('2025-11-21', 'Puente turístico no laborable', 'puente'),
  ('2025-11-24', 'Día de la Soberanía Nacional', 'feriado'),
  ('2025-12-08', 'Día de la Inmaculada Concepción de María', 'feriado'),
  ('2025-12-25', 'Navidad', 'feriado'),
  ('2026-01-01', 'Año nuevo', 'feriado'),
  ('2026-02-16', 'Carnaval', 'feriado'),
  ('2026-02-17', 'Carnaval', 'feriado'),
  ('2026-03-23', 'Puente turístico no laborable', 'puente'),
  ('2026-03-24', 'Día Nacional de la Memoria por la Verdad y la Justicia', 'feriado'),
  ('2026-04-02', 'Día del Veterano y de los Caídos en la Guerra de Malvinas', 'feriado'),
  ('2026-04-03', 'Viernes Santo', 'feriado'),
  ('2026-05-01', 'Día del Trabajador', 'feriado'),
  ('2026-05-25', 'Día de la Revolución de Mayo', 'feriado'),
  ('2026-06-15', 'Paso a la Inmortalidad del General Martín Güemes (17/6)', 'feriado'),
  ('2026-06-20', 'Paso a la Inmortalidad del General Manuel Belgrano', 'feriado'),
  ('2026-07-09', 'Día de la Independencia', 'feriado'),
  ('2026-07-10', 'Puente turístico no laborable', 'puente'),
  ('2026-08-17', 'Paso a la Inmortalidad del Gral. José de San Martín', 'feriado'),
  ('2026-10-12', 'Día del Respeto a la Diversidad Cultural', 'feriado'),
  ('2026-11-09', 'Visita del papa León XIV', 'feriado'),
  ('2026-11-23', 'Día de la Soberanía Nacional (20/11)', 'feriado'),
  ('2026-12-07', 'Puente turístico no laborable', 'puente'),
  ('2026-12-08', 'Día de la Inmaculada Concepción de María', 'feriado'),
  ('2026-12-25', 'Navidad', 'feriado'),
  ('2027-01-01', 'Año nuevo', 'feriado'),
  ('2027-02-08', 'Carnaval', 'feriado'),
  ('2027-02-09', 'Carnaval', 'feriado'),
  ('2027-03-24', 'Día Nacional de la Memoria por la Verdad y la Justicia', 'feriado'),
  ('2027-03-26', 'Viernes Santo', 'feriado'),
  ('2027-04-02', 'Día del Veterano y de los Caídos en la Guerra de Malvinas', 'feriado'),
  ('2027-05-01', 'Día del Trabajador', 'feriado'),
  ('2027-05-25', 'Día de la Revolución de Mayo', 'feriado'),
  ('2027-06-17', 'Paso a la Inmortalidad del General Martín Güemes', 'feriado'),
  ('2027-06-20', 'Paso a la Inmortalidad del General Manuel Belgrano', 'feriado'),
  ('2027-07-09', 'Día de la Independencia', 'feriado'),
  ('2027-08-17', 'Paso a la Inmortalidad del Gral. José de San Martín', 'feriado'),
  ('2027-10-12', 'Día del Respeto a la Diversidad Cultural', 'feriado'),
  ('2027-11-20', 'Día de la Soberanía Nacional', 'feriado'),
  ('2027-12-08', 'Día de la Inmaculada Concepción de María', 'feriado'),
  ('2027-12-25', 'Navidad', 'feriado');

-- ── Turnos ─────────────────────────────────────────────────────────────────
-- true si el día usa el horario de fin de semana (sábado, domingo o feriado/asueto).
create or replace function privado.es_horario_finde(dia date)
returns boolean language sql stable set search_path = ''
as $$
  select extract(isodow from dia) in (6, 7)
      or exists (select 1 from public.feriados f where f.fecha = dia and f.horario_finde)
$$;

create or replace function privado.turno(hora integer, finde boolean)
returns text language sql immutable set search_path = ''
as $$
  select case
    when finde then case when hora between 6 and 17 then 'Mañana' else 'Noche' end
    when hora between 6 and 13 then 'Mañana'
    when hora between 14 and 21 then 'Tarde'
    else 'Noche'
  end
$$;

revoke all on function privado.es_horario_finde(date), privado.turno(integer, boolean) from public, anon;
grant execute on function privado.es_horario_finde(date), privado.turno(integer, boolean) to authenticated;

-- ── Reporte de alertas ─────────────────────────────────────────────────────
-- Devuelve en un solo JSON todo lo que muestra el reporte, calculado en la base.
-- Parámetros: período (desde/hasta), filtros opcionales (null = todos) y período de
-- comparación opcional. Las anuladas no se cuentan. 'Sin zona' = alertas sin CGM.
-- Corre con los permisos de quien la llama (RLS de alertas) y además exige el rol.
create or replace function public.reporte_alertas(
  p_desde date,
  p_hasta date,
  p_tipos text[] default null,
  p_categorias text[] default null,
  p_zonas text[] default null,
  p_comp_desde date default null,
  p_comp_hasta date default null
)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare
  resultado jsonb;
begin
  if not privado.puede_ver_reporte_alertas() then
    raise exception 'Tu usuario no puede ver el reporte de alertas.' using errcode = '42501';
  end if;
  if p_desde is null or p_hasta is null or p_desde > p_hasta
     or (p_comp_desde is null) <> (p_comp_hasta is null) or p_comp_desde > p_comp_hasta then
    raise exception 'Período inválido.' using errcode = '22023';
  end if;

  -- Todo se cuenta agrupando en una sola pasada (con el histórico completo, contar
  -- "por cada día" tardaba más que el límite de la API).
  with
  filtradas as (
    select a.fecha, a.horario, a.tipo, a.categoria, coalesce(a.cgm, 'Sin zona') as zona,
           a.tiempo_respuesta_seg, a.tiempo_resolucion_seg,
           a.fecha between p_desde and p_hasta as es_actual
    from public.alertas a
    where not a.anulada
      and (a.fecha between p_desde and p_hasta
           or (p_comp_desde is not null and a.fecha between p_comp_desde and p_comp_hasta))
      and (p_tipos is null or a.tipo = any (p_tipos))
      and (p_categorias is null or a.categoria = any (p_categorias))
      and (p_zonas is null or coalesce(a.cgm, 'Sin zona') = any (p_zonas))
  ),
  dias as (
    select d::date as fecha, privado.es_horario_finde(d::date) as finde
    from generate_series(p_desde, p_hasta, interval '1 day') d
  ),
  actual as materialized (
    select f.*, extract(hour from f.horario)::int as hora, extract(isodow from f.fecha)::int as dow,
           d.finde, privado.turno(extract(hour from f.horario)::int, d.finde) as turno
    from filtradas f join dias d on d.fecha = f.fecha
    where f.es_actual
  ),
  anterior as materialized (select * from filtradas where not es_actual),
  -- Conteos agrupados
  n_tipo as (select tipo, count(*) as n from actual group by tipo),
  n_tipo_ant as (select tipo, count(*) as n from anterior group by tipo),
  n_cat as (select categoria, count(*) as n from actual group by categoria),
  n_cat_ant as (select categoria, count(*) as n from anterior group by categoria),
  n_zona as (select zona, count(*) as n from actual group by zona),
  n_zona_ant as (select zona, count(*) as n from anterior group by zona),
  n_zona_cat as (
    select zona, jsonb_object_agg(categoria, n) as por_categoria
    from (select zona, categoria, count(*) as n from actual group by zona, categoria) k group by zona
  ),
  n_dia as (select fecha, count(*) as n from actual group by fecha),
  n_dia_cat as (
    select fecha, jsonb_object_agg(categoria, n) as por_categoria
    from (select fecha, categoria, count(*) as n from actual group by fecha, categoria) k group by fecha
  ),
  n_hora as (select hora, count(*) as n from actual group by hora),
  n_dow as (select dow, count(*) as n from actual group by dow),
  n_calor as (select dow, hora, count(*) as n from actual group by dow, hora),
  n_turno as (select turno, count(*) as n from actual group by turno),
  n_finde as (select finde, count(*) as n from actual group by finde),
  n_finde_cat as (
    select finde, jsonb_object_agg(categoria, n) as por_categoria
    from (select finde, categoria, count(*) as n from actual group by finde, categoria) k group by finde
  ),
  -- Listas completas (con ceros) en el orden de los catálogos
  tipos (tipo, orden) as (values ('Sistema', 1), ('WhatsApp', 2), ('Botmarket', 3)),
  categorias as (
    select c.nombre, c.orden from public.categorias_alerta c
    where c.activo or exists (select 1 from n_cat x where x.categoria = c.nombre)
  ),
  zonas as (
    select z.nombre, z.orden from public.cgm z
    union all
    select 'Sin zona', 999
    where exists (select 1 from n_zona where zona = 'Sin zona') or exists (select 1 from n_zona_ant where zona = 'Sin zona')
  ),
  por_hora as (select h as hora, coalesce(x.n, 0) as n from generate_series(0, 23) h left join n_hora x on x.hora = h),
  por_dow as (select d as dow, coalesce(x.n, 0) as n from generate_series(1, 7) d left join n_dow x on x.dow = d),
  por_turno as (
    select t.turno, t.orden, coalesce(x.n, 0) as n
    from (values ('Mañana', 1), ('Tarde', 2), ('Noche', 3)) t (turno, orden) left join n_turno x on x.turno = t.turno
  ),
  con_tiempos as (
    select * from actual where tiempo_respuesta_seg is not null or tiempo_resolucion_seg is not null
  )
  select jsonb_build_object(
    'periodo', jsonb_build_object(
      'desde', p_desde, 'hasta', p_hasta, 'dias', p_hasta - p_desde + 1,
      'dias_habiles', (select count(*) from dias where not finde),
      'dias_finde', (select count(*) from dias where finde)),
    'comparacion', case when p_comp_desde is null then null
                   else jsonb_build_object('desde', p_comp_desde, 'hasta', p_comp_hasta,
                                           'dias', p_comp_hasta - p_comp_desde + 1) end,
    'total', (select count(*) from actual),
    'total_anterior', case when p_comp_desde is null then null else (select count(*) from anterior) end,
    'promedio_diario', round((select count(*) from actual)::numeric / (p_hasta - p_desde + 1), 1),
    'por_tipo', (
      select jsonb_agg(jsonb_build_object(
        'tipo', t.tipo, 'n', coalesce(a.n, 0),
        'n_anterior', case when p_comp_desde is null then null else coalesce(b.n, 0) end
      ) order by t.orden)
      from tipos t left join n_tipo a on a.tipo = t.tipo left join n_tipo_ant b on b.tipo = t.tipo),
    'por_categoria', (
      select jsonb_agg(jsonb_build_object(
        'categoria', c.nombre, 'n', coalesce(a.n, 0),
        'n_anterior', case when p_comp_desde is null then null else coalesce(b.n, 0) end
      ) order by c.orden)
      from categorias c left join n_cat a on a.categoria = c.nombre left join n_cat_ant b on b.categoria = c.nombre),
    'por_dia', (
      select jsonb_agg(jsonb_build_object(
        'fecha', d.fecha, 'finde', d.finde, 'n', coalesce(a.n, 0),
        'por_categoria', coalesce(k.por_categoria, '{}'::jsonb)
      ) order by d.fecha)
      from dias d left join n_dia a on a.fecha = d.fecha left join n_dia_cat k on k.fecha = d.fecha),
    'por_mes', (
      select jsonb_agg(jsonb_build_object('mes', m.mes, 'n', m.n, 'dias', m.dias) order by m.mes) from (
        select to_char(d.fecha, 'YYYY-MM') as mes, count(*) as dias, coalesce(sum(a.n), 0) as n
        from dias d left join n_dia a on a.fecha = d.fecha group by 1) m),
    'por_hora', (select jsonb_agg(jsonb_build_object('hora', hora, 'n', n) order by hora) from por_hora),
    'por_dia_semana', (select jsonb_agg(jsonb_build_object('dow', dow, 'n', n) order by dow) from por_dow),
    'calor', (
      select jsonb_agg(c.fila order by c.d) from (
        select d.d, jsonb_agg(coalesce(x.n, 0) order by h.h) as fila
        from generate_series(1, 7) d (d) cross join generate_series(0, 23) h (h)
        left join n_calor x on x.dow = d.d and x.hora = h.h
        group by d.d) c),
    'por_turno', (select jsonb_agg(jsonb_build_object('turno', turno, 'n', n) order by orden) from por_turno),
    'habil_finde', (
      select jsonb_agg(jsonb_build_object(
        'grupo', g.grupo,
        'dias', (select count(*) from dias d where d.finde = g.finde),
        'n', coalesce(a.n, 0),
        'por_categoria', coalesce(k.por_categoria, '{}'::jsonb)
      ) order by g.finde)
      from (values ('Hábiles', false), ('Fin de semana y feriados', true)) g (grupo, finde)
      left join n_finde a on a.finde = g.finde left join n_finde_cat k on k.finde = g.finde),
    'por_zona', (
      select jsonb_agg(jsonb_build_object(
        'zona', zo.nombre, 'n', coalesce(a.n, 0),
        'n_anterior', case when p_comp_desde is null then null else coalesce(b.n, 0) end,
        'por_categoria', coalesce(k.por_categoria, '{}'::jsonb)
      ) order by coalesce(a.n, 0) desc, zo.orden)
      from zonas zo
      left join n_zona a on a.zona = zo.nombre
      left join n_zona_ant b on b.zona = zo.nombre
      left join n_zona_cat k on k.zona = zo.nombre
      where p_zonas is null or zo.nombre = any (p_zonas)),
    'picos', jsonb_build_object(
      'hora', (select hora from por_hora where n > 0 order by n desc, hora limit 1),
      'dow', (select dow from por_dow where n > 0 order by n desc, dow limit 1),
      'turno', (select turno from por_turno where n > 0 order by n desc, orden limit 1)),
    'tiempos', jsonb_build_object(
      'con_dato', (select count(*) from con_tiempos),
      'ultimo_dia_con_dato', (select max(fecha) from con_tiempos),
      'general', (select jsonb_build_object(
          'respuesta_mediana', percentile_cont(0.5) within group (order by tiempo_respuesta_seg),
          'respuesta_p90', percentile_cont(0.9) within group (order by tiempo_respuesta_seg),
          'resolucion_mediana', percentile_cont(0.5) within group (order by tiempo_resolucion_seg),
          'resolucion_p90', percentile_cont(0.9) within group (order by tiempo_resolucion_seg))
        from con_tiempos),
      'por_categoria', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'categoria', k.categoria, 'n', k.n,
          'respuesta_mediana', k.rm, 'respuesta_p90', k.r9, 'resolucion_mediana', k.sm, 'resolucion_p90', k.s9)
          order by k.orden), '[]'::jsonb)
        from (
          select x.categoria, c.orden, count(*) as n,
                 percentile_cont(0.5) within group (order by x.tiempo_respuesta_seg) as rm,
                 percentile_cont(0.9) within group (order by x.tiempo_respuesta_seg) as r9,
                 percentile_cont(0.5) within group (order by x.tiempo_resolucion_seg) as sm,
                 percentile_cont(0.9) within group (order by x.tiempo_resolucion_seg) as s9
          from con_tiempos x left join categorias c on c.nombre = x.categoria
          group by x.categoria, c.orden) k)),
    'generado', now()
  ) into resultado;

  return resultado;
end $$;

revoke all on function public.reporte_alertas(date, date, text[], text[], text[], date, date) from public, anon;
grant execute on function public.reporte_alertas(date, date, text[], text[], text[], date, date) to authenticated;
