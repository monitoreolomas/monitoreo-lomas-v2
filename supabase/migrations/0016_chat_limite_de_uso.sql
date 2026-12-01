-- ════════════════════════════════════════════════════════════════════════════
-- 0016 · Chat de datos: límite de uso por persona
-- ════════════════════════════════════════════════════════════════════════════
-- La función chat-datos llama a public.chat_registrar_consulta() con la sesión de quien
-- pregunta. Se guarda solo CUÁNDO preguntó cada uno (nunca el texto de la pregunta),
-- para no agotar el cupo gratuito del proveedor del modelo.
-- Límites: 40 preguntas por hora y 200 por día por persona (se cambian acá).

create table public.chat_uso (
  id         bigint generated always as identity primary key,
  perfil_id  uuid not null references public.perfiles (id) on delete cascade,
  momento    timestamptz not null default now()
);
create index chat_uso_perfil_momento_idx on public.chat_uso (perfil_id, momento desc);
comment on table public.chat_uso is 'Momento de cada pregunta al chat (sin el texto), para el límite de uso.';

alter table public.chat_uso enable row level security;
revoke all on public.chat_uso from anon, authenticated;
-- Solo el admin lo ve desde el panel; nadie lo toca desde las apps (lo escribe la función de abajo).
grant select on public.chat_uso to authenticated;
create policy "admin ve el uso del chat" on public.chat_uso
  for select to authenticated using ((select privado.es_admin()));

create or replace function public.chat_registrar_consulta()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  ultima_hora integer;
  ultimo_dia integer;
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
  where perfil_id = auth.uid() and momento > now() - interval '1 day';

  if ultima_hora >= 40 or ultimo_dia >= 200 then
    raise exception 'Llegaste al límite de preguntas (40 por hora, 200 por día). Probá más tarde.'
      using errcode = 'P0001';
  end if;

  insert into public.chat_uso (perfil_id) values (auth.uid());
  -- Limpieza: se conserva solo lo de los últimos 30 días.
  delete from public.chat_uso where momento < now() - interval '30 days';

  return jsonb_build_object(
    'rol', privado.rol_actual(),
    'alertas', privado.puede_ver_reporte_alertas(),
    'tarima', privado.puede_ver_reporte_tarima(),
    'usadas_ultima_hora', ultima_hora + 1
  );
end $$;

revoke all on function public.chat_registrar_consulta() from public, anon;
grant execute on function public.chat_registrar_consulta() to authenticated;
