import {
  BellRing,
  Cctv,
  FileBarChart,
  ChevronRight
} from 'lucide-react'

import { SesionProvider, useSesion } from '@monitoreo/compartido/sesion.jsx'
import { Login } from '@monitoreo/compartido/Login.jsx'
import { Cargando } from '@monitoreo/compartido/Pantallas.jsx'
import { puede } from '@monitoreo/compartido/roles.js'

export function App() {
  return (
    <SesionProvider>
      <Contenido />
    </SesionProvider>
  )
}

function Contenido() {
  const { sesion, perfil, cargando } = useSesion()

  if (cargando) {
    return <Cargando />
  }

  if (!sesion) {
    return <Login titulo="Monitoreo Lomas" />
  }

  if (!perfil) {
    return <Cargando texto="Cargando perfil..." />
  }

  // Operadores: entrar directo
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

  return <Portal perfil={perfil} />
}

function Portal({ perfil }) {
  const tarjetas = []

  if (puede(perfil.rol, 'cargarAlertas')) {
    tarjetas.push({
      titulo: 'Alertas',
      descripcion: 'Cargar alertas',
      icono: BellRing,
      url: 'https://monitoreo-lomas-carga.monitoreolomasapp.workers.dev'
    })
  }

  if (puede(perfil.rol, 'cargarTarima')) {
    tarjetas.push({
      titulo: 'Tarima',
      descripcion: 'Cargar novedades',
      icono: Cctv,
      url: 'https://monitoreo-lomas-carga.monitoreolomasapp.workers.dev'
    })
  }

  if (puede(perfil.rol, 'verReporteAlertas')) {
    tarjetas.push({
      titulo: 'Reporte de Alertas',
      descripcion: 'Indicadores y análisis',
      icono: FileBarChart,
      url: 'https://monitoreo-lomas-reportes.monitoreolomasapp.workers.dev/#/alertas'
    })
  }

  if (puede(perfil.rol, 'verReporteTarima')) {
    tarjetas.push({
      titulo: 'Reporte de Tarima',
      descripcion: 'Indicadores y análisis',
      icono: FileBarChart,
      url: 'https://monitoreo-lomas-reportes.monitoreolomasapp.workers.dev/#/tarima'
    })
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        maxWidth: '1000px',
        margin: '0 auto',
        padding: '48px 24px'
      }}
    >
      <h1 style={{ marginBottom: 8 }}>
        Hola, {perfil.nombre}
      </h1>

      <p
        style={{
          opacity: 0.7,
          marginBottom: 40
        }}
      >
        Seleccioná una opción
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit,minmax(280px,1fr))',
          gap: '16px'
        }}
      >
        {tarjetas.map((tarjeta) => {
          const Icono = tarjeta.icono

          return (
            <button
              key={tarjeta.titulo}
              onClick={() => {
                window.location.href = tarjeta.url
              }}
              style={{
                textAlign: 'left',
                padding: '24px',
                borderRadius: '16px',
                border: '1px solid #334155',
                background: '#0f172a',
                color: 'white',
                cursor: 'pointer'
              }}
            >
              <Icono
                size={32}
                style={{ marginBottom: 12 }}
              />

              <h3>{tarjeta.titulo}</h3>

              <p
                style={{
                  opacity: 0.8,
                  marginTop: 8
                }}
              >
                {tarjeta.descripcion}
              </p>

              <div
                style={{
                  marginTop: 16
                }}
              >
                <ChevronRight size={18} />
              </div>
            </button>
          )
        })}
      </div>
    </main>
  )
}