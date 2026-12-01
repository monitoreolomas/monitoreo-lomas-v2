-- ════════════════════════════════════════════════════════════════════════════
-- 0011 · Comparación de sirenas dentro de la base (ahorro de tráfico)
-- ════════════════════════════════════════════════════════════════════════════
-- Antes, la función sincronizar-novit leía las 1.040 sirenas guardadas en cada corrida
-- (cada 2 minutos) para ver cuáles cambiaron: ~190 KB × 720 corridas por día ≈ 4 GB de
-- tráfico de salida por mes, casi todo el cupo gratuito (5 GB). Ahora la función le
-- MANDA las sirenas a la base (tráfico de entrada, que no se cobra) y la base:
--   · agrega las nuevas y actualiza solo las que tienen algún dato distinto
--     (así Realtime avisa únicamente de cambios reales);
--   · marca como inactivas las que ya no vienen de Novit (se conserva su historial).
-- Devuelve solo dos números.

create or replace function public.sincronizar_sirenas(p_sirenas jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_cambiadas integer;
  v_bajas integer;
begin
  if jsonb_typeof(p_sirenas) <> 'array' or jsonb_array_length(p_sirenas) = 0 then
    raise exception 'Se esperaba una lista de sirenas.' using errcode = '22023';
  end if;

  with datos as (
    select * from jsonb_to_recordset(p_sirenas) as x (
      novit_id text, chip_id text, modelo text, localidad_novit text, direccion text,
      lat double precision, lng double precision, online boolean, activa boolean, rssi smallint,
      error_sd boolean, error_actualizacion boolean,
      ultima_vez_online timestamptz, ultima_vez_offline timestamptz)
    where x.novit_id is not null
  )
  insert into public.sirenas as s (
    novit_id, chip_id, modelo, localidad_novit, direccion, lat, lng, online, activa, rssi,
    error_sd, error_actualizacion, ultima_vez_online, ultima_vez_offline, sincronizado_en)
  select novit_id, chip_id, modelo, nullif(trim(localidad_novit), ''), direccion, lat, lng,
         coalesce(online, false), coalesce(activa, true), rssi,
         coalesce(error_sd, false), coalesce(error_actualizacion, false),
         ultima_vez_online, ultima_vez_offline, now()
  from datos
  on conflict (novit_id) do update set
    chip_id = excluded.chip_id, modelo = excluded.modelo, localidad_novit = excluded.localidad_novit,
    direccion = excluded.direccion, lat = excluded.lat, lng = excluded.lng, online = excluded.online,
    activa = excluded.activa, rssi = excluded.rssi, error_sd = excluded.error_sd,
    error_actualizacion = excluded.error_actualizacion, ultima_vez_online = excluded.ultima_vez_online,
    ultima_vez_offline = excluded.ultima_vez_offline, sincronizado_en = excluded.sincronizado_en
  where (s.chip_id, s.modelo, s.localidad_novit, s.direccion, s.lat, s.lng, s.online, s.activa, s.rssi,
         s.error_sd, s.error_actualizacion, s.ultima_vez_online, s.ultima_vez_offline)
        is distinct from
        (excluded.chip_id, excluded.modelo, excluded.localidad_novit, excluded.direccion, excluded.lat,
         excluded.lng, excluded.online, excluded.activa, excluded.rssi, excluded.error_sd,
         excluded.error_actualizacion, excluded.ultima_vez_online, excluded.ultima_vez_offline);
  get diagnostics v_cambiadas = row_count;

  update public.sirenas s set activa = false, sincronizado_en = now()
  where s.activa
    and not (s.novit_id = any (array(select e->>'novit_id' from jsonb_array_elements(p_sirenas) e)));
  get diagnostics v_bajas = row_count;

  return jsonb_build_object('cambiadas', v_cambiadas, 'bajas', v_bajas);
end $$;

revoke all on function public.sincronizar_sirenas(jsonb) from public, anon, authenticated;
grant execute on function public.sincronizar_sirenas(jsonb) to service_role;
