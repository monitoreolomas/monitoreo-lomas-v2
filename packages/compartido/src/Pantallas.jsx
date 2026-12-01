// Pantallas y piezas simples que usan las dos apps.
import { useSesion } from './sesion.jsx'
import { NOMBRES_DE_ROL } from './roles.js'

export function Cargando({ texto = 'Cargando…' }) {
  return (
    <main className="pantalla-centrada" aria-busy="true">
      <p className="nota">{texto}</p>
    </main>
  )
}

/** Mensaje a pantalla completa (sin permisos, falta configuración, error). */
export function Aviso({ titulo, children, conSalir = false }) {
  const { salir } = useSesion()
  return (
    <main className="pantalla-centrada">
      <div className="tarjeta tarjeta-angosta">
        <h1>{titulo}</h1>
        {children}
        {conSalir && (
          <button type="button" className="boton boton-secundario boton-ancho" onClick={salir}>
            Salir
          </button>
        )}
      </div>
    </main>
  )
}

/** Barra superior con el nombre de la app, el usuario y los accesos. */
export function Encabezado({ titulo, alIrAlInicio, alCambiarClave }) {
  const { perfil, salir } = useSesion()
  return (
    <header className="encabezado">
      <button type="button" className="encabezado-titulo" onClick={alIrAlInicio}>
        <span className="sobretitulo">Monitoreo Lomas</span>
        <span>{titulo}</span>
      </button>
      <div className="encabezado-usuario">
        <span className="encabezado-nombre">
          {perfil?.nombre}
          <small>{NOMBRES_DE_ROL[perfil?.rol] ?? ''}</small>
        </span>
        <button type="button" className="boton boton-texto" onClick={alCambiarClave}>
          Contraseña
        </button>
        <button type="button" className="boton boton-secundario" onClick={salir}>
          Salir
        </button>
      </div>
    </header>
  )
}
