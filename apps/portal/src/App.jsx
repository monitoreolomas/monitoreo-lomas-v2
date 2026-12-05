// Portal: un solo login y una sola dirección para carga y reportes.
// Según el rol: con una sola app disponible entra directo; con las dos, muestra el menú.
// Los permisos reales los controla la base (RLS); acá solo se decide qué mostrar.
import { Suspense, lazy, useEffect, useState } from 'react'
import { ChevronRight, CircleExclamationPoint, FileBarChart, Lock, PencilLine, Settings2, UserX } from 'lucide-react'
import { configuracionCompleta } from '@monitoreo/compartido/supabase.js'
import { SesionProvider, useSesion } from '@monitoreo/compartido/sesion.jsx'
import { Login } from '@monitoreo/compartido/Login.jsx'
import { CambiarClave } from '@monitoreo/compartido/CambiarClave.jsx'
import { Aviso, Cargando, Encabezado } from '@monitoreo/compartido/Pantallas.jsx'
import { puede } from '@monitoreo/compartido/roles.js'

// Carga diferida: cada usuario descarga solo la app que abre.
const APPS = [
  {
    id: 'carga',
    titulo: 'Carga de novedades',
    descripcion: 'Cargar alertas y novedades de Tarima.',
    icono: PencilLine,
    color: 'var(--acento)',
    permisos: ['cargarAlertas', 'cargarTarima'],
    Componente: lazy(() => import('./Carga.jsx')),
  },
  {
    id: 'reportes',
    titulo: 'Reportes',
    descripcion: 'Indicadores, mapas, sirenas, vecinos y Mi reporte.',
    icono: FileBarChart,
    color: 'var(--acento)',
    permisos: ['verReporteAlertas', 'verReporteTarima'],
    Componente: lazy(() => import('./Reportes.jsx')),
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
            Copiá <code>apps/carga/.env</code> a <code>apps/portal/.env</code>.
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

const leerRuta = () => window.location.hash.replace(/^#\/?/, '')
const ir = (destino) => { window.location.hash = `/${destino}` }

function Contenido() {
  const { sesion, perfil, errorPerfil, cargando } = useSesion()
  const [ruta, setRuta] = useState(leerRuta)
  useEffect(() => {
    const alCambiar = () => setRuta(leerRuta())
    window.addEventListener('hashchange', alCambiar)
    return () => window.removeEventListener('hashchange', alCambiar)
  }, [])

  if (cargando) return <Cargando />
  if (!sesion) return <Login titulo="Portal" />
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

  const disponibles = APPS.filter((a) => a.permisos.some((p) => puede(perfil.rol, p)))
  if (!disponibles.length) {
    return (
      <Aviso titulo="Sin permisos" icono={Lock} conSalir>
        <p style={{ textAlign: 'center' }}>Tu usuario no tiene accesos configurados.</p>
      </Aviso>
    )
  }

  const base = ruta.split('/')[0]
  const unica = disponibles.length === 1 ? disponibles[0] : null
  // Una dirección de una app sin permiso no abre nada: vuelve al menú (o a la única app).
  const elegida = disponibles.find((a) => a.id === base) ?? unica

  if (elegida) {
    return (
      <Suspense fallback={<Cargando />}>
        <elegida.Componente
          key={elegida.id}
          rol={perfil.rol}
          prefijo={elegida.id}
          alVolverAlMenu={unica ? undefined : () => ir('')}
        />
      </Suspense>
    )
  }

  if (base === 'clave') return <CambiarClave alTerminar={() => ir('')} />

  return (
    <>
      <Encabezado titulo="Portal" alIrAlInicio={() => ir('')} alCambiarClave={() => ir('clave')} />
      <main className="contenido">
        <div className="titulo-pagina">
          <div>
            <h1>Hola, {perfil.nombre.split(' ')[0]}</h1>
            <p>¿A dónde querés entrar?</p>
          </div>
        </div>
        <div className="inicio-modulos">
          {disponibles.map((a) => (
            <button key={a.id} type="button" className="tarjeta inicio-modulo" onClick={() => ir(a.id)}>
              <span className="insignia insignia-grande" style={{ '--c': a.color }}><a.icono size={26} /></span>
              <div>
                <strong>{a.titulo}</strong>
                <span className="nota">{a.descripcion}</span>
              </div>
              <ChevronRight size={20} />
            </button>
          ))}
        </div>
      </main>
    </>
  )
}
