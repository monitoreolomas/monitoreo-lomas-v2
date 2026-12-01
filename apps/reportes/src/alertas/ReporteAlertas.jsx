// Reporte de alertas: indicadores, lo que cambió, tipo, categoría, evolución, día×hora,
// turnos, hábiles vs fin de semana, zonas (ranking + mapa) y alertas cada 1.000 vecinos.
// (Los tiempos de respuesta se quitaron el 01/12/2026: no los usan.)
import { useMemo, useState } from 'react'
import {
  ArrowUpDown, BellRing, CalendarDays, ChartNoAxesColumn, CircleExclamationPoint, Clock, Grid3x3, LoaderCircle,
  Map as IconoMapa, Sun, Layers, TrendingDown, TrendingUp, Users,
} from 'lucide-react'
import { calcularPeriodo, largoEnDias } from '@monitoreo/compartido/periodos.js'
import { CATEGORIAS_ALERTA, TIPOS_ALERTA, apariencia } from '@monitoreo/compartido/apariencia.js'
import { formatearFecha, diaDeLaSemana } from '@monitoreo/compartido/fechas.js'
import { DIAS_LARGOS, diaMes, mesAnio, numero, numeroDecimal, porcentaje } from '@monitoreo/compartido/formatos.js'
import { useCatalogosReporte, useFuncion } from '../datos.js'
import { Multiseleccion, Restablecer, SelectorPeriodo } from '../filtros/Filtros.jsx'
import { SinDatos, Tarjeta } from '../graficos/base.jsx'
import { Barras, Variacion } from '../graficos/Barras.jsx'
import { Calor } from '../graficos/Calor.jsx'
import { Columnas } from '../graficos/Columnas.jsx'
import { Indicador } from '../graficos/Indicador.jsx'
import { Mapa } from '../graficos/Mapa.jsx'
import { Segmentado } from '../graficos/Segmentado.jsx'
import { BotonPdf, EncabezadoImpresion } from '../impresion.jsx'

const TIPOS = ['Sistema', 'WhatsApp', 'Botmarket']
const MAXIMO_DIAS_POR_DIA = 92 // en períodos más largos, la evolución va por mes

const FILTROS_INICIALES = { preset: 'mes', personalizado: { desde: '', hasta: '' }, tipos: null, categorias: null, zonas: null }

