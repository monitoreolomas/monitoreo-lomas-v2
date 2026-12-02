// Reporte de Tarima (etapa 3): indicadores (con índice de riesgo y cámara), lo que cambió,
// categorías con detalle de subcategorías, evolución, día × hora, turnos, comisarías con
// cobertura de cámara, zonas (ranking + mapa) y cruce comisaría × categoría.
// Índice de riesgo: peso promedio por novedad (1 a 5), con el peso de cada categoría.
import { useMemo, useState } from 'react'
import { Building, Cctv, ChartNoAxesColumn, CircleExclamationPoint, Clock, Grid3x3, LoaderCircle, Map as IconoMapa, ShieldExclamationPoint, Video } from 'lucide-react'
import { calcularPeriodo } from '@monitoreo/compartido/periodos.js'
import { CATEGORIAS_TARIMA, apariencia } from '@monitoreo/compartido/apariencia.js'
import { formatearFecha } from '@monitoreo/compartido/fechas.js'
import { numero, numeroDecimal, porcentaje } from '@monitoreo/compartido/formatos.js'
import { useCatalogosReporte, useFuncion } from '../datos.js'
import { Multiseleccion, Restablecer, SelectorPeriodo } from '../filtros/Filtros.jsx'
import { SinDatos, Tarjeta } from '../graficos/base.jsx'
import { Barras } from '../graficos/Barras.jsx'
import { Indicador } from '../graficos/Indicador.jsx'
import { Mapa } from '../graficos/Mapa.jsx'
import { MatrizCalor } from '../graficos/MatrizCalor.jsx'
import { BotonPdf, EncabezadoImpresion } from '../impresion.jsx'
import { DiaHora, Evolucion, LoQueCambio, Turnos } from '../secciones.jsx'

const UNIDAD = 'novedades'
const FILTROS_INICIALES = { preset: 'mes', personalizado: { desde: '', hasta: '' }, categorias: null, comisarias: null, zonas: null }
const pct = (a, b) => (b ? (a / b) * 100 : null)

