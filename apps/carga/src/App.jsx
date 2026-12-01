// App de carga: login → (cambio de contraseña si corresponde) → elección de módulo según el rol.
import { useEffect, useState } from 'react'
import { configuracionCompleta } from '@monitoreo/compartido/supabase.js'
import { SesionProvider, useSesion } from '@monitoreo/compartido/sesion.jsx'
import { Login } from '@monitoreo/compartido/Login.jsx'
import { CambiarClave } from '@monitoreo/compartido/CambiarClave.jsx'
import { Aviso, Cargando, Encabezado } from '@monitoreo/compartido/Pantallas.jsx'
import { puede } from '@monitoreo/compartido/roles.js'
import { useCatalogos } from './datos.js'
import { ModuloAlertas } from './alertas/ModuloAlertas.jsx'
import { ModuloTarima } from './tarima/ModuloTarima.jsx'

const TITULO = 'Carga de novedades'

const MODULOS = [
  {
    id: 'alertas',
    permiso: 'cargarAlertas',
    titulo: 'Alertas',
    descripcion: 'WhatsApp, Botmarket y Sistema: sirenas, policía, ambulancia, bomberos y violencia de género.',
    Componente: ModuloAlertas,
  },
  {
    id: 'tarima',
    permiso: 'cargarTarima',
    titulo: 'Novedades de Tarima',
    descripcion: 'Hechos del Centro de Operaciones por comisaría, con cámara.',
    Componente: ModuloTarima,
  },
]

export function App() {
  if (!configuracionCompleta) {
    return (
      <main className="pantalla-centrada">
        <div className="tarjeta tarjeta-angosta">
          <h1>Falta configurar la app</h1>
          <p>
            No se encontraron <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>.
            Copiá <code>apps/carga/.env.example</code> como <code>.env</code> y completalo.
          </p>
        </div>
      </main>
    )
  }
  return (
    <SesionProvider>
      <Contenido />
    </SesionProvider>
  )
}

function Contenido() {
  const { sesion, perfil, errorPerfil, cargando } = useSesion()

  if (cargando) return <Cargando />
  if (!sesion) return <Login titulo={TITULO} />
  if (errorPerfil) {
    return (
      <Aviso titulo="No se pudo leer tu perfil" conSalir>
        <p className="aviso aviso-error">{errorPerfil}</p>
      </Aviso>
    )
  }
  if (!perfil || !perfil.activo) {
    return (
      <Aviso titulo="Usuario sin acceso" conSalir>
        <p>Tu usuario no está habilitado. Hablá con el administrador.</p>
      </Aviso>
    )
  }
  if (perfil.debe_cambiar_clave) return <CambiarClave obligatorio />

  const modulos = MODULOS.filter((m) => puede(perfil.rol, m.permiso))
  if (!modulos.length) {
    return (
      <Aviso titulo="Esta app no es para tu usuario" conSalir>
        <p>Tu usuario no carga alertas ni novedades de Tarima. Para ver los reportes, entrá a la app de reportes.</p>
      </Aviso>
    )
  }
  return <Principal modulos={modulos} />
}

// Navegación mínima con el # de la dirección (#/alertas, #/tarima, #/clave):
// así el botón "atrás" del navegador y recargar la página funcionan.
function useRuta() {
  const leer = () => window.location.hash.replace(/^#\/?/, '')
  const [ruta, setRuta] = useState(leer)
  useEffect(() => {
    const alCambiar = () => setRuta(leer())
    window.addEventListener('hashchange', alCambiar)
    return () => window.removeEventListener('hashchange', alCambiar)
  }, [])
  const ir = (destino) => {
    window.location.hash = destino ? `/${destino}` : ''
  }
  return [ruta, ir]
}

function Principal({ modulos }) {
  const [ruta, ir] = useRuta()
  const { catalogos, error } = useCatalogos()

  // Con un solo módulo (operadores y encargados) se entra directo.
  const elegido = modulos.find((m) => m.id === ruta) ?? (modulos.length === 1 ? modulos[0] : null)

  let cuerpo
  if (ruta === 'clave') {
    return <CambiarClave alTerminar={() => ir('')} />
  } else if (error) {
    cuerpo = <p className="aviso aviso-error" role="alert">No se pudieron leer las opciones de los formularios: {error}</p>
  } else if (!catalogos) {
    cuerpo = <p className="nota">Cargando…</p>
  } else if (elegido) {
    cuerpo = <elegido.Componente catalogos={catalogos} />
  } else {
    cuerpo = (
      <>
        <h1>¿Qué querés cargar?</h1>
        <div className="inicio-modulos">
          {modulos.map((m) => (
            <button key={m.id} type="button" className="tarjeta inicio-modulo" onClick={() => ir(m.id)}>
              <strong>{m.titulo}</strong>
              <span className="nota">{m.descripcion}</span>
            </button>
          ))}
        </div>
      </>
    )
  }

  const titulo = elegido && modulos.length > 1 ? `${TITULO} · ${elegido.titulo}` : TITULO
  return (
    <>
      <Encabezado titulo={titulo} alIrAlInicio={() => ir('')} alCambiarClave={() => ir('clave')} />
      <div className="contenido">{cuerpo}</div>
    </>
  )
}
