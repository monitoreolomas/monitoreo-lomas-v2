// Columnas verticales (evolución por día/mes, alertas por hora). Una sola serie:
// sin leyenda (el título dice qué es). Columnas de hasta 24 px, punta redondeada de 4 px,
// base recta; etiqueta solo en el máximo; el resto, en el eje, el tooltip y la tabla.
import { compacto, marcasEje, numero } from '@monitoreo/compartido/formatos.js'
import { useAncho, useTooltip } from './base.jsx'

const ALTO = 220
const MARGEN = { arriba: 22, derecha: 8, abajo: 28, izquierda: 40 }

/** Rectángulo con las esquinas de arriba redondeadas. */
function columna(x, y, ancho, alto, radio = 4) {
  const r = Math.min(radio, ancho / 2, alto)
  if (alto <= 0) return ''
  return `M${x},${y + alto}V${y + r}Q${x},${y} ${x + r},${y}H${x + ancho - r}Q${x + ancho},${y} ${x + ancho},${y + r}V${y + alto}Z`
}

/**
 * datos: [{ clave, etiqueta (eje), n, sombreado?, tooltip: { titulo, filas } }]
 * cadaEtiqueta: mostrar una etiqueta del eje cada N columnas.
 */
export function Columnas({ datos, color = 'var(--serie-secuencial)', cadaEtiqueta = 1, notaSombreado }) {
  const [ref, ancho] = useAncho()
  const tt = useTooltip()
  const max = Math.max(0, ...datos.map((d) => d.n))
  const marcas = marcasEje(max)
  const tope = marcas[marcas.length - 1]
  const anchoPlot = Math.max(0, ancho - MARGEN.izquierda - MARGEN.derecha)
  const altoPlot = ALTO - MARGEN.arriba - MARGEN.abajo
  const banda = datos.length ? anchoPlot / datos.length : 0
  const anchoCol = Math.max(2, Math.min(24, banda - 2))
  const y = (v) => MARGEN.arriba + altoPlot - (v / tope) * altoPlot
  const iMax = datos.findIndex((d) => d.n === max && max > 0)

  return (
    <div ref={(el) => { ref.current = el; tt.contenedor.current = el }} className="lienzo">
      {ancho > 0 && (
        <svg width={ancho} height={ALTO} viewBox={`0 0 ${ancho} ${ALTO}`} role="img" aria-label="Gráfico de columnas">
          {datos.map((d, i) =>
            d.sombreado ? (
              <rect key={`s${d.clave}`} x={MARGEN.izquierda + i * banda} y={MARGEN.arriba} width={banda} height={altoPlot} className="sombreado" />
            ) : null,
          )}
          {marcas.map((m) => (
            <g key={m}>
              <line x1={MARGEN.izquierda} x2={ancho - MARGEN.derecha} y1={y(m)} y2={y(m)} className={m === 0 ? 'eje' : 'grilla'} />
              <text x={MARGEN.izquierda - 8} y={y(m)} dy="0.32em" textAnchor="end" className="texto-eje">{compacto(m)}</text>
            </g>
          ))}
          {datos.map((d, i) => {
            const x = MARGEN.izquierda + i * banda + (banda - anchoCol) / 2
            return (
              <g key={d.clave} className="marca" {...tt.props(d.tooltip)}>
                <rect x={MARGEN.izquierda + i * banda} y={MARGEN.arriba} width={banda} height={altoPlot} fill="transparent" />
                <path d={columna(x, y(d.n), anchoCol, y(0) - y(d.n))} fill={color} />
                {i % cadaEtiqueta === 0 && (
                  <text x={x + anchoCol / 2} y={ALTO - 8} textAnchor="middle" className="texto-eje">{d.etiqueta}</text>
                )}
                {i === iMax && (
                  <text x={x + anchoCol / 2} y={y(d.n) - 6} textAnchor="middle" className="texto-valor">{numero(d.n)}</text>
                )}
              </g>
            )
          })}
        </svg>
      )}
      {notaSombreado && <p className="nota-grafico"><span className="muestra-sombreado" /> {notaSombreado}</p>}
      {tt.elemento}
    </div>
  )
}
