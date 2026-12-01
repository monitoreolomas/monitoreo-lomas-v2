// Piezas de formulario comunes a alertas y Tarima.
import { useId } from 'react'
import { ahoraAR, hoyAR } from '@monitoreo/compartido/fechas.js'

/** Grupo de botones donde se elige una sola opción (como un radio). */
export function Opciones({ titulo, opciones, valor, alCambiar, error }) {
  const id = useId()
  return (
    <div className={`campo ${error ? 'campo-error' : ''}`}>
      <span id={id}>{titulo}</span>
      <div className="opciones" role="radiogroup" aria-labelledby={id}>
        {opciones.map((o) => {
          const { valor: v, texto } = typeof o === 'object' ? o : { valor: o, texto: o }
          return (
            <button
              key={String(v)}
              type="button"
              role="radio"
              aria-checked={valor === v}
              className="opcion"
              onClick={() => alCambiar(v)}
            >
              {texto}
            </button>
          )
        })}
      </div>
      {error && <span className="campo-mensaje">{error}</span>}
    </div>
  )
}

/** Envoltorio de un campo con título y mensaje de error. */
export function Campo({ titulo, error, ayuda, children }) {
  return (
    <label className={`campo ${error ? 'campo-error' : ''}`}>
      <span>{titulo}</span>
      {children}
      {ayuda && !error && <span className="nota">{ayuda}</span>}
      {error && <span className="campo-mensaje">{error}</span>}
    </label>
  )
}

/** Fecha y hora del hecho, con botón para volver a "ahora". No permite fechas futuras. */
export function FechaHora({ fecha, hora, alCambiar, error }) {
  return (
    <>
      <div className="fila-campos">
        <Campo titulo="Fecha">
          <input
            type="date"
            value={fecha}
            max={hoyAR()}
            onChange={(e) => alCambiar({ fecha: e.target.value, hora })}
          />
        </Campo>
        <Campo titulo="Hora">
          <input type="time" value={hora} onChange={(e) => alCambiar({ fecha, hora: e.target.value })} />
        </Campo>
        <button type="button" className="boton boton-secundario" onClick={() => alCambiar(ahoraAR())}>
          Ahora
        </button>
      </div>
      {error && <p className="campo-mensaje" style={{ marginTop: -8 }}>{error}</p>}
    </>
  )
}
