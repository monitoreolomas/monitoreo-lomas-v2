-- ════════════════════════════════════════════════════════════════════════════
-- 0017 · Chat: modo análisis con límite propio
-- ════════════════════════════════════════════════════════════════════════════
-- Decisión del usuario (01/12/2026): un botón "Análisis" para pedir un diagnóstico con plan
-- de acción. Esas preguntas hacen muchas consultas y usan un modelo más potente, así que
-- tienen su propio límite: 10 por hora y 30 por día por persona (las comunes siguen en
-- 40 por hora y 200 por día). El chat además responde solo sobre el módulo abierto
-- (eso se resuelve en la función chat-datos).
-- Reemplaza chat_registrar_consulta() de la 0016.

alter table public.chat_uso add column if not exists analisis boolean not null default false;
comment on column public.chat_uso.analisis is 'true = pregunta en modo análisis (límite propio).';

drop function if exists public.chat_registrar_consulta();

create or replace function public.chat_registrar_consulta(p_analisis boolean default false)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  ultima_hora integer;
  ultimo_dia integer;
  tope_hora integer := case when p_analisis then 10 else 40 end;
  tope_dia integer := case when p_analisis then 30 else 200 end;
begin
  if privado.rol_actual() is null then
    raise exception 'Tu usuario no puede usar el chat.' using errcode = '42501';
  end if;
  if not (privado.puede_ver_reporte_alertas() or privado.puede_ver_reporte_tarima()) then
    raise exception 'El chat es para quienes ven reportes.' using errcode = '42501';
  end if;

  select count(*) filter (where momento > now() - interval '1 hour'), count(*)
    into ultima_hora, ultimo_dia
  from public.chat_uso
  where perfil_id = auth.uid() and analisis = p_analisis and momento > now() - interval '1 day';

  if ultima_hora >= tope_hora or ultimo_dia >= tope_dia then
    raise exception '%', case when p_analisis
      then 'Llegaste al límite de análisis (10 por hora, 30 por día). Probá más tarde o hacé preguntas puntuales.'
      else 'Llegaste al límite de preguntas (40 por hora, 200 por día). Probá más tarde.' end
      using errcode = 'P0001';
  end if;

  insert into public.chat_uso (perfil_id, analisis) values (auth.uid(), p_analisis);
  delete from public.chat_uso where momento < now() - interval '30 days';

  return jsonb_build_object(
    'rol', privado.rol_actual(),
    'alertas', privado.puede_ver_reporte_alertas(),
    'tarima', privado.puede_ver_reporte_tarima(),
    'usadas_ultima_hora', ultima_hora + 1
  );
end $$;

revoke all on function public.chat_registrar_consulta(boolean) from public, anon;
grant execute on function public.chat_registrar_consulta(boolean) to authenticated;
