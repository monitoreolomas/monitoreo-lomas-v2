// Prueba de la función sincronizar-novit con Node, sin Supabase: la base se simula
// en memoria y se registra lo que se escribiría.
//
//   node supabase/pruebas/probar-sincronizacion.mjs           → datos inventados
//   node supabase/pruebas/probar-sincronizacion.mjs --novit   → además lee la API real de Novit
//                                                               (token en scripts/sondeo-novit/.env).
//                                                               No escribe nada en ningún lado.
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as F from '../functions/sincronizar-novit/index.ts'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const fetchOriginal = globalThis.fetch   // las pruebas simuladas lo reemplazan
let fallas = 0
async function prueba(nombre, fn) {
  try {
    await fn()
    console.log(`  ✔ ${nombre}`)
  } catch (e) {
    fallas++
    console.log(`  ✘ ${nombre}: ${e.message}`)
  }
}

// ── Base simulada: imita lo que usa la función del cliente de Supabase ──────
function baseSimulada(tablas = {}) {
  const escrituras = []
  const lecturas = []
  let siguienteId = 1
  const db = {
    escrituras,
    lecturas,
    tablas,
    // Imita public.sincronizar_sirenas (migración 0011): escribe solo las que cambiaron
    // y da de baja las que ya no vienen. La versión real se prueba en probar-migraciones.mjs.
    async rpc(nombre, { p_sirenas }) {
      if (nombre !== 'sincronizar_sirenas') throw new Error(`rpc no simulada: ${nombre}`)
      const filas = tablas.sirenas ?? (tablas.sirenas = [])
      let cambiadas = 0
      for (const s of p_sirenas) {
        const i = filas.findIndex((x) => x.novit_id === s.novit_id)
        if (i < 0) { filas.push({ ...s }); cambiadas++ }
        else if (Object.keys(s).some((k) => filas[i][k] !== s[k])) { filas[i] = { ...filas[i], ...s }; cambiadas++ }
      }
      const ids = new Set(p_sirenas.map((s) => s.novit_id))
      const bajas = filas.filter((f) => f.activa && !ids.has(f.novit_id))
      bajas.forEach((f) => { f.activa = false })
      escrituras.push({ op: 'rpc', tabla: 'sirenas', filas: p_sirenas })
      return { data: { cambiadas, bajas: bajas.length }, error: null }
    },
    from(tabla) {
      const q = { tabla, ops: [] }
      const resolver = () => {
        const [op, ...args] = q.ops[0]
        const filtro = (fila) => q.ops.every(([o, c, v]) =>
          o === 'eq' ? fila[c] === v : o === 'gt' ? fila[c] > v : o === 'lt' ? fila[c] < v : o === 'in' ? v.includes(fila[c]) : true)
        const filas = tablas[tabla] ?? (tablas[tabla] = [])
        if (op === 'select') {
          lecturas.push(tabla)
          const rango = q.ops.find(([o]) => o === 'range')
          const lim = q.ops.find(([o]) => o === 'limit')
          let r = filas.filter(filtro)
          if (rango) r = r.slice(rango[1], rango[2] + 1)
          if (lim) r = r.slice(0, lim[1])
          return { data: r, error: null }
        }
        if (op === 'insert') {
          const fila = { id: siguienteId++, estado: 'en_curso', inicio: new Date().toISOString(), ...args[0] }
          filas.push(fila)
          escrituras.push({ op, tabla, filas: [fila] })
          return { data: fila, error: null }
        }
        if (op === 'upsert') {
          for (const f of args[0]) {
            const i = filas.findIndex((x) => x.novit_id === f.novit_id)
            if (i >= 0) filas[i] = { ...filas[i], ...f }
            else filas.push({ ...f })
          }
          escrituras.push({ op, tabla, filas: args[0] })
          return { error: null }
        }
        if (op === 'update') {
          const afectadas = filas.filter(filtro)
          afectadas.forEach((f) => Object.assign(f, args[0]))
          escrituras.push({ op, tabla, filas: afectadas, cambios: args[0] })
          return { error: null, count: afectadas.length }
        }
        if (op === 'delete') {
          const quedan = filas.filter((f) => !filtro(f))
          const n = filas.length - quedan.length
          tablas[tabla] = quedan
          escrituras.push({ op, tabla, cantidad: n })
          return { error: null, count: n }
        }
        throw new Error(`operación no simulada: ${op}`)
      }
      const p = new Proxy({}, {
        get(_, prop) {
          if (prop === 'then') return (ok, mal) => Promise.resolve().then(resolver).then(ok, mal)
          return (...args) => { q.ops.push([prop, ...args]); return p }
        },
      })
      return p
    },
  }
  return db
}

