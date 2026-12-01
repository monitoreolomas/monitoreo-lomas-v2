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

C.ESPERA_REINTENTO.ms = 0
const ENV = { CHAT_CLAVE: 'clave', CHAT_MODELO: 'modelo-rapido', CHAT_MODELO_ANALISIS: 'modelo-potente', SUPABASE_URL: 'u', SUPABASE_ANON_KEY: 'k' }
const pedir = (db, mensajes, token = 'jwt-de-prueba', extra = { modulo: 'alertas' }) =>
  C.atender(new Request('https://x/functions/v1/chat-datos', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ mensajes, ...extra }) }), {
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
  assert.equal(r.consultas[0].error, 'Esa consulta no está disponible en este módulo.')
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
  assert.ok(!pedidosAlModelo[1].messages.find((m) => m.role === 'tool').content.includes('"serie"'), 'sin serie diaria si no se pide')
})
await prueba('sólo se mandan los últimos mensajes y recortados', async () => {
  modeloSimulado([{ content: 'ok' }])
  const largos = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x'.repeat(5000) }))
  await pedir(baseSimulada(), [...largos, { role: 'user', content: 'última' }])
  const enviados = pedidosAlModelo[0].messages.filter((m) => m.role !== 'system')
  assert.ok(enviados.length <= 12 && enviados.every((m) => m.content.length <= 1500))
})

console.log('\nMódulos:')
await prueba('en Alertas, la dirección solo recibe herramientas de alertas, vecinos y sirenas', async () => {
  modeloSimulado([{ content: 'ok' }])
  await pedir(baseSimulada(), pregunta('hola'), 'jwt', { modulo: 'alertas' })
  const nombres = pedidosAlModelo[0].tools.map((t) => t.function.name).sort()
  assert.deepEqual(nombres, ['consultar_alertas', 'consultar_sirenas', 'consultar_vecinos'])
  assert.match(pedidosAlModelo[0].messages[0].content, /módulo Alertas/)
})
await prueba('en Tarima, solo la herramienta de Tarima, y si piden alertas se rechaza', async () => {
  modeloSimulado([llamada('consultar_alertas', { desde: '2026-12-01', hasta: '2026-12-15' }), { content: 'Eso se consulta desde Alertas.' }])
  const db = baseSimulada()
  const r = await (await pedir(db, pregunta('¿cuántas alertas hubo?'), 'jwt', { modulo: 'tarima' })).json()
  assert.deepEqual(pedidosAlModelo[0].tools.map((t) => t.function.name), ['consultar_tarima'])
  assert.match(pedidosAlModelo[0].messages[0].content, /desde el módulo Alertas/)
  assert.ok(!db.llamadas.some((l) => l.nombre === 'reporte_alertas'))
  assert.equal(r.consultas[0].error, 'Esa consulta no está disponible en este módulo.')
})
await prueba('un encargado de alertas no puede usar el chat de Tarima', async () => {
  const r = await pedir(baseSimulada({ rol: 'encargado_alertas', alertas: true, tarima: false }), pregunta('hola'), 'jwt', { modulo: 'tarima' })
  assert.equal(r.status, 403)
})
await prueba('sin módulo responde 400', async () => {
  assert.equal((await pedir(baseSimulada(), pregunta('hola'), 'jwt', {})).status, 400)
})

