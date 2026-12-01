/**
 * Sondeo de la API de Novit para diseñar las tareas automáticas de vecinos y sirenas.
 *
 * NO muestra datos de personas: solo totales, tiempos, nombres de campos (con su tipo)
 * y nombres de localidades. Lee el token de `.env` en esta carpeta (NOVIT_TOKEN=...).
 *
 * Uso: node sondear.mjs
 */
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = dirname(fileURLToPath(import.meta.url))
const ENV = join(DIR, '.env')
if (!existsSync(ENV)) {
  console.error('Falta el archivo .env en scripts/sondeo-novit (copiá .env.example y completá NOVIT_TOKEN).')
  process.exit(1)
}
process.loadEnvFile(ENV)
const TOKEN = process.env.NOVIT_TOKEN?.trim()
if (!TOKEN) {
  console.error('El .env no tiene NOVIT_TOKEN.')
  process.exit(1)
}

const BASE = 'https://apis2.novit.gpesistemas.ar/monitoreo/'

async function pedir(recurso, params) {
  const url = new URL(recurso, BASE)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, typeof v === 'string' ? v : JSON.stringify(v))
  const t0 = Date.now()
  const res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}` } })
  const texto = await res.text()
  const ms = Date.now() - t0
  if (!res.ok) return { ok: false, estado: res.status, ms, bytes: texto.length }
  const json = JSON.parse(texto)
  return { ok: true, estado: res.status, ms, bytes: texto.length, datos: json.datos ?? [], total: json.totalCount, claves: Object.keys(json) }
}

// Estructura de un documento: rutas de campos y tipo, sin valores.
function estructura(obj, prefijo = '', salida = new Set()) {
  if (obj === null || obj === undefined) { salida.add(`${prefijo}: null`); return salida }
  if (Array.isArray(obj)) {
    salida.add(`${prefijo}: lista(${obj.length})`)
    if (obj.length && typeof obj[0] === 'object') estructura(obj[0], `${prefijo}[]`, salida)
    return salida
  }
  if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) estructura(v, prefijo ? `${prefijo}.${k}` : k, salida)
    return salida
  }
  salida.add(`${prefijo}: ${typeof obj}`)
  return salida
}

const resumen = (r) => (r.ok ? `HTTP ${r.estado}, ${r.datos.length} filas de ${r.total}, ${r.ms} ms, ${(r.bytes / 1024).toFixed(0)} KB` : `HTTP ${r.estado} (${r.ms} ms)`)
const linea = (t) => console.log(`\n── ${t} ${'─'.repeat(Math.max(0, 60 - t.length))}`)

const POPULATE_VECINOS = [
  { path: 'direccion.localidad', select: 'nombre' },
  { path: 'direccion.barrio', select: 'nombre' },
]
const CAMPOS_VECINOS = '_id datosPersonales.sexo datosPersonales.fechaNacimiento dniEscaneado direccion.localidad direccion.barrio appType activo fechaCreacion'

linea('Vecinos: total por appType')
let totalVecinos = 0
for (const appType of ['android', 'ios', 'web', null]) {
  const r = await pedir('configvecinos', { limit: '1', page: '1', filter: { appType } })
  console.log(`  ${String(appType).padEnd(8)} ${resumen(r)}`)
  if (r.ok) totalVecinos += r.total ?? 0
}
console.log(`  Suma: ${totalVecinos}`)
const sinFiltro = await pedir('configvecinos', { limit: '1', page: '1' })
console.log(`  Sin filtro: ${resumen(sinFiltro)}`)

linea('Vecinos: campos que trae un registro completo (sin valores)')
const completo = await pedir('configvecinos', { limit: '1', page: '1', filter: { appType: 'android' }, populate: POPULATE_VECINOS })
if (completo.ok && completo.datos[0]) for (const c of [...estructura(completo.datos[0])].sort()) console.log(`  ${c}`)
console.log(`  Respuesta: ${completo.ok ? completo.claves.join(', ') : resumen(completo)}`)

linea('Vecinos: ¿acepta pedir solo algunos campos? (parámetro select)')
for (const [nombre, params] of [
  ['select (espacios)', { select: CAMPOS_VECINOS }],
  ['select (lista)', { select: CAMPOS_VECINOS.split(' ') }],
  ['fields', { fields: CAMPOS_VECINOS }],
  ['projection', { projection: Object.fromEntries(CAMPOS_VECINOS.split(' ').map((c) => [c, 1])) }],
]) {
  const r = await pedir('configvecinos', { limit: '1', page: '1', filter: { appType: 'android' }, populate: POPULATE_VECINOS, ...params })
  const campos = r.ok && r.datos[0] ? [...estructura(r.datos[0])] : []
  const traeNombre = campos.some((c) => /datosPersonales\.(nombre|email|dni|telefono)/i.test(c))
  console.log(`  ${nombre.padEnd(18)} ${resumen(r)} → ${campos.length} campos, ${traeNombre ? 'TODAVÍA trae datos personales' : 'sin datos personales'}`)
  if (r.ok && !traeNombre && campos.length) for (const c of campos.sort()) console.log(`      ${c}`)
}

linea('Vecinos: tamaño máximo de página y tiempo')
for (const limit of ['500', '1000', '2000']) {
  const r = await pedir('configvecinos', { limit, page: '1', filter: { appType: 'android' }, populate: POPULATE_VECINOS, select: CAMPOS_VECINOS })
  console.log(`  limit=${limit.padEnd(5)} ${resumen(r)}`)
}

linea('Vecinos: localidades (de una muestra de 1000)')
const muestra = await pedir('configvecinos', { limit: '1000', page: '1', filter: { appType: 'android' }, populate: POPULATE_VECINOS, select: CAMPOS_VECINOS })
if (muestra.ok) {
  const cuenta = {}
  for (const v of muestra.datos) {
    const l = v?.direccion?.localidad?.nombre ?? '(sin localidad)'
    cuenta[l] = (cuenta[l] ?? 0) + 1
  }
  for (const [l, n] of Object.entries(cuenta).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(5)}  ${l}`)
  const sexos = {}
  for (const v of muestra.datos) { const s = JSON.stringify(v?.datosPersonales?.sexo ?? null); sexos[s] = (sexos[s] ?? 0) + 1 }
  console.log(`  Valores de sexo: ${JSON.stringify(sexos)}`)
}

