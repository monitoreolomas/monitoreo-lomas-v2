-- ════════════════════════════════════════════════════════════════════════════
-- 0009 · Permisos de la función sincronizar-novit
-- ════════════════════════════════════════════════════════════════════════════
-- La función escribe como service_role. En este proyecto Supabase no le da
-- permisos automáticos sobre las tablas nuevas, así que se otorgan acá, solo
-- sobre las tablas que la función necesita (error visto el 01/12/2026:
-- "permission denied for table sync_ejecuciones").
-- El historial de sirenas lo escribe un trigger que corre como dueño (0008).

grant select, insert, update, delete on public.vecinos to service_role;
grant select, insert, update on public.sirenas to service_role;
grant select on public.sirenas_historial to service_role;
grant select, insert, update on public.sync_ejecuciones to service_role;
