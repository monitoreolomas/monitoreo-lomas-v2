// Catálogo de "Mi reporte": todos los indicadores y gráficos que se pueden elegir.
// Son los mismos bloques de los reportes (no hay cálculos nuevos): cada uno recibe los datos
// de su fuente (las funciones reporte_* de la base) y se dibuja igual que en su reporte.
//
// El identificador de cada bloque ("fuente.bloque") es lo que se guarda en la plantilla:
// NO cambiarlo, o las plantillas guardadas pierden ese bloque. Si un bloque se quita del
// catálogo, las plantillas que lo tenían simplemente lo omiten.
import { useState } from 'react'
import { BellRing, Cctv, Siren, Users } from 'lucide-react'
import { CATEGORIAS_ALERTA, CATEGORIAS_TARIMA } from '@monitoreo/compartido/apariencia.js'
import { DiaHora, Evolucion, LoQueCambio, Turnos } from '../secciones.jsx'
import { KPIS_ALERTAS, PorCategoria, PorTipo, VecinosPorZona, Zonas as ZonasAlertas } from '../alertas/ReporteAlertas.jsx'
import { Edades, EvolucionAltas, KPIS_VECINOS, ParteDelPerfil, ZonasVecinos } from '../alertas/ReporteVecinos.jsx'
import { KPIS_SIRENAS, ListaOffline, MapaSirenas, OfflinePorZona } from '../alertas/ReporteSirenas.jsx'
import { Categorias, Comisarias, Cruce, KPIS_TARIMA, Zonas as ZonasTarima } from '../tarima/ReporteTarima.jsx'

/** De dónde salen los datos de cada grupo de bloques y quién puede verlos. */
export const FUENTES = {
  alertas: { titulo: 'Alertas', corto: 'Alertas', icono: BellRing, color: 'var(--serie-sirena)', permiso: 'verReporteAlertas', funcion: 'reporte_alertas', conPeriodo: true },
  vecinos: { titulo: 'Vecinos registrados', corto: 'Vecinos', icono: Users, color: 'var(--serie-sistema)', permiso: 'verReporteAlertas', funcion: 'reporte_vecinos', conPeriodo: true },
  sirenas: { titulo: 'Sirenas (estado al generar)', corto: 'Sirenas', icono: Siren, color: 'var(--serie-sirena)', permiso: 'verReporteAlertas', funcion: 'reporte_sirenas', conPeriodo: false },
  tarima: { titulo: 'Tarima', corto: 'Tarima', icono: Cctv, color: 'var(--serie-ambulancia)', permiso: 'verReporteTarima', funcion: 'reporte_tarima', conPeriodo: true },
}

/** Parámetros de cada función de reporte para un período (sin filtros: todo el municipio). */
export function parametrosDe(fuente, periodo) {
  if (fuente === 'sirenas') return {}
  const base = { p_desde: periodo.desde, p_hasta: periodo.hasta, p_comp_desde: periodo.comparacion?.desde ?? null, p_comp_hasta: periodo.comparacion?.hasta ?? null }
  if (fuente === 'alertas') return { ...base, p_tipos: null, p_categorias: null, p_zonas: null }
  if (fuente === 'vecinos') return { ...base, p_zonas: null }
  return { ...base, p_categorias: null, p_comisarias: null, p_zonas: null }
}

// Los rankings con mapa comparten la zona resaltada (pasar el mouse por una la marca en el mapa).
function ConZonaActiva({ Componente, ...props }) {
  const [activa, setActiva] = useState(null)
  return <Componente {...props} activa={activa} alActivar={setActiva} />
}

const kpis = (fuente, lista) => lista.map((k) => ({ id: `${fuente}.${k.id}`, fuente, tipo: 'indicador', titulo: k.titulo, props: k.props }))
const seccion = (fuente, id, titulo, detalle, render) => ({ id: `${fuente}.${id}`, fuente, tipo: 'grafico', titulo, detalle, render })

