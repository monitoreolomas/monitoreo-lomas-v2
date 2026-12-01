import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compacto, duracion, marcasEje, numero, porcentaje, variacion } from '../src/formatos.js'

test('números en formato argentino', () => {
  assert.equal(numero(44445), '44.445')
  assert.equal(compacto(9999), '9.999')
  assert.equal(compacto(12900), '12,9 mil')
  assert.equal(porcentaje(1, 3), '33,3 %')
})

test('variación contra el período anterior', () => {
  assert.deepEqual(variacion(110, 100), { texto: '+10 %', signo: 1 })
  assert.deepEqual(variacion(75, 100), { texto: '−25 %', signo: -1 })
  assert.deepEqual(variacion(5, 0), { texto: 'nuevo', signo: 1 })
  assert.deepEqual(variacion(0, 0), { texto: 'sin cambios', signo: 0 })
  assert.equal(variacion(5, null), null)
})

test('duraciones', () => {
  assert.equal(duracion(45), '45 s')
  assert.equal(duracion(529), '8 min 49 s')
  assert.equal(duracion(7140), '1 h 59 min')
  assert.equal(duracion(null), '—')
})

test('marcas de eje redondas', () => {
  assert.deepEqual(marcasEje(87), [0, 25, 50, 75, 100])
  assert.deepEqual(marcasEje(7), [0, 2, 4, 6, 8])
  assert.deepEqual(marcasEje(0), [0, 1])
})

test('hace cuánto y fecha y hora en Argentina', async () => {
  const { haceCuanto, fechaHoraAR } = await import('../src/formatos.js')
  const ahora = new Date('2026-12-01T15:00:00Z')
  assert.equal(haceCuanto('2026-12-01T14:55:00Z', ahora), 'hace 5 min')
  assert.equal(haceCuanto('2026-12-01T12:00:00Z', ahora), 'hace 3 h')
  assert.equal(haceCuanto('2026-11-30T14:00:00Z', ahora), 'hace 1 día')
  assert.equal(fechaHoraAR('2026-12-01T02:30:00Z'), '30/11/2026 23:30')
})
