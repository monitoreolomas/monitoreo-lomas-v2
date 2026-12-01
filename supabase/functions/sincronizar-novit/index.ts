// @ts-nocheck  (código JavaScript sin tipos, para poder probarlo también con Node)
// ════════════════════════════════════════════════════════════════════════════
// Función de Supabase: sincronizar-novit
// ════════════════════════════════════════════════════════════════════════════
// Copia vecinos y sirenas desde la API de Novit a la base. La llama pg_cron
// (ver supabase/tareas/programar-tareas.sql) con el cuerpo {"tarea": "vecinos"}
// o {"tarea": "sirenas"} y el encabezado x-clave-tareas.
//
// Secretos (Supabase → Edge Functions → Secrets):
//   NOVIT_TOKEN    token de la API de Novit
//   CLAVE_TAREAS   la misma clave guardada en Vault como 'clave_tareas'
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.
//
// Hallazgos de la API (sondeo del 01/12/2026, ver docs/historial.md):
//   · La paginación empieza en page=0 (el sistema viejo arrancaba en 1 y perdía la primera página).
//   · Acepta limit=2000 y el parámetro select: de los vecinos se piden SOLO los campos
//     que se guardan; nombre, DNI, email, teléfono y dirección no viajan.
//   · Entre dos lecturas de sirenas solo cambian las que pasan de online a offline o al
//     revés: se escriben solo las que cambiaron (Realtime avisa al reporte de cada cambio).
//
// Está escrito en JavaScript simple (sin tipos) para poder probarlo también con Node.

const NOVIT = 'https://apis2.novit.gpesistemas.ar/monitoreo/'
const POR_PAGINA = 2000
const MAXIMO_PAGINAS = 100
const LOTE_ESCRITURA = 1000

const CAMPOS_VECINOS = [
  '_id', 'datosPersonales.sexo', 'datosPersonales.fechaNacimiento', 'dniEscaneado',
  'direccion.idLocalidad', 'direccion.localidad', 'appType', 'activo', 'fechaCreacion',
].join(' ')
const POPULATE_VECINOS = [{ path: 'direccion.localidad', select: 'nombre' }]
const POPULATE_SIRENAS = [{ path: 'localidad', select: 'nombre' }]

// Si la API llegara a ignorar el select y mandar datos personales, se cancela todo.
const DATOS_PERSONALES = ['nombre', 'apellido', 'dni', 'email', 'telefono']

// ── API de Novit ────────────────────────────────────────────────────────────
export async function pedirNovit(recurso, params, token, intentos = 3) {
  const url = new URL(recurso, NOVIT)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, typeof v === 'string' ? v : JSON.stringify(v))
  let ultimoError
  for (let i = 0; i < intentos; i++) {
    try {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30000) })
      if (res.status === 401 || res.status === 403) {
        throw Object.assign(new Error(`Novit rechazó el token (HTTP ${res.status}).`), { definitivo: true })
      }
      if (!res.ok) throw new Error(`Novit respondió HTTP ${res.status} en ${recurso}.`)
      const json = await res.json()
      return { datos: Array.isArray(json.datos) ? json.datos : [], total: Number(json.totalCount) || 0 }
    } catch (e) {
      ultimoError = e
      if (e.definitivo) break
      if (i < intentos - 1) await new Promise((r) => setTimeout(r, 2000 * (i + 1)))
    }
  }
  throw ultimoError
}

/** Trae todas las páginas (empiezan en 0) y descarta repetidos. */
export async function traerTodo(recurso, params, token) {
  const porId = new Map()
  let total = 0
  for (let page = 0; page < MAXIMO_PAGINAS; page++) {
    const r = await pedirNovit(recurso, { ...params, sort: '_id', limit: String(POR_PAGINA), page: String(page) }, token)
    total = r.total
    for (const d of r.datos) if (d?._id) porId.set(String(d._id), d)
    if (r.datos.length < POR_PAGINA) break
  }
  const datos = [...porId.values()]
  return { datos, total, completo: total > 0 && datos.length >= total }
}

// ── Normalización ───────────────────────────────────────────────────────────
const texto = (v) => {
  if (v === null || v === undefined) return null
  const s = String(v).replace(/[\u0000-\u001F\u007F]/g, '').trim()
  return s || null
}
const booleano = (v) => v === true || v === 'true'
const numero = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const fecha = (v) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null)

export function tieneDatosPersonales(vecino) {
  const dp = vecino?.datosPersonales ?? {}
  return DATOS_PERSONALES.some((c) => dp[c] !== undefined) || vecino?.direccion?.direccion !== undefined
}

