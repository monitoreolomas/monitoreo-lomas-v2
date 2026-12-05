import {
  BellRing,
  Cctv,
  FileBarChart,
  LayoutDashboard,
  ChevronRight,
  CircleExclamationPoint,
  Lock,
  Settings2,
  UserX
} from 'lucide-react'

import { configuracionCompleta } from '@monitoreo/compartido/supabase.js'
import { SesionProvider, useSesion } from '@monitoreo/compartido/sesion.jsx'
import { Login } from '@monitoreo/compartido/Login.jsx'
import { CambiarClave } from '@monitoreo/compartido/CambiarClave.jsx'
import { Aviso, Cargando, Encabezado } from '@monitoreo/compartido/Pantallas.jsx'
import { puede } from '@monitoreo/compartido/roles.js'

const TITULO = 'Portal'

const MODULOS = [
  {
    id: 'alertas',
    permiso: 'cargarAlertas',
    titulo: 'Alertas',
    descripcion: 'Carga de alertas y novedades.',
    icono: BellRing,
    color: 'var(--serie-sirena)',
    url: 'https://monitoreo-lomas-carga.monitoreolomasapp.workers.dev'
  },

  {
    id: 'tarima',
    permiso: 'cargarTarima',
    titulo: 'Tarima',
    descripcion: 'Carga de novedades y seguimiento operativo.',
    icono: Cctv,
    color: 'var(--serie-ambulancia)',
    url: 'https://monitoreo-lomas-carga.monitoreolomasapp.workers.dev'
  },

  {
    id: 'reportes-alertas',
    permiso: 'verReporteAlertas',
    titulo: 'Reportes Alertas',
    descripcion: 'Indicadores, evolución, zonas, vecinos y sirenas.',
    icono: FileBarChart,
    color: 'var(--serie-sirena)',
    url: 'https://monitoreo-lomas-reportes.comapp.workers.dev/#/alertas'
  },

  {
    id: 'reportes-tarima',
    permiso: 'verReporteTarima',
    titulo: 'Reportes Tarima',
    descripcion: 'Indicadores, cámaras, comisarías y zonas.',
    icono: FileBarChart,
    color: 'var(--serie-ambulancia)',
    url: 'https://monitoreo-lomas-reportes.comapp.workers.dev/#/tarima'
  }
]

export function App() {
  if (!configuracionCompleta) {
    return (
      <main className="pantalla-centrada pantalla-marca">
        <div className="tarjeta tarjeta-angosta login">
          <div className="login-cabecera">
            <span className="insignia insignia-grande">
              <Settings2 size={26} />
            </span>

            <h1>Falta configurar la app</h1>
          </div>

          <p>
            No se encontraron
            {' '}
            <code>VITE_SUPABASE_URL</code>
            {' '}
            y
            {' '}
            <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>.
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

  if (cargando) {
    return <Cargando />
  }

  if (!sesion) {
    return <Login titulo={TITULO} />
  }

  if (errorPerfil) {
    return (
      <Aviso
        titulo="No se pudo leer tu perfil"
        icono={CircleExclamationPoint}
        conSalir
      >
        <p className="aviso aviso-error">
          {errorPerfil}
        </p>
      </Aviso>
    )
  }

  if (!perfil || !perfil.activo) {
    return (
      <Aviso
        titulo="Usuario sin acceso"
        icono={UserX}
        conSalir
      >
        <p style={{ textAlign: 'center' }}>
          Tu usuario no está habilitado.
          Hablá con el administrador.
        </p>
      </Aviso>
    )
  }

  if (perfil.debe_cambiar_clave) {
    return <CambiarClave obligatorio />
  }

  if (perfil.rol === 'operador_alertas') {
    window.location.href =
      'https://monitoreo-lomas-carga.monitoreolomasapp.workers.dev'

    return <Cargando texto="Ingresando..." />
  }

  if (perfil.rol === 'operador_tarima') {
    window.location.href =
      'https://monitoreo-lomas-carga.monitoreolomasapp.workers.dev'

    return <Cargando texto="Ingresando..." />
  }

  const modulos = MODULOS.filter(
    (m) => puede(perfil.rol, m.permiso)
  )

  if (
    perfil.rol === 'admin' ||
    perfil.rol === 'direccion'
  ) {
    modulos.push({
      id: 'mi-reporte',
      titulo: 'Mi Reporte',
      descripcion:
        'Armá tu propio reporte con indicadores y gráficos personalizados.',
      icono: LayoutDashboard,
      color: 'var(--acento)',
      url: 'https://monitoreo-lomas-reportes.comapp.workers.dev/#/mi-reporte'
    })
  }

  if (modulos.length === 0) {
    return (
      <Aviso
        titulo="Sin permisos"
        icono={Lock}
        conSalir
      >
        <p style={{ textAlign: 'center' }}>
          Tu usuario no tiene accesos configurados.
        </p>
      </Aviso>
    )
  }

  return (
    <Principal
      perfil={perfil}
      modulos={modulos}
    />
  )
}

function Principal({ perfil, modulos }) {
  const cargaOperativa = modulos.filter(
    (m) =>
      m.id === 'alertas' ||
      m.id === 'tarima'
  )

  const analisis = modulos.filter(
    (m) =>
      m.id !== 'alertas' &&
      m.id !== 'tarima'
  )

  return (
    <>
      <Encabezado
        titulo={TITULO}
        alIrAlInicio={() => {
          window.location.href = '/'
        }}
        alCambiarClave={() => {
          window.location.hash = 'clave'
        }}
      />

      <main className="contenido contenido-ancho">

        <div className="titulo-pagina">
          <div>
            <h1>
              Hola, {perfil.nombre.split(' ')[0]}
            </h1>

            <p>
              Seleccioná una opción para continuar.
            </p>
          </div>
        </div>

        {cargaOperativa.length > 0 && (
          <>
            <h2
              style={{
                marginBottom: 16
              }}
            >
              Carga Operativa
            </h2>

            <div className="inicio-modulos">
              {cargaOperativa.map((m) => (
                <TarjetaModulo
                  key={m.id}
                  modulo={m}
                />
              ))}
            </div>
          </>
        )}

        {analisis.length > 0 && (
          <>
            <h2
              style={{
                marginTop: 32,
                marginBottom: 16
              }}
            >
              Análisis
            </h2>

            <div className="inicio-modulos">
              {analisis.map((m) => (
                <TarjetaModulo
                  key={m.id}
                  modulo={m}
                />
              ))}
            </div>
          </>
        )}

      </main>
    </>
  )
}

function TarjetaModulo({ modulo }) {
  const Icono = modulo.icono

  return (
    <button
      type="button"
      className="tarjeta inicio-modulo"
      onClick={() => {
        window.location.href = modulo.url
      }}
    >
      <span
        className="insignia insignia-grande"
        style={{ '--c': modulo.color }}
      >
        <Icono size={26} />
      </span>

      <div>
        <strong>{modulo.titulo}</strong>

        <span className="nota">
          {modulo.descripcion}
        </span>
      </div>

      <ChevronRight size={20} />
    </button>
  )
}