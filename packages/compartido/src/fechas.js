// Fechas y horas siempre en hora Argentina, sin importar la zona horaria de la PC.
// Formatos internos: fecha 'AAAA-MM-DD' y hora 'HH:MM' (como los inputs de HTML y la base).

export const ZONA_HORARIA = 'America/Argentina/Buenos_Aires'

const formato = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Fecha y hora actuales en Argentina: { fecha: 'AAAA-MM-DD', hora: 'HH:MM' }. */
export function ahoraAR(momento = new Date()) {
  const p = Object.fromEntries(formato.formatToParts(momento).map((x) => [x.type, x.value]))
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` }
}

export const hoyAR = (momento) => ahoraAR(momento).fecha

/** Primer día del mes en curso en Argentina ('AAAA-MM-01'). */
export const inicioMesAR = (momento) => hoyAR(momento).slice(0, 8) + '01'

/** true si la fecha y hora indicadas son posteriores al minuto actual en Argentina. */
export function esFutura(fecha, hora, momento) {
  const a = ahoraAR(momento)
  return `${fecha} ${hora.slice(0, 5)}` > `${a.fecha} ${a.hora}`
}

/** 'AAAA-MM-DD' → 'DD/MM/AAAA'. */
export function formatearFecha(fecha) {
  if (!fecha) return ''
  const [a, m, d] = fecha.split('-')
  return `${d}/${m}/${a}`
}

/** 'HH:MM:SS' → 'HH:MM'. */
export const formatearHora = (hora) => (hora || '').slice(0, 5)

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

/** Día de la semana de una fecha 'AAAA-MM-DD' (no depende de la zona horaria). */
export function diaDeLaSemana(fecha) {
  const [a, m, d] = fecha.split('-').map(Number)
  return DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]
}

/** 'AAAA-MM-DD' → 'diciembre de 2026'. */
export function nombreDelMes(fecha) {
  const [a, m] = fecha.split('-').map(Number)
  return `${MESES[m - 1]} de ${a}`
}

/** Minutos de diferencia (en valor absoluto) entre dos fecha+hora. */
export function minutosEntre(fechaA, horaA, fechaB, horaB) {
  const aMinutos = (f, h) => {
    const [a, m, d] = f.split('-').map(Number)
    const [hh, mm] = h.split(':').map(Number)
    return Date.UTC(a, m - 1, d, hh, mm) / 60000
  }
  return Math.abs(aMinutos(fechaA, horaA) - aMinutos(fechaB, horaB))
}
