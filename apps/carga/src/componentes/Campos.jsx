// Piezas de formulario comunes a alertas y Tarima.
import { useId } from 'react'
import { Check, CircleExclamationPoint, RotateCcw } from 'lucide-react'
import { ahoraAR, hoyAR } from '@monitoreo/compartido/fechas.js'

export function MensajeError({ children }) {
  if (!children) return null
  return <span className="mensaje-error"><CircleExclamationPoint size={15} /> {children}</span>
}

/** Paso numerado del formulario. `hecho` pinta el número en verde. */
export function Seccion({ numero, titulo, hecho, error, extra, children }) {
  const id = useId()
  return (
    <section className={`seccion ${error ? 'invalido' : ''}`} aria-labelledby={id}>
      <div className="seccion-titulo">
        <span className={`paso ${hecho ? 'paso-hecho' : ''}`}>{hecho ? <Check size={13} strokeWidth={3} /> : numero}</span>
        <h3 id={id}>{titulo}</h3>
        {extra && <span className="extra">{extra}</span>}
      </div>
      {typeof children === 'function' ? children(id) : children}
      <MensajeError>{error}</MensajeError>
    </section>
  )
}

/**
 * Grupo de botones donde se elige una sola opción (como un radio).
 * opciones: [{ valor, texto, icono?, color? }] o textos sueltos.
 * variante: 'segmento' (una fila), 'tarjeta' (ícono grande) o 'chip'.
 */
export function Opciones({ opciones, valor, alCambiar, variante = 'tarjeta', columnas, etiquetadoPor }) {
  return (
    <div
      className={`opciones opciones-${variante}`}
      role="radiogroup"
      aria-labelledby={etiquetadoPor}
      style={columnas ? { '--columnas': columnas } : undefined}
    >
      {opciones.map((o) => {
        const { valor: v, texto, icono: Icono, color } = typeof o === 'object' ? o : { valor: o, texto: o }
        const elegida = valor === v
        return (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={elegida}
            className="opcion"
            style={color ? { '--c': color } : undefined}
            onClick={() => alCambiar(v)}
          >
            {Icono && <span className="opcion-icono"><Icono size={variante === 'tarjeta' ? 20 : 18} /></span>}
            <span className="opcion-texto">{texto}</span>
            {elegida && variante === 'tarjeta' && (
              <span className="opcion-marca"><Check size={11} strokeWidth={3.5} /></span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Campo con ícono a la izquierda (input o select). */
export function Control({ icono: Icono, children }) {
  return (
    <div className="control">
      {Icono && <Icono size={17} />}
      {children}
    </div>
  )
}

/** Fecha y hora del hecho, con botón para volver a "ahora". No permite fechas futuras. */
export function FechaHora({ fecha, hora, alCambiar }) {
  return (
    <div className="fila">
      <Control>
        <input
          type="date"
          aria-label="Fecha"
          value={fecha}
          max={hoyAR()}
          onChange={(e) => alCambiar({ fecha: e.target.value, hora })}
        />
      </Control>
      <Control>
        <input type="time" aria-label="Hora" value={hora} onChange={(e) => alCambiar({ fecha, hora: e.target.value })} />
      </Control>
      <button type="button" className="boton boton-secundario" style={{ height: 44 }} onClick={() => alCambiar(ahoraAR())} title="Volver a la fecha y hora actuales">
        <RotateCcw size={16} /> Ahora
      </button>
    </div>
  )
}