export function ReporteTarima() {
  const { catalogos, error: errorCatalogos } = useCatalogosReporte()
  const [f, setF] = useState(FILTROS_INICIALES)
  const [zonaActiva, setZonaActiva] = useState(null)
  const periodo = useMemo(() => calcularPeriodo(f.preset, f.personalizado), [f.preset, f.personalizado])
  const { datos: r, error, cargando } = useFuncion(
    'reporte_tarima',
    periodo && {
      p_desde: periodo.desde,
      p_hasta: periodo.hasta,
      p_categorias: f.categorias,
      p_comisarias: f.comisarias,
      p_zonas: f.zonas,
      p_comp_desde: periodo.comparacion?.desde ?? null,
      p_comp_hasta: periodo.comparacion?.hasta ?? null,
    },
  )
  const conFiltros = f.categorias || f.comisarias || f.zonas

  return (
    <div className="reporte">
      <div className="titulo-pagina">
        <span className="insignia insignia-grande" style={{ '--c': 'var(--serie-ambulancia)' }}><Cctv size={26} /></span>
        <div>
          <h1>Reporte de Tarima</h1>
          <p>Novedades del Centro de Operaciones. Las anuladas no se cuentan.</p>
        </div>
        {r && <BotonPdf titulo="Reporte de Tarima" />}
      </div>
      <EncabezadoImpresion
        titulo="Reporte de Tarima"
        detalle={[
          periodo && `Período: ${formatearFecha(periodo.desde)} al ${formatearFecha(periodo.hasta)}${periodo.comparacion ? ` · comparado con ${formatearFecha(periodo.comparacion.desde)} al ${formatearFecha(periodo.comparacion.hasta)}` : ''}`,
          `Categoría: ${f.categorias?.join(', ') ?? 'todas'} · Comisaría: ${f.comisarias?.join(', ') ?? 'todas'} · Zona: ${f.zonas?.join(', ') ?? 'todas'}`,
          'Las novedades anuladas no se cuentan. Índice de riesgo: peso promedio por novedad (1 a 5).',
        ]}
      />

      <div className="filtros" role="search" aria-label="Filtros del reporte">
        <SelectorPeriodo preset={f.preset} personalizado={f.personalizado} periodo={periodo} alCambiar={(c) => setF({ ...f, ...c })} />
        <Multiseleccion
          titulo="Categoría"
          plural="categorías"
          opciones={(catalogos?.categoriasTarima ?? []).map((c) => ({ valor: c, texto: c, ...apariencia(CATEGORIAS_TARIMA, c) }))}
          valor={f.categorias}
          alCambiar={(categorias) => setF({ ...f, categorias })}
        />
        <Multiseleccion
          titulo="Comisaría"
          plural="comisarías"
          opciones={(catalogos?.comisarias ?? []).map((c) => ({ valor: c, texto: c }))}
          valor={f.comisarias}
          alCambiar={(comisarias) => setF({ ...f, comisarias })}
        />
        <Multiseleccion
          titulo="Zona"
          plural="zonas"
          opciones={[...(catalogos?.zonas.map((z) => z.nombre) ?? []), 'Sin zona'].map((z) => ({ valor: z, texto: z }))}
          valor={f.zonas}
          alCambiar={(zonas) => setF({ ...f, zonas })}
        />
        <Restablecer visible={conFiltros} alHacerClic={() => setF({ ...f, categorias: null, comisarias: null, zonas: null })} />
        {cargando && r && <span className="nota filtro-cargando"><LoaderCircle size={15} className="girando" /> Actualizando…</span>}
      </div>

      {f.preset === 'personalizado' && !periodo && (
        <p className="aviso aviso-alerta"><CircleExclamationPoint size={18} /> Elegí las dos fechas (la primera no puede ser posterior a la segunda).</p>
      )}
      {(error || errorCatalogos) && <p className="aviso aviso-error" role="alert"><CircleExclamationPoint size={18} /> {error || errorCatalogos}</p>}

      {!r ? (
        periodo && !error && <div className="vacio"><LoaderCircle size={28} className="girando" /> Calculando el reporte…</div>
      ) : (
        <div className={`reporte-cuerpo ${cargando ? 'recargando' : ''}`}>
          <Indicadores r={r} />
          <div className="reporte-grilla">
            <LoQueCambio r={r} mapa={CATEGORIAS_TARIMA} unidad={UNIDAD} />
            <Categorias r={r} elegidas={f.categorias} />
            <Evolucion r={r} mapa={CATEGORIAS_TARIMA} unidad={UNIDAD} />
            <DiaHora r={r} unidad={UNIDAD} />
            <Turnos r={r} unidad={UNIDAD} />
            <Comisarias r={r} />
            <Zonas r={r} zonas={catalogos?.zonas ?? []} activa={zonaActiva} alActivar={setZonaActiva} />
            <Cruce r={r} />
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Indicadores del reporte. Cada uno devuelve las props de <Indicador> a partir de los datos:
 * los usan este reporte y "Mi reporte" (que elige cuáles mostrar).
 */
export const KPIS_TARIMA = [
  {
    id: 'total',
    titulo: 'Novedades en el período',
    props: (r) => ({
      principal: true,
      etiqueta: 'Novedades en el período',
      valor: numero(r.total),
      actual: r.total,
      anterior: r.total_anterior,
      aclaracion: r.comparacion ? `vs. ${numero(r.total_anterior)} del ${formatearFecha(r.comparacion.desde)} al ${formatearFecha(r.comparacion.hasta)}` : `${r.periodo.dias} días`,
    }),
  },
  {
    id: 'riesgo',
    titulo: 'Índice de riesgo',
    props: (r) => ({
      icono: ShieldExclamationPoint,
      etiqueta: 'Índice de riesgo',
      valor: r.riesgo.indice === null ? '—' : numeroDecimal(r.riesgo.indice),
      actual: r.riesgo.indice,
      anterior: r.riesgo.indice === null ? null : r.riesgo.indice_anterior,
      aclaracion: 'escala 1 (bajo) a 5 (alto)',
    }),
  },
  {
    id: 'camara',
    titulo: 'Vistas por cámara',
    props: (r) => {
      const conDato = r.camara.con + r.camara.sin
      return {
        icono: Video,
        etiqueta: 'Vistas por cámara',
        valor: conDato ? porcentaje(r.camara.con, conDato) : '—',
        actual: pct(r.camara.con, conDato),
        anterior: r.camara.con_dato_anterior ? pct(r.camara.con_anterior, r.camara.con_dato_anterior) : null,
        subirEsBueno: true,
        aclaracion: `${numero(r.camara.con)} de ${numero(conDato)}${r.camara.sin_dato ? ` · ${numero(r.camara.sin_dato)} sin dato` : ''}`,
      }
    },
  },
  {
    id: 'comisaria_lider',
    titulo: 'Comisaría con más novedades',
    props: (r) => {
      const c = r.por_comisaria.find((x) => x.n > 0)
      return { icono: Building, etiqueta: 'Comisaría con más novedades', valor: c?.comisaria ?? '—', actual: c?.n, anterior: c ? c.n_anterior : null, aclaracion: c ? `${numero(c.n)} · ${porcentaje(c.n, r.total)}` : '' }
    },
  },
  {
    id: 'zona_lider',
    titulo: 'Zona con más novedades',
    props: (r) => {
      const z = r.por_zona.find((x) => x.zona !== 'Sin zona' && x.n > 0)
      return { icono: IconoMapa, etiqueta: 'Zona con más novedades', valor: z?.zona ?? '—', actual: z?.n, anterior: z ? z.n_anterior : null, aclaracion: z ? `${numero(z.n)} · ${porcentaje(z.n, r.total)}` : '' }
    },
  },
  {
    id: 'hora_pico',
    titulo: 'Hora pico',
    props: (r) => ({
      icono: Clock,
      etiqueta: 'Hora pico',
      valor: r.picos.hora === null ? '—' : `${String(r.picos.hora).padStart(2, '0')} a ${String(r.picos.hora + 1).padStart(2, '0')} h`,
      aclaracion: r.picos.hora === null ? '' : `${numero(r.por_hora[r.picos.hora].n)} novedades · turno ${r.picos.turno?.toLowerCase() ?? ''}`,
    }),
  },
]

function Indicadores({ r }) {
  return <div className="indicadores">{KPIS_TARIMA.map((k) => <Indicador key={k.id} {...k.props(r)} />)}</div>
}

/** Categorías (de mayor a menor) y, al lado, el detalle de la elegida por subcategoría. */
export function Categorias({ r, elegidas }) {
  const filas = r.por_categoria
    .filter((c) => !elegidas || elegidas.includes(c.categoria))
    .sort((a, b) => b.n - a.n)
  const [elegida, setElegida] = useState(null)
  const actual = filas.find((c) => c.categoria === elegida) ?? filas.find((c) => c.n > 0) ?? filas[0]
  const ap = actual ? apariencia(CATEGORIAS_TARIMA, actual.categoria) : null
  return (
    <>
      <Tarjeta
        titulo="Por categoría"
        subtitulo="Hacé clic en una categoría para ver sus subcategorías · a la derecha, la variación"
        icono={ChartNoAxesColumn}
        ancho="mitad"
        tabla={{
          columnas: ['Categoría', 'Peso de riesgo', 'Novedades', '% del total', 'Período anterior', '% vistas por cámara'],
          filas: filas.map((c) => [c.categoria, c.riesgo, numero(c.n), porcentaje(c.n, r.total), c.n_anterior === null ? '—' : numero(c.n_anterior), c.con_dato_camara ? porcentaje(c.con_camara, c.con_dato_camara) : '—']),
        }}
      >
        {r.total ? (
          <Barras
            filas={filas.map((c) => ({
              clave: c.categoria,
              etiqueta: c.categoria,
              icono: apariencia(CATEGORIAS_TARIMA, c.categoria).icono,
              colorIcono: apariencia(CATEGORIAS_TARIMA, c.categoria).color,
              n: c.n,
              anterior: c.n_anterior,
            }))}
            total={r.total}
            elegida={actual?.categoria}
            alElegir={setElegida}
          />
        ) : (
          <SinDatos texto="No hay novedades en este período con los filtros elegidos." />
        )}
      </Tarjeta>
      <Tarjeta
        titulo={actual ? `Detalle de ${actual.categoria}` : 'Detalle'}
        subtitulo={actual ? `Peso de riesgo ${actual.riesgo} de 5 · ${numero(actual.n)} novedades · ${actual.con_dato_camara ? `${porcentaje(actual.con_camara, actual.con_dato_camara)} vistas por cámara` : 'sin dato de cámara'}` : ''}
        icono={ap?.icono ?? ChartNoAxesColumn}
        ancho="mitad"
        tabla={actual && { columnas: ['Subcategoría', 'Novedades', '% de la categoría'], filas: actual.subcategorias.map((s) => [s.subcategoria, numero(s.n), porcentaje(s.n, actual.n)]) }}
      >
        {actual?.subcategorias.length ? (
          <Barras filas={actual.subcategorias.map((s) => ({ clave: s.subcategoria, etiqueta: s.subcategoria, n: s.n }))} total={actual.n} />
        ) : (
          <SinDatos texto="Sin novedades en esta categoría." />
        )}
      </Tarjeta>
    </>
  )
}

export function Comisarias({ r }) {
  const conCamara = r.por_comisaria
    .filter((c) => c.con_dato_camara > 0)
    .map((c) => ({ ...c, porcentaje: (c.con_camara / c.con_dato_camara) * 100 }))
    .sort((a, b) => b.porcentaje - a.porcentaje)
  return (
    <>
      <Tarjeta
        titulo="Por comisaría"
        subtitulo="Ranking con la variación contra el período anterior"
        icono={Building}
        ancho="mitad"
        tabla={{
          columnas: ['Comisaría', 'Zona', 'Novedades', '% del total', 'Período anterior', 'Índice de riesgo'],
          filas: r.por_comisaria.map((c) => [c.comisaria, c.zona, numero(c.n), porcentaje(c.n, r.total), c.n_anterior === null ? '—' : numero(c.n_anterior), c.indice_riesgo === null ? '—' : numeroDecimal(c.indice_riesgo)]),
        }}
      >
        <Barras filas={r.por_comisaria.map((c) => ({ clave: c.comisaria, etiqueta: c.comisaria, n: c.n, anterior: c.n_anterior }))} total={r.total} />
      </Tarjeta>
      <Tarjeta
        titulo="Vistas por cámara, por comisaría"
        subtitulo="Porcentaje de novedades que se vieron por cámara (sobre las que tienen el dato)"
        icono={Video}
        ancho="mitad"
        tabla={{
          columnas: ['Comisaría', 'Con cámara', 'Con dato', '% vistas por cámara'],
          filas: conCamara.map((c) => [c.comisaria, numero(c.con_camara), numero(c.con_dato_camara), porcentaje(c.con_camara, c.con_dato_camara)]),
        }}
      >
        {conCamara.length ? (
          <Barras
            filas={conCamara.map((c) => ({
              clave: c.comisaria,
              etiqueta: c.comisaria,
              n: c.porcentaje,
              textoValor: porcentaje(c.con_camara, c.con_dato_camara),
              textoDetalle: '',
              textoExtra: `${numero(c.con_camara)} de ${numero(c.con_dato_camara)}`,
            }))}
          />
        ) : (
          <SinDatos texto="Sin datos de cámara en este período." />
        )}
      </Tarjeta>
    </>
  )
}

export function Zonas({ r, zonas, activa, alActivar }) {
  return (
    <>
      <Tarjeta
        titulo="Por zona (CGM)"
        subtitulo="La zona sale de la comisaría · ranking con la variación contra el período anterior"
        icono={ChartNoAxesColumn}
        ancho="mitad"
        tabla={{
          columnas: ['Zona', 'Novedades', '% del total', 'Período anterior', 'Índice de riesgo', '% vistas por cámara'],
          filas: r.por_zona.map((z) => [z.zona, numero(z.n), porcentaje(z.n, r.total), z.n_anterior === null ? '—' : numero(z.n_anterior), z.indice_riesgo === null ? '—' : numeroDecimal(z.indice_riesgo), z.con_dato_camara ? porcentaje(z.con_camara, z.con_dato_camara) : '—']),
        }}
      >
        <Barras filas={r.por_zona.map((z) => ({ clave: z.zona, etiqueta: z.zona, n: z.n, anterior: z.n_anterior }))} total={r.total} activa={activa} alActivar={alActivar} />
      </Tarjeta>
      <Tarjeta titulo="Mapa de zonas" subtitulo="Más oscuro, más novedades" icono={IconoMapa} ancho="mitad">
        <Mapa zonas={zonas} valores={Object.fromEntries(r.por_zona.map((z) => [z.zona, z.n]))} activa={activa} alActivar={alActivar} texto="novedades" />
        <h3 className="subtitulo-grafico">Índice de riesgo por zona</h3>
        <Barras
          filas={[...r.por_zona]
            .filter((z) => z.indice_riesgo !== null && z.zona !== 'Sin zona')
            .sort((a, b) => b.indice_riesgo - a.indice_riesgo)
            .slice(0, 5)
            .map((z) => ({ clave: z.zona, etiqueta: z.zona, n: z.indice_riesgo, textoValor: numeroDecimal(z.indice_riesgo), textoDetalle: 'de 5' }))}
        />
      </Tarjeta>
    </>
  )
}

/** Comisaría × categoría (las 6 categorías con más novedades). */
export function Cruce({ r }) {
  const columnas = [...r.por_categoria]
    .sort((a, b) => b.n - a.n)
    .filter((c) => c.n > 0)
    .slice(0, 6)
    .map((c) => ({ clave: c.categoria, texto: c.categoria, ...apariencia(CATEGORIAS_TARIMA, c.categoria) }))
  const filas = r.por_comisaria.filter((c) => c.n > 0).map((c) => ({ nombre: c.comisaria, valores: c.por_categoria }))
  return (
    <Tarjeta
      titulo="Comisaría × categoría"
      subtitulo="Las 6 categorías con más novedades del período · más oscuro, más novedades"
      icono={Grid3x3}
      ancho="completo"
    >
      {filas.length && columnas.length ? <MatrizCalor filas={filas} columnas={columnas} texto="novedades" /> : <SinDatos texto="No hay novedades en este período." />}
    </Tarjeta>
  )
}