console.log('\nModo análisis:')
await prueba('usa el modelo de análisis, su límite y las instrucciones de diagnóstico', async () => {
  modeloSimulado([{ content: '## Resumen\nok' }])
  const db = baseSimulada()
  const r = await (await pedir(db, pregunta('analizá Tarima'), 'jwt', { modulo: 'tarima', analisis: true })).json()
  assert.equal(pedidosAlModelo[0].model, 'modelo-potente')
  assert.deepEqual(db.llamadas.find((l) => l.nombre === 'chat_registrar_consulta').params, { p_analisis: true })
  assert.match(pedidosAlModelo[0].messages[0].content, /Modo ANÁLISIS/)
  assert.match(pedidosAlModelo[0].messages[0].content, /## Plan de acción/)
  assert.equal(r.modo, 'analisis')
})
await prueba('las preguntas comunes usan el modelo rápido y no traen las instrucciones de análisis', async () => {
  modeloSimulado([{ content: 'ok' }])
  const db = baseSimulada()
  await pedir(db, pregunta('hola'))
  assert.equal(pedidosAlModelo[0].model, 'modelo-rapido')
  assert.deepEqual(db.llamadas.find((l) => l.nombre === 'chat_registrar_consulta').params, { p_analisis: false })
  assert.ok(!/Modo ANÁLISIS/.test(pedidosAlModelo[0].messages[0].content))
})
await prueba('si el modelo no deja de consultar, en la última ronda se le pide responder sin herramientas', async () => {
  const consultar = () => llamada('consultar_sirenas', {})
  modeloSimulado([consultar(), consultar(), consultar(), consultar(), { content: 'Respuesta con lo que hay.' }])
  const r = await (await pedir(baseSimulada(), pregunta('sirenas'))).json()
  const ultimo = pedidosAlModelo[pedidosAlModelo.length - 1]
  assert.equal(ultimo.tools, undefined)
  assert.match(ultimo.messages[ultimo.messages.length - 1].content, /respondé ahora/)
  assert.equal(r.respuesta, 'Respuesta con lo que hay.')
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
await prueba('si el modelo está saturado una vez, reintenta y responde', async () => {
  modeloSimulado([{ estado: 503 }, { content: 'respuesta tras reintentar' }])
  const r = await (await pedir(baseSimulada(), pregunta('hola'))).json()
  assert.equal(r.respuesta, 'respuesta tras reintentar')
  assert.equal(pedidosAlModelo.length, 2)
})
await prueba('modelo saturado (503) y errores raros: el mensaje dice el código', async () => {
  modeloSimulado([{ estado: 503 }, { estado: 503 }])
  assert.match((await (await pedir(baseSimulada(), pregunta('hola'))).json()).error, /saturado.*HTTP 503/)
  globalThis.fetch = async () => { throw new TypeError('fallo de red') }
  assert.match((await (await pedir(baseSimulada(), pregunta('hola'))).json()).error, /TypeError: fallo de red/)
})
await prueba('sin configurar: responde 500 sin llamar al modelo', async () => {
  const r = await C.atender(new Request('https://x', { method: 'POST', headers: { authorization: 'Bearer t' }, body: '{}' }), { env: () => undefined, crearCliente: async () => baseSimulada() })
  assert.equal(r.status, 500)
})

console.log('\nDiagnóstico (admin):')
const ADMIN = { rol: 'admin', alertas: true, tarima: true }
await prueba('/diagnostico lista modelos y prueba si cada modelo usa herramientas', async () => {
  globalThis.fetch = async (url, op) => {
    if (String(url).endsWith('/models')) return Response.json({ data: [{ id: 'models/modelo-rapido' }, { id: 'models/gemini-x-pro' }, { id: 'models/text-embedding-4' }] })
    const cuerpo = JSON.parse(op.body)
    if (cuerpo.model === 'modelo-potente') return new Response(JSON.stringify({ error: { message: 'models/modelo-potente is not found' } }), { status: 404 })
    return Response.json({ choices: [{ message: llamada('contar_alertas', { fecha: '2026-11-30' }) }] })
  }
  const r = await (await pedir(baseSimulada(ADMIN), pregunta('/diagnostico'))).json()
  assert.match(r.respuesta, /modelo-rapido \(preguntas\): OK, usa herramientas/)
  assert.match(r.respuesta, /modelo-potente \(análisis\): FALLA HTTP 404: models\/modelo-potente is not found/)
  assert.match(r.respuesta, /gemini-x-pro/)
  assert.ok(!/embedding/.test(r.respuesta))
})
await prueba('/diagnostico con modelos: prueba cada uno normal y con razonamiento bajo, en paralelo', async () => {
  const pedidos = []
  globalThis.fetch = async (url, op) => {
    if (String(url).endsWith('/models')) return Response.json({ data: [] })
    const c = JSON.parse(op.body)
    pedidos.push(`${c.model}/${c.reasoning_effort ?? '-'}`)
    return Response.json({ choices: [{ message: llamada('contar_alertas', {}) }] })
  }
  const r = await (await pedir(baseSimulada(ADMIN), pregunta('/diagnostico gemini-a gemini-b'))).json()
  assert.deepEqual(pedidos.sort(), ['gemini-a/-', 'gemini-a/low', 'gemini-b/-', 'gemini-b/low'])
  assert.match(r.respuesta, /gemini-b \(razonamiento low\): OK/)
})
await prueba('el razonamiento configurado se manda al modelo', async () => {
  modeloSimulado([{ content: 'ok' }])
  ENV.CHAT_RAZONAMIENTO = 'low'
  await pedir(baseSimulada(), pregunta('hola'))
  delete ENV.CHAT_RAZONAMIENTO
  assert.equal(pedidosAlModelo[0].reasoning_effort, 'low')
  modeloSimulado([{ content: 'ok' }])
  await pedir(baseSimulada(), pregunta('hola'))
  assert.equal(pedidosAlModelo[0].reasoning_effort, undefined)
})
await prueba('/diagnostico no hace nada especial para quien no es admin', async () => {
  modeloSimulado([{ content: 'respuesta normal' }])
  const r = await (await pedir(baseSimulada(), pregunta('/diagnostico'))).json()
  assert.equal(r.respuesta, 'respuesta normal')
})
await prueba('al admin el error le muestra lo que dijo el proveedor; a los demás, no', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify([{ error: { message: 'API key expired' } }]), { status: 400 })
  const admin = (await (await pedir(baseSimulada(ADMIN), pregunta('hola'))).json()).error
  assert.match(admin, /Detalle para el administrador: HTTP 400: API key expired/)
  const otro = (await (await pedir(baseSimulada(), pregunta('hola'))).json()).error
  assert.ok(!/Detalle/.test(otro), otro)
})

console.log(fallas ? `\n${fallas} PRUEBA(S) FALLARON` : '\nTodas las pruebas pasaron')
process.exit(fallas ? 1 : 0)