export function ReporteAlertas() {
  const { catalogos, error: errorCatalogos } = useCatalogosReporte()
  const [f, setF] = useState(FILTROS_INICIALES)
  const [zonaActiva, setZonaActiva] = useState(null)
  const periodo = useMemo(() => calcularPeriodo(f.preset, f.personalizado), [f.preset, f.personalizado])

  const parametros = periodo && {
    p_desde: periodo.desde,
    p_hasta: periodo.hasta,
    p_tipos: f.tipos,
    p_categorias: f.categorias,
    p_zonas: f.zonas,
    p_comp_desde: periodo.comparacion?.desde ?? null,
    p_comp_hasta: periodo.comparacion?.hasta ?? null,
  }
  const { datos: r, error, cargando } = useFuncion('reporte_alertas', parametros)

  const opcionesZona = [...(catalogos?.zonas.map((z) => z.nombre) ?? []), 'Sin zona'].map((z) => ({ valor: z, texto: z }))
  const conFiltros = f.tipos || f.categorias || f.zonas

  return (
    <div className="reporte">
      <div className="titulo-pagina">
        <span className="insignia insignia-grande" style={{ '--c': 'var(--serie-sirena)' }}><BellRing size={26} /></span>
        <div>
          <h1>Reporte de alertas</h1>
          <p>WhatsApp, Botmarket y Sistema. Las alertas anuladas no se cuentan.</p>
        </div>
        {r && <BotonPdf titulo="Reporte de alertas" />}
      </div>
      <EncabezadoImpresion
        titulo="Reporte de alertas"
        detalle={[
          periodo && `Período: ${formatearFecha(periodo.desde)} al ${formatearFecha(periodo.hasta)}${periodo.comparacion ? ` · comparado con ${formatearFecha(periodo.comparacion.desde)} al ${formatearFecha(periodo.comparacion.hasta)}` : ''}`,
          `Tipo: ${f.tipos?.join(', ') ?? 'todos'} · Categoría: ${f.categorias?.join(', ') ?? 'todas'} · Zona: ${f.zonas?.join(', ') ?? 'todas'}`,
          'Las alertas anuladas no se cuentan.',
        ]}
      />

      <div className="filtros" role="search" aria-label="Filtros del reporte">
        <SelectorPeriodo preset={f.preset} personalizado={f.personalizado} periodo={periodo} alCambiar={(c) => setF({ ...f, ...c })} />
        <Multiseleccion
          titulo="Tipo"
          plural="tipos"
          todas="Todos"
          opciones={TIPOS.map((t) => ({ valor: t, texto: t, ...apariencia(TIPOS_ALERTA, t) }))}
          valor={f.tipos}
          alCambiar={(tipos) => setF({ ...f, tipos })}
        />
        <Multiseleccion
          titulo="Categoría"
          plural="categorías"
          opciones={(catalogos?.categoriasAlerta ?? []).map((c) => ({ valor: c, texto: c, ...apariencia(CATEGORIAS_ALERTA, c) }))}
          valor={f.categorias}
          alCambiar={(categorias) => setF({ ...f, categorias })}
        />
        <Multiseleccion titulo="Zona" plural="zonas" opciones={opcionesZona} valor={f.zonas} alCambiar={(zonas) => setF({ ...f, zonas })} />
        <Restablecer visible={conFiltros} alHacerClic={() => setF({ ...f, tipos: null, categorias: null, zonas: null })} />
        {cargando && r && <span className="nota filtro-cargando"><LoaderCircle size={15} className="girando" /> Actualizando…</span>}
      </div>

      {f.preset === 'personalizado' && !periodo && (
        <p className="aviso aviso-alerta"><CircleExclamationPoint size={18} /> Elegí las dos fechas (la primera no puede ser posterior a la segunda).</p>
      )}
      {(error || errorCatalogos) && (
        <p className="aviso aviso-error" role="alert"><CircleExclamationPoint size={18} /> {error || errorCatalogos}</p>
      )}

      {!r ? (
        periodo && !error && <div className="vacio"><LoaderCircle size={28} className="girando" /> Calculando el reporte…</div>
      ) : (
        <div className={`reporte-cuerpo ${cargando ? 'recargando' : ''}`}>
          <Indicadores r={r} />
          <div className="reporte-grilla">
            <LoQueCambio r={r} />
            <PorTipo r={r} />
            <PorCategoria r={r} elegidas={f.categorias} />
            <Evolucion r={r} />
            <DiaHora r={r} />
            <Turnos r={r} />
            <Zonas r={r} zonas={catalogos?.zonas ?? []} activa={zonaActiva} alActivar={setZonaActiva} />
            <VecinosPorZona r={r} />
          </div>
        </div>
      )}
    </div>
  )
}

// ── Secciones ───────────────────────────────────────────────────────────────

function Indicadores({ r }) {
  const comp = r.comparacion
  // La base ya devuelve las zonas ordenadas de mayor a menor; "Sin zona" no cuenta como zona.
  const zonaLider = r.por_zona.find((z) => z.zona !== 'Sin zona')
  return (
    <div className="indicadores">
      <Indicador
        principal
        etiqueta="Alertas en el período"
        valor={numero(r.total)}
        actual={r.total}
        anterior={r.total_anterior}
        aclaracion={comp ? `vs. ${numero(r.total_anterior)} del ${formatearFecha(comp.desde)} al ${formatearFecha(comp.hasta)}` : `${r.periodo.dias} días`}
      />
      <Indicador
        icono={CalendarDays}
        etiqueta="Promedio diario"
        valor={numeroDecimal(r.promedio_diario)}
        actual={r.promedio_diario}
        anterior={comp && r.total_anterior !== null ? r.total_anterior / comp.dias : null}
        aclaracion="alertas por día"
      />
      <Indicador
        icono={IconoMapa}
        etiqueta="Zona con más alertas"
        valor={zonaLider && zonaLider.n > 0 ? zonaLider.zona : '—'}
        actual={zonaLider?.n}
        anterior={zonaLider?.n > 0 ? zonaLider.n_anterior : null}
        aclaracion={zonaLider && zonaLider.n > 0 ? `${numero(zonaLider.n)} alertas · ${porcentaje(zonaLider.n, r.total)}` : ''}
      />
      <Indicador
        icono={Clock}
        etiqueta="Hora pico"
        valor={r.picos.hora === null ? '—' : `${String(r.picos.hora).padStart(2, '0')} a ${String(r.picos.hora + 1).padStart(2, '0')} h`}
        aclaracion={r.picos.hora === null ? '' : `${numero(r.por_hora[r.picos.hora].n)} alertas`}
      />
      <Indicador
        icono={Sun}
        etiqueta="Turno con más alertas"
        valor={r.picos.turno ?? '—'}
        aclaracion={r.picos.turno ? porcentaje(r.por_turno.find((t) => t.turno === r.picos.turno).n, r.total) + ' del total' : ''}
      />
      <Indicador
        icono={CalendarDays}
        etiqueta="Día con más alertas"
        valor={r.picos.dow ? DIAS_LARGOS[r.picos.dow - 1][0].toUpperCase() + DIAS_LARGOS[r.picos.dow - 1].slice(1) : '—'}
        aclaracion={r.picos.dow ? `${numero(r.por_dia_semana[r.picos.dow - 1].n)} alertas` : ''}
      />
    </div>
  )
}

