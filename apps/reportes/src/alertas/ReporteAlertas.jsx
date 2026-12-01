// Reporte de alertas (etapa 1): indicadores, tipo, categoría, evolución, día×hora,
// turnos, hábiles vs fin de semana, zonas (ranking + mapa) y tiempos (histórico).
import { useMemo, useState } from 'react'
import {
  BellRing, CalendarDays, ChartNoAxesColumn, CircleExclamationPoint, Clock, Grid3x3, LoaderCircle, Map as IconoMapa,
  Sun, Timer, Layers,
} from 'lucide-react'
import { calcularPeriodo, largoEnDias } from '@monitoreo/compartido/periodos.js'
import { CATEGORIAS_ALERTA, TIPOS_ALERTA, apariencia } from '@monitoreo/compartido/apariencia.js'
import { formatearFecha, diaDeLaSemana } from '@monitoreo/compartido/fechas.js'
import { DIAS_LARGOS, diaMes, duracion, mesAnio, numero, numeroDecimal, porcentaje } from '@monitoreo/compartido/formatos.js'
import { useCatalogosReporte, useFuncion } from '../datos.js'
import { Multiseleccion, Restablecer, SelectorPeriodo } from '../filtros/Filtros.jsx'
import { SinDatos, Tarjeta } from '../graficos/base.jsx'
import { Barras } from '../graficos/Barras.jsx'
import { Calor } from '../graficos/Calor.jsx'
import { Columnas } from '../graficos/Columnas.jsx'
import { Indicador } from '../graficos/Indicador.jsx'
import { Mapa } from '../graficos/Mapa.jsx'
import { Segmentado } from '../graficos/Segmentado.jsx'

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
      </div>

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
            <PorTipo r={r} />
            <PorCategoria r={r} elegidas={f.categorias} />
            <Evolucion r={r} />
            <DiaHora r={r} />
            <Turnos r={r} />
            <Zonas r={r} zonas={catalogos?.zonas ?? []} activa={zonaActiva} alActivar={setZonaActiva} />
            <Tiempos r={r} />
          </div>
        </div>
      )}
    </div>
  )
}

// ── Secciones ───────────────────────────────────────────────────────────────

function Indicadores({ r }) {
  const comp = r.comparacion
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

function Tiempos({ r }) {
  const t = r.tiempos
  return (
    <Tarjeta
      titulo="Tiempos de respuesta y resolución"
      subtitulo="Solo alertas del histórico de Novit (hasta el 30/11/2026): las cargadas a mano no registran tiempos"
      icono={Timer}
      ancho="completo"
    >
      {t.con_dato === 0 ? (
        <SinDatos texto="En este período no hay alertas con tiempos registrados. Elegí un período anterior al 01/12/2026 para verlos." />
      ) : (
        <>
          <div className="indicadores indicadores-chicos">
            <Indicador etiqueta="Respuesta (mediana)" valor={duracion(t.general.respuesta_mediana)} aclaracion={`9 de cada 10: menos de ${duracion(t.general.respuesta_p90)}`} />
            <Indicador etiqueta="Resolución (mediana)" valor={duracion(t.general.resolucion_mediana)} aclaracion={`9 de cada 10: menos de ${duracion(t.general.resolucion_p90)}`} />
            <Indicador etiqueta="Alertas con tiempos" valor={numero(t.con_dato)} aclaracion={t.ultimo_dia_con_dato ? `último dato: ${formatearFecha(t.ultimo_dia_con_dato)}` : ''} />
          </div>
          <div className="tabla-datos">
            <table>
              <thead>
                <tr>
                  <th>Categoría</th><th className="numerico">Alertas</th>
                  <th className="numerico">Respuesta · mediana</th><th className="numerico">Respuesta · 9 de 10</th>
                  <th className="numerico">Resolución · mediana</th><th className="numerico">Resolución · 9 de 10</th>
                </tr>
              </thead>
              <tbody>
                {t.por_categoria.map((c) => {
                  const { icono: Icono, color } = apariencia(CATEGORIAS_ALERTA, c.categoria)
                  return (
                    <tr key={c.categoria}>
                      <td><span className="celda-icono" style={{ '--c': color }}><Icono size={15} /> {c.categoria}</span></td>
                      <td className="numerico">{numero(c.n)}</td>
                      <td className="numerico">{duracion(c.respuesta_mediana)}</td>
                      <td className="numerico">{duracion(c.respuesta_p90)}</td>
                      <td className="numerico">{duracion(c.resolucion_mediana)}</td>
                      <td className="numerico">{duracion(c.resolucion_p90)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="nota" style={{ margin: '10px 0 0' }}>
            Mediana: la mitad de las alertas tardó menos que ese tiempo y la otra mitad, más. «9 de 10»: el 90 % tardó menos que eso.
          </p>
        </>
      )}
    </Tarjeta>
  )
}
