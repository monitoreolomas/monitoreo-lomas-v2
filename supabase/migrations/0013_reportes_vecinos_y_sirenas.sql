-- ════════════════════════════════════════════════════════════════════════════
-- 0013 · Reportes de vecinos registrados y de sirenas (etapa 2)
-- ════════════════════════════════════════════════════════════════════════════
-- Las ven los mismos roles que el reporte de alertas. Todo se calcula acá.
--   · reporte_vecinos(zonas): foto actual de los vecinos registrados (sin datos personales)
--     y altas por mes.
--   · reporte_sirenas(): estado de cada sirena (para el mapa y la lista en vivo) y la
--     disponibilidad (% del tiempo online) de los últimos 7 días, desde el historial.

-- ── Vecinos ────────────────────────────────────────────────────────────────
create or replace function public.reporte_vecinos(p_zonas text[] default null)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare
  resultado jsonb;
  hoy date := privado.hoy_ar();
  anio integer := extract(year from privado.hoy_ar())::int;
begin
  if not privado.puede_ver_reporte_alertas() then
    raise exception 'Tu usuario no puede ver el reporte de vecinos.' using errcode = '42501';
  end if;

  with
  todos as (
    select v.*, coalesce(v.cgm, 'Sin zona') as zona,
           (v.fecha_alta at time zone 'America/Argentina/Buenos_Aires')::date as dia_alta
    from public.vecinos v
    where p_zonas is null or coalesce(v.cgm, 'Sin zona') = any (p_zonas)
  ),
  activos as materialized (
    select t.*,
           case
             when t.anio_nacimiento is null or anio - t.anio_nacimiento not between 12 and 100 then 'Sin dato'
             when anio - t.anio_nacimiento < 18 then 'Menos de 18'
             when anio - t.anio_nacimiento < 30 then '18 a 29'
             when anio - t.anio_nacimiento < 45 then '30 a 44'
             when anio - t.anio_nacimiento < 60 then '45 a 59'
             when anio - t.anio_nacimiento < 75 then '60 a 74'
             else '75 o más'
           end as rango
    from todos t where t.activo
  ),
  zonas as (
    select z.nombre, z.orden from public.cgm z where z.activo and (p_zonas is null or z.nombre = any (p_zonas))
    union all
    select 'Sin zona', 999 where exists (select 1 from activos where zona = 'Sin zona')
  ),
  meses as (
    select to_char(m, 'YYYY-MM') as mes
    from generate_series(date_trunc('month', hoy) - interval '23 months', date_trunc('month', hoy), interval '1 month') m
  ),
  altas_mes as (select to_char(dia_alta, 'YYYY-MM') as mes, count(*) as n from todos where dia_alta is not null group by 1),
  -- Conteos agrupados en una sola pasada cada uno
  n_plataforma as (select coalesce(plataforma, 'Sin dato') as valor, count(*) as n from activos group by 1),
  n_sexo as (select coalesce(sexo, 'Sin dato') as valor, count(*) as n from activos group by 1),
  n_edad as (
    select rango, count(*) as n,
           count(*) filter (where sexo = 'Femenino') as femenino,
           count(*) filter (where sexo = 'Masculino') as masculino
    from activos group by rango
  )
  select jsonb_build_object(
    'activos', (select count(*) from activos),
    'inactivos', (select count(*) from todos where not activo),
    'dni_escaneado', (select count(*) from activos where dni_escaneado),
    'altas_mes_actual', (select count(*) from todos where dia_alta >= date_trunc('month', hoy)::date),
    'altas_mismo_tramo_anterior', (
      select count(*) from todos
      where dia_alta >= (date_trunc('month', hoy) - interval '1 month')::date
        and dia_alta <= least((date_trunc('month', hoy) - interval '1 day')::date,
                              (date_trunc('month', hoy) - interval '1 month')::date + (extract(day from hoy)::int - 1))),
    'por_plataforma', (
      select jsonb_agg(jsonb_build_object('plataforma', p.nombre, 'n', coalesce(x.n, 0)) order by p.orden)
      from (values ('Android', 'android', 1), ('iPhone', 'ios', 2), ('Web', 'web', 3), ('Sin dato', 'Sin dato', 4)) p (nombre, valor, orden)
      left join n_plataforma x on x.valor = p.valor),
    'por_sexo', (
      select jsonb_agg(jsonb_build_object('sexo', s.nombre, 'n', coalesce(x.n, 0)) order by s.orden)
      from (values ('Femenino', 1), ('Masculino', 2), ('Sin dato', 3)) s (nombre, orden)
      left join n_sexo x on x.valor = s.nombre),
    'por_edad', (
      select jsonb_agg(jsonb_build_object('rango', e.rango, 'n', coalesce(x.n, 0),
        'femenino', coalesce(x.femenino, 0), 'masculino', coalesce(x.masculino, 0)) order by e.orden)
      from (values ('Menos de 18', 1), ('18 a 29', 2), ('30 a 44', 3), ('45 a 59', 4), ('60 a 74', 5), ('75 o más', 6), ('Sin dato', 7)) e (rango, orden)
      left join n_edad x on x.rango = e.rango),
    'por_zona', (
      select jsonb_agg(jsonb_build_object(
        'zona', z.nombre, 'n', coalesce(k.n, 0), 'dni_escaneado', coalesce(k.dni, 0),
        'altas_mes_actual', coalesce(k.altas, 0)
      ) order by coalesce(k.n, 0) desc, z.orden)
      from zonas z
      left join (
        select zona, count(*) as n, count(*) filter (where dni_escaneado) as dni,
               count(*) filter (where dia_alta >= date_trunc('month', hoy)::date) as altas
        from activos group by zona) k on k.zona = z.nombre),
    'altas_por_mes', (
      select jsonb_agg(jsonb_build_object('mes', m.mes, 'n', coalesce(a.n, 0)) order by m.mes)
      from meses m left join altas_mes a on a.mes = m.mes),
    'sincronizado', (select max(fin) from public.sync_ejecuciones where tarea = 'vecinos' and estado = 'ok'),
    'generado', now()
  ) into resultado;
  return resultado;