// Simula la API de Novit (paginación desde 0) con los datos indicados.
function novitSimulado(porRecurso) {
  globalThis.fetch = async (url) => {
    const u = new URL(url)
    const recurso = u.pathname.split('/').pop()
    const todos = porRecurso[recurso]
    if (todos === 401) return new Response('', { status: 401 })
    const limit = Number(u.searchParams.get('limit'))
    const page = Number(u.searchParams.get('page'))
    return Response.json({ totalCount: todos.length, datos: todos.slice(page * limit, (page + 1) * limit) })
  }
}

const vecino = (id, extra = {}) => ({
  _id: id, activo: true, appType: 'android', dniEscaneado: true, fechaCreacion: '2025-03-10T12:00:00.000Z',
  datosPersonales: { sexo: false, fechaNacimiento: '1985-07-01T00:00:00.000Z' },
  direccion: { idLocalidad: 'x', localidad: { _id: 'x', nombre: 'Ingeniero Budge ' } }, ...extra,
})
const sirena = (id, online, extra = {}) => ({
  _id: id, activa: true, online, chipId: `chip-${id}`, modeloSirena: 'Avatis', localidad: { nombre: 'Lomas' },
  direccionManual: 'Calle 1', ubicacionGps: { lat: -34.7, lng: -58.4 }, fechaOnline: '2026-11-30T16:48:51.327Z',
  fechaOffline: '2026-11-29T10:00:00.000Z', ...extra,
})

const pedido = (cuerpo, clave = 'clave-de-prueba') =>
  new Request('https://x/functions/v1/sincronizar-novit', { method: 'POST', headers: { 'x-clave-tareas': clave }, body: JSON.stringify(cuerpo) })
const entorno = (db) => ({
  env: (n) => ({ CLAVE_TAREAS: 'clave-de-prueba', NOVIT_TOKEN: 'token-de-prueba', SUPABASE_URL: 'u', SUPABASE_SERVICE_ROLE_KEY: 'k' })[n],
  crearCliente: async () => db,
})

