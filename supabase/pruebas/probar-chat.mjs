// Prueba de la función chat-datos con Node: el modelo y la base se simulan.
// Uso: node supabase/pruebas/probar-chat.mjs
import assert from 'node:assert/strict'
import * as C from '../functions/chat-datos/index.ts'

let fallas = 0
async function prueba(nombre, fn) {
  try { await fn(); console.log(`  ✔ ${nombre}`) } catch (e) { fallas++; console.log(`  ✘ ${nombre}: ${e.message}`) }
}

// ── Base simulada: reportes de ejemplo y catálogos ──────────────────────────
const reporteAlertas = {
  periodo: { desde: '2026-11-01', hasta: '2026-11-30', dias: 30 }, comparacion: { desde: '2026-10-01', hasta: '2026-10-31' },
  total: 1567, total_anterior: 1626, promedio_diario: 52.2,
  por_tipo: [{ tipo: 'Sistema', n: 1567, n_anterior: 1626 }, { tipo: 'WhatsApp', n: 0, n_anterior: 0 }, { tipo: 'Botmarket', n: 0, n_anterior: 0 }],
  por_categoria: [{ categoria: 'Sirena', n: 634, n_anterior: 697 }],
  por_zona: [{ zona: 'Lomas de Zamora', n: 222, n_anterior: 242, por_categoria: { Sirena: 90 } }],
  por_turno: [{ turno: 'Mañana', n: 641 }], habil_finde: [{ grupo: 'Hábiles', dias: 19, n: 921, por_categoria: {} }],
  picos: { hora: 19, dow: 7, turno: 'Mañana' }, cambios: { subas: [], bajas: [] },
  por_dia: Array.from({ length: 30 }, (_, i) => ({ fecha: `2026-11-${String(i + 1).padStart(2, '0')}`, n: 50, finde: false, por_categoria: {} })),
  por_mes: [], por_hora: [], por_dia_semana: [], calor: [], vecinos_por_zona: [],
}
const reporteSirenas = {
  sirenas: [
    { id: 's1', chip: 'AV-1', zona: 'Banfield', direccion: 'Calle Falsa 123', online: true, desde: '2026-11-30T10:00:00Z' },
    { id: 's2', chip: 'AV-2', zona: 'Banfield', direccion: 'Otra 456', online: false, desde: '2026-11-28T10:00:00Z' },
  ],
  inactivas: 0, disponibilidad: { general: 94.3 }, sincronizado: '2026-12-01T12:00:00Z',
}
function baseSimulada(permisos = { rol: 'direccion', alertas: true, tarima: true }) {
  const llamadas = []
  return {
    llamadas,
    rpc: async (nombre, params) => {
      llamadas.push({ nombre, params })
      if (nombre === 'chat_registrar_consulta') return permisos.error ? { data: null, error: { message: permisos.error } } : { data: permisos, error: null }
      if (nombre === 'reporte_alertas') return { data: reporteAlertas, error: null }
      if (nombre === 'reporte_sirenas') return { data: reporteSirenas, error: null }
      return { data: null, error: { message: `rpc ${nombre} no simulada` } }
    },
    from: () => {
      const p = { select: () => p, eq: () => p, order: () => Promise.resolve({ data: [{ nombre: 'Sirena' }, { nombre: 'Banfield' }], error: null }) }
      return p
    },
  }
}

// ── Modelo simulado: responde con lo que diga el guion ──────────────────────
let pedidosAlModelo = []
function modeloSimulado(guion) {
  let paso = 0
  pedidosAlModelo = []
  globalThis.fetch = async (_url, opciones) => {
    const cuerpo = JSON.parse(opciones.body)
    pedidosAlModelo.push(cuerpo)
    const r = guion[paso++] ?? { content: 'fin' }
    if (r.estado) return new Response('error', { status: r.estado })
    return Response.json({ choices: [{ message: r }] })
  }
}
const llamada = (nombre, args) => ({ content: null, tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name: nombre, arguments: JSON.stringify(args) } }] })

const ENV = { CHAT_CLAVE: 'clave', CHAT_MODELO: 'modelo-de-prueba', SUPABASE_URL: 'u', SUPABASE_ANON_KEY: 'k' }
const pedir = (db, mensajes, token = 'jwt-de-prueba') =>
  C.atender(new Request('https://x/functions/v1/chat-datos', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ mensajes }) }), {
    env: (n) => ENV[n],
    crearCliente: async () => db,
    ahora: () => new Date('2026-12-15T15:00:00Z'),
  })
const pregunta = (texto) => [{ role: 'user', content: texto }]

console.log('Fechas:')
await prueba('períodos de referencia en hora Argentina', () => {
  const p = C.periodosDeReferencia('2027-03-31')
  assert.deepEqual(p.mismo_tramo_mes_anterior, { desde: '2027-02-01', hasta: '2027-02-28' })
  assert.deepEqual(p.mes_anterior, { desde: '2027-02-01', hasta: '2027-02-28' })
  assert.equal(C.periodosDeReferencia('2027-01-05').mes_anterior.desde, '2026-12-01')
  assert.equal(C.hoyAR(new Date('2026-12-01T02:00:00Z')), '2026-11-30')
})
await prueba('valida las fechas que pide el modelo', () => {
  assert.equal(C.validarPeriodo({ desde: '2026-12-01', hasta: '2027-05-01' }, '2026-12-15').hasta, '2026-12-15')
  assert.throws(() => C.validarPeriodo({ desde: '2026-12-10', hasta: '2026-12-01' }, '2026-12-15'), /posterior/)
  assert.throws(() => C.validarPeriodo({ desde: 'ayer', hasta: 'hoy' }, '2026-12-15'), /AAAA-MM-DD/)
})

