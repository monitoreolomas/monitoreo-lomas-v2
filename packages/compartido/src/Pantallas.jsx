// Pantallas y piezas simples que usan las dos apps.
import { KeyRound, LayoutGrid, LoaderCircle, LogOut } from 'lucide-react'
import logoLomas from './logo-lomas.png'
import { useSesion } from './sesion.jsx'
import { NOMBRES_DE_ROL } from './roles.js'

export function Cargando({ texto = 'Cargando…' }) {
  return (
    <main className="pantalla-centrada" aria-busy="true">
      <p className="nota" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <LoaderCircle size={18} className="girando" /> {texto}
      </p>
    </main>
  )
}

/** Mensaje a pantalla completa (sin permisos, falta configuración, error). */
export function Aviso({ titulo, icono: Icono, children, conSalir = false }) {
  const { salir } = useSesion()
  return (
    <main className="pantalla-centrada pantalla-marca">
      <div className="tarjeta tarjeta-angosta login">
        <div className="login-cabecera">
          {Icono && <span className="insignia insignia-grande"><Icono size={26} /></span>}
          <h1>{titulo}</h1>
        </div>
        {children}
        {conSalir && (
          <button type="button" className="boton boton-secundario boton-ancho" onClick={salir}>
            <LogOut size={17} /> Salir
          </button>
        )}
      </div>
    </main>
  )
}

/** Logo del Municipio de Lomas de Zamora. */
export function Logo({ className = "" }) {
  return <img src={logoLomas} alt="Municipio de Lomas de Zamora" className={`logo-lomas ${className}`} />
}

/** Marca de la app (logo + nombre). */
export function Marca({ titulo, alHacerClic }) {
  return (
    <button type="button" className="marca" onClick={alHacerClic} title="Ir al inicio">
      <span className="marca-logo"><Logo /></span>
      <span className="marca-textos">
        <small>Monitoreo Lomas</small>
        <strong>{titulo}</strong>
      </span>
    </button>
  )
}

const iniciales = (nombre = '') =>
  nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?'

/** Barra superior con el nombre de la app, el usuario y los accesos. */
export function Encabezado({ titulo, alIrAlInicio, alCambiarClave, alVolverAlMenu }) {
  const { perfil, salir } = useSesion()
  return (
    <header className="encabezado">
      <Marca titulo={titulo} alHacerClic={alIrAlInicio} />
      <div className="usuario">
        <span className="avatar" aria-hidden="true">{iniciales(perfil?.nombre)}</span>
        <span className="usuario-datos">
          <strong>{perfil?.nombre}</strong>
          <small>{NOMBRES_DE_ROL[perfil?.rol] ?? ''}</small>
        </span>
        {alVolverAlMenu && (
          <button type="button" className="boton-encabezado" onClick={alVolverAlMenu} title="Volver al menú">
            <LayoutGrid size={16} /> <span>Menú</span>
          </button>
        )}
        <button type="button" className="boton-encabezado" onClick={alCambiarClave} title="Cambiar contraseña">
          <KeyRound size={16} /> <span>Contraseña</span>
        </button>
        <button type="button" className="boton-encabezado" onClick={salir} title="Salir">
          <LogOut size={16} /> <span>Salir</span>
        </button>
      </div>
    </header>
  )
}