function PorTipo({ r }) {
  const partes = r.por_tipo.map((t) => ({ clave: t.tipo, etiqueta: t.tipo, n: t.n, ...apariencia(TIPOS_ALERTA, t.tipo) }))
  return (
    <Tarjeta
      titulo="Por tipo"
      subtitulo="Cómo llegaron las alertas"
      icono={Layers}
      ancho="mitad"
      tabla={{
        columnas: ['Tipo', 'Alertas', '% del total', 'Período anterior'],
        filas: r.por_tipo.map((t) => [t.tipo, numero(t.n), porcentaje(t.n, r.total), t.n_anterior === null ? '—' : numero(t.n_anterior)]),
      }}
    >
      <Segmentado partes={partes} conValores={false} />
      <Barras
        filas={r.por_tipo.map((t) => ({ clave: t.tipo, etiqueta: t.tipo, n: t.n, anterior: t.n_anterior, ...apariencia(TIPOS_ALERTA, t.tipo) }))}
        total={r.total}
      />
    </Tarjeta>
  )
}

function PorCategoria({ r, elegidas }) {
  // Con filtro de categoría se muestran solo las elegidas (el resto daría 0).
  const filas = r.por_categoria
    .filter((c) => !elegidas || elegidas.includes(c.categoria))
    .sort((a, b) => b.n - a.n)
    .map((c) => ({ clave: c.categoria, etiqueta: c.categoria, n: c.n, anterior: c.n_anterior, ...apariencia(CATEGORIAS_ALERTA, c.categoria) }))
  return (
    <Tarjeta
      titulo="Por categoría"
      subtitulo="De mayor a menor, con la variación contra el período anterior"
      icono={ChartNoAxesColumn}
      ancho="mitad"
      tabla={{
        columnas: ['Categoría', 'Alertas', '% del total', 'Período anterior'],
        filas: filas.map((c) => [c.etiqueta, numero(c.n), porcentaje(c.n, r.total), c.anterior === null ? '—' : numero(c.anterior)]),
      }}
    >
      {r.total ? <Barras filas={filas} total={r.total} /> : <SinDatos />}
    </Tarjeta>
  )
}

function Evolucion({ r }) {
  const porDia = largoEnDias(r.periodo.desde, r.periodo.hasta) <= MAXIMO_DIAS_POR_DIA
  const colores = (porCategoria) =>
    Object.entries(porCategoria)
      .sort((a, b) => b[1] - a[1])
      .map(([c, n]) => ({ etiqueta: c, valor: numero(n), color: apariencia(CATEGORIAS_ALERTA, c).color }))
  const datos = porDia
    ? r.por_dia.map((d) => ({
        clave: d.fecha,
        etiqueta: diaMes(d.fecha),
        n: d.n,
        sombreado: d.finde,
        tooltip: { titulo: `${diaDeLaSemana(d.fecha)} ${formatearFecha(d.fecha)}${d.finde ? ' · horario de fin de semana' : ''}`, filas: [{ etiqueta: 'alertas', valor: numero(d.n) }, ...colores(d.por_categoria)] },
      }))
    : r.por_mes.map((m) => ({
        clave: m.mes,
        etiqueta: mesAnio(m.mes),
        n: m.n,
        tooltip: { titulo: mesAnio(m.mes), filas: [{ etiqueta: 'alertas', valor: numero(m.n) }, { etiqueta: 'por día', valor: numeroDecimal(m.n / m.dias) }] },
      }))
  return (
    <Tarjeta
      titulo={porDia ? 'Alertas por día' : 'Alertas por mes'}
      subtitulo={porDia ? "Pasá el mouse por una columna para ver el detalle por categoría" : "En períodos de más de tres meses se agrupa por mes (el mes en curso puede estar incompleto)"}
      icono={ChartNoAxesColumn}
      ancho="completo"
      tabla={{
        columnas: [porDia ? 'Fecha' : 'Mes', 'Alertas'],
        filas: porDia ? r.por_dia.map((d) => [formatearFecha(d.fecha), numero(d.n)]) : r.por_mes.map((m) => [mesAnio(m.mes), numero(m.n)]),
      }}
    >
      <Columnas
        datos={datos}
        cadaEtiqueta={Math.max(1, Math.ceil(datos.length / 16))}
        notaSombreado={porDia ? 'Sábados, domingos, feriados y asuetos (horario de fin de semana)' : undefined}
      />
    </Tarjeta>
  )
}