console.log('Normalización:')
await prueba('vecino: solo los campos permitidos, año y sexo bien interpretados', () => {
  const v = F.normalizarVecino(vecino('a'), '2026-12-01T00:00:00.000Z')
  assert.deepEqual(Object.keys(v).sort(), ['activo', 'anio_nacimiento', 'barrio', 'categoria', 'dni_escaneado', 'fecha_alta', 'localidad_novit', 'novit_id', 'plataforma', 'sexo', 'sincronizado_en'])
  assert.equal(v.anio_nacimiento, 1985)
  assert.equal(v.sexo, 'Femenino')
  assert.equal(v.localidad_novit, 'Ingeniero Budge')
  assert.equal(F.normalizarVecino(vecino('b', { datosPersonales: { sexo: true, fechaNacimiento: '0026-01-01' } }), '').anio_nacimiento, null)
})
await prueba('categoría: VIOLENCIA DE GENERO y VG ALTO RIESGO son violencia de género (sin mirar fechas); el resto, Normal', () => {
  const cat = (nombre, hasta = '2077-12-02') => ({ idCategoria: 'x', desde: '2026-01-01', hasta, categoria: nombre ? { _id: 'c', nombre } : null })
  assert.equal(F.categoriaVecino(cat('VIOLENCIA DE GENERO')), 'Violencia de género')
  assert.equal(F.categoriaVecino(cat('VG ALTO RIESGO')), 'Violencia de género')
  assert.equal(F.categoriaVecino(cat('VG ALTO RIESGO', '2020-01-01')), 'Violencia de género', 'las fechas no cuentan')
  assert.equal(F.categoriaVecino(cat('NORMAL')), 'Normal')
  assert.equal(F.categoriaVecino(cat('Sirena Externos')), 'Normal')
  assert.equal(F.categoriaVecino(cat(null)), 'Normal', 'sin categoría')
  assert.equal(F.categoriaVecino(undefined), 'Normal')
  const v = F.normalizarVecino(vecino('c', { categoria: cat('VG ALTO RIESGO') }), '2026-12-02T12:00:00.000Z')
  assert.equal(v.categoria, 'Violencia de género')
  assert.ok(!JSON.stringify(v).includes('ALTO RIESGO') && !JSON.stringify(v).includes('2077'), 'no se guarda el nombre original ni las fechas')
})
await prueba('detecta datos personales si la API ignora el select', () => {
  assert.equal(F.tieneDatosPersonales(vecino('a')), false)
  assert.equal(F.tieneDatosPersonales(vecino('a', { datosPersonales: { nombre: 'X' } })), true)
  assert.equal(F.tieneDatosPersonales(vecino('a', { direccion: { direccion: 'X' } })), true)
})
await prueba('sirena: solo los campos de la tabla, con fechas ISO', () => {
  const n = F.normalizarSirena(sirena('s1', true))
  assert.deepEqual(Object.keys(n).sort(), ['activa', 'chip_id', 'direccion', 'error_actualizacion', 'error_sd', 'lat', 'lng',
    'localidad_novit', 'modelo', 'novit_id', 'online', 'rssi', 'ultima_vez_offline', 'ultima_vez_online'])
  assert.equal(n.ultima_vez_online, '2026-11-30T16:48:51.327Z')
})

console.log('\nVecinos:')
await prueba('trae todas las páginas desde la 0, guarda y borra los que ya no están', async () => {
  const lista = Array.from({ length: 4500 }, (_, i) => vecino(`v${String(i).padStart(5, '0')}`))
  novitSimulado({ configvecinos: lista })
  const db = baseSimulada({ vecinos: [{ novit_id: 'borrada', sincronizado_en: '2020-01-01T00:00:00.000Z' }] })
  const res = await (await F.atender(pedido({ tarea: 'vecinos' }), entorno(db))).json()
  assert.equal(res.ok, true, res.error)
  assert.equal(res.filas, 4500)
  assert.equal(db.tablas.vecinos.length, 4500)
  assert.ok(!db.tablas.vecinos.some((v) => v.novit_id === 'borrada'))
  assert.equal(db.tablas.sync_ejecuciones[0].estado, 'ok')
  assert.equal(db.tablas.sync_ejecuciones[0].filas, 4500)
})
await prueba('si llegan datos personales no guarda nada y registra el error', async () => {
  novitSimulado({ configvecinos: [vecino('a'), vecino('b', { datosPersonales: { email: 'x' } })] })
  const db = baseSimulada()
  const r = await F.atender(pedido({ tarea: 'vecinos' }), entorno(db))
  const res = await r.json()
  assert.equal(r.status, 500)
  assert.match(res.error, /datos personales/)
  assert.equal(db.escrituras.filter((e) => e.tabla === 'vecinos').length, 0)
  assert.equal(db.tablas.sync_ejecuciones[0].estado, 'error')
})