export function normalizarVecino(v, sincronizadoEn) {
  const anio = Number(String(v?.datosPersonales?.fechaNacimiento ?? '').slice(0, 4))
  const anioActual = new Date().getUTCFullYear()
  const sexo = v?.datosPersonales?.sexo
  return {
    novit_id: String(v._id),
    anio_nacimiento: anio >= 1900 && anio <= anioActual ? anio : null,
    // Igual que el sistema anterior: true = Masculino, false = Femenino.
    sexo: sexo === true || sexo === 'true' ? 'Masculino' : sexo === false || sexo === 'false' ? 'Femenino' : null,
    localidad_novit: texto(v?.direccion?.localidad?.nombre),   // la zona la asigna la base
    barrio: null,                                               // Novit no lo completa
    dni_escaneado: booleano(v?.dniEscaneado),
    plataforma: texto(v?.appType),
    activo: booleano(v?.activo),
    fecha_alta: fecha(v?.fechaCreacion),
    sincronizado_en: sincronizadoEn,
  }
}

export function normalizarSirena(s) {
  const lat = numero(s?.ubicacionGps?.lat) ?? numero(s?.ubicacionManual?.lat) ?? numero(s?.geojson?.coordinates?.[1])
  const lng = numero(s?.ubicacionGps?.lng) ?? numero(s?.ubicacionManual?.lng) ?? numero(s?.geojson?.coordinates?.[0])
  return {
    novit_id: String(s._id),
    chip_id: texto(s?.chipId),
    modelo: texto(s?.modeloSirena),
    localidad_novit: texto(s?.localidad?.nombre),
    direccion: texto(s?.direccionManual) ?? texto(s?.direccionGps),
    lat,
    lng,
    online: booleano(s?.online),
    activa: booleano(s?.activa),
    rssi: numero(s?.rssi) === null ? null : Math.round(s.rssi),
    error_sd: booleano(s?.errorSd),
    error_actualizacion: booleano(s?.errorActualizacion),
    ultima_vez_online: fecha(s?.fechaOnline),
    ultima_vez_offline: fecha(s?.fechaOffline),
  }
}

const CAMPOS_SIRENA = [
  'chip_id', 'modelo', 'localidad_novit', 'direccion', 'lat', 'lng', 'online', 'activa',
  'rssi', 'error_sd', 'error_actualizacion', 'ultima_vez_online', 'ultima_vez_offline',
]

/** true si la sirena de Novit tiene algún dato distinto del guardado. */
export function sirenaCambio(guardada, nueva) {
  if (!guardada) return true
  return CAMPOS_SIRENA.some((c) => {
    const a = guardada[c]
    const b = nueva[c]
    if (a === null || a === undefined || b === null || b === undefined) return (a ?? null) !== (b ?? null)
    if (c.startsWith('ultima_vez')) return Date.parse(a) !== Date.parse(b)
    if (c === 'lat' || c === 'lng') return Math.abs(Number(a) - Number(b)) > 1e-9
    return a !== b
  })
}

// ── Escritura en la base ────────────────────────────────────────────────────
async function verificar(promesa, accion) {
  const { error, count } = await promesa
  if (error) throw new Error(`${accion}: ${error.message}`)
  return count ?? 0
}

async function leerTodo(db, tabla, columnas) {
  const filas = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await db.from(tabla).select(columnas).order('novit_id').range(desde, desde + 999)
    if (error) throw new Error(`Lectura de ${tabla}: ${error.message}`)
    filas.push(...data)
    if (data.length < 1000) return filas
  }
}

async function escribirEnLotes(db, tabla, filas) {
  for (let i = 0; i < filas.length; i += LOTE_ESCRITURA) {
    await verificar(db.from(tabla).upsert(filas.slice(i, i + LOTE_ESCRITURA), { onConflict: 'novit_id' }), `Escritura de ${tabla}`)
  }
}

export async function sincronizarVecinos(db, token) {
  const inicio = new Date().toISOString()
  const { datos, total, completo } = await traerTodo('configvecinos', { select: CAMPOS_VECINOS, populate: POPULATE_VECINOS }, token)
  if (datos.some(tieneDatosPersonales)) {
    throw new Error('La API de Novit mandó datos personales a pesar del select. Se canceló sin guardar nada.')
  }
  if (!completo) throw new Error(`Novit informó ${total} vecinos pero llegaron ${datos.length}. No se guardó nada.`)

  await escribirEnLotes(db, 'vecinos', datos.map((v) => normalizarVecino(v, inicio)))
  // Los que ya no están en Novit (cuentas borradas) se quitan. Solo con una lectura completa.
  const borrados = await verificar(
    db.from('vecinos').delete({ count: 'exact' }).lt('sincronizado_en', inicio),
    'Borrado de vecinos que ya no están en Novit',
  )
  return { filas: datos.length, detalle: `${datos.length} vecinos; ${borrados} ya no están en Novit` }
}

