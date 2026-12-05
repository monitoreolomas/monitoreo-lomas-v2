// App de reportes: login → (cambio de contraseña si corresponde) → reportes según el rol.
import { useEffect, useState } from 'react'
import { BellRing, Cctv, ChevronRight, CircleExclamationPoint, LayoutDashboard, Lock, Settings2, UserX } from "lucide-react"
import { configuracionCompleta } from '@monitoreo/compartido/supabase.js'
import { SesionProvider, useSesion } from '@monitoreo/compartido/sesion.jsx'
import { Login } from '@monitoreo/compartido/Login.jsx'
import { CambiarClave } from '@monitoreo/compartido/CambiarClave.jsx'
import { Aviso, Cargando, Encabezado } from '@monitoreo/compartido/Pantallas.jsx'
import { puede } from '@monitoreo/compartido/roles.js'
import { ModuloAlertas } from './alertas/ModuloAlertas.jsx'
import { ReporteTarima } from './tarima/ReporteTarima.jsx'
import { Chat } from './chat/Chat.jsx'
import { MiReporte } from './mi-reporte/MiReporte.jsx'

const TITULO = 'Reportes'

export const MODULOS = [
  {
    id: 'alertas',
    permiso: 'verReporteAlertas',
    titulo: 'Alertas',
    descripcion: 'Totales, evolución, zonas y mapa; vecinos registrados y sirenas en vivo.',
    icono: BellRing,
    color: 'var(--serie-sirena)',
    Componente: ModuloAlertas,
  },
  {
    id: 'tarima',
    permiso: 'verReporteTarima',
    titulo: 'Tarima',
    descripcion: 'Novedades por categoría, comisaría y zona; índice de riesgo y cámaras.',
    icono: Cctv,
    color: 'var(--serie-ambulancia)',
    Componente: ReporteTarima,
  },
  {
    id: 'mi-reporte',
    permisos: ['verReporteAlertas', 'verReporteTarima'], // alcanza con ver uno de los dos
    titulo: 'Mi reporte',
    descripcion: 'Armá tu propio reporte con los indicadores y gráficos que necesites y descargalo en PDF.',
    icono: LayoutDashboard,
    color: 'var(--acento)',
    sinChat: true,
    Componente: MiReporte,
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
            Copiá <code>apps/reportes/.env.example</code> como <code>.env</code> y completalo.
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

  const modulos = MODULOS.filter((m) => (m.permisos ?? [m.permiso]).some((p) => puede(perfil.rol, p)))
  if (!modulos.some((m) => !m.permisos)) {
    return (
      <Aviso titulo="Esta app no es para tu usuario" icono={Lock} conSalir>
        <p style={{ textAlign: 'center' }}>Tu usuario no ve reportes. Para cargar alertas o novedades, entrá a la app de carga.</p>
      </Aviso>
    )
  }
  return <Principal modulos={modulos} />
}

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
  return [ruta, (destino) => { window.location.hash = `/${[prefijo, destino].filter(Boolean).join('/')}` }]
}

export function Principal({ prefijo = '', alVolverAlMenu, modulos }) {
  const [ruta, ir] = useRuta(prefijo)
  const { perfil } = useSesion()
  const [base, sub] = ruta.split('/')
  const elegido = modulos.find((m) => m.id === base) ?? (modulos.length === 1 ? modulos[0] : null)

  if (ruta === 'clave') return <CambiarClave alTerminar={() => ir('')} />

  return (
    <>
      <Encabezado titulo={elegido && modulos.length > 1 ? (elegido.permisos ? elegido.titulo : `Reporte de ${elegido.titulo.toLowerCase()}`) : TITULO} alIrAlInicio={() => ir('')} alCambiarClave={() => ir('clave')} alVolverAlMenu={alVolverAlMenu} />
      <main className="contenido contenido-ancho">
        {elegido ? (
          <elegido.Componente sub={sub} ir={ir} />
        ) : (
          <>
            <div className="titulo-pagina">
              <div>
                <h1>Hola, {perfil.nombre.split(' ')[0]}</h1>
                <p>¿Qué reporte querés ver?</p>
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
        )}
      </main>
      {elegido && !elegido.sinChat && <Chat modulo={elegido.id} />}
    </>
  )
}
