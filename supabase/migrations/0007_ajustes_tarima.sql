-- ════════════════════════════════════════════════════════════════════════════
-- 0007 · Ajustes de Tarima a partir del histórico del Google Sheet
-- ════════════════════════════════════════════════════════════════════════════
-- Decisiones (01/12/2026):
--   · "Otros" lleva un detalle en texto libre (en el histórico hay 497 descripciones).
--   · La zona (CGM) se completa sola según la comisaría.
--   · En el histórico pueden faltar la cámara (antes de sep-2025 no se preguntaba)
--     y la subcategoría (algunos óbitos). En la carga manual siguen siendo obligatorias.

-- ── Zona de cada comisaría ─────────────────────────────────────────────────
alter table public.comisarias
  add column if not exists cgm text references public.cgm (nombre) on update cascade;

update public.comisarias c set cgm = v.cgm
from (values
  ('Cria 1ra', 'Lomas de Zamora'),
  ('Cria 2da', 'Banfield'),
  ('Cria 3ra', 'Temperley'),
  ('Cria 4ta', 'Llavallol'),
  ('Cria 5ta', 'Villa Fiorito'),
  ('Cria 6ta', 'San José'),
  ('Cria 7ma', 'Villa Centenario'),
  ('Cria 8va', 'Temperley'),
  ('Cria 9na', 'Parque Barón'),
  ('Cria 10ma', 'Ingeniero Budge'),
  ('Dto Turdera', 'Turdera'),
  ('Dto Banfield', 'Banfield'),
  ('Dto Villa Rita', 'Santa Marta')
) as v (comisaria, cgm)
where c.nombre = v.comisaria;

-- ── Corrección ortográfica ─────────────────────────────────────────────────
update public.subcategorias_tarima
set nombre = 'Con aprehendido'
where categoria = 'Persecución' and nombre = 'Con aprendido';

-- ── Campos de tarima_novedades ─────────────────────────────────────────────
alter table public.tarima_novedades
  add column if not exists detalle text check (detalle is null or length(trim(detalle)) > 0);
comment on column public.tarima_novedades.detalle is 'Descripción libre. Solo para la categoría Otros.';

alter table public.tarima_novedades alter column se_ve_por_camara drop not null;
alter table public.tarima_novedades alter column subcategoria drop not null;
comment on column public.tarima_novedades.se_ve_por_camara is 'null = sin dato (solo en el histórico).';

-- ── Validación de la carga manual ──────────────────────────────────────────
-- Corre después de privado.controlar_carga (los triggers se ejecutan en orden alfabético).
create or replace function privado.validar_tarima()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;   -- importación del histórico
  end if;

  if new.se_ve_por_camara is null then
    raise exception 'Indicá si el hecho se ve por cámara.' using errcode = 'check_violation';
  end if;
  if not new.se_ve_por_camara then
    new.numero_camara := null;
  end if;

  if new.categoria = 'Otros' then
    new.subcategoria := 'Otros';
    if new.detalle is null or length(trim(new.detalle)) = 0 then
      raise exception 'Para la categoría Otros hay que escribir un detalle.' using errcode = 'check_violation';
    end if;
    new.detalle := trim(new.detalle);
  else
    new.detalle := null;
    if new.subcategoria is null then
      raise exception 'Elegí una subcategoría.' using errcode = 'check_violation';
    end if;
  end if;

  -- La zona sale siempre de la comisaría.
  select c.cgm into new.cgm from public.comisarias c where c.nombre = new.comisaria;
  return new;
end $$;

create trigger tarima_validar
  before insert on public.tarima_novedades
  for each row execute function privado.validar_tarima();
