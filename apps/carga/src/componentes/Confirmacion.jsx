// Resumen de lo que se va a guardar, con confirmación.
import { useEffect, useRef } from 'react'

export function Confirmacion({ titulo, datos, avisos = [], error, guardando, alConfirmar, alVolver }) {
  const botonConfirmar = useRef(null)

  useEffect(() => {
    botonConfirmar.current?.focus()
    const alTeclear = (e) => e.key === 'Escape' && !guardando && alVolver()
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [guardando, alVolver])

  return (
    <div className="velo">
      <div className="tarjeta dialogo" role="dialog" aria-modal="true" aria-labelledby="titulo-confirmacion">
        <h2 id="titulo-confirmacion">{titulo}</h2>
        <p className="nota">Revisá los datos. Una vez guardado no se puede modificar desde la app.</p>
        <dl className="resumen">
          {datos.map(([etiqueta, valor]) => (
            <div key={etiqueta} style={{ display: 'contents' }}>
              <dt>{etiqueta}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
        </dl>
        {avisos.map((a) => (
          <p key={a} className="aviso aviso-alerta">{a}</p>
        ))}
        {error && <p className="aviso aviso-error" role="alert">{error}</p>}
        <div className="botonera">
          <button type="button" className="boton boton-secundario" onClick={alVolver} disabled={guardando}>
            Volver a editar
          </button>
          <button
            ref={botonConfirmar}
            type="button"
            className="boton boton-principal"
            onClick={alConfirmar}
            disabled={guardando}
          >
            {guardando ? 'Guardando…' : 'Confirmar y guardar'}
          </button>
        </div>
      </div>
    </div>
  )
}