console.log('\nPermisos y seguridad:')
await prueba('sin sesión responde 401', async () => {
  assert.equal((await pedir(baseSimulada(), pregunta('hola'), null)).status, 401)
})
await prueba('un operador (sin reportes) no puede usarlo', async () => {
  const r = await pedir(baseSimulada({ error: 'El chat es para quienes ven reportes.' }), pregunta('hola'))
  assert.equal(r.status, 403)
  assert.match((await r.json()).error, /quienes ven reportes/)
})
await prueba('encargado de alertas: no recibe la herramienta de Tarima y si el modelo la pide, se rechaza', async () => {
  modeloSimulado([llamada('consultar_tarima', { desde: '2026-12-01', hasta: '2026-12-15' }), { content: 'No tenés acceso a Tarima.' }])
  const db = baseSimulada({ rol: 'encargado_alertas', alertas: true, tarima: false })
  const r = await (await pedir(db, pregunta('¿cuántos robos hubo?'))).json()
  const nombres = pedidosAlModelo[0].tools.map((t) => t.function.name)
  assert.ok(!nombres.includes('consultar_tarima'), nombres.join(','))
  assert.ok(nombres.includes('consultar_alertas'))
  assert.equal(r.consultas[0].error, 'Herramienta no disponible para este usuario.')
  assert.ok(!db.llamadas.some((l) => l.nombre === 'reporte_tarima'))
})
await prueba('las sirenas llegan al modelo sin direcciones ni identificadores', async () => {
  modeloSimulado([llamada('consultar_sirenas', {}), { content: 'Hay 1 sirena offline.' }])
  const r = await (await pedir(baseSimulada(), pregunta('¿cuántas sirenas están offline?'))).json()
  const resultado = pedidosAlModelo[1].messages.find((m) => m.role === 'tool').content
  assert.ok(!/Calle Falsa|Otra 456|AV-1|AV-2|direccion|chip/.test(resultado), resultado)
  assert.match(resultado, /"offline":1/)
  assert.equal(r.respuesta, 'Hay 1 sirena offline.')
})

console.log('\nConversación:')
await prueba('el modelo pide alertas, la función consulta la base con esos filtros y devuelve la respuesta', async () => {
  modeloSimulado([
    llamada('consultar_alertas', { desde: '2026-11-01', hasta: '2026-11-30', comparar_desde: '2026-10-01', comparar_hasta: '2026-10-31', zonas: ['Banfield'] }),
    { content: 'En noviembre hubo **1.567** alertas.' },
  ])
  const db = baseSimulada()
  const r = await (await pedir(db, pregunta('¿cuántas alertas hubo el mes pasado en Banfield?'))).json()
  const consulta = db.llamadas.find((l) => l.nombre === 'reporte_alertas')
  assert.deepEqual(consulta.params, { p_desde: '2026-11-01', p_hasta: '2026-11-30', p_comp_desde: '2026-10-01', p_comp_hasta: '2026-10-31', p_tipos: null, p_categorias: null, p_zonas: ['Banfield'] })
  assert.equal(r.respuesta, 'En noviembre hubo **1.567** alertas.')
  assert.deepEqual(r.consultas, [{ herramienta: 'consultar_alertas', desde: '2026-11-01', hasta: '2026-11-30', error: null }])
  const sistema = pedidosAlModelo[0].messages[0].content
  assert.match(sistema, /Hoy es martes 2026-12-15/)
  assert.match(sistema, /alertas, vecinos registrados, sirenas y novedades de Tarima./)
  assert.ok(!pedidosAlModelo[1].messages.find((m) => m.role === 'tool').content.includes('"serie"'), 'sin serie diaria si no se pide')
})
await prueba('sólo se mandan los últimos mensajes y recortados', async () => {
  modeloSimulado([{ content: 'ok' }])
  const largos = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x'.repeat(5000) }))
  await pedir(baseSimulada(), [...largos, { role: 'user', content: 'última' }])
  const enviados = pedidosAlModelo[0].messages.filter((m) => m.role !== 'system')
  assert.ok(enviados.length <= 12 && enviados.every((m) => m.content.length <= 1500))
})

console.log('\nErrores del proveedor:')
await prueba('cupo agotado (429): mensaje claro', async () => {
  modeloSimulado([{ estado: 429 }])
  const r = await pedir(baseSimulada(), pregunta('hola'))
  assert.equal(r.status, 502)
  assert.match((await r.json()).error, /cupo gratuito/)
})
await prueba('modelo inexistente (404): avisa que hay que revisar CHAT_MODELO', async () => {
  modeloSimulado([{ estado: 404 }])
  assert.match((await (await pedir(baseSimulada(), pregunta('hola'))).json()).error, /CHAT_MODELO/)
})
await prueba('sin configurar: responde 500 sin llamar al modelo', async () => {
  const r = await C.atender(new Request('https://x', { method: 'POST', headers: { authorization: 'Bearer t' }, body: '{}' }), { env: () => undefined, crearCliente: async () => baseSimulada() })
  assert.equal(r.status, 500)
})

console.log(fallas ? `\n${fallas} PRUEBA(S) FALLARON` : '\nTodas las pruebas pasaron')
process.exit(fallas ? 1 : 0)