end $$;

-- ── Sirenas ────────────────────────────────────────────────────────────────
create or replace function public.reporte_sirenas()
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare
  resultado jsonb;
  ventana_desde timestamptz;
begin
  if not privado.puede_ver_reporte_alertas() then
    raise exception 'Tu usuario no puede ver el reporte de sirenas.' using errcode = '42501';
  end if;

  -- Últimos 7 días, o desde que hay historial si es más reciente.
  select greatest(now() - interval '7 days', coalesce(min(h.desde), now())) into ventana_desde
  from public.sirenas_historial h;

  with
  activas as (
    select s.*, coalesce(s.cgm, 'Sin zona') as zona,
           (select h.desde from public.sirenas_historial h where h.sirena_id = s.novit_id and h.hasta is null) as estado_desde
    from public.sirenas s
    where s.activa
  ),
  tramos as (
    select coalesce(s.cgm, 'Sin zona') as zona, h.online,
           extract(epoch from (least(coalesce(h.hasta, now()), now()) - greatest(h.desde, ventana_desde))) as seg
    from public.sirenas_historial h
    join public.sirenas s on s.novit_id = h.sirena_id and s.activa
    where coalesce(h.hasta, now()) > ventana_desde
  ),
  disponibilidad as (
    select zona, sum(seg) filter (where online) as seg_online, sum(seg) as seg_total
    from tramos where seg > 0 group by zona
  )
  select jsonb_build_object(
    'sirenas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.novit_id, 'chip', a.chip_id, 'modelo', a.modelo, 'zona', a.zona, 'direccion', a.direccion,
        'lat', a.lat, 'lng', a.lng, 'online', a.online, 'desde', a.estado_desde,
        'error_sd', a.error_sd, 'error_actualizacion', a.error_actualizacion) order by a.novit_id)
      from activas a), '[]'::jsonb),
    'inactivas', (select count(*) from public.sirenas where not activa),
    'disponibilidad', jsonb_build_object(
      'desde', ventana_desde,
      'general', (select round(100.0 * sum(seg_online) / nullif(sum(seg_total), 0), 1) from disponibilidad),
      'por_zona', coalesce((
        select jsonb_agg(jsonb_build_object('zona', zona, 'porcentaje', round(100.0 * seg_online / nullif(seg_total, 0), 1))
               order by seg_online / nullif(seg_total, 0) nulls last)
        from disponibilidad), '[]'::jsonb)),
    'sincronizado', (select max(fin) from public.sync_ejecuciones where tarea = 'sirenas' and estado = 'ok'),
    'generado', now()
  ) into resultado;
  return resultado;
end $$;

revoke all on function public.reporte_vecinos(text[]), public.reporte_sirenas() from public, anon;
grant execute on function public.reporte_vecinos(text[]), public.reporte_sirenas() to authenticated;

-- ── Velocidad de los permisos (RLS) ────────────────────────────────────────
-- Las políticas llamaban a privado.puede_*() en cada fila (45 mil alertas, 42 mil vecinos).
-- Envueltas en (select ...) se evalúan una sola vez por consulta (recomendación de Supabase).
-- No cambia quién ve qué: solo cuántas veces se verifica.
alter policy "reporte de alertas ve todo" on public.alertas
  using ((select privado.puede_ver_reporte_alertas()));
alter policy "carga de alertas ve el mes en curso" on public.alertas
  using ((select privado.puede_cargar_alertas()) and fecha >= (select privado.inicio_mes_ar()));
alter policy "carga de alertas puede agregar" on public.alertas
  with check ((select privado.puede_cargar_alertas()));
alter policy "reporte de tarima ve todo" on public.tarima_novedades
  using ((select privado.puede_ver_reporte_tarima()));
alter policy "carga de tarima ve el mes en curso" on public.tarima_novedades
  using ((select privado.puede_cargar_tarima()) and fecha >= (select privado.inicio_mes_ar()));
alter policy "carga de tarima puede agregar" on public.tarima_novedades
  with check ((select privado.puede_cargar_tarima()));
alter policy "reporte de alertas puede leer" on public.vecinos using ((select privado.puede_ver_reporte_alertas()));
alter policy "reporte de alertas puede leer" on public.sirenas using ((select privado.puede_ver_reporte_alertas()));
alter policy "reporte de alertas puede leer" on public.sirenas_historial using ((select privado.puede_ver_reporte_alertas()));
alter policy "reporte de alertas puede leer" on public.sync_ejecuciones using ((select privado.puede_ver_reporte_alertas()));
