// Prueba la función chat-datos contra el MODELO REAL (Gemini u otro), con la base simulada.
// Sirve para elegir modelo y ver qué responde el proveedor, sin publicar nada en Supabase.
//
// Necesita en scripts/sondeo-novit/.env (archivo ignorado por git):
//   GEMINI_CLAVE=...            la clave de Google AI Studio
//   CHAT_URL=...                opcional: otro proveedor (por defecto, Gemini)
//
// Uso:
//   node supabase/pruebas/probar-chat-real.mjs --modelos          lista los modelos que da la clave
//   node supabase/pruebas/probar-chat-real.mjs <modelo> [<modelo_analisis>]
// Los datos son de ejemplo (no salen de la base real); al modelo solo le llegan totales.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as C from '../functions/chat-datos/index.ts'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const ENV_LOCAL = Object.fromEntries(
  readFileSync(join(RAIZ, 'scripts', 'sondeo-novit', '.env'), 'utf8')
    .split(/\r?\n/).filter((l) => /^\s*[A-Z_]+\s*=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }),
)
const CLAVE = ENV_LOCAL.GEMINI_CLAVE
if (!CLAVE) { console.log('Falta GEMINI_CLAVE en scripts/sondeo-novit/.env'); process.exit(1) }
const URL_CHAT = ENV_LOCAL.CHAT_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'

