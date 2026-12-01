// Formatos de números, porcentajes y duraciones en castellano (Argentina).

const entero = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 })

export const numero = (n) => (n === null || n === undefined ? '—' : entero.format(n))
export const numeroDecimal = (n) => (n === null || n === undefined ? '—' : decimal.format(n))

/** 1284 → "1.284"; 12900 → "12,9 mil" (para ejes y lugares chicos). */
export function compacto(n) {
  if (n === null || n === undefined) return '—'
  if (Math.abs(n) >= 1_000_000) return `${decimal.format(n / 1_000_000)} M`
  if (Math.abs(n) >= 10_000) return `${decimal.format(n / 1000)} mil`
  return entero.format(n)
}

export const porcentaje = (parte, total) => (total ? `${decimal.format((parte / total) * 100)} %` : '—')

/**
 * Variación contra el período anterior: { texto: '+12,5 %', signo: 1 | -1 | 0 } o null si no hay comparación.
 */
export function variacion(actual, anterior) {
  if (anterior === null || anterior === undefined) return null
  if (anterior === 0) return actual === 0 ? { texto: 'sin cambios', signo: 0 } : { texto: 'nuevo', signo: 1 }
  const v = ((actual - anterior) / anterior) * 100
  if (Math.abs(v) < 0.05) return { texto: 'sin cambios', signo: 0 }
  return { texto: `${v > 0 ? '+' : '−'}${decimal.format(Math.abs(v))} %`, signo: Math.sign(v) }
}

/** Segundos → "45 s", "8 min 49 s", "1 h 59 min". */
export function duracion(seg) {
  if (seg === null || seg === undefined || Number.isNaN(seg)) return '—'
  const s = Math.round(seg)
  if (s < 60) return `${s} s`
  if (s < 3600) {
    const m = Math.floor(s / 60)
    const r = s % 60
    return r ? `${m} min ${r} s` : `${m} min`
  }
  const h = Math.floor(s / 3600)
  const m = Math.round((s % 3600) / 60)
  return m ? `${h} h ${m} min` : `${h} h`
}

export const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
export const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
export const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** 'AAAA-MM-DD' → '15/12'. */
export const diaMes = (f) => `${f.slice(8, 10)}/${f.slice(5, 7)}`
/** 'AAAA-MM' → 'dic 2026'. */
export const mesAnio = (m) => `${MESES_CORTOS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`

/** Divisiones "redondas" para un eje de 0 a max (3 a 5 marcas). */
export function marcasEje(max) {
  if (!max) return [0, 1]
  const bruto = max / 4
  const magnitud = 10 ** Math.floor(Math.log10(bruto))
  const paso = [1, 2, 2.5, 5, 10].map((f) => f * magnitud).find((p) => p >= bruto)
  const marcas = []
  for (let v = 0; v <= max + paso * 0.001; v += paso) marcas.push(Math.round(v * 100) / 100)
  if (marcas[marcas.length - 1] < max) marcas.push(marcas[marcas.length - 1] + paso)
  return marcas
}

/** Hace cuánto pasó algo: "hace 5 min", "hace 3 h", "hace 2 días". */
export function haceCuanto(iso, ahora = new Date()) {
  if (!iso) return '—'
  const seg = Math.max(0, (ahora - new Date(iso)) / 1000)
  if (seg < 60) return 'hace menos de 1 min'
  if (seg < 3600) return `hace ${Math.floor(seg / 60)} min`
  if (seg < 86400) return `hace ${Math.floor(seg / 3600)} h`
  const dias = Math.floor(seg / 86400)
  return `hace ${dias} ${dias === 1 ? 'día' : 'días'}`
}

/** Fecha y hora de un instante, en hora Argentina: "01/12/2026 14:05". */
export function fechaHoraAR(iso) {
  if (!iso) return '—'
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  )
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`
}
