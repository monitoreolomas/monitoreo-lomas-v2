// Mapa de calor día de la semana × hora. Escala secuencial de un solo tono (azul):
// más oscuro = más alertas; casi blanco = cerca de cero. Celdas con 2 px de separación.
import { DIAS_CORTOS, DIAS_LARGOS, numero } from '@monitoreo/compartido/formatos.js'
import { useAncho, useTooltip } from './base.jsx'

export const tonoSecuencial = (v, max) =>
  max > 0 && v > 0
    ? `color-mix(in srgb, var(--serie-secuencial) ${Math.round(12 + (v / max) * 88)}%, var(--superficie))`
    : 'var(--superficie-3)'

export function EscalaSecuencial({ max, texto = 'alertas' }) {
  return (
    <div className="escala" aria-hidden="true">
      <span>0</span>
      <span className="escala-barra" />
      <span>{numero(max)} {texto}</span>
    </div>
  )
}

/** matriz: 7 filas (lunes a domingo) × 24 columnas (horas). */
export function Calor({ matriz, texto = "alertas" }) {
  const [ref, ancho] = useAncho()
  const tt = useTooltip()
  const max = Math.max(0, ...matriz.flat())
  const izquierda = 36
  // Las celdas ocupan todo el ancho; el alto queda entre 12 y 28 px.
  const lado = ancho ? Math.max(6, (ancho - izquierda) / 24 - 2) : 0
  const altoCelda = Math.max(12, Math.min(28, lado))
  const alto = 7 * (altoCelda + 2) + 22

  return (
    <div ref={(el) => { ref.current = el; tt.contenedor.current = el }} className="lienzo">
      {ancho > 0 && (
        <svg width={izquierda + 24 * (lado + 2)} height={alto} viewBox={`0 0 ${izquierda + 24 * (lado + 2)} ${alto}`} role="img" aria-label="Mapa de calor por día y hora">
          {matriz.map((fila, d) => (
            <g key={d}>
              <text x={izquierda - 8} y={d * (altoCelda + 2) + altoCelda / 2} dy="0.32em" textAnchor="end" className="texto-eje">{DIAS_CORTOS[d]}</text>
              {fila.map((v, h) => (
                <rect
                  key={h}
                  x={izquierda + h * (lado + 2)}
                  y={d * (altoCelda + 2)}
                  width={lado}
                  height={altoCelda}
                  rx={3}
                  fill={tonoSecuencial(v, max)}
                  className="marca celda"
                  {...tt.props({ titulo: `${DIAS_LARGOS[d]} de ${String(h).padStart(2, '0')} a ${String(h + 1).padStart(2, '0')} h`, filas: [{ etiqueta: 'alertas', valor: numero(v) }] })}
                />
              ))}
            </g>
          ))}
          {[0, 6, 12, 18, 23].map((h) => (
            <text key={h} x={izquierda + h * (lado + 2) + lado / 2} y={alto - 6} textAnchor="middle" className="texto-eje">{String(h).padStart(2, '0')} h</text>
          ))}
        </svg>
      )}
      <EscalaSecuencial max={max} texto={texto} />
      {tt.elemento}
    </div>
  )
}
