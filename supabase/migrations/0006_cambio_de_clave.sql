-- ════════════════════════════════════════════════════════════════════════════
-- 0006 · Cambio obligatorio de la contraseña inicial
-- ════════════════════════════════════════════════════════════════════════════
-- El administrador crea cada usuario con una contraseña inicial. Mientras
-- `debe_cambiar_clave` sea true, la app le pide al usuario una contraseña nueva
-- y después llama a `marcar_clave_cambiada()`.
-- Si alguien olvida su contraseña, el admin le pone una nueva desde el panel y
-- vuelve a poner `debe_cambiar_clave = true`.

alter table public.perfiles
  add column if not exists debe_cambiar_clave boolean not null default true;

comment on column public.perfiles.debe_cambiar_clave is
  'Si es true, la app obliga a cambiar la contraseña al iniciar sesión.';

-- Es lo único del perfil que el usuario puede modificar, y solo en el suyo.
create or replace function public.marcar_clave_cambiada()
returns void language sql security definer set search_path = ''
as $$
  update public.perfiles set debe_cambiar_clave = false where id = auth.uid()
$$;
revoke all on function public.marcar_clave_cambiada() from public, anon;
grant execute on function public.marcar_clave_cambiada() to authenticated;
