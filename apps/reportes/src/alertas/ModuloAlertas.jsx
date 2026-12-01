// Módulo de alertas del reporte: pestañas Alertas · Vecinos · Sirenas en vivo.
// Rutas: #/alertas, #/alertas/vecinos, #/alertas/sirenas (recargar la página mantiene la pestaña).
import { BellRing, Siren, Users } from 'lucide-react'
import { ReporteAlertas } from './ReporteAlertas.jsx'
import { ReporteVecinos } from './ReporteVecinos.jsx'
import { ReporteSirenas } from './ReporteSirenas.jsx'

const PESTANIAS = [
  { id: '', texto: 'Alertas', icono: BellRing, Componente: ReporteAlertas },
  { id: 'vecinos', texto: 'Vecinos registrados', icono: Users, Componente: ReporteVecinos },
  { id: 'sirenas', texto: 'Sirenas en vivo', icono: Siren, Componente: ReporteSirenas },
]

export function ModuloAlertas({ sub = '', ir }) {
  const actual = PESTANIAS.find((p) => p.id === sub) ?? PESTANIAS[0]
  return (
    <>
      <nav className="modulo-pestanias" aria-label="Secciones del reporte de alertas">
        <div className="segmento" role="tablist">
          {PESTANIAS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={p === actual}
              onClick={() => ir(p.id ? `alertas/${p.id}` : 'alertas')}
            >
              <p.icono size={16} /> {p.texto}
            </button>
          ))}
        </div>
      </nav>
      <actual.Componente />
    </>
  )
}