// ── Listar modelos ───────────────────────────────────────────────────────────
if (process.argv[2] === '--modelos') {
  const res = await fetch(URL_CHAT.replace(/chat\/completions$/, 'models'), { headers: { Authorization: `Bearer ${CLAVE}` } })
  const texto = await res.text()
  if (!res.ok) { console.log(`HTTP ${res.status}: ${texto.slice(0, 500)}`); process.exit(1) }
  const ids = JSON.parse(texto).data.map((m) => m.id.replace(/^models\//, '')).sort()
  console.log(ids.filter((id) => !/embed|imagen|veo|tts|audio|image|aqa/i.test(id)).join('\n'))
  process.exit(0)
}

const [modelo, modeloAnalisis] = process.argv.slice(2)
if (!modelo) { console.log('Indicá el modelo. Ejemplo: node supabase/pruebas/probar-chat-real.mjs gemini-x-flash'); process.exit(1) }

// ── Base simulada con datos de ejemplo verosímiles ──────────────────────────
const CATS = [['Robo', 3, 410, 380], ['Hurto', 2, 260, 270], ['Accidente de tránsito', 2, 190, 160], ['Conflicto', 2, 150, 152],
  ['Violencia', 4, 95, 70], ['Heridos', 5, 40, 31], ['Persecución', 3, 35, 38], ['Obito', 5, 6, 4], ['Incendios', 3, 22, 25], ['Otros', 1, 120, 118]]
const COMS = [['Comisaría 1ra Lomas', 'Lomas de Zamora', 260, 230], ['Comisaría 2da Banfield', 'Banfield', 210, 215], ['Comisaría 3ra Temperley', 'Temperley', 180, 150],
  ['Comisaría 4ta Llavallol', 'Llavallol', 140, 142], ['Comisaría 5ta Fiorito', 'Villa Fiorito', 190, 150], ['Comisaría 6ta Budge', 'Ingeniero Budge', 170, 160], ['Comisaría 7ma Turdera', 'Turdera', 78, 101]]
const dias = (n) => Array.from({ length: n }, (_, i) => ({ fecha: `2026-11-${String(i + 1).padStart(2, '0')}`, n: 35 + ((i * 7) % 13), finde: [0, 6].includes(new Date(2026, 10, i + 1).getDay()), por_categoria: {} }))
const reporteTarima = {
  periodo: { desde: '2026-11-01', hasta: '2026-11-30', dias: 30 }, comparacion: { desde: '2026-10-01', hasta: '2026-10-31' },
  total: 1328, total_anterior: 1248, promedio_diario: 44.3, riesgo: { actual: 2.71, anterior: 2.62 },
  camara: { con_camara: 402, con_dato: 1210, con_camara_anterior: 410, con_dato_anterior: 1150 },
  por_categoria: CATS.map(([categoria, riesgo, n, n_anterior]) => ({ categoria, riesgo, n, n_anterior, con_camara: Math.round(n * 0.3), con_dato_camara: Math.round(n * 0.9), subcategorias: [{ subcategoria: 'Principal', n: Math.round(n * 0.6) }, { subcategoria: 'Otra', n: Math.round(n * 0.4) }] })),
  por_comisaria: COMS.map(([comisaria, zona, n, n_anterior], i) => ({ comisaria, zona, n, n_anterior, indice_riesgo: 2.4 + i * 0.08, con_camara: Math.round(n * (0.15 + i * 0.05)), con_dato_camara: Math.round(n * 0.9), por_categoria: { Robo: Math.round(n * 0.3), Hurto: Math.round(n * 0.2), Violencia: Math.round(n * 0.07) } })),
  por_zona: COMS.map(([, zona, n, n_anterior], i) => ({ zona, n, n_anterior, indice_riesgo: 2.4 + i * 0.08 })),
  por_turno: [{ turno: 'Mañana', n: 420 }, { turno: 'Tarde', n: 530 }, { turno: 'Noche', n: 378 }],
  habil_finde: [{ grupo: 'Hábiles', dias: 20, n: 940 }, { grupo: 'Fines de semana y feriados', dias: 10, n: 388 }],
  picos: { hora: 18, dow: 5, turno: 'Tarde' },
  cambios: { subas: [{ dimension: 'comisaria', nombre: 'Comisaría 5ta Fiorito', n: 190, n_anterior: 150 }, { dimension: 'categoria', nombre: 'Violencia', n: 95, n_anterior: 70 }], bajas: [{ dimension: 'comisaria', nombre: 'Comisaría 7ma Turdera', n: 78, n_anterior: 101 }] },
  por_dia: dias(30), por_mes: [], por_hora: Array.from({ length: 24 }, (_, h) => ({ hora: h, n: 20 + Math.round(40 * Math.sin((h - 4) / 24 * Math.PI) ** 2) })),
  por_dia_semana: [1, 2, 3, 4, 5, 6, 7].map((dow) => ({ dow, n: 170 + dow * 6 })),
}
const reporteAlertas = {
  periodo: { desde: '2026-11-01', hasta: '2026-11-30', dias: 30 }, comparacion: { desde: '2026-10-01', hasta: '2026-10-31' },
  total: 1567, total_anterior: 1626, promedio_diario: 52.2,
  por_tipo: [{ tipo: 'Sistema', n: 1567, n_anterior: 1626 }, { tipo: 'WhatsApp', n: 0, n_anterior: 0 }, { tipo: 'Botmarket', n: 0, n_anterior: 0 }],
  por_categoria: [{ categoria: 'Sirena', n: 634, n_anterior: 697 }, { categoria: 'Policía', n: 520, n_anterior: 500 }, { categoria: 'Ambulancia', n: 260, n_anterior: 250 }, { categoria: 'Bomberos', n: 60, n_anterior: 70 }, { categoria: 'Violencia de Género', n: 93, n_anterior: 109 }],
  por_zona: COMS.map(([, zona, n, n_anterior]) => ({ zona, n: n + 30, n_anterior: n_anterior + 30, por_categoria: { Sirena: Math.round(n * 0.4) } })),
  por_turno: [{ turno: 'Mañana', n: 480 }, { turno: 'Tarde', n: 641 }, { turno: 'Noche', n: 446 }],
  habil_finde: [{ grupo: 'Hábiles', dias: 20, n: 1100, por_categoria: {} }, { grupo: 'Fines de semana y feriados', dias: 10, n: 467, por_categoria: {} }],
  picos: { hora: 19, dow: 2, turno: 'Tarde' }, cambios: { subas: [], bajas: [] },
  por_dia: dias(30), por_mes: [], por_hora: [], por_dia_semana: [], calor: [], vecinos_por_zona: [],
}
const db = {
  rpc: async (nombre) => {
    if (nombre === 'chat_registrar_consulta') return { data: { rol: 'admin', alertas: true, tarima: true }, error: null }
    if (nombre === 'reporte_alertas') return { data: reporteAlertas, error: null }
    if (nombre === 'reporte_tarima') return { data: reporteTarima, error: null }
    if (nombre === 'reporte_sirenas') return { data: { sirenas: [{ zona: 'Banfield', online: true }, { zona: 'Banfield', online: false, desde: '2026-11-29T10:00:00Z' }], inactivas: 3, disponibilidad: { general: 94.3 }, sincronizado: new Date().toISOString() }, error: null }
    return { data: null, error: { message: `${nombre} no está simulada en esta prueba` } }
  },
  from: (tabla) => {
    const filas = { categorias_alerta: reporteAlertas.por_categoria.map((c) => ({ nombre: c.categoria })), categorias_tarima: CATS.map(([nombre]) => ({ nombre })), comisarias: COMS.map(([nombre]) => ({ nombre })), cgm: COMS.map(([, nombre]) => ({ nombre })) }[tabla] ?? []
    const p = { select: () => p, eq: () => p, order: () => Promise.resolve({ data: filas, error: null }) }
    return p
  },
}

const ENV = { CHAT_CLAVE: CLAVE, CHAT_MODELO: modelo, CHAT_MODELO_ANALISIS: modeloAnalisis || modelo, CHAT_URL: ENV_LOCAL.CHAT_URL, SUPABASE_URL: 'u', SUPABASE_ANON_KEY: 'k' }
async function preguntar(titulo, modulo, analisis, texto) {
  console.log(`\n━━ ${titulo} (${analisis ? ENV.CHAT_MODELO_ANALISIS : modelo}) ━━\n> ${texto}`)
  const inicio = Date.now()
  const res = await C.atender(
    new Request('https://x/functions/v1/chat-datos', { method: 'POST', headers: { authorization: 'Bearer prueba' }, body: JSON.stringify({ modulo, analisis, mensajes: [{ role: 'user', content: texto }] }) }),
    { env: (n) => ENV[n], crearCliente: async () => db },
  )
  const r = await res.json()
  console.log(`HTTP ${res.status} · ${((Date.now() - inicio) / 1000).toFixed(1)} s`)
  if (r.error) console.log(`ERROR: ${r.error}${r.detalle ? `\nDetalle: ${r.detalle}` : ''}`)
  if (r.consultas) console.log(`Consultas: ${r.consultas.map((c) => `${c.herramienta} ${c.desde ?? ''}–${c.hasta ?? ''}${c.error ? ` (error: ${c.error})` : ''}`).join(' | ') || 'ninguna'}`)
  if (r.respuesta) console.log(`\n${r.respuesta}`)
}

// El detalle técnico del proveedor se muestra acá (en la app se ve solo el mensaje amable).
const fetchOriginal = globalThis.fetch
globalThis.fetch = async (url, op) => {
  const res = await fetchOriginal(url, op)
  if (!res.ok) console.log(`[proveedor] HTTP ${res.status}: ${(await res.clone().text()).slice(0, 600)}`)
  return res
}

await preguntar('Pregunta simple', 'alertas', false, '¿Cuántas alertas hubo el mes pasado y cuál fue la zona con más?')
await preguntar('Análisis complejo', 'tarima', true, 'Analizá Tarima del mes pasado: puntos críticos y un plan de acción.')
