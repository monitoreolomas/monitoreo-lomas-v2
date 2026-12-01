-- ════════════════════════════════════════════════════════════════════════════
-- Tareas automáticas · Paso 2 de 2: programar
-- ════════════════════════════════════════════════════════════════════════════
-- Se corre en el SQL Editor cuando la función sincronizar-novit ya está publicada
-- y tiene los secretos NOVIT_TOKEN y CLAVE_TAREAS. Se puede volver a correr:
-- cron.schedule con el mismo nombre reemplaza la programación anterior.
--
-- Ojo: pg_cron usa hora UTC (Argentina = UTC − 3).

-- Sirenas: cada 2 minutos.
select cron.schedule('sincronizar-sirenas', '*/2 * * * *', $$ select privado.llamar_sincronizacion('sirenas') $$);

-- Vecinos: todos los días a las 06:10 de Argentina (09:10 UTC).
select cron.schedule('sincronizar-vecinos', '10 9 * * *', $$ select privado.llamar_sincronizacion('vecinos') $$);

-- Mantenimiento diario (06:40 de Argentina):
--   · corridas que quedaron "en curso" (la función se cortó) pasan a error;
--   · se borran los registros de más de 30 días (sync) y de más de 7 días (pg_cron).
select cron.schedule('mantenimiento-tareas', '40 9 * * *', $$
  update public.sync_ejecuciones
     set estado = 'error', fin = now(), mensaje_error = 'La función no terminó (se cortó o no respondió).'
   where estado = 'en_curso' and inicio < now() - interval '15 minutes';
  delete from public.sync_ejecuciones where inicio < now() - interval '30 days';
  delete from cron.job_run_details where end_time < now() - interval '7 days';
$$);

-- Primera carga ahora mismo (sin esperar a la programación).
select privado.llamar_sincronizacion('vecinos');
select privado.llamar_sincronizacion('sirenas');

-- ── Para revisar (correr aparte, un minuto después) ────────────────────────
-- Últimas corridas (estado ok / error y el resumen):
--   select tarea, inicio, fin, estado, filas, detalle, mensaje_error
--   from public.sync_ejecuciones order by id desc limit 10;
--
-- Respuesta de la función a los últimos pedidos (sirve si sync_ejecuciones está vacía):
--   select id, status_code, left(content, 300) as respuesta, error_msg, created
--   from net._http_response order by id desc limit 5;
--
-- Tareas programadas:
--   select jobname, schedule, active from cron.job;
--
-- Para pausar una tarea:  select cron.unschedule('sincronizar-sirenas');
