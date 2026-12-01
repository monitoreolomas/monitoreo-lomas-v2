/**
 * Segundo sondeo: paginación completa de sirenas y vecinos (solo cuenta registros e IDs
 * únicos; no muestra datos de personas). Uso: node sondear-paginas.mjs
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

process.loadEnvFile(join(dirname(fileURLToPath(import.meta.url)), '.env'))
const TOKEN = process.env.NOVIT_TOKEN.trim()
const BASE = 'https://apis2.novit.gpesistemas.ar/monitoreo/'

async function pedir(recurso, params) {
  const url = new URL(recurso, BASE)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, typeof v === 'string' ? v : JSON.stringify(v))
  const res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}` } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

async function recorrer(recurso, params, limit) {
  const t0 = Date.now()
  const ids = new Set()
  let filas = 0, paginas = 0, vacias = 0, total = 0
  for (let page = 1; ; page++) {
    const r = await pedir(recurso, { ...params, limit: String(limit), page: String(page) })
    total = r.totalCount
    paginas++
    const datos = r.datos ?? []
    if (!datos.length) vacias++
    filas += datos.length
    for (const d of datos) ids.add(d._id)
    if (!datos.length || page * limit >= total) break
  }
  return { total, filas, unicos: ids.size, paginas, vacias, seg: ((Date.now() - t0) / 1000).toFixed(1), ids }
}

const mostrar = (t, r) => console.log(`  ${t.padEnd(34)} total=${r.total} filas=${r.filas} únicos=${r.unicos} páginas=${r.paginas} vacías=${r.vacias} ${r.seg}s`)

console.log('── Sirenas')
const popS = [{ path: 'localidad', select: 'nombre' }]
const s15 = await recorrer('sirenas', { populate: popS }, 15)
mostrar('limit=15', s15)
const s100 = await recorrer('sirenas', { populate: popS }, 100)
mostrar('limit=100', s100)
const s100o = await recorrer('sirenas', { populate: popS, sort: '_id' }, 100)
mostrar('limit=100 sort=_id', s100o)
const s2000 = await recorrer('sirenas', { populate: popS, sort: '_id' }, 2000)
mostrar('limit=2000 sort=_id', s2000)
const r1 = await pedir('sirenas', { limit: '2000', page: '1', sort: '_id', populate: popS })
const conteo = (f) => { const c = {}; for (const s of r1.datos) { const k = String(f(s)); c[k] = (c[k] ?? 0) + 1 } return JSON.stringify(c) }
console.log(`  activa: ${conteo((s) => s.activa)}  online: ${conteo((s) => s.online)}`)
console.log(`  idCliente distintos: ${new Set(r1.datos.map((s) => s.idCliente)).size}  tipo: ${conteo((s) => s.tipo)}  modelo: ${conteo((s) => s.modeloSirena)}`)
console.log(`  con rssi: ${r1.datos.filter((s) => 'rssi' in s).length}  con errorSd: ${r1.datos.filter((s) => 'errorSd' in s).length}`)

console.log('── Vecinos (select sin datos personales)')
const SEL = '_id datosPersonales.sexo datosPersonales.fechaNacimiento dniEscaneado direccion.idLocalidad direccion.idBarrio direccion.localidad direccion.barrio appType activo fechaCreacion'
const popV = [{ path: 'direccion.localidad', select: 'nombre' }, { path: 'direccion.barrio', select: 'nombre' }]
const muestra = await pedir('configvecinos', { limit: '2000', page: '1', select: SEL, populate: popV, filter: { appType: 'android' } })
const claves = new Set()
const recorrerClaves = (o, p = '') => { for (const [k, v] of Object.entries(o ?? {})) { const r = p ? `${p}.${k}` : k; if (v && typeof v === 'object' && !Array.isArray(v)) recorrerClaves(v, r); else claves.add(r) } }
muestra.datos.forEach((d) => recorrerClaves(d))
console.log(`  campos recibidos: ${[...claves].sort().join(', ')}`)
const loc = {}
for (const v of muestra.datos) { const l = v?.direccion?.localidad?.nombre ?? '(sin)'; loc[l] = (loc[l] ?? 0) + 1 }
console.log(`  localidades (muestra 2000): ${JSON.stringify(loc)}`)
console.log(`  con barrio: ${muestra.datos.filter((v) => v?.direccion?.barrio?.nombre).length}`)

const vSin = await recorrer('configvecinos', { select: '_id', sort: '_id' }, 2000)
mostrar('sin filtro, sort=_id, limit=2000', vSin)
let suma = new Set()
for (const appType of ['android', 'ios', 'web', null]) {
  const r = await recorrer('configvecinos', { select: '_id', sort: '_id', filter: { appType } }, 2000)
  mostrar(`appType=${appType}`, r)
  r.ids.forEach((i) => suma.add(i))
}
console.log(`  únicos sumando appTypes: ${suma.size}; en ambos: ${[...vSin.ids].filter((i) => suma.has(i)).length}`)
const t0 = Date.now()
const pesado = await recorrer('configvecinos', { select: SEL, populate: popV, sort: '_id', filter: { appType: 'android' } }, 2000)
mostrar('android completo con campos', pesado)
console.log(`  (tiempo con campos y populate: ${((Date.now() - t0) / 1000).toFixed(1)}s)`)
