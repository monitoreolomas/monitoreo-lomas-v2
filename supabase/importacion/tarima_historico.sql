-- ════════════════════════════════════════════════════════════════════════════
-- Importación del histórico de Tarima (Google Sheet)
-- ════════════════════════════════════════════════════════════════════════════
-- Requiere la migración 0007 aplicada.
-- Pasos:
--   1. Correr el PASO 1 en el SQL Editor (crea una tabla temporal de carga).
--   2. En Table Editor → importacion_tarima → "Insert" → "Import data from CSV",
--      subir scripts/importar-tarima/salida/tarima-historico.csv.
--   3. Correr el PASO 2 (verifica). Tiene que devolver 0 filas.
--   4. Correr el PASO 3 (pasa los datos a `tarima_novedades`).
--   5. Correr el PASO 4 (totales: 13.489 novedades, del 10/03/2025 al 30/11/2026).
--   6. Correr el PASO 5 (borra la tabla temporal).
-- Reimportar un archivo que se superpone no duplica: la huella lo evita.

-- ── PASO 1 · Tabla temporal de carga ───────────────────────────────────────
create table if not exists public.importacion_tarima (
  huella text, fecha text, horario text, categoria text, subcategoria text, detalle text,
  comisaria text, cgm text, se_ve_por_camara text, numero_camara text, cargado_en text, origen text
);
alter table public.importacion_tarima enable row level security;   -- sin políticas: nadie la ve desde la API
revoke all on public.importacion_tarima from anon, authenticated;


-- ── PASO 2 · Verificación: valores que no existen en los catálogos ─────────
select 'categoria' as campo, i.categoria as valor, count(*) as filas
from public.importacion_tarima i
left join public.categorias_tarima c on c.nombre = i.categoria
where c.nombre is null
group by i.categoria
union all
select 'subcategoria', i.categoria || ' / ' || i.subcategoria, count(*)
from public.importacion_tarima i
left join public.subcategorias_tarima s on s.categoria = i.categoria and s.nombre = i.subcategoria
where nullif(i.subcategoria, '') is not null and s.nombre is null
group by i.categoria, i.subcategoria
union all
select 'comisaria', i.comisaria, count(*)
from public.importacion_tarima i
left join public.comisarias c on c.nombre = i.comisaria
where c.nombre is null
group by i.comisaria;


-- ── PASO 3 · Pasar a la tabla definitiva ───────────────────────────────────
with insertadas as (
  insert into public.tarima_novedades (
    fecha, horario, categoria, subcategoria, detalle, comisaria, cgm,
    se_ve_por_camara, numero_camara, cargado_en, origen, huella
  )
  select
    fecha::date, horario::time, categoria, nullif(subcategoria, ''), nullif(detalle, ''),
    comisaria, nullif(cgm, ''), nullif(se_ve_por_camara, '')::boolean, nullif(numero_camara, ''),
    cargado_en::timestamptz, 'historico', huella
  from public.importacion_tarima
  on conflict (huella) do nothing
  returning 1
)
select
  (select count(*) from public.importacion_tarima) as filas_en_archivo,
  (select count(*) from insertadas)                as filas_nuevas;


-- ── PASO 4 · Totales ───────────────────────────────────────────────────────
select count(*) as total_historico, min(fecha) as desde, max(fecha) as hasta
from public.tarima_novedades
where origen = 'historico';


-- ── PASO 5 · Limpieza ──────────────────────────────────────────────────────
drop table public.importacion_tarima;