// render(d, { zonas }) · d = los datos de la fuente (en sirenas: { r, resumen }).
export const CATALOGO = [
  ...kpis('alertas', KPIS_ALERTAS),
  seccion('alertas', 'cambios', 'Lo que cambió', 'Zonas y categorías que más subieron y bajaron', (r) => <LoQueCambio r={r} mapa={CATEGORIAS_ALERTA} unidad="alertas" />),
  seccion('alertas', 'tipo', 'Por tipo', 'Sistema, WhatsApp y Botmarket', (r) => <PorTipo r={r} />),
  seccion('alertas', 'categoria', 'Por categoría', 'Ranking con variación', (r) => <PorCategoria r={r} elegidas={null} />),
  seccion('alertas', 'evolucion', 'Alertas por día o por mes', 'Evolución en el período', (r) => <Evolucion r={r} mapa={CATEGORIAS_ALERTA} unidad="alertas" />),
  seccion('alertas', 'dia_hora', 'Día de la semana y hora', 'Mapa de calor y alertas por hora', (r) => <DiaHora r={r} unidad="alertas" />),
  seccion('alertas', 'turnos', 'Turnos', 'Por turno y promedio hábiles / fin de semana', (r) => <Turnos r={r} unidad="alertas" />),
  seccion('alertas', 'zonas', 'Por zona y mapa', 'Ranking por zona (CGM) y mapa coloreado', (r, x) => <ConZonaActiva Componente={ZonasAlertas} r={r} zonas={x.zonas} />),
  seccion('alertas', 'cada_mil', 'Alertas cada 1.000 vecinos', 'Uso del sistema en proporción a los usuarios', (r) => <VecinosPorZona r={r} />),

  ...kpis('vecinos', KPIS_VECINOS),
  seccion('vecinos', 'evolucion', 'Altas por día o por mes', 'Vecinos que se registraron', (r) => <EvolucionAltas r={r} />),
  seccion('vecinos', 'zonas', 'Vecinos por zona y mapa', 'Registrados por zona y altas del período', (r, x) => <ZonasVecinos r={r} zonas={x.zonas} />),
  seccion('vecinos', 'edad', 'Edad de los registrados', 'Por franjas, con el % de mujeres', (r) => <Edades p={r.registrados} />),
  seccion('vecinos', 'plataforma', 'Plataforma de los registrados', 'Android, iPhone o web', (r) => <ParteDelPerfil p={r.registrados} parte="plataforma" />),
  seccion('vecinos', 'sexo', 'Sexo de los registrados', 'Sexo declarado en la app', (r) => <ParteDelPerfil p={r.registrados} parte="sexo" />),
  seccion('vecinos', 'categoria', 'Categoría de los registrados', 'Normal o violencia de género', (r) => <ParteDelPerfil p={r.registrados} parte="categoria" />),
  seccion('vecinos', 'edad_altas', 'Edad de las altas del período', 'Solo quienes se sumaron en el período', (r) => <Edades p={r.altas} />),
  seccion('vecinos', 'plataforma_altas', 'Plataforma de las altas', 'Solo quienes se sumaron en el período', (r) => <ParteDelPerfil p={r.altas} parte="plataforma" deAltas />),
  seccion('vecinos', 'sexo_altas', 'Sexo de las altas', 'Solo quienes se sumaron en el período', (r) => <ParteDelPerfil p={r.altas} parte="sexo" deAltas />),
  seccion('vecinos', 'categoria_altas', 'Categoría de las altas', 'Solo quienes se sumaron en el período', (r) => <ParteDelPerfil p={r.altas} parte="categoria" deAltas />),

  ...kpis('sirenas', KPIS_SIRENAS),
  seccion('sirenas', 'mapa', 'Mapa de sirenas', 'Online y offline al momento de generar', (d, x) => <MapaSirenas sirenas={d.r.sirenas} resumen={d.resumen} zonas={x.zonas} />),
  seccion('sirenas', 'offline_zona', 'Offline por zona', 'Sirenas sin conexión por zona', (d) => <OfflinePorZona r={d.r} resumen={d.resumen} />),
  seccion('sirenas', 'lista_offline', 'Lista de sirenas offline', 'Con zona, dirección y desde cuándo', (d) => <ListaOffline offline={d.resumen.offline} />),

  ...kpis('tarima', KPIS_TARIMA),
  seccion('tarima', 'cambios', 'Lo que cambió', 'Zonas, categorías y comisarías que más subieron y bajaron', (r) => <LoQueCambio r={r} mapa={CATEGORIAS_TARIMA} unidad="novedades" />),
  seccion('tarima', 'categorias', 'Por categoría y detalle', 'Ranking y subcategorías de la principal', (r) => <Categorias r={r} elegidas={null} />),
  seccion('tarima', 'evolucion', 'Novedades por día o por mes', 'Evolución en el período', (r) => <Evolucion r={r} mapa={CATEGORIAS_TARIMA} unidad="novedades" />),
  seccion('tarima', 'dia_hora', 'Día de la semana y hora', 'Mapa de calor y novedades por hora', (r) => <DiaHora r={r} unidad="novedades" />),
  seccion('tarima', 'turnos', 'Turnos', 'Por turno y promedio hábiles / fin de semana', (r) => <Turnos r={r} unidad="novedades" />),
  seccion('tarima', 'comisarias', 'Por comisaría y cámaras', 'Ranking y % vistas por cámara', (r) => <Comisarias r={r} />),
  seccion('tarima', 'zonas', 'Por zona y mapa', 'Ranking, mapa e índice de riesgo por zona', (r, x) => <ConZonaActiva Componente={ZonasTarima} r={r} zonas={x.zonas} />),
  seccion('tarima', 'cruce', 'Comisaría × categoría', 'Tabla de calor con las 6 categorías principales', (r) => <Cruce r={r} />),
]

export const BLOQUE = Object.fromEntries(CATALOGO.map((b) => [b.id, b]))

// Bloques que se dividieron: una plantilla vieja que tenga el de la izquierda se abre con los
// de la derecha (el 02/12/2026 "plataforma, sexo y DNI" pasó a tres bloques separados).
const REEMPLAZOS = {
  'vecinos.perfil': ['vecinos.plataforma', 'vecinos.sexo', 'vecinos.categoria'],
  'vecinos.perfil_altas': ['vecinos.plataforma_altas', 'vecinos.sexo_altas', 'vecinos.categoria_altas'],
}
export const actualizarBloques = (ids) => [...new Set(ids.flatMap((id) => REEMPLAZOS[id] ?? [id]))]
