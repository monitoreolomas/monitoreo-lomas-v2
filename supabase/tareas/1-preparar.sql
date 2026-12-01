-- ════════════════════════════════════════════════════════════════════════════
-- Tareas automáticas · Paso 1 de 2: preparar
-- ════════════════════════════════════════════════════════════════════════════
-- Se corre UNA sola vez en el SQL Editor, después de la migración 0008.
-- (No es una migración: usa extensiones y Vault que solo existen en Supabase.)
--
-- Qué hace:
--   1. Activa pg_cron (programa tareas) y pg_net (permite que la base haga pedidos web).
--   2. Genera al azar la clave que usa la base para llamar a la función
--      sincronizar-novit y la guarda cifrada en Vault como 'clave_tareas'.
--   3. Crea privado.llamar_sincronizacion('vecinos' | 'sirenas').
--   4. Muestra la clave, para copiarla en los secretos de la función (CLAVE_TAREAS).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Clave al azar de 64 caracteres. Si ya existe, no se toca.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'clave_tareas') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'clave_tareas',
      'Clave con la que pg_cron llama a la función sincronizar-novit (secreto CLAVE_TAREAS).'
    );
  end if;
end $$;

-- Pide a la función que sincronice. La respuesta llega aparte (net._http_response) y
-- el resultado queda en public.sync_ejecuciones.
create or replace function privado.llamar_sincronizacion(tarea text)
returns bigint language sql security definer set search_path = ''
as $$
  select net.http_post(
    url := 'https://ckmmpbcktrepfiiycemj.supabase.co/functions/v1/sincronizar-novit',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-clave-tareas', (select decrypted_secret from vault.decrypted_secrets where name = 'clave_tareas')
    ),
    body := jsonb_build_object('tarea', tarea),
    timeout_milliseconds := 140000
  )
$$;
revoke all on function privado.llamar_sincronizacion(text) from public, anon, authenticated;

-- Copiá el valor de la columna clave_tareas (es secreto: no lo pegues en ningún chat ni archivo).
select decrypted_secret as clave_tareas from vault.decrypted_secrets where name = 'clave_tareas';
