-- ════════════════════════════════════════════════════════════════════════════
-- 0014 · Reporte de vecinos con filtro de período
-- ════════════════════════════════════════════════════════════════════════════
-- Pedido del usuario (01/12/2026): elegir fechas como en el reporte de alertas.
--   · registrados: vecinos activos ya dados de alta al final del período.
--     (Novit solo dice si la cuenta está activa HOY: para períodos viejos, son los que se
--     habían registrado para esa fecha y siguen activos.)
--   · altas: cuentas creadas dentro del período (activas o no), con comparación.
--   · Ambos con el mismo perfil: zona, plataforma, sexo, edad y DNI escaneado.
--   · evolucion: altas por día (hasta 92 días) o por mes.
-- Reemplaza reporte_vecinos(text[]) de la 0013.

drop function if exists public.reporte_vecinos(text[]);

create or replace function public.reporte_vecinos(
  p_desde date,
  p_hasta date,
  p_zonas text[] default null,
  p_comp_desde date default null,
  p_comp_hasta date default null
)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare
  resultado jsonb;
  anio integer := extract(year from privado.hoy_ar())::int;
  por_dia boolean := p_hasta - p_desde + 1 <= 92;
begin
  if not privado.puede_ver_reporte_alertas() then
    raise exception 'Tu usuario no puede ver el reporte de vecinos.' using errcode = '42501';
  end if;
  if p_desde is null or p_hasta is null or p_desde > p_hasta
     or (p_comp_desde is null) <> (p_comp_hasta is null) or p_comp_desde > p_comp_hasta then
    raise exception 'Período inválido.' using errcode = '22023';
  end if;

  with
  base as materialized (
    select coalesce(v.cgm, 'Sin zona') as zona, v.activo, v.dni_escaneado,
           coalesce(v.plataforma, 'Sin dato') as plataforma, coalesce(v.sexo, 'Sin dato') as sexo,
           (v.fecha_alta at time zone 'America/Argentina/Buenos_Aires')::date as dia_alta,
           case
             when v.anio_nacimiento is null or anio - v.anio_nacimiento not between 12 and 100 then 'Sin dato'
             when anio - v.anio_nacimiento < 18 then 'Menos de 18'
             when anio - v.anio_nacimiento < 30 then '18 a 29'
             when anio - v.anio_nacimiento < 45 then '30 a 44'
             when anio - v.anio_nacimiento < 60 then '45 a 59'
             when anio - v.anio_nacimiento < 75 then '60 a 74'
             else '75 o más'
           end as rango
    from public.vecinos v
    where p_zonas is null or coalesce(v.cgm, 'Sin zona') = any (p_zonas)
  ),
  -- Los dos conjuntos con el mismo perfil, en una sola tabla con la columna g
  conjuntos as materialized (
    select 'registrados' as g, b.* from base b where b.activo and (b.dia_alta is null or b.dia_alta <= p_hasta)
    union all
    select 'altas', b.* from base b where b.dia_alta between p_desde and p_hasta
  ),
  grupos (g) as (values ('registrados'), ('altas')),
  zonas as (
    select z.nombre, z.orden from public.cgm z where z.activo and (p_zonas is null or z.nombre = any (p_zonas))
    union all
    select 'Sin zona', 999 where exists (select 1 from base where zona = 'Sin zona')
  ),
  n_total as (select g, count(*) as n, count(*) filter (where dni_escaneado) as dni from conjuntos group by g),
  n_zona as (select g, zona, count(*) as n, count(*) filter (where dni_escaneado) as dni from conjuntos group by g, zona),
  n_plataforma as (select g, plataforma, count(*) as n from conjuntos group by g, plataforma),
  n_sexo as (select g, sexo, count(*) as n from conjuntos group by g, sexo),
  n_edad as (
    select g, rango, count(*) as n, count(*) filter (where sexo = 'Femenino') as femenino,
           count(*) filter (where sexo = 'Masculino') as masculino
    from conjuntos group by g, rango
  ),
  perfiles as (
    select gr.g, jsonb_build_object(
      'total', coalesce((select n from n_total t where t.g = gr.g), 0),
      'dni_escaneado', coalesce((select dni from n_total t where t.g = gr.g), 0),
      'por_zona', (
        select jsonb_agg(jsonb_build_object('zona', z.nombre, 'n', coalesce(x.n, 0), 'dni_escaneado', coalesce(x.dni, 0))
               order by coalesce(x.n, 0) desc, z.orden)
        from zonas z left join n_zona x on x.g = gr.g and x.zona = z.nombre),
      'por_plataforma', (
        select jsonb_agg(jsonb_build_object('plataforma', p.nombre, 'n', coalesce(x.n, 0)) order by p.orden)
        from (values ('Android', 'android', 1), ('iPhone', 'ios', 2), ('Web', 'web', 3), ('Sin dato', 'Sin dato', 4)) p (nombre, valor, orden)
        left join n_plataforma x on x.g = gr.g and x.plataforma = p.valor),
      'por_sexo', (
        select jsonb_agg(jsonb_build_object('sexo', s.nombre, 'n', coalesce(x.n, 0)) order by s.orden)
        from (values ('Femenino', 1), ('Masculino', 2), ('Sin dato', 3)) s (nombre, orden)
        left join n_sexo x on x.g = gr.g and x.sexo = s.nombre),
      'por_edad', (
        select jsonb_agg(jsonb_build_object('rango', e.rango, 'n', coalesce(x.n, 0),
                 'femenino', coalesce(x.femenino, 0), 'masculino', coalesce(x.masculino, 0)) order by e.orden)
        from (values ('Menos de 18', 1), ('18 a 29', 2), ('30 a 44', 3), ('45 a 59', 4), ('60 a 74', 5), ('75 o más', 6), ('Sin dato', 7)) e (rango, orden)
        left join n_edad x on x.g = gr.g and x.rango = e.rango)
    ) as perfil
    from grupos gr
  ),
  altas_dia as (select dia_alta, count(*) as n from base where dia_alta between p_desde and p_hasta group by dia_alta),
  puntos as (
    select case when por_dia then to_char(d, 'YYYY-MM-DD') else to_char(d, 'YYYY-MM') end as clave, d::date as dia
    from generate_series(p_desde, p_hasta, interval '1 day') d
  )
  select jsonb_build_object(
    'periodo', jsonb_build_object('desde', p_desde, 'hasta', p_hasta, 'dias', p_hasta - p_desde + 1),
    'comparacion', case when p_comp_desde is null then null
                   else jsonb_build_object('desde', p_comp_desde, 'hasta', p_comp_hasta) end,
    'registrados', (select perfil from perfiles where g = 'registrados'),
    'altas', (select perfil from perfiles where g = 'altas'),
    'altas_anterior', case when p_comp_desde is null then null
                      else (select count(*) from base where dia_alta between p_comp_desde and p_comp_hasta) end,
    'registrados_al_inicio', (select count(*) from base where activo and (dia_alta is null or dia_alta < p_desde)),
    'evolucion', jsonb_build_object(
      'agrupado', case when por_dia then 'dia' else 'mes' end,
      'puntos', (
        select jsonb_agg(jsonb_build_object('clave', q.clave, 'n', q.n) order by q.clave) from (
          select p.clave, coalesce(sum(a.n), 0) as n
          from puntos p left join altas_dia a on a.dia_alta = p.dia
          group by p.clave) q)),
    'inactivos', (select count(*) from base where not activo),
    'sincronizado', (select max(fin) from public.sync_ejecuciones where tarea = 'vecinos' and estado = 'ok'),
    'generado', now()
  ) into resultado;
  return resultado;
end $$;

revoke all on function public.reporte_vecinos(date, date, text[], date, date) from public, anon;
grant execute on function public.reporte_vecinos(date, date, text[], date, date) to authenticated;
