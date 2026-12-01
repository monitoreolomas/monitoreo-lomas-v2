// Avisos que se muestran en la confirmación (no impiden guardar).
import { diaDeLaSemana, esFutura, formatearFecha, formatearHora, hoyAR } from '@monitoreo/compartido/fechas.js'

export function avisoDeFecha(fecha) {
  if (fecha === hoyAR()) return null
  return `La fecha no es hoy: es del ${diaDeLaSemana(fecha)} ${formatearFecha(fecha)}. Verificá que sea correcta.`
}

export function avisoDeParecidos(parecidos, describir, nombre) {
  if (!parecidos.length) return null
  const lista = parecidos.slice(0, 3).map((p) => `${formatearHora(p.horario)} (${describir(p)})`).join(', ')
  return `Ya hay ${parecidos.length === 1 ? `una ${nombre} parecida` : `${parecidos.length} ${nombre}s parecidas`} cargada${parecidos.length === 1 ? '' : 's'}: ${lista}. Fijate que no sea la misma.`
}

/** Error de fecha y hora, o '' si están bien. */
export function errorDeFechaHora(fecha, hora) {
  if (!fecha || !hora) return 'Completá la fecha y la hora.'
  if (esFutura(fecha, hora)) return 'La fecha y hora no pueden ser futuras.'
  return ''
}
