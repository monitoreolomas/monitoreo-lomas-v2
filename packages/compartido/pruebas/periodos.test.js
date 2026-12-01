import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calcularPeriodo, largoEnDias } from '../src/periodos.js'

// 15/12/2026 10:00 en Argentina
const momento = new Date('2026-12-15T13:00:00Z')
const p = (id, extra) => calcularPeriodo(id, extra, momento)

test('mes en curso: del 1° a hoy, contra el mismo tramo del mes anterior', () => {
  assert.deepEqual(p('mes'), { desde: '2026-12-01', hasta: '2026-12-15', comparacion: { desde: '2026-11-01', hasta: '2026-11-15' } })
  // 31/03 → contra el tramo de febrero, recortado al 28
  const fin = calcularPeriodo('mes', {}, new Date('2027-03-31T15:00:00Z'))
  assert.deepEqual(fin.comparacion, { desde: '2027-02-01', hasta: '2027-02-28' })
  // enero → contra diciembre del año anterior
  assert.deepEqual(calcularPeriodo('mes', {}, new Date('2027-01-10T15:00:00Z')).comparacion, { desde: '2026-12-01', hasta: '2026-12-10' })
})

test('mes anterior completo, contra el mes previo completo', () => {
  assert.deepEqual(p('mes_anterior'), { desde: '2026-11-01', hasta: '2026-11-30', comparacion: { desde: '2026-10-01', hasta: '2026-10-31' } })
})

test('últimos N días incluyen hoy y se comparan con los N anteriores', () => {
  assert.deepEqual(p('7'), { desde: '2026-12-09', hasta: '2026-12-15', comparacion: { desde: '2026-12-02', hasta: '2026-12-08' } })
  assert.equal(largoEnDias(p('30').desde, p('30').hasta), 30)
  assert.equal(largoEnDias(p('30').comparacion.desde, p('30').comparacion.hasta), 30)
})

test('este año contra el mismo tramo del año anterior; todo el histórico sin comparación', () => {
  assert.deepEqual(p('anio'), { desde: '2026-01-01', hasta: '2026-12-15', comparacion: { desde: '2025-01-01', hasta: '2025-12-15' } })
  assert.equal(p('todo').comparacion, null)
})

test('personalizado: no pasa de hoy y rechaza fechas invertidas', () => {
  assert.deepEqual(p('personalizado', { desde: '2026-12-10', hasta: '2027-01-05' }), {
    desde: '2026-12-10', hasta: '2026-12-15', comparacion: { desde: '2026-12-04', hasta: '2026-12-09' },
  })
  assert.equal(p('personalizado', { desde: '2026-12-10', hasta: '2026-12-01' }), null)
})
