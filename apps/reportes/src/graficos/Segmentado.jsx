// Barra segmentada alta: un total dividido en partes (por tipo de alerta).
// 28 px, bloques con 4 px de esquina y 2 px de separación; el porcentaje va adentro solo
// si entra; la leyenda nombra las partes (con su cantidad) en el mismo orden.
import { numero, porcentaje } from '@monitoreo/compartido/formatos.js'
import { useAncho, useTooltip } from './base.jsx'

/** partes: [{ clave, etiqueta, n, color, icono? }] — las partes en 0 no dibujan bloque. */
export function Segmentado({ partes, conValores = true }) {
  const [ref, ancho] = useAncho()
  const tt = useTooltip()
  const total = partes.reduce((a, p) => a + p.n, 0)
  const visibles = partes.filter((p) => p.n > 0)
  const espacio = Math.max(0, ancho - 2 * (visibles.length - 1))
  let x = 0

  return (
    <div className="segmentado" ref={(el) => { ref.current = el; tt.contenedor.current = el }}>
      {ancho > 0 && total > 0 && (
        <svg width={ancho} height={28} viewBox={`0 0 ${ancho} 28`} preserveAspectRatio="none" role="img" aria-label={partes.map((p) => `${p.etiqueta} ${numero(p.n)}`).join(', ')}>
          {visibles.map((p) => {
            const w = (p.n / total) * espacio
            const texto = porcentaje(p.n, total)
            const entra = w > texto.length * 7.2 + 14
            const g = (
              <g key={p.clave} className="marca" {...tt.props({ titulo: p.etiqueta, filas: [{ etiqueta: 'alertas', valor: numero(p.n) }, { etiqueta: 'del total', valor: texto }] })}>
                <rect x={x} y={0} width={Math.max(w, 1)} height={28} rx={4} fill={p.color} />
                {entra && <text x={x + 8} y={14} dy="0.35em" className="texto-dentro">{texto}</text>}
              </g>
            )
            x += w + 2
            return g
          })}
        </svg>
      )}
      {total === 0 && <div className="segmentado-vacio" />}
      <ul className="leyenda" role="list">
        {partes.map((p) => {
          const Icono = p.icono
          return (
            <li key={p.clave}>
              <span className="leyenda-muestra" style={{ background: p.color }} />
              {Icono && <Icono size={14} className="leyenda-icono" />}
              <span>{p.etiqueta}</span>
              {conValores && <strong>{numero(p.n)}</strong>}
            </li>
          )
        })}
      </ul>
      {tt.elemento}
    </div>
  )
}
