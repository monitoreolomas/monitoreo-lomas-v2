// Secciones que comparten los reportes de alertas y de Tarima: lo que cambió, evolución,
// día × hora y turnos. `unidad` es la palabra ("alertas", "novedades") y `mapa`, los íconos y
// colores de las categorías (apariencia.js).
import { ArrowUpDown, Building, ChartNoAxesColumn, Grid3x3, Map as IconoMapa, Sun, TrendingDown, TrendingUp } from 'lucide-react'
import { largoEnDias } from '@monitoreo/compartido/periodos.js'
import { apariencia } from '@monitoreo/compartido/apariencia.js'
import { diaDeLaSemana, formatearFecha } from '@monitoreo/compartido/fechas.js'
import { DIAS_LARGOS, diaMes, mesAnio, numero, numeroDecimal } from '@monitoreo/compartido/formatos.js'
import { SinDatos, Tarjeta } from './graficos/base.jsx'
import { Barras, Variacion } from './graficos/Barras.jsx'
import { Calor } from './graficos/Calor.jsx'
import { Columnas } from './graficos/Columnas.jsx'

const MAXIMO_DIAS_POR_DIA = 92 // en períodos más largos, la evolución va por mes
const mayuscula = (s) => s[0].toUpperCase() + s.slice(1)
const NOMBRE_DIMENSION = { zona: 'zona', categoria: 'categoría', comisaria: 'comisaría' }

/** Zonas, categorías (y comisarías) que más subieron y bajaron contra el período anterior. */
export function LoQueCambio({ r, mapa, unidad }) {
  if (!r.cambios) return null
  const { subas, bajas } = r.cambios
  const dimensiones = [...new Set([...subas, ...bajas].map((c) => NOMBRE_DIMENSION[c.dimension]))]
  const fila = (c) => {
    const { icono: Icono, color } =
      c.dimension === 'categoria' ? apariencia(mapa, c.nombre) : { icono: c.dimension === 'comisaria' ? Building : IconoMapa }
    return (
      <li key={`${c.dimension}-${c.nombre}`} className="cambio">
        <span className="cambio-nombre">
          <Icono size={15} style={{ color: color ?? 'var(--texto-3)' }} />
          <span>{c.nombre}</span>
          <small>{NOMBRE_DIMENSION[c.dimension]}</small>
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
      subtitulo={`Contra el ${formatearFecha(r.comparacion.desde)} al ${formatearFecha(r.comparacion.hasta)} · solo con al menos 5 ${unidad} en alguno de los dos períodos`}
      icono={ArrowUpDown}
      ancho="completo"
      tabla={{
        columnas: ['', mayuscula(dimensiones.join(' o ') || 'nombre'), 'Período anterior', 'Período actual', 'Diferencia'],
        filas: [...subas, ...bajas].map((c) => [c.diferencia > 0 ? 'Subió' : 'Bajó', `${c.nombre} (${NOMBRE_DIMENSION[c.dimension]})`, numero(c.n_anterior), numero(c.n), numero(c.diferencia)]),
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

/** Evolución por día (con fines de semana y feriados marcados) o por mes en períodos largos. */
export function Evolucion({ r, mapa, unidad }) {
  const porDia = largoEnDias(r.periodo.desde, r.periodo.hasta) <= MAXIMO_DIAS_POR_DIA
  const colores = (porCategoria) =>
    Object.entries(porCategoria)
      .sort((a, b) => b[1] - a[1])
      .map(([c, n]) => ({ etiqueta: c, valor: numero(n), color: apariencia(mapa, c).color }))
  const datos = porDia
    ? r.por_dia.map((d) => ({
        clave: d.fecha,
        etiqueta: diaMes(d.fecha),
        n: d.n,
        sombreado: d.finde,
        tooltip: { titulo: `${diaDeLaSemana(d.fecha)} ${formatearFecha(d.fecha)}${d.finde ? ' · horario de fin de semana' : ''}`, filas: [{ etiqueta: unidad, valor: numero(d.n) }, ...colores(d.por_categoria)] },
      }))
    : r.por_mes.map((m) => ({
        clave: m.mes,
        etiqueta: mesAnio(m.mes),
        n: m.n,
        tooltip: { titulo: mesAnio(m.mes), filas: [{ etiqueta: unidad, valor: numero(m.n) }, { etiqueta: 'por día', valor: numeroDecimal(m.n / m.dias) }] },
      }))
  return (
    <Tarjeta
      titulo={`${mayuscula(unidad)} por ${porDia ? 'día' : 'mes'}`}
      subtitulo={porDia ? 'Pasá el mouse por una columna para ver el detalle por categoría' : 'En períodos de más de tres meses se agrupa por mes (el mes en curso puede estar incompleto)'}
      icono={ChartNoAxesColumn}
      ancho="completo"
      tabla={{
        columnas: [porDia ? 'Fecha' : 'Mes', mayuscula(unidad)],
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

export function DiaHora({ r, unidad }) {
  return (
    <Tarjeta
      titulo="Día de la semana y hora"
      subtitulo={`Más oscuro, más ${unidad}`}
      icono={Grid3x3}
      ancho="dos-tercios"
      tabla={{
        columnas: ['Día', ...Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')} h`)],
        filas: r.calor.map((fila, d) => [DIAS_LARGOS[d], ...fila.map(numero)]),
      }}
    >
      {r.total ? <Calor matriz={r.calor} texto={unidad} /> : <SinDatos />}
      <h3 className="subtitulo-grafico">Por hora del día</h3>
      <Columnas
        datos={r.por_hora.map((h) => ({
          clave: h.hora,
          etiqueta: String(h.hora).padStart(2, '0'),
          n: h.n,
          tooltip: { titulo: `De ${String(h.hora).padStart(2, '0')} a ${String(h.hora + 1).padStart(2, '0')} h`, filas: [{ etiqueta: unidad, valor: numero(h.n) }] },
        }))}
        cadaEtiqueta={3}
      />
    </Tarjeta>
  )
}

export function Turnos({ r, unidad }) {
  return (
    <Tarjeta
      titulo="Turnos"
      subtitulo="Hábiles: mañana 6–14, tarde 14–22, noche 22–6 · Fin de semana y feriados: mañana 6–18, noche 18–6"
      icono={Sun}
      ancho="tercio"
      tabla={{
        columnas: ['Grupo', mayuscula(unidad), 'Días', 'Promedio por día'],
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
            <small>{numero(g.n)} {unidad} en {numero(g.dias)} {g.dias === 1 ? 'día' : 'días'}</small>
          </div>
        ))}
      </div>
    </Tarjeta>
  )
}
