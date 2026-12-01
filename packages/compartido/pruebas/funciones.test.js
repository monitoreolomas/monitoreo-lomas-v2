// Pruebas de las funciones comunes (sin navegador). Correr con `npm run probar` desde la raíz.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ahoraAR, inicioMesAR, esFutura, formatearFecha, diaDeLaSemana, nombreDelMes, minutosEntre } from '../src/fechas.js'
import { armarCSV } from '../src/csv.js'
import { usuarioACorreo, correoAUsuario, puede } from '../src/roles.js'
import { problemaDeClave } from '../src/claves.js'
import { mensajeDeError } from '../src/errores.js'

test('la fecha y hora salen en hora Argentina, sin importar la zona de la PC', () => {
  // 01/12/2026 02:30 UTC = 30/11/2026 23:30 en Argentina (UTC-3).
  const momento = new Date('2026-12-01T02:30:00Z')
  assert.deepEqual(ahoraAR(momento), { fecha: '2026-11-30', hora: '23:30' })
  assert.equal(inicioMesAR(momento), '2026-11-01')
  // Medianoche: tiene que dar 00, no 24.
  assert.deepEqual(ahoraAR(new Date('2026-12-01T03:00:00Z')), { fecha: '2026-12-01', hora: '00:00' })
})

test('detecta fechas futuras al minuto', () => {
  const momento = new Date('2026-12-01T15:00:00Z') // 12:00 en Argentina
  assert.equal(esFutura('2026-12-01', '12:00', momento), false)
  assert.equal(esFutura('2026-12-01', '12:01', momento), true)
  assert.equal(esFutura('2026-11-30', '23:59', momento), false)
  assert.equal(esFutura('2026-12-02', '00:00', momento), true)
})

test('formatos de fecha', () => {
  assert.equal(formatearFecha('2026-12-01'), '01/12/2026')
  assert.equal(diaDeLaSemana('2026-12-01'), 'martes')
  assert.equal(nombreDelMes('2026-12-01'), 'diciembre de 2026')
  assert.equal(minutosEntre('2026-11-30', '23:55', '2026-12-01', '00:05'), 10)
})

test('CSV para Excel en español', () => {
  const csv = armarCSV(['Zona', 'Detalle'], [['Banfield', 'dijo "hola"; se fue']])
  assert.equal(csv, '﻿Zona;Detalle\r\nBanfield;"dijo ""hola""; se fue"')
})

test('usuario a correo ficticio', () => {
  assert.equal(usuarioACorreo('  Director_Operaciones '), 'director_operaciones@monitoreo-lomas.local')
  assert.equal(correoAUsuario('admin@monitoreo-lomas.local'), 'admin')
})

test('permisos por rol (iguales a privado.* de la migración 0001)', () => {
  assert.equal(puede('operador_alertas', 'cargarAlertas'), true)
  assert.equal(puede('operador_alertas', 'cargarTarima'), false)
  assert.equal(puede('encargado_tarima', 'cargarTarima'), true)
  assert.equal(puede('direccion', 'cargarAlertas'), false)
  assert.equal(puede('direccion', 'cargarTarima'), false)
  assert.equal(puede('admin', 'cargarAlertas'), true)
  assert.equal(puede('admin', 'cargarTarima'), true)
  assert.equal(puede(undefined, 'cargarAlertas'), false)
})

test('reglas de la contraseña', () => {
  assert.match(problemaDeClave('corta', 'corta', 'ana'), /12 caracteres/)
  assert.match(problemaDeClave('ana_es_la_mejor', 'ana_es_la_mejor', 'ana'), /usuario/)
  assert.match(problemaDeClave('aaaaaaaaaaaa', 'aaaaaaaaaaaa', 'pepe'), /repetido/)
  assert.match(problemaDeClave('tres perros azules 7', 'tres perros azules 8', 'pepe'), /no coinciden/)
  assert.equal(problemaDeClave('tres perros azules 7', 'tres perros azules 7', 'pepe'), '')
})

test('mensajes de error', () => {
  assert.equal(mensajeDeError({ message: 'Invalid login credentials' }), 'Usuario o contraseña incorrectos.')
  assert.match(mensajeDeError({ message: 'TypeError: Failed to fetch' }), /conexión/)
  assert.match(mensajeDeError({ code: '42501', message: 'new row violates row-level security policy' }), /permiso/)
  // Los mensajes de los triggers de la base ya vienen en español.
  assert.equal(
    mensajeDeError({ code: '23514', message: 'Para la categoría Otros hay que escribir un detalle.' }),
    'Para la categoría Otros hay que escribir un detalle.',
  )
  assert.match(mensajeDeError({ code: '23514', message: 'new row for relation "alertas" violates check constraint "x"' }), /inesperado/)
})