console.log('\nSirenas:')
await prueba('primera vez: guarda todas; después solo las que cambiaron; baja las desaparecidas', async () => {
  const db = baseSimulada()
  novitSimulado({ sirenas: [sirena('s1', true), sirena('s2', true), sirena('s3', false)] })
  let res = await (await F.atender(pedido({ tarea: 'sirenas' }), entorno(db))).json()
  assert.equal(res.ok, true, res.error)
  assert.equal(res.filas, 3)
  novitSimulado({ sirenas: [sirena('s1', true), sirena('s2', false, { fechaOffline: '2026-12-01T10:00:00.000Z' })] })
  res = await (await F.atender(pedido({ tarea: 'sirenas' }), entorno(db))).json()
  assert.equal(res.ok, true, res.error)
  assert.equal(res.filas, 1, `cambiadas: ${res.filas}`)
  assert.match(res.detalle, /1 dadas de baja/)
  assert.equal(db.tablas.sirenas.find((s) => s.novit_id === 's3').activa, false)
  assert.equal(db.tablas.sirenas.find((s) => s.novit_id === 's2').online, false)
})
await prueba('nunca lee tablas de la base (cuida el tráfico de salida)', async () => {
  const db = baseSimulada()
  novitSimulado({ sirenas: [sirena('s1', true)] })
  await F.atender(pedido({ tarea: 'sirenas' }), entorno(db))
  const lecturas = db.lecturas.filter((t) => t !== 'sync_ejecuciones')
  assert.deepEqual(lecturas, [], `leyó: ${lecturas.join(', ')}`)
})

console.log('\nSeguridad y errores:')
await prueba('sin la clave correcta responde 401 y no toca nada', async () => {
  const db = baseSimulada()
  const r = await F.atender(pedido({ tarea: 'sirenas' }, 'otra'), entorno(db))
  assert.equal(r.status, 401)
  assert.equal(db.escrituras.length, 0)
})
await prueba('tarea desconocida responde 400', async () => {
  assert.equal((await F.atender(pedido({ tarea: 'alertas' }), entorno(baseSimulada()))).status, 400)
})
await prueba('token rechazado por Novit: registra el error sin mostrar el token', async () => {
  novitSimulado({ sirenas: 401 })
  const db = baseSimulada()
  const res = await (await F.atender(pedido({ tarea: 'sirenas' }), entorno(db))).json()
  assert.match(res.error, /rechazó el token/)
  assert.ok(!JSON.stringify(db.tablas).includes('token-de-prueba'))
})
await prueba('no se superpone con una corrida en curso', async () => {
  const db = baseSimulada({ sync_ejecuciones: [{ id: 99, tarea: 'sirenas', estado: 'en_curso', inicio: new Date().toISOString() }] })
  assert.equal((await F.atender(pedido({ tarea: 'sirenas' }), entorno(db))).status, 409)
})

if (process.argv.includes('--novit')) {
  console.log('\nAPI real de Novit (solo lectura, sin escribir en ningún lado):')
  process.loadEnvFile(join(RAIZ, 'scripts', 'sondeo-novit', '.env'))
  const token = process.env.NOVIT_TOKEN.trim()
  globalThis.fetch = fetchOriginal
  for (const tarea of ['vecinos', 'sirenas']) {
    await prueba(`${tarea}: lectura completa`, async () => {
      const db = baseSimulada()
      const t0 = Date.now()
      const r = await F[tarea === 'vecinos' ? 'sincronizarVecinos' : 'sincronizarSirenas'](db, token)
      const escritas = db.escrituras.filter((e) => e.op === 'upsert' || e.op === 'rpc').flatMap((e) => e.filas)
      const campos = new Set(escritas.flatMap(Object.keys))
      console.log(`      ${r.detalle} · ${((Date.now() - t0) / 1000).toFixed(1)} s · campos: ${[...campos].join(', ')}`)
      if (tarea === 'vecinos') {
        const sinLocalidad = escritas.filter((v) => !v.localidad_novit).length
        const localidades = [...new Set(escritas.map((v) => v.localidad_novit))].sort()
        console.log(`      localidades: ${localidades.join(' | ')} · sin localidad: ${sinLocalidad}`)
        const sexos = escritas.reduce((a, v) => ({ ...a, [v.sexo]: (a[v.sexo] ?? 0) + 1 }), {})
        const anios = escritas.map((v) => v.anio_nacimiento).filter(Boolean)
        console.log(`      sexo: ${JSON.stringify(sexos)} · año de nacimiento: ${anios.length} con dato (${Math.min(...anios)}–${Math.max(...anios)})`)
      }
      assert.ok(escritas.length > 0)
    })
  }
}

console.log(fallas ? `\n${fallas} PRUEBA(S) FALLARON` : '\nTodas las pruebas pasaron')
process.exit(fallas ? 1 : 0)
