/**
 * Sondeo: qué categorías de vecino (Normal, Violencia de género...) informa Novit y dónde.
 *
 * NO muestra ni guarda datos de personas: pide a la API solo el id y la categoría, y muestra
 * cuántos vecinos hay en cada categoría y la forma del campo (objeto, lista o "categoriaDefault").
 * Lee el token de `.env` en esta carpeta (NOVIT_TOKEN=...).
 *
 * Uso: node sondear-categorias.mjs
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pedirNovit } from '../../supabase/functions/sincronizar-novit/index.ts'

process.loadEnvFile(join(dirname(fileURLToPath(import.meta.url)), '.env'))
const TOKEN = process.env.NOVIT_TOKEN?.trim()

const params = {
  select: '_id categoria cliente',
  populate: [
    { path: 'categoria.categoria', select: 'nombre' },
    { path: 'cliente', select: 'categoriaDefault', populate: { path: 'categoriaDefault', select: 'nombre' } },
  ],
  sort: '_id',
  limit: '2000',
}

const porCategoria = {}
const formas = {}
let vistos = 0
for (let page = 0; page < 100; page++) {
  const { datos, total } = await pedirNovit('configvecinos', { ...params, page: String(page) }, TOKEN)
  if (page === 0) console.log(`Total informado por Novit: ${total}`)
  for (const v of datos) {
    // Si llegara cualquier dato personal, se corta (no debería: el select lo impide).
    if (v.datosPersonales || v.email || v.dni) throw new Error('Llegaron datos personales: se cancela.')
    const c = v.categoria
    const forma = c == null ? 'sin campo' : Array.isArray(c) ? `lista de ${c.length}` : typeof c === 'object' ? 'objeto' : typeof c
    formas[forma] = (formas[forma] ?? 0) + 1
    const nombre =
      (Array.isArray(c) ? c[0]?.categoria?.nombre : c?.categoria?.nombre) ??
      (v.cliente?.categoriaDefault?.nombre ? `${v.cliente.categoriaDefault.nombre} (por defecto del cliente)` : 'Sin categoría')
    porCategoria[nombre] = (porCategoria[nombre] ?? 0) + 1
    vistos++
  }
  if (datos.length < 2000) break
}
console.log(`Vecinos leídos: ${vistos}`)
console.log('\nForma del campo "categoria":')
for (const [k, n] of Object.entries(formas).sort((a, b) => b[1] - a[1])) console.log(`  ${k}: ${n}`)
console.log('\nCategorías:')
for (const [k, n] of Object.entries(porCategoria).sort((a, b) => b[1] - a[1])) console.log(`  ${k}: ${n}`)
