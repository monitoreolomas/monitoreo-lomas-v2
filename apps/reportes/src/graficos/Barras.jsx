// Barras horizontales ordenadas (categorías, zonas, turnos). Cada fila: nombre, barra,
// valor en la punta y, si hay comparación, la variación contra el período anterior.
// Barra de 14 px con punta redondeada de 4 px; base recta sobre una misma línea.
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { numero, porcentaje, variacion } from '@monitoreo/compartido/formatos.js'

/**
 * Variación contra el período anterior, con color de semáforo (además de la flecha y el texto).
 * subirEsBueno = false (alertas): subir es rojo y bajar, verde. true (por ejemplo, vecinos): al revés.
 */
export function Variacion({ actual, anterior, compacta = false, subirEsBueno = false }) {
  const v = variacion(actual, anterior)
  if (!v) return null
  const Icono = v.signo > 0 ? ArrowUpRight : v.signo < 0 ? ArrowDownRight : Minus
  const estado = v.signo === 0 ? 'igual' : (v.signo > 0) === subirEsBueno ? 'bien' : 'mal'
  const sentido = v.signo > 0 ? 'subió' : v.signo < 0 ? 'bajó' : 'sin cambios'
  return (
    <span
      className={`variacion variacion-${estado} ${compacta ? 'variacion-compacta' : ''}`}
      title={`${sentido[0].toUpperCase() + sentido.slice(1)} · período anterior: ${numero(anterior)}`}
    >
      <Icono size={13} /> {v.texto}
    </span>
  )
}

/**
 * filas: [{ clave, etiqueta, icono?, color?, n, anterior?, textoValor?, textoDetalle? }]
 * (textoValor y textoDetalle reemplazan la cantidad y el porcentaje, por ejemplo para una tasa).
 * total: para mostrar el porcentaje de cada fila.
 * activa / alActivar: resaltar una fila (se sincroniza con el mapa).
 */
export function Barras({ filas, total, color = "var(--serie-secuencial)", activa, alActivar, conPorcentaje = true, elegida, alElegir }) {
  const max = Math.max(1, ...filas.map((f) => f.n))
  return (
    <ul className="barras" role="list">
      {filas.map((f) => {
        const Icono = f.icono
        return (
          <li
            key={f.clave}
            className={`barra-fila ${alElegir ? 'elegible' : ''} ${elegida === f.clave ? 'elegida' : ''} ${activa === f.clave ? 'activa' : ''} ${activa && activa !== f.clave ? 'atenuada' : ''} ${
              (f.anterior === undefined || f.anterior === null) && !f.textoExtra ? 'sin-cuarta' : ''
            }`}
            onPointerEnter={() => alActivar?.(f.clave)}
            onPointerLeave={() => alActivar?.(null)}
            {...(alElegir ? {
              role: "button", tabIndex: 0, "aria-pressed": elegida === f.clave,
              onClick: () => alElegir(f.clave),
              onKeyDown: (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), alElegir(f.clave)),
            } : {})}
          >
            <span className="barra-nombre">
              {Icono && <Icono size={15} style={{ color: f.colorIcono ?? f.color }} />}
              {f.etiqueta}
            </span>
            <span className="barra-pista">
              {f.n > 0 && <span className="barra" style={{ width: `${(f.n / max) * 100}%`, background: f.color ?? color }} />}
            </span>
            <span className="barra-valor">
              <strong>{f.textoValor ?? numero(f.n)}</strong>
              {f.textoDetalle !== undefined ? <small>{f.textoDetalle}</small> : conPorcentaje && total > 0 && <small>{porcentaje(f.n, total)}</small>}
            </span>
            {f.anterior !== undefined && f.anterior !== null && (
              <span className="barra-variacion"><Variacion actual={f.n} anterior={f.anterior} compacta /></span>
            )}
            {/* textoExtra: va en la última columna, en lugar de la variación */}
            {f.textoExtra && <span className="barra-variacion barra-extra">{f.textoExtra}</span>}
          </li>
        )
      })}
    </ul>
  )
}
