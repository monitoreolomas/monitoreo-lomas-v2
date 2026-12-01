// Resumen de lo que se va a guardar, con confirmación.
import { useEffect, useRef } from 'react'
import { ArrowLeft, Check, CircleExclamationPoint, LoaderCircle, TriangleExclamationPoint } from 'lucide-react'

/**
 * datos: [[etiqueta, valor]]. `icono` y `color` son los de la categoría elegida.
 */
export function Confirmacion({ titulo, icono: Icono, color, datos, avisos = [], error, guardando, alConfirmar, alVolver }) {
  const botonConfirmar = useRef(null)

  useEffect(() => {
    botonConfirmar.current?.focus()
    const alTeclear = (e) => e.key === 'Escape' && !guardando && alVolver()
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [guardando, alVolver])

  return (
    <div className="velo" onMouseDown={(e) => e.target === e.currentTarget && !guardando && alVolver()}>
      <div className="tarjeta dialogo" role="dialog" aria-modal="true" aria-labelledby="titulo-confirmacion">
        <div className="dialogo-cabecera">
          {Icono && <span className="insignia insignia-grande" style={{ '--c': color }}><Icono size={26} /></span>}
          <div>
            <h2 id="titulo-confirmacion">{titulo}</h2>
            <p>Revisá los datos: una vez guardado no se puede modificar desde la app.</p>
          </div>
        </div>
        <div className="dialogo-cuerpo">
          <dl className="resumen">
            {datos.map(([etiqueta, valor]) => (
              <div key={etiqueta}>
                <dt>{etiqueta}</dt>
                <dd>{valor}</dd>
              </div>
            ))}
          </dl>
          {avisos.map((a) => (
            <p key={a} className="aviso aviso-alerta"><TriangleExclamationPoint size={18} /> <span>{a}</span></p>
          ))}
          {error && <p className="aviso aviso-error" role="alert"><CircleExclamationPoint size={18} /> <span>{error}</span></p>}
        </div>
        <div className="botonera">
          <button type="button" className="boton boton-secundario" onClick={alVolver} disabled={guardando}>
            <ArrowLeft size={17} /> Volver a editar
          </button>
          <button ref={botonConfirmar} type="button" className="boton boton-principal" onClick={alConfirmar} disabled={guardando}>
            {guardando ? <LoaderCircle size={17} className="girando" /> : <Check size={17} />}
            {guardando ? 'Guardando…' : 'Confirmar y guardar'}
          </button>
        </div>
      </div>
    </div>
  )
}
