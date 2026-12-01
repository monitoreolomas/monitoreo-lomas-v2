-- ════════════════════════════════════════════════════════════════════════════
-- 0012 · Reporte de alertas: alertas por vecino y "lo que cambió"
-- ════════════════════════════════════════════════════════════════════════════
-- Decisión del usuario (01/12/2026): se quitan los tiempos de respuesta y resolución
-- (no los usan) y se agregan:
--   · vecinos_por_zona: vecinos activos registrados al final del período en cada zona y
--     alertas cada 1.000 vecinos (muestra dónde se usa más el sistema en proporción).
--   · cambios: zonas y categorías con mayores subas y bajas contra el período anterior
--     (solo las que tuvieron al menos 5 alertas en alguno de los dos períodos).
-- Reemplaza la función de la 0010 (misma firma).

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
  -- Vecinos activos que ya estaban registrados al final del período, por zona.
  vecinos_zona as (
    select v.cgm as zona, count(*) as vecinos
    from public.vecinos v
    where v.activo and v.cgm is not null
      and (v.fecha_alta is null or (v.fecha_alta at time zone 'America/Argentina/Buenos_Aires')::date <= p_hasta)
    group by v.cgm
  ),
  -- Zonas y categorías con su diferencia contra el período anterior (si hay comparación).
  cambios as (
    select 'zona' as dimension, zo.nombre, coalesce(a.n, 0) as n, coalesce(b.n, 0) as n_anterior
    from zonas zo left join n_zona a on a.zona = zo.nombre left join n_zona_ant b on b.zona = zo.nombre
    where zo.nombre <> 'Sin zona' and (p_zonas is null or zo.nombre = any (p_zonas))
    union all
    select 'categoria', c.nombre, coalesce(a.n, 0), coalesce(b.n, 0)
    from categorias c left join n_cat a on a.categoria = c.nombre left join n_cat_ant b on b.categoria = c.nombre
  ),
  cambios_validos as (
    select *, n - n_anterior as diferencia from cambios
    where p_comp_desde is not null and greatest(n, n_anterior) >= 5 and n <> n_anterior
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
    'vecinos_total', (
      select coalesce(sum(v.vecinos), 0) from vecinos_zona v where p_zonas is null or v.zona = any (p_zonas)),
    'vecinos_por_zona', (
      select jsonb_agg(jsonb_build_object(
        'zona', zo.nombre,
        'vecinos', coalesce(v.vecinos, 0),
        'alertas', coalesce(a.n, 0),
        'cada_mil', case when v.vecinos > 0 then round(coalesce(a.n, 0) * 1000.0 / v.vecinos, 1) end
      ) order by case when v.vecinos > 0 then coalesce(a.n, 0) * 1000.0 / v.vecinos end desc nulls last, zo.orden)
      from public.cgm zo
      left join vecinos_zona v on v.zona = zo.nombre
      left join n_zona a on a.zona = zo.nombre
      where zo.activo and (p_zonas is null or zo.nombre = any (p_zonas))),
    'cambios', case when p_comp_desde is null then null else jsonb_build_object(
      'subas', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'dimension', s.dimension, 'nombre', s.nombre, 'n', s.n, 'n_anterior', s.n_anterior, 'diferencia', s.diferencia)
          order by s.diferencia desc, s.nombre), '[]'::jsonb)
        from (select * from cambios_validos where diferencia > 0 order by diferencia desc, nombre limit 3) s),
      'bajas', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'dimension', s.dimension, 'nombre', s.nombre, 'n', s.n, 'n_anterior', s.n_anterior, 'diferencia', s.diferencia)
          order by s.diferencia, s.nombre), '[]'::jsonb)
        from (select * from cambios_validos where diferencia < 0 order by diferencia, nombre limit 3) s)
    ) end,
    'generado', now()
  ) into resultado;

  return resultado;
end $$;

revoke all on function public.reporte_alertas(date, date, text[], text[], text[], date, date) from public, anon;
grant execute on function public.reporte_alertas(date, date, text[], text[], text[], date, date) to authenticated;
