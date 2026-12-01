// Períodos de los reportes y su período de comparación, en hora Argentina.
// Fechas en formato 'AAAA-MM-DD'. Nada de fechas fijas: todo sale de "hoy".
import { hoyAR } from './fechas.js'

const aFecha = (s) => new Date(`${s}T12:00:00Z`)
const aTexto = (d) => d.toISOString().slice(0, 10)
const sumarDias = (s, n) => { const d = aFecha(s); d.setUTCDate(d.getUTCDate() + n); return aTexto(d) }
const ultimoDiaDelMes = (anio, mes) => new Date(Date.UTC(anio, mes, 0)).getUTCDate() // mes 1–12
const diasEntre = (a, b) => Math.round((aFecha(b) - aFecha(a)) / 86400000)

/** Mismo tramo del mes anterior: 1–15/dic → 1–15/nov (recorta si el mes es más corto). */
function mismoTramoMesAnterior(desde, hasta) {
  const [a, m] = desde.split('-').map(Number)
  const [ap, mp] = m === 1 ? [a - 1, 12] : [a, m - 1]
  const tope = ultimoDiaDelMes(ap, mp)
  const dia = (s) => String(Math.min(Number(s.slice(8)), tope)).padStart(2, '0')
  const base = `${ap}-${String(mp).padStart(2, '0')}-`
  return { desde: base + dia(desde), hasta: base + dia(hasta) }
}

/** Los mismos días, justo antes. */
function periodoPrevio(desde, hasta) {
  const largo = diasEntre(desde, hasta) + 1
  return { desde: sumarDias(desde, -largo), hasta: sumarDias(desde, -1) }
}

export const PRIMER_DIA_HISTORICO = '2024-06-01'

export const PRESETS = [
  { id: 'mes', texto: 'Mes en curso' },
  { id: 'mes_anterior', texto: 'Mes anterior' },
  { id: '7', texto: 'Últimos 7 días' },
  { id: '30', texto: 'Últimos 30 días' },
  { id: '90', texto: 'Últimos 90 días' },
  { id: 'anio', texto: 'Este año' },
  { id: 'todo', texto: 'Todo el histórico' },
  { id: 'personalizado', texto: 'Personalizado' },
]

/**
 * Calcula el período y su comparación.
 * Devuelve { desde, hasta, comparacion: { desde, hasta } | null }.
 */
export function calcularPeriodo(id, { desde: d, hasta: h } = {}, momento) {
  const hoy = hoyAR(momento)
  const [anio, mes] = hoy.split('-').map(Number)
  switch (id) {
    case 'mes': {
      const desde = hoy.slice(0, 8) + '01'
      return { desde, hasta: hoy, comparacion: mismoTramoMesAnterior(desde, hoy) }
    }
    case 'mes_anterior': {
      const [ap, mp] = mes === 1 ? [anio - 1, 12] : [anio, mes - 1]
      const base = `${ap}-${String(mp).padStart(2, '0')}-`
      const desde = base + '01'
      const hasta = base + String(ultimoDiaDelMes(ap, mp)).padStart(2, '0')
      const [aa, ma] = mp === 1 ? [ap - 1, 12] : [ap, mp - 1]
      const baseAnt = `${aa}-${String(ma).padStart(2, '0')}-`
      return { desde, hasta, comparacion: { desde: baseAnt + '01', hasta: baseAnt + String(ultimoDiaDelMes(aa, ma)).padStart(2, '0') } }
    }
    case '7':
    case '30':
    case '90': {
      const desde = sumarDias(hoy, -(Number(id) - 1))
      return { desde, hasta: hoy, comparacion: periodoPrevio(desde, hoy) }
    }
    case 'anio': {
      const desde = `${anio}-01-01`
      return { desde, hasta: hoy, comparacion: { desde: `${anio - 1}-01-01`, hasta: `${anio - 1}${hoy.slice(4)}`.replace('-02-29', '-02-28') } }
    }
    case 'todo':
      return { desde: PRIMER_DIA_HISTORICO, hasta: hoy, comparacion: null }
    case 'personalizado': {
      if (!d || !h || d > h) return null
      const hasta = h > hoy ? hoy : h
      return { desde: d, hasta, comparacion: periodoPrevio(d, hasta) }
    }
    default:
      return null
  }
}

/** Cantidad de días del período (ambos extremos incluidos). */
export const largoEnDias = (desde, hasta) => diasEntre(desde, hasta) + 1
