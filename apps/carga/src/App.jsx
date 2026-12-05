// App de carga: login → (cambio de contraseña si corresponde) → elección de módulo según el rol.
import { useEffect, useState } from 'react'
import { BellRing, Cctv, ChevronRight, CircleExclamationPoint, LoaderCircle, Lock, Settings2, UserX } from 'lucide-react'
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

export const MODULOS = [
  {
    id: 'alertas',
    permiso: 'cargarAlertas',
    titulo: 'Alertas',
    descripcion: 'WhatsApp, Botmarket y Sistema: sirenas, policía, ambulancia, bomberos y violencia de género.',
    icono: BellRing,
    color: '#d97706',
    Componente: ModuloAlertas,
  },
  {
    id: 'tarima',
    permiso: 'cargarTarima',
    titulo: 'Novedades de Tarima',
    descripcion: 'Hechos del Centro de Operaciones por comisaría, con cámara.',
    icono: Cctv,
    color: '#0891b2',
    Componente: ModuloTarima,
  },
]

export function App() {
  if (!configuracionCompleta) {
    return (
      <main className="pantalla-centrada pantalla-marca">
        <div className="tarjeta tarjeta-angosta login">
          <div className="login-cabecera">
            <span className="insignia insignia-grande"><Settings2 size={26} /></span>
            <h1>Falta configurar la app</h1>
          </div>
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
      <Aviso titulo="No se pudo leer tu perfil" icono={CircleExclamationPoint} conSalir>
        <p className="aviso aviso-error">{errorPerfil}</p>
      </Aviso>
    )
  }
  if (!perfil || !perfil.activo) {
    return (
      <Aviso titulo="Usuario sin acceso" icono={UserX} conSalir>
        <p style={{ textAlign: 'center' }}>Tu usuario no está habilitado. Hablá con el administrador.</p>
      </Aviso>
    )
  }
  if (perfil.debe_cambiar_clave) return <CambiarClave obligatorio />

  const modulos = MODULOS.filter((m) => puede(perfil.rol, m.permiso))
  if (!modulos.length) {
    return (
      <Aviso titulo="Esta app no es para tu usuario" icono={Lock} conSalir>
        <p style={{ textAlign: 'center' }}>Tu usuario no carga alertas ni novedades de Tarima. Para ver los reportes, entrá a la app de reportes.</p>
      </Aviso>
    )
  }
  return <Principal modulos={modulos} />
}

// Navegación mínima con el # de la dirección (#/alertas, #/tarima, #/clave):
// así el botón "atrás" del navegador y recargar la página funcionan.
// "prefijo" lo usa el portal (#/carga/..., #/reportes/...). En la app sola queda vacío.
function useRuta(prefijo) {
  const leer = () => {
    const ruta = window.location.hash.replace(/^#\/?/, '')
    if (!prefijo) return ruta
    return ruta === prefijo ? '' : ruta.replace(`${prefijo}/`, '')
  }
  const [ruta, setRuta] = useState(leer)
  useEffect(() => {
    const alCambiar = () => setRuta(leer())
    window.addEventListener('hashchange', alCambiar)
    return () => window.removeEventListener('hashchange', alCambiar)
  }, [])
  const ir = (destino) => {
    window.location.hash = `/${[prefijo, destino].filter(Boolean).join('/')}`
  }
  return [ruta, ir]
}

export function Principal({ prefijo = '', alVolverAlMenu, modulos }) {
  const [ruta, ir] = useRuta(prefijo)
  const { catalogos, error } = useCatalogos()
  const { perfil } = useSesion()

  // Con un solo módulo (operadores y encargados) se entra directo.
  const elegido = modulos.find((m) => m.id === ruta) ?? (modulos.length === 1 ? modulos[0] : null)

  if (ruta === 'clave') return <CambiarClave alTerminar={() => ir('')} />

  let cuerpo
  if (error) {
    cuerpo = (
      <p className="aviso aviso-error" role="alert">
        <CircleExclamationPoint size={18} /> No se pudieron leer las opciones de los formularios: {error}
      </p>
    )
  } else if (!catalogos) {
    cuerpo = <div className="vacio"><LoaderCircle size={28} className="girando" /> Cargando…</div>
  } else if (elegido) {
    cuerpo = <elegido.Componente catalogos={catalogos} />
  } else {
    cuerpo = (
      <>
        <div className="titulo-pagina">
          <div>
            <h1>Hola, {perfil.nombre.split(' ')[0]}</h1>
            <p>¿Qué querés cargar?</p>
          </div>
        </div>
        <div className="inicio-modulos">
          {modulos.map((m) => (
            <button key={m.id} type="button" className="tarjeta inicio-modulo" onClick={() => ir(m.id)}>
              <span className="insignia insignia-grande" style={{ '--c': m.color }}><m.icono size={26} /></span>
              <div>
                <strong>{m.titulo}</strong>
                <span className="nota">{m.descripcion}</span>
              </div>
              <ChevronRight size={20} />
            </button>
          ))}
        </div>
      </>
    )
  }

  const titulo = elegido && modulos.length > 1 ? elegido.titulo : TITULO
  return (
    <>
      <Encabezado titulo={titulo} alIrAlInicio={() => ir('')} alCambiarClave={() => ir('clave')} alVolverAlMenu={alVolverAlMenu} />
      <main className="contenido">{cuerpo}</main>
    </>
  )
}