linea('Sirenas')
const populateSirenas = [{ path: 'localidad', select: 'nombre' }]
for (const limit of ['15', '50', '100']) {
  const r = await pedir('sirenas', { limit, page: '1', populate: populateSirenas })
  console.log(`  limit=${limit.padEnd(4)} ${resumen(r)}`)
}
const sirenas = await pedir('sirenas', { limit: '15', page: '1', populate: populateSirenas })
if (sirenas.ok && sirenas.datos[0]) {
  console.log('  Campos de una sirena:')
  for (const c of [...estructura(sirenas.datos[0])].sort()) console.log(`    ${c}`)
}
// Localidades de todas las sirenas (no son datos personales)
if (sirenas.ok) {
  const paginas = Math.ceil((sirenas.total ?? 0) / 15)
  const cuenta = {}
  let traidas = 0
  const t0 = Date.now()
  for (let p = 1; p <= paginas; p += 8) {
    const lote = await Promise.all(
      Array.from({ length: Math.min(8, paginas - p + 1) }, (_, i) => pedir('sirenas', { limit: '15', page: String(p + i), populate: populateSirenas })),
    )
    for (const r of lote) for (const s of r.datos ?? []) {
      traidas++
      const l = s?.localidad?.nombre ?? '(sin localidad)'
      cuenta[l] = (cuenta[l] ?? 0) + 1
    }
  }
  console.log(`  Todas las sirenas: ${traidas} de ${sirenas.total} en ${((Date.now() - t0) / 1000).toFixed(1)} s (${paginas} páginas)`)
  for (const [l, n] of Object.entries(cuenta).sort((a, b) => b[1] - a[1])) console.log(`    ${String(n).padStart(5)}  ${l}`)
}

console.log('\nListo. Podés copiar todo este resultado en el chat: no tiene datos de personas.')
