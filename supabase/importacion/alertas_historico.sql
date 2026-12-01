-- ════════════════════════════════════════════════════════════════════════════
-- Importación del histórico de alertas (una sola vez, o para completar días)
-- ════════════════════════════════════════════════════════════════════════════
-- Pasos:
--   1. Correr el PASO 1 en el SQL Editor (crea una tabla temporal de carga).
--   2. En Table Editor → importacion_alertas → "Insert" → "Import data from CSV",
--      subir scripts/bajada-alertas/salida/alertas-historico.csv.
--   3. Correr el PASO 2 (verifica). Tiene que devolver 0 filas.
--   4. Correr el PASO 3 (pasa los datos a `alertas`).
--   5. Correr el PASO 4 (totales: tiene que dar 44.445 alertas, del 12/06/2024 al 30/11/2026).
--   6. Correr el PASO 5 (borra la tabla temporal).
-- Si se repite con un archivo que se superpone (por ejemplo, el 30/11 completo),
-- las filas que ya estaban se ignoran gracias a la huella.

-- ── PASO 1 · Tabla temporal de carga ───────────────────────────────────────
create table if not exists public.importacion_alertas (
  huella text, fecha text, horario text, tipo text, categoria text, categoria_original text,
  cgm text, estado text, prioridad text, prioridad_nivel text,
  tiempo_respuesta_seg text, tiempo_resolucion_seg text, origen text
);
alter table public.importacion_alertas enable row level security;   -- sin políticas: nadie la ve desde la API
revoke all on public.importacion_alertas from anon, authenticated;


-- ── PASO 2 · Verificación: valores que no existen en los catálogos ─────────
-- Si devuelve filas, hay que agregar esos valores al catálogo (o corregirlos) antes del paso 3.
select 'categoria' as campo, i.categoria as valor, count(*) as filas
from public.importacion_alertas i
left join public.categorias_alerta c on c.nombre = i.categoria
where c.nombre is null
group by i.categoria
union all
select 'cgm', i.cgm, count(*)
from public.importacion_alertas i
left join public.cgm z on z.nombre = i.cgm
where nullif(i.cgm, '') is not null and z.nombre is null
group by i.cgm;


-- ── PASO 3 · Pasar a la tabla definitiva ───────────────────────────────────
with insertadas as (
  insert into public.alertas (
    fecha, horario, tipo, categoria, categoria_original, cgm, estado, prioridad,
    prioridad_nivel, tiempo_respuesta_seg, tiempo_resolucion_seg, origen, huella
  )
  select
    fecha::date, horario::time, tipo, categoria, nullif(categoria_original, ''), nullif(cgm, ''),
    nullif(estado, ''), nullif(prioridad, ''), nullif(prioridad_nivel, '')::smallint,
    nullif(tiempo_respuesta_seg, '')::integer, nullif(tiempo_resolucion_seg, '')::integer,
    'historico', huella
  from public.importacion_alertas
  on conflict (huella) do nothing
  returning 1
)
select
  (select count(*) from public.importacion_alertas) as filas_en_archivo,
  (select count(*) from insertadas)                 as filas_nuevas;


-- ── PASO 4 · Totales (para comparar con Novit) ─────────────────────────────
select count(*) as total_historico, min(fecha) as desde, max(fecha) as hasta
from public.alertas
where origen = 'historico';


-- ── PASO 5 · Limpieza ──────────────────────────────────────────────────────
drop table public.importacion_alertas;