export async function sincronizarSirenas(db, token) {
  const { datos, total, completo } = await traerTodo('sirenas', { populate: POPULATE_SIRENAS }, token)
  if (!completo) throw new Error(`Novit informó ${total} sirenas pero llegaron ${datos.length}. No se guardó nada.`)

  const guardadas = new Map(
    (await leerTodo(db, 'sirenas', ['novit_id', ...CAMPOS_SIRENA].join(', '))).map((s) => [s.novit_id, s]),
  )
  const ahora = new Date().toISOString()
  const nuevas = datos.map(normalizarSirena)
  const cambiadas = nuevas.filter((s) => sirenaCambio(guardadas.get(s.novit_id), s)).map((s) => ({ ...s, sincronizado_en: ahora }))
  await escribirEnLotes(db, 'sirenas', cambiadas)

  // Las que ya no aparecen en Novit quedan como inactivas (se conserva su historial).
  const enNovit = new Set(nuevas.map((s) => s.novit_id))
  const desaparecidas = [...guardadas.values()].filter((s) => s.activa && !enNovit.has(s.novit_id)).map((s) => s.novit_id)
  for (let i = 0; i < desaparecidas.length; i += 200) {
    await verificar(
      db.from('sirenas').update({ activa: false, sincronizado_en: ahora }).in('novit_id', desaparecidas.slice(i, i + 200)),
      'Baja de sirenas que ya no están en Novit',
    )
  }
  const online = nuevas.filter((s) => s.online).length
  return {
    filas: cambiadas.length,
    detalle: `${nuevas.length} sirenas (${online} online); ${cambiadas.length} con cambios; ${desaparecidas.length} dadas de baja`,
  }
}

const TAREAS = { vecinos: sincronizarVecinos, sirenas: sincronizarSirenas }

// ── Atención del pedido ─────────────────────────────────────────────────────
function igualesSeguro(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
  let dif = 0
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return dif === 0
}

const responder = (estado, cuerpo) =>
  new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })

export async function atender(req, { env, crearCliente }) {
  const clave = env('CLAVE_TAREAS')
  const token = env('NOVIT_TOKEN')
  if (!clave || !token) return responder(500, { ok: false, error: 'Faltan los secretos CLAVE_TAREAS o NOVIT_TOKEN.' })
  if (req.method !== 'POST') return responder(405, { ok: false, error: 'Solo POST.' })
  if (!igualesSeguro(req.headers.get('x-clave-tareas') ?? '', clave)) return responder(401, { ok: false, error: 'No autorizado.' })

  const tarea = (await req.json().catch(() => ({})))?.tarea
  if (!TAREAS[tarea]) return responder(400, { ok: false, error: 'tarea tiene que ser "vecinos" o "sirenas".' })

  const db = await crearCliente(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))

  // Si ya hay una corrida de la misma tarea en curso (de hace menos de 10 minutos), no se superpone.
  const hace10 = new Date(Date.now() - 10 * 60 * 1000).toISOString()
  const { data: enCurso } = await db.from('sync_ejecuciones').select('id').eq('tarea', tarea).eq('estado', 'en_curso').gt('inicio', hace10).limit(1)
  if (enCurso?.length) return responder(409, { ok: false, error: `Ya hay una sincronización de ${tarea} en curso.` })

  const { data: registro, error: errorRegistro } = await db.from('sync_ejecuciones').insert({ tarea }).select('id').single()
  if (errorRegistro) return responder(500, { ok: false, error: `No se pudo registrar la ejecución: ${errorRegistro.message}` })

  try {
    const resultado = await TAREAS[tarea](db, token)
    await db.from('sync_ejecuciones').update({ fin: new Date().toISOString(), estado: 'ok', filas: resultado.filas, detalle: resultado.detalle }).eq('id', registro.id)
    return responder(200, { ok: true, tarea, ...resultado })
  } catch (e) {
    const mensaje = String(e?.message ?? e).replaceAll(token, '***').slice(0, 500)
    await db.from('sync_ejecuciones').update({ fin: new Date().toISOString(), estado: 'error', mensaje_error: mensaje }).eq('id', registro.id)
    return responder(500, { ok: false, tarea, error: mensaje })
  }
}

// En Supabase (Deno) atiende pedidos; en Node (pruebas) solo exporta las funciones.
if (typeof Deno !== 'undefined') {
  Deno.serve((req) =>
    atender(req, {
      env: (nombre) => Deno.env.get(nombre),
      crearCliente: async (url, clave) => {
        const { createClient } = await import('npm:@supabase/supabase-js@2')
        return createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } })
      },
    }),
  )
}
