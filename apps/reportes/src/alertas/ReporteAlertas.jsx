// Reporte de alertas: indicadores, lo que cambió, tipo, categoría, evolución, día×hora,
// turnos, hábiles vs fin de semana, zonas (ranking + mapa) y alertas cada 1.000 vecinos.
// (Los tiempos de respuesta se quitaron el 01/12/2026: no los usan.)
import { useMemo, useState } from 'react'
import {
  BellRing, CalendarDays, ChartNoAxesColumn, CircleExclamationPoint, Clock, LoaderCircle, Map as IconoMapa, Sun, Layers, Users,
} from 'lucide-react'
import { calcularPeriodo } from '@monitoreo/compartido/periodos.js'
import { CATEGORIAS_ALERTA, TIPOS_ALERTA, apariencia } from '@monitoreo/compartido/apariencia.js'
import { formatearFecha } from '@monitoreo/compartido/fechas.js'
import { DIAS_LARGOS, numero, numeroDecimal, porcentaje } from '@monitoreo/compartido/formatos.js'
import { useCatalogosReporte, useFuncion } from '../datos.js'
import { Multiseleccion, Restablecer, SelectorPeriodo } from '../filtros/Filtros.jsx'
import { SinDatos, Tarjeta } from '../graficos/base.jsx'
import { Barras } from '../graficos/Barras.jsx'
import { Indicador } from '../graficos/Indicador.jsx'
import { Mapa } from '../graficos/Mapa.jsx'
import { Segmentado } from '../graficos/Segmentado.jsx'
import { BotonPdf, EncabezadoImpresion } from '../impresion.jsx'
import { DiaHora, Evolucion, LoQueCambio, Turnos } from '../secciones.jsx'

const TIPOS = ['Sistema', 'WhatsApp', 'Botmarket']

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
            <LoQueCambio r={r} mapa={CATEGORIAS_ALERTA} unidad="alertas" />
            <PorTipo r={r} />
            <PorCategoria r={r} elegidas={f.categorias} />
            <Evolucion r={r} mapa={CATEGORIAS_ALERTA} unidad="alertas" />
            <DiaHora r={r} unidad="alertas" />
            <Turnos r={r} unidad="alertas" />
            <Zonas r={r} zonas={catalogos?.zonas ?? []} activa={zonaActiva} alActivar={setZonaActiva} />
            <VecinosPorZona r={r} />
          </div>
        </div>
      )}
    </div>
  )
}

// ── Secciones ───────────────────────────────────────────────────────────────

/**
 * Indicadores del reporte. Cada uno es una función de los datos que devuelve las props de
 * <Indicador>: así los usan este reporte y "Mi reporte" (que elige cuáles mostrar).
 */
export const KPIS_ALERTAS = [
  {
    id: 'total',
    titulo: 'Alertas en el período',
    props: (r) => ({
      principal: true,
      etiqueta: 'Alertas en el período',
      valor: numero(r.total),
      actual: r.total,
      anterior: r.total_anterior,
      aclaracion: r.comparacion ? `vs. ${numero(r.total_anterior)} del ${formatearFecha(r.comparacion.desde)} al ${formatearFecha(r.comparacion.hasta)}` : `${r.periodo.dias} días`,
    }),
  },
  {
    id: 'promedio',
    titulo: 'Promedio diario',
    props: (r) => ({
      icono: CalendarDays,
      etiqueta: 'Promedio diario',
      valor: numeroDecimal(r.promedio_diario),
      actual: r.promedio_diario,
      anterior: r.comparacion && r.total_anterior !== null ? r.total_anterior / r.comparacion.dias : null,
      aclaracion: 'alertas por día',
    }),
  },
  {
    id: 'zona_lider',
    titulo: 'Zona con más alertas',
    props: (r) => {
      // La base ya devuelve las zonas ordenadas de mayor a menor; "Sin zona" no cuenta como zona.
      const z = r.por_zona.find((x) => x.zona !== 'Sin zona')
      const hay = z && z.n > 0
      return {
        icono: IconoMapa,
        etiqueta: 'Zona con más alertas',
        valor: hay ? z.zona : '—',
        actual: z?.n,
        anterior: hay ? z.n_anterior : null,
        aclaracion: hay ? `${numero(z.n)} alertas · ${porcentaje(z.n, r.total)}` : '',
      }
    },
  },
  {
    id: 'hora_pico',
    titulo: 'Hora pico',
    props: (r) => ({
      icono: Clock,
      etiqueta: 'Hora pico',
      valor: r.picos.hora === null ? '—' : `${String(r.picos.hora).padStart(2, '0')} a ${String(r.picos.hora + 1).padStart(2, '0')} h`,
      aclaracion: r.picos.hora === null ? '' : `${numero(r.por_hora[r.picos.hora].n)} alertas`,
    }),
  },
  {
    id: 'turno_pico',
    titulo: 'Turno con más alertas',
    props: (r) => ({
      icono: Sun,
      etiqueta: 'Turno con más alertas',
      valor: r.picos.turno ?? '—',
      aclaracion: r.picos.turno ? porcentaje(r.por_turno.find((t) => t.turno === r.picos.turno).n, r.total) + ' del total' : '',
    }),
  },
  {
    id: 'dia_pico',
    titulo: 'Día con más alertas',
    props: (r) => ({
      icono: CalendarDays,
      etiqueta: 'Día con más alertas',
      valor: r.picos.dow ? DIAS_LARGOS[r.picos.dow - 1][0].toUpperCase() + DIAS_LARGOS[r.picos.dow - 1].slice(1) : '—',
      aclaracion: r.picos.dow ? `${numero(r.por_dia_semana[r.picos.dow - 1].n)} alertas` : '',
    }),
  },
]

function Indicadores({ r }) {
  return <div className="indicadores">{KPIS_ALERTAS.map((k) => <Indicador key={k.id} {...k.props(r)} />)}</div>
}

export function PorTipo({ r }) {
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

export function PorCategoria({ r, elegidas }) {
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

export function Zonas({ r, zonas, activa, alActivar }) {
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

/** Alertas cada 1.000 vecinos registrados en cada zona (uso del sistema en proporción). */
export function VecinosPorZona({ r }) {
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