function DiaHora({ r }) {
  return (
    <Tarjeta
      titulo="Día de la semana y hora"
      subtitulo="Más oscuro, más alertas"
      icono={Grid3x3}
      ancho="dos-tercios"
      tabla={{
        columnas: ['Día', ...Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')} h`)],
        filas: r.calor.map((fila, d) => [DIAS_LARGOS[d], ...fila.map(numero)]),
      }}
    >
      {r.total ? <Calor matriz={r.calor} /> : <SinDatos />}
      <h3 className="subtitulo-grafico">Por hora del día</h3>
      <Columnas
        datos={r.por_hora.map((h) => ({
          clave: h.hora,
          etiqueta: String(h.hora).padStart(2, '0'),
          n: h.n,
          tooltip: { titulo: `De ${String(h.hora).padStart(2, '0')} a ${String(h.hora + 1).padStart(2, '0')} h`, filas: [{ etiqueta: 'alertas', valor: numero(h.n) }] },
        }))}
        cadaEtiqueta={3}
      />
    </Tarjeta>
  )
}

function Turnos({ r }) {
  return (
    <Tarjeta
      titulo="Turnos"
      subtitulo="Hábiles: mañana 6–14, tarde 14–22, noche 22–6 · Fin de semana y feriados: mañana 6–18, noche 18–6"
      icono={Sun}
      ancho="tercio"
      tabla={{
        columnas: ['Grupo', 'Alertas', 'Días', 'Promedio por día'],
        filas: [
          ...r.por_turno.map((t) => [`Turno ${t.turno.toLowerCase()}`, numero(t.n), '', '']),
          ...r.habil_finde.map((g) => [g.grupo, numero(g.n), numero(g.dias), g.dias ? numeroDecimal(g.n / g.dias) : '—']),
        ],
      }}
    >
      <Barras filas={r.por_turno.map((t) => ({ clave: t.turno, etiqueta: t.turno, n: t.n }))} total={r.total} />
      <h3 className="subtitulo-grafico">Promedio por día</h3>
      <div className="par-indicadores">
        {r.habil_finde.map((g) => (
          <div key={g.grupo} className="mini-indicador">
            <strong>{g.dias ? numeroDecimal(g.n / g.dias) : '—'}</strong>
            <span>{g.grupo}</span>
            <small>{numero(g.n)} alertas en {numero(g.dias)} {g.dias === 1 ? "día" : "días"}</small>
          </div>
        ))}
      </div>
    </Tarjeta>
  )
}

function Zonas({ r, zonas, activa, alActivar }) {
  const valores = Object.fromEntries(r.por_zona.map((z) => [z.zona, z.n]))
  return (
    <>
      <Tarjeta
        titulo="Por zona (CGM)"
        subtitulo="Ranking con la variación contra el período anterior"
        icono={ChartNoAxesColumn}
        ancho="mitad"
        tabla={{
          columnas: ['Zona', 'Alertas', '% del total', 'Período anterior', ...r.por_categoria.map((c) => c.categoria)],
          filas: r.por_zona.map((z) => [z.zona, numero(z.n), porcentaje(z.n, r.total), z.n_anterior === null ? '—' : numero(z.n_anterior), ...r.por_categoria.map((c) => numero(z.por_categoria[c.categoria] ?? 0))]),
        }}
      >
        <Barras
          filas={r.por_zona.map((z) => ({ clave: z.zona, etiqueta: z.zona, n: z.n, anterior: z.n_anterior }))}
          total={r.total}
          activa={activa}
          alActivar={alActivar}
        />
      </Tarjeta>
      <Tarjeta titulo="Mapa de zonas" subtitulo="Más oscuro, más alertas. Las alertas sin zona no aparecen en el mapa." icono={IconoMapa} ancho="mitad">
        <Mapa zonas={zonas} valores={valores} activa={activa} alActivar={alActivar} />
      </Tarjeta>
    </>
  )
}

/** Zonas y categorías que más subieron y bajaron contra el período anterior. */
function LoQueCambio({ r }) {
  if (!r.cambios) return null
  const { subas, bajas } = r.cambios
  const fila = (c) => {
    const { icono: Icono, color } = c.dimension === 'categoria' ? apariencia(CATEGORIAS_ALERTA, c.nombre) : { icono: IconoMapa }
    return (
      <li key={`${c.dimension}-${c.nombre}`} className="cambio">
        <span className="cambio-nombre">
          <Icono size={15} style={{ color: color ?? 'var(--texto-3)' }} />
          <span>{c.nombre}</span>
          <small>{c.dimension === 'categoria' ? 'categoría' : 'zona'}</small>
        </span>
        <span className="cambio-numeros">
          <strong>{c.diferencia > 0 ? '+' : '−'}{numero(Math.abs(c.diferencia))}</strong>
          <small>{numero(c.n_anterior)} → {numero(c.n)}</small>
          <Variacion actual={c.n} anterior={c.n_anterior} compacta />
        </span>
      </li>
    )
  }
  return (
    <Tarjeta
      titulo="Lo que cambió"
      subtitulo={`Contra el ${formatearFecha(r.comparacion.desde)} al ${formatearFecha(r.comparacion.hasta)} · solo zonas y categorías con al menos 5 alertas`}
      icono={ArrowUpDown}
      ancho="completo"
      tabla={{
        columnas: ['', 'Zona o categoría', 'Período anterior', 'Período actual', 'Diferencia'],
        filas: [...subas, ...bajas].map((c) => [c.diferencia > 0 ? 'Subió' : 'Bajó', `${c.nombre} (${c.dimension === 'categoria' ? 'categoría' : 'zona'})`, numero(c.n_anterior), numero(c.n), numero(c.diferencia)]),
      }}
    >
      {!subas.length && !bajas.length ? (
        <SinDatos texto="No hubo cambios de peso contra el período anterior." />
      ) : (
        <div className="cambios">
          <div>
            <h3 className="subtitulo-grafico cambios-titulo"><TrendingUp size={15} /> Más subieron</h3>
            {subas.length ? <ul className="lista-cambios">{subas.map(fila)}</ul> : <p className="nota">Nada subió de forma notable.</p>}
          </div>
          <div>
            <h3 className="subtitulo-grafico cambios-titulo"><TrendingDown size={15} /> Más bajaron</h3>
            {bajas.length ? <ul className="lista-cambios">{bajas.map(fila)}</ul> : <p className="nota">Nada bajó de forma notable.</p>}
          </div>
        </div>
      )}
    </Tarjeta>
  )
}

/** Alertas cada 1.000 vecinos registrados en cada zona (uso del sistema en proporción). */
function VecinosPorZona({ r }) {
  const filas = r.vecinos_por_zona.filter((z) => z.vecinos > 0)
  return (
    <Tarjeta
      titulo="Alertas cada 1.000 vecinos registrados"
      subtitulo={`Muestra en qué zonas se usa más el sistema en proporción a sus usuarios. ${numero(r.vecinos_total)} vecinos activos registrados al ${formatearFecha(r.periodo.hasta)}.`}
      icono={Users}
      ancho="completo"
      tabla={{
        columnas: ['Zona', 'Vecinos registrados', 'Alertas', 'Cada 1.000 vecinos'],
        filas: r.vecinos_por_zona.map((z) => [z.zona, numero(z.vecinos), numero(z.alertas), z.cada_mil === null ? '—' : numeroDecimal(z.cada_mil)]),
      }}
    >
      {filas.length ? (
        <div className="dos-columnas">
          <Barras
            filas={filas.map((z) => ({
              clave: z.zona,
              etiqueta: z.zona,
              n: z.cada_mil,
              textoValor: numeroDecimal(z.cada_mil),
              textoDetalle: '',
              textoExtra: `${numero(z.alertas)} / ${numero(z.vecinos)}`,
            }))}
          />
          <p className="nota">
            Por ejemplo, 25 significa 25 alertas por cada 1.000 vecinos con la app en esa zona. A la derecha: alertas / vecinos.
            Se cuentan los vecinos activos que ya estaban registrados al final del período.
          </p>
        </div>
      ) : (
        <SinDatos texto="Todavía no hay vecinos sincronizados con zona." />
      )}
    </Tarjeta>
  )
}
