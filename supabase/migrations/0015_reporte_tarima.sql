-- ════════════════════════════════════════════════════════════════════════════
-- 0015 · Reporte de Tarima (etapa 3)
-- ════════════════════════════════════════════════════════════════════════════
-- Mismo esquema que reporte_alertas: un JSON con todo, calculado acá, con filtros opcionales
-- (null = todos) y período de comparación opcional. Las anuladas no se cuentan.
-- Índice de riesgo (como el tablero anterior): peso promedio por novedad, escala 1 a 5,
-- con el peso de cada categoría en categorias_tarima.riesgo.
-- Cámara: el porcentaje se calcula sobre las novedades con dato (antes de sep-2025 no se
-- preguntaba).

create or replace function public.reporte_tarima(
  p_desde date,
  p_hasta date,
  p_categorias text[] default null,
  p_comisarias text[] default null,
  p_zonas text[] default null,
  p_comp_desde date default null,
  p_comp_hasta date default null
)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare
  resultado jsonb;
begin
  if not privado.puede_ver_reporte_tarima() then
    raise exception 'Tu usuario no puede ver el reporte de Tarima.' using errcode = '42501';
  end if;
  if p_desde is null or p_hasta is null or p_desde > p_hasta
     or (p_comp_desde is null) <> (p_comp_hasta is null) or p_comp_desde > p_comp_hasta then
    raise exception 'Período inválido.' using errcode = '22023';
  end if;

  with
  filtradas as (
    select t.fecha, t.horario, t.categoria, coalesce(t.subcategoria, 'Sin dato') as subcategoria, t.comisaria,
           coalesce(t.cgm, 'Sin zona') as zona, t.se_ve_por_camara as camara,
           coalesce(c.riesgo, 1) as riesgo,
           t.fecha between p_desde and p_hasta as es_actual
    from public.tarima_novedades t
    left join public.categorias_tarima c on c.nombre = t.categoria
    where not t.anulada
      and (t.fecha between p_desde and p_hasta
           or (p_comp_desde is not null and t.fecha between p_comp_desde and p_comp_hasta))
      and (p_categorias is null or t.categoria = any (p_categorias))
      and (p_comisarias is null or t.comisaria = any (p_comisarias))
      and (p_zonas is null or coalesce(t.cgm, 'Sin zona') = any (p_zonas))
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
  -- Catálogos (con ceros) en su orden
  categorias as (
    select c.nombre, c.orden, c.riesgo from public.categorias_tarima c
    where (c.activo or exists (select 1 from actual x where x.categoria = c.nombre))
      and (p_categorias is null or c.nombre = any (p_categorias))
  ),
  comisarias as (
    select c.nombre, c.orden, coalesce(c.cgm, 'Sin zona') as zona from public.comisarias c
    where (c.activo or exists (select 1 from actual x where x.comisaria = c.nombre))
      and (p_comisarias is null or c.nombre = any (p_comisarias))
  ),
  zonas as (
    select z.nombre, z.orden from public.cgm z where p_zonas is null or z.nombre = any (p_zonas)
    union all
    select 'Sin zona', 999 where exists (select 1 from filtradas x where x.zona = 'Sin zona')
  ),
  -- Conteos agrupados (una pasada cada uno)
  g_cat as (
    select categoria, count(*) as n, count(*) filter (where camara) as con_camara,
           count(*) filter (where camara is not null) as con_dato
    from actual group by categoria
  ),
  g_cat_ant as (select categoria, count(*) as n from anterior group by categoria),
  g_sub as (select categoria, subcategoria, count(*) as n from actual group by categoria, subcategoria),
  g_com as (
    select comisaria, count(*) as n, count(*) filter (where camara) as con_camara,
           count(*) filter (where camara is not null) as con_dato, avg(riesgo) as indice
    from actual group by comisaria
  ),
  g_com_ant as (select comisaria, count(*) as n from anterior group by comisaria),
  g_com_cat as (
    select comisaria, jsonb_object_agg(categoria, n) as por_categoria
    from (select comisaria, categoria, count(*) as n from actual group by comisaria, categoria) k group by comisaria
  ),
  g_zona as (
    select zona, count(*) as n, count(*) filter (where camara) as con_camara,
           count(*) filter (where camara is not null) as con_dato, avg(riesgo) as indice
    from actual group by zona
  ),
  g_zona_ant as (select zona, count(*) as n from anterior group by zona),
  g_dia as (select fecha, count(*) as n from actual group by fecha),
  g_dia_cat as (
    select fecha, jsonb_object_agg(categoria, n) as por_categoria
    from (select fecha, categoria, count(*) as n from actual group by fecha, categoria) k group by fecha
  ),
  g_hora as (select hora, count(*) as n from actual group by hora),
  g_dow as (select dow, count(*) as n from actual group by dow),
  g_calor as (select dow, hora, count(*) as n from actual group by dow, hora),
  g_turno as (select turno, count(*) as n from actual group by turno),
  g_finde as (select finde, count(*) as n from actual group by finde),
  por_hora as (select h as hora, coalesce(x.n, 0) as n from generate_series(0, 23) h left join g_hora x on x.hora = h),
  por_dow as (select d as dow, coalesce(x.n, 0) as n from generate_series(1, 7) d left join g_dow x on x.dow = d),
  por_turno as (
    select t.turno, t.orden, coalesce(x.n, 0) as n
    from (values ('Mañana', 1), ('Tarde', 2), ('Noche', 3)) t (turno, orden) left join g_turno x on x.turno = t.turno
  ),
  -- Lo que cambió (zonas, categorías y comisarías con al menos 5 en alguno de los períodos)
  cambios as (
    select 'zona' as dimension, z.nombre, coalesce(a.n, 0) as n, coalesce(b.n, 0) as n_anterior
    from zonas z left join g_zona a on a.zona = z.nombre left join g_zona_ant b on b.zona = z.nombre
    where z.nombre <> 'Sin zona'
    union all
    select 'categoria', c.nombre, coalesce(a.n, 0), coalesce(b.n, 0)
    from categorias c left join g_cat a on a.categoria = c.nombre left join g_cat_ant b on b.categoria = c.nombre
    union all
    select 'comisaria', c.nombre, coalesce(a.n, 0), coalesce(b.n, 0)
    from comisarias c left join g_com a on a.comisaria = c.nombre left join g_com_ant b on b.comisaria = c.nombre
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
    'riesgo', jsonb_build_object(
      'indice', (select round(avg(riesgo), 2) from actual),
      'indice_anterior', case when p_comp_desde is null then null else (select round(avg(riesgo), 2) from anterior) end),
    'camara', jsonb_build_object(
      'con', (select count(*) from actual where camara),
      'sin', (select count(*) from actual where camara = false),
      'sin_dato', (select count(*) from actual where camara is null),
      'con_anterior', case when p_comp_desde is null then null else (select count(*) from anterior where camara) end,
      'con_dato_anterior', case when p_comp_desde is null then null else (select count(*) from anterior where camara is not null) end),
    'por_categoria', (
      select jsonb_agg(jsonb_build_object(
        'categoria', c.nombre, 'riesgo', c.riesgo, 'n', coalesce(a.n, 0),
        'n_anterior', case when p_comp_desde is null then null else coalesce(b.n, 0) end,
        'con_camara', coalesce(a.con_camara, 0), 'con_dato_camara', coalesce(a.con_dato, 0),
        'subcategorias', coalesce((
          select jsonb_agg(jsonb_build_object('subcategoria', s.subcategoria, 'n', s.n) order by s.n desc, s.subcategoria)
          from g_sub s where s.categoria = c.nombre), '[]'::jsonb)
      ) order by c.orden)
      from categorias c left join g_cat a on a.categoria = c.nombre left join g_cat_ant b on b.categoria = c.nombre),
    'por_comisaria', (
      select jsonb_agg(jsonb_build_object(
        'comisaria', c.nombre, 'zona', c.zona, 'n', coalesce(a.n, 0),
        'n_anterior', case when p_comp_desde is null then null else coalesce(b.n, 0) end,
        'con_camara', coalesce(a.con_camara, 0), 'con_dato_camara', coalesce(a.con_dato, 0),
        'indice_riesgo', round(a.indice, 2),
        'por_categoria', coalesce(k.por_categoria, '{}'::jsonb)
      ) order by coalesce(a.n, 0) desc, c.orden)
      from comisarias c
      left join g_com a on a.comisaria = c.nombre
      left join g_com_ant b on b.comisaria = c.nombre
      left join g_com_cat k on k.comisaria = c.nombre),
    'por_zona', (
      select jsonb_agg(jsonb_build_object(
        'zona', z.nombre, 'n', coalesce(a.n, 0),
        'n_anterior', case when p_comp_desde is null then null else coalesce(b.n, 0) end,
        'con_camara', coalesce(a.con_camara, 0), 'con_dato_camara', coalesce(a.con_dato, 0),
        'indice_riesgo', round(a.indice, 2)
      ) order by coalesce(a.n, 0) desc, z.orden)
      from zonas z left join g_zona a on a.zona = z.nombre left join g_zona_ant b on b.zona = z.nombre),
    'por_dia', (
      select jsonb_agg(jsonb_build_object(
        'fecha', d.fecha, 'finde', d.finde, 'n', coalesce(a.n, 0),
        'por_categoria', coalesce(k.por_categoria, '{}'::jsonb)
      ) order by d.fecha)
      from dias d left join g_dia a on a.fecha = d.fecha left join g_dia_cat k on k.fecha = d.fecha),
    'por_mes', (
      select jsonb_agg(jsonb_build_object('mes', m.mes, 'n', m.n, 'dias', m.dias) order by m.mes) from (
        select to_char(d.fecha, 'YYYY-MM') as mes, count(*) as dias, coalesce(sum(a.n), 0) as n
        from dias d left join g_dia a on a.fecha = d.fecha group by 1) m),
    'por_hora', (select jsonb_agg(jsonb_build_object('hora', hora, 'n', n) order by hora) from por_hora),
    'por_dia_semana', (select jsonb_agg(jsonb_build_object('dow', dow, 'n', n) order by dow) from por_dow),
    'calor', (
      select jsonb_agg(c.fila order by c.d) from (
        select d.d, jsonb_agg(coalesce(x.n, 0) order by h.h) as fila
        from generate_series(1, 7) d (d) cross join generate_series(0, 23) h (h)
        left join g_calor x on x.dow = d.d and x.hora = h.h
        group by d.d) c),
    'por_turno', (select jsonb_agg(jsonb_build_object('turno', turno, 'n', n) order by orden) from por_turno),
    'habil_finde', (
      select jsonb_agg(jsonb_build_object(
        'grupo', g.grupo, 'dias', (select count(*) from dias d where d.finde = g.finde), 'n', coalesce(a.n, 0)
      ) order by g.finde)
      from (values ('Hábiles', false), ('Fin de semana y feriados', true)) g (grupo, finde)
      left join g_finde a on a.finde = g.finde),
    'picos', jsonb_build_object(
      'hora', (select hora from por_hora where n > 0 order by n desc, hora limit 1),
      'dow', (select dow from por_dow where n > 0 order by n desc, dow limit 1),
      'turno', (select turno from por_turno where n > 0 order by n desc, orden limit 1)),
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

revoke all on function public.reporte_tarima(date, date, text[], text[], text[], date, date) from public, anon;
grant execute on function public.reporte_tarima(date, date, text[], text[], text[], date, date) to authenticated;
