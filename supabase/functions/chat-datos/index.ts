// @ts-nocheck  (código JavaScript sin tipos, para poder probarlo también con Node)
// ════════════════════════════════════════════════════════════════════════════
// Función de Supabase: chat-datos
// ════════════════════════════════════════════════════════════════════════════
// Capa intermedia entre la app de reportes y el modelo de lenguaje.
//   · El modelo NO ve la base: solo puede pedir "herramientas" que llaman a las funciones de
//     reporte (reporte_alertas, reporte_tarima, reporte_vecinos, reporte_sirenas) con la
//     sesión de quien pregunta, así que rigen sus permisos (RLS y rol).
//   · Las herramientas devuelven totales y agrupaciones, nunca registros de personas
//     (de las sirenas no se mandan direcciones ni identificadores).
//   · Límite de uso por persona: public.chat_registrar_consulta(analisis) (migraciones 0016 y 0017).
//   · Responde solo sobre el módulo abierto (alertas o tarima), para no mezclar datos.
//   · Modo análisis: más consultas, respuesta con diagnóstico y plan de acción.
//
// Secretos (Supabase → Edge Functions → Secrets):
//   CHAT_CLAVE    clave del proveedor (hoy, Google AI Studio)
//   CHAT_MODELO   modelo para preguntas puntuales (un Flash: rápido y con más cupo)
//   CHAT_MODELO_ANALISIS  opcional: modelo más potente para el botón "Análisis" (si falta, usa CHAT_MODELO)
//   CHAT_URL      opcional; por defecto, el endpoint compatible con OpenAI de Gemini
//   CHAT_RAZONAMIENTO / CHAT_RAZONAMIENTO_ANALISIS  opcionales: cuánto "piensa" el modelo
//                 (none, minimal, low, medium, high). "low" acelera mucho las preguntas.
// Cualquier proveedor con formato "chat completions" de OpenAI sirve (Groq, OpenRouter...):
// se cambian los tres secretos y listo.
// SUPABASE_URL y SUPABASE_ANON_KEY los pone Supabase solo. Si el proyecto no tiene la clave anon
// antigua, cargar la publishable (sb_publishable_...) como secreto CLAVE_PUBLICA.

const URL_GEMINI = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
const MAXIMO_RONDAS = 5
const MAXIMO_RONDAS_ANALISIS = 8
const TIEMPO_PARA_CERRAR = 85000 // ms: después de esto, el modelo responde con lo que juntó
const MAXIMO_MENSAJES = 12
const MAXIMO_CARACTERES = 1500
const ZONA = 'America/Argentina/Buenos_Aires'
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const responder = (estado, cuerpo) =>
  new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...CORS, 'Content-Type': 'application/json' } })

// ── Fechas en hora Argentina ────────────────────────────────────────────────
export function hoyAR(momento = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(momento).map((x) => [x.type, x.value]),
  )
  return `${p.year}-${p.month}-${p.day}`
}
const aFecha = (s) => new Date(`${s}T12:00:00Z`)
const aTexto = (d) => d.toISOString().slice(0, 10)
const sumarDias = (s, n) => { const d = aFecha(s); d.setUTCDate(d.getUTCDate() + n); return aTexto(d) }
const ultimoDia = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate()
const diaSemana = (s) => DIAS[(aFecha(s).getUTCDay() + 6) % 7]

/** Períodos de referencia que se le dan al modelo para que no calcule fechas a mano. */
export function periodosDeReferencia(hoy) {
  const [a, m] = hoy.split('-').map(Number)
  const [aa, ma] = m === 1 ? [a - 1, 12] : [a, m - 1]
  const mesAnt = `${aa}-${String(ma).padStart(2, '0')}`
  return {
    hoy,
    ayer: sumarDias(hoy, -1),
    mes_en_curso: { desde: `${hoy.slice(0, 8)}01`, hasta: hoy },
    mismo_tramo_mes_anterior: { desde: `${mesAnt}-01`, hasta: `${mesAnt}-${String(Math.min(Number(hoy.slice(8)), ultimoDia(aa, ma))).padStart(2, '0')}` },
    mes_anterior: { desde: `${mesAnt}-01`, hasta: `${mesAnt}-${ultimoDia(aa, ma)}` },
    ultimos_7_dias: { desde: sumarDias(hoy, -6), hasta: hoy },
    ultimos_30_dias: { desde: sumarDias(hoy, -29), hasta: hoy },
    anio_en_curso: { desde: `${a}-01-01`, hasta: hoy },
  }
}

// ── Herramientas ────────────────────────────────────────────────────────────
const FECHA = { type: 'string', description: 'Fecha AAAA-MM-DD' }
const lista = (valores, descripcion) => ({ type: 'array', items: { type: 'string', enum: valores }, description: descripcion })

/** Definición de las herramientas según los permisos y los catálogos actuales. */
export function definirHerramientas(permisos, cat) {
  const comunes = (extra) => ({
    desde: FECHA,
    hasta: FECHA,
    comparar_desde: { ...FECHA, description: 'Opcional: inicio del período de comparación (AAAA-MM-DD)' },
    comparar_hasta: { ...FECHA, description: 'Opcional: fin del período de comparación (AAAA-MM-DD)' },
    ...extra,
  })
  const herramientas = []
  if (permisos.alertas) {
    herramientas.push({
      type: 'function',
      function: {
        name: 'consultar_alertas',
        description: 'Totales de alertas (Sistema, WhatsApp, Botmarket) en un período: por tipo, categoría, zona, turno, días hábiles vs fin de semana, picos y mayores subas/bajas si hay comparación. Las anuladas no se cuentan.',
        parameters: {
          type: 'object',
          properties: comunes({
            tipos: lista(['Sistema', 'WhatsApp', 'Botmarket'], 'Opcional: filtrar por tipo'),
            categorias: lista(cat.categoriasAlerta, 'Opcional: filtrar por categoría'),
            zonas: lista([...cat.zonas, 'Sin zona'], 'Opcional: filtrar por zona (CGM)'),
            detalle: lista(['por_dia', 'por_hora', 'por_dia_semana', 'zona_por_categoria', 'vecinos_por_zona'], 'Opcional: secciones extra (por_dia da la serie diaria o mensual si el período es largo)'),
          }),
          required: ['desde', 'hasta'],
        },
      },
    })
    herramientas.push({
      type: 'function',
      function: {
        name: 'consultar_vecinos',
        description: 'Vecinos registrados en la app (sin datos personales): registrados al final del período, altas en el período (con comparación), perfil por zona, edad, sexo, plataforma y DNI escaneado.',
        parameters: {
          type: 'object',
          properties: comunes({ zonas: lista([...cat.zonas, 'Sin zona'], 'Opcional: filtrar por zona (CGM)') }),
          required: ['desde', 'hasta'],
        },
      },
    })
    herramientas.push({
      type: 'function',
      function: {
        name: 'consultar_sirenas',
        description: 'Estado actual de las sirenas comunitarias: online/offline ahora, offline hace más de 24 h, por zona y disponibilidad (% del tiempo online) de los últimos 7 días.',
        parameters: { type: 'object', properties: {} },
      },
    })
  }
  if (permisos.tarima) {
    herramientas.push({
      type: 'function',
      function: {
        name: 'consultar_tarima',
        description: 'Novedades de Tarima (Centro de Operaciones) en un período: total, índice de riesgo (1 a 5), % vistas por cámara, por categoría (con subcategorías), comisaría, zona, turno, picos y mayores subas/bajas si hay comparación. Las anuladas no se cuentan.',
        parameters: {
          type: 'object',
          properties: comunes({
            categorias: lista(cat.categoriasTarima, 'Opcional: filtrar por categoría'),
            comisarias: lista(cat.comisarias, 'Opcional: filtrar por comisaría'),
            zonas: lista([...cat.zonas, 'Sin zona'], 'Opcional: filtrar por zona (CGM)'),
            detalle: lista(['por_dia', 'por_hora', 'por_dia_semana', 'comisaria_por_categoria'], 'Opcional: secciones extra'),
          }),
          required: ['desde', 'hasta'],
        },
      },
    })
  }
  return herramientas
}

const esFecha = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
const listaONull = (v) => (Array.isArray(v) && v.length ? v.map(String) : null)

/** Valida las fechas que pide el modelo (no futuras, desde ≤ hasta). */
export function validarPeriodo(args, hoy) {
  const desde = args.desde
  let hasta = args.hasta
  if (!esFecha(desde) || !esFecha(hasta)) throw new Error('Fechas inválidas: usá AAAA-MM-DD.')
  if (hasta > hoy) hasta = hoy
  if (desde > hasta) throw new Error('La fecha de inicio es posterior a la de fin.')
  let comp = null
  if (args.comparar_desde || args.comparar_hasta) {
    if (!esFecha(args.comparar_desde) || !esFecha(args.comparar_hasta) || args.comparar_desde > args.comparar_hasta) {
      throw new Error('Período de comparación inválido.')
    }
    comp = { desde: args.comparar_desde, hasta: args.comparar_hasta }
  }
  return { desde, hasta, comp }
}

const sinCeros = (lista, campo = 'n') => lista.filter((x) => x[campo] > 0 || (x.n_anterior ?? 0) > 0)
const nombreDia = (dow) => (dow ? DIAS[dow - 1] : null)

/** Recortes de cada reporte: lo necesario para responder, sin series largas salvo que se pidan. */
export const RESUMIR = {
  alertas(r, detalle = []) {
    const salida = {
      periodo: r.periodo, comparacion: r.comparacion, total: r.total, total_anterior: r.total_anterior,
      promedio_diario: r.promedio_diario, por_tipo: r.por_tipo, por_categoria: r.por_categoria,
      por_zona: r.por_zona.map(({ zona, n, n_anterior }) => ({ zona, n, n_anterior })),
      turnos: r.por_turno, habiles_vs_finde: r.habil_finde.map(({ grupo, dias, n }) => ({ grupo, dias, n })),
      picos: { hora: r.picos.hora, dia_semana: nombreDia(r.picos.dow), turno: r.picos.turno },
      mayores_cambios: r.cambios,
    }
    if (detalle.includes('por_dia')) {
      salida.serie = r.por_dia.length <= 62 ? r.por_dia.map(({ fecha, n }) => ({ fecha, n })) : r.por_mes.map(({ mes, n }) => ({ mes, n }))
    }
    if (detalle.includes('por_hora')) salida.por_hora = r.por_hora
    if (detalle.includes('por_dia_semana')) salida.por_dia_semana = r.por_dia_semana.map(({ dow, n }) => ({ dia: nombreDia(dow), n }))
    if (detalle.includes('zona_por_categoria')) salida.zona_por_categoria = r.por_zona.map(({ zona, por_categoria }) => ({ zona, ...por_categoria }))
    if (detalle.includes('vecinos_por_zona')) salida.alertas_cada_1000_vecinos = r.vecinos_por_zona
    return salida
  },
  tarima(r, detalle = []) {
    const salida = {
      periodo: r.periodo, comparacion: r.comparacion, total: r.total, total_anterior: r.total_anterior,
      promedio_diario: r.promedio_diario, indice_riesgo: r.riesgo, camara: r.camara,
      por_categoria: sinCeros(r.por_categoria).map(({ categoria, riesgo, n, n_anterior, con_camara, con_dato_camara, subcategorias }) =>
        ({ categoria, peso_riesgo: riesgo, n, n_anterior, con_camara, con_dato_camara, subcategorias })),
      por_comisaria: r.por_comisaria.map(({ comisaria, zona, n, n_anterior, indice_riesgo, con_camara, con_dato_camara }) =>
        ({ comisaria, zona, n, n_anterior, indice_riesgo, con_camara, con_dato_camara })),
      por_zona: sinCeros(r.por_zona).map(({ zona, n, n_anterior, indice_riesgo }) => ({ zona, n, n_anterior, indice_riesgo })),
      turnos: r.por_turno, habiles_vs_finde: r.habil_finde,
      picos: { hora: r.picos.hora, dia_semana: nombreDia(r.picos.dow), turno: r.picos.turno },
      mayores_cambios: r.cambios,
    }
    if (detalle.includes('por_dia')) {
      salida.serie = r.por_dia.length <= 62 ? r.por_dia.map(({ fecha, n }) => ({ fecha, n })) : r.por_mes.map(({ mes, n }) => ({ mes, n }))
    }
    if (detalle.includes('por_hora')) salida.por_hora = r.por_hora
    if (detalle.includes('por_dia_semana')) salida.por_dia_semana = r.por_dia_semana.map(({ dow, n }) => ({ dia: nombreDia(dow), n }))
    if (detalle.includes('comisaria_por_categoria')) salida.comisaria_por_categoria = r.por_comisaria.map(({ comisaria, por_categoria }) => ({ comisaria, ...por_categoria }))
    return salida
  },
  vecinos(r) {
    const perfil = (p) => ({
      total: p.total, dni_escaneado: p.dni_escaneado,
      por_zona: p.por_zona.map(({ zona, n }) => ({ zona, n })),
      por_plataforma: p.por_plataforma, por_sexo: p.por_sexo,
      por_edad: p.por_edad.map(({ rango, n }) => ({ rango, n })),
    })
    const serie = r.evolucion.puntos
    return {
      periodo: r.periodo, comparacion: r.comparacion,
      registrados_al_final: perfil(r.registrados), registrados_al_inicio: r.registrados_al_inicio,
      altas_en_el_periodo: perfil(r.altas), altas_periodo_comparacion: r.altas_anterior,
      altas_por: r.evolucion.agrupado, serie_de_altas: serie.length <= 62 ? serie : serie.slice(-24),
      cuentas_inactivas: r.inactivos, datos_de_novit_al: r.sincronizado,
    }
  },
  sirenas(r) {
    // Sin direcciones ni identificadores: solo cantidades.
    const ahora = Date.now()
    const porZona = {}
    let offline24 = 0
    const horasOffline = []
    for (const s of r.sirenas) {
      const z = (porZona[s.zona] ??= { zona: s.zona, total: 0, online: 0, offline: 0 })
      z.total++
      if (s.online) z.online++
      else {
        z.offline++
        const horas = s.desde ? (ahora - new Date(s.desde)) / 3600000 : null
        if (horas !== null) { horasOffline.push({ zona: s.zona, horas: Math.round(horas) }); if (horas > 24) offline24++ }
      }
    }
    const online = r.sirenas.filter((s) => s.online).length
    return {
      total_activas: r.sirenas.length, online, offline: r.sirenas.length - online, offline_hace_mas_de_24_horas: offline24,
      por_zona: Object.values(porZona).sort((a, b) => b.offline - a.offline),
      las_5_offline_hace_mas_tiempo: horasOffline.sort((a, b) => b.horas - a.horas).slice(0, 5),
      disponibilidad_ultimos_7_dias: r.disponibilidad, dadas_de_baja: r.inactivas, datos_de_novit_al: r.sincronizado,
    }
  },
}

/** Ejecuta una herramienta con la sesión del usuario. Devuelve el resumen o { error }. */
export async function ejecutar(nombre, args, db, hoy) {
  try {
    if (nombre === 'consultar_sirenas') {
      const { data, error } = await db.rpc('reporte_sirenas')
      if (error) return { error: error.message }
      return RESUMIR.sirenas(data)
    }
    const p = validarPeriodo(args, hoy)
    const base = { p_desde: p.desde, p_hasta: p.hasta, p_comp_desde: p.comp?.desde ?? null, p_comp_hasta: p.comp?.hasta ?? null }
    const detalle = Array.isArray(args.detalle) ? args.detalle : []
    if (nombre === 'consultar_alertas') {
      const { data, error } = await db.rpc('reporte_alertas', { ...base, p_tipos: listaONull(args.tipos), p_categorias: listaONull(args.categorias), p_zonas: listaONull(args.zonas) })
      return error ? { error: error.message } : RESUMIR.alertas(data, detalle)
    }
    if (nombre === 'consultar_tarima') {
      const { data, error } = await db.rpc('reporte_tarima', { ...base, p_categorias: listaONull(args.categorias), p_comisarias: listaONull(args.comisarias), p_zonas: listaONull(args.zonas) })
      return error ? { error: error.message } : RESUMIR.tarima(data, detalle)
    }
    if (nombre === 'consultar_vecinos') {
      const { data, error } = await db.rpc('reporte_vecinos', { ...base, p_zonas: listaONull(args.zonas) })
      return error ? { error: error.message } : RESUMIR.vecinos(data)
    }
    return { error: `Herramienta desconocida: ${nombre}` }
  } catch (e) {
    return { error: String(e?.message ?? e) }
  }
}

// ── Indicaciones para el modelo ─────────────────────────────────────────────
const MODULOS = {
  alertas: { nombre: 'Alertas', alcance: 'alertas (Sistema, WhatsApp, Botmarket), vecinos registrados en la app y sirenas', otro: 'Tarima' },
  tarima: { nombre: 'Tarima', alcance: 'novedades de Tarima (Centro de Operaciones)', otro: 'Alertas (alertas, vecinos y sirenas)' },
}

const INSTRUCCIONES_ANALISIS = `
Modo ANÁLISIS: te piden un diagnóstico con plan de acción.
1. Antes de escribir, juntá datos con varias consultas: el período pedido (o el mes anterior completo si no dice) comparado con el período anterior equivalente, y pedí el detalle que haga falta (por_hora, por_dia_semana y el cruce por categoría). No repitas consultas iguales.
2. Respondé con estas secciones, en este orden, con títulos en una línea propia que empiece con "## ":
## Resumen
2 o 3 oraciones: qué pasó en el período y cómo se compara.
## Puntos críticos
De 3 a 5, ordenados por importancia. Cada uno con su cifra y su variación (por ejemplo: "Cria 5ta: 90 novedades, +32,4 % contra el mes anterior").
## Posibles causas
Hipótesis a verificar, siempre aclaradas como hipótesis ("podría deberse a…"). No afirmes causas que los datos no muestran.
## Plan de acción
De 3 a 6 acciones concretas, cada una con prioridad (Alta, Media o Baja), dónde y cuándo aplica (zona, comisaría, franja horaria o día) y qué problema ataca.
## Qué medir
Qué indicadores revisar el mes siguiente para saber si las acciones funcionaron.
3. Las acciones son sugerencias para que las evalúe el equipo: no conocés los recursos, patrullajes ni el contexto del territorio. Decilo en una línea al final.
4. Cada cifra tiene que salir de una consulta. Si un dato tiene limitaciones (por ejemplo, cámara sin dato antes de sep-2025, pocos casos), mencionalo.`

export function instrucciones(alcance, hoy, modulo, analisis = false) {
  const ref = periodosDeReferencia(hoy)
  const m = MODULOS[modulo]
  return `Sos el asistente de datos de Monitoreo Lomas (Municipio de Lomas de Zamora, Buenos Aires).
Respondés en castellano rioplatense (vos), claro, a personal municipal que no es técnico.

Estás dentro del módulo ${m.nombre}: solo respondés sobre ${m.alcance}.
Si preguntan por ${m.otro}, no respondas sobre eso: explicá con amabilidad que se consulta desde el módulo ${modulo === 'alertas' ? 'Tarima' : 'Alertas'} (con el botón "Preguntar" de ese reporte), así no se mezclan los datos.

Hoy es ${diaSemana(hoy)} ${hoy}. Períodos ya calculados (usalos tal cual):
${JSON.stringify(ref)}

Reglas:
- Usá SIEMPRE las herramientas para obtener números. Nunca inventes, estimes ni redondees cifras que no vinieron de una herramienta. Si el dato no está, decilo.
- No hay datos de personas (nombres, DNI, direcciones, teléfonos) ni registros individuales: solo totales y agrupaciones. Si los piden, explicá que no están disponibles.
- Si la pregunta no dice el período, usá el mes en curso y aclaralo. Siempre mencioná el período usado (en formato DD/MM/AAAA).
- Para "subió/bajó", "comparado con" o "más que el mes pasado", pedí el período de comparación (por ejemplo, mes en curso contra mismo_tramo_mes_anterior).
- Si una herramienta devuelve un error, explicalo en palabras simples.

Definiciones:
- Las alertas y novedades anuladas no se cuentan. Zona = CGM. "Sin zona" = sin dato de zona.
- Desde el 01/12/2026 las alertas se cargan a mano; antes venían del histórico de Novit (todas de tipo Sistema). WhatsApp y Botmarket recién empiezan a tener datos.
- Turnos: lunes a viernes mañana 6–14, tarde 14–22, noche 22–6; sábados, domingos, feriados y asuetos mañana 6–18 y noche 18–6.
- Tarima: índice de riesgo = peso promedio por novedad, de 1 (bajo) a 5 (alto). El % de vistas por cámara se calcula sobre las novedades con ese dato (antes de septiembre de 2025 no se preguntaba).
- Vecinos: "registrados" son las cuentas activas dadas de alta hasta el final del período; "altas" son las cuentas creadas en el período.

Formato:
${analisis
    ? '- Usá las secciones del modo análisis. Listas con "- " o "1. ". **Negrita** para las cifras clave.'
    : '- Respuesta corta: 1 a 6 oraciones, o una lista breve con "- ". Podés usar **negrita** para la cifra principal. Si la pregunta pide un diagnóstico o un plan, sugerí usar el botón "Análisis".'}
- Números con punto de miles y coma decimal (1.234; 12,5 %). Sin tablas ni código.${analisis ? `\n${INSTRUCCIONES_ANALISIS}` : ''}`
}

// ── Modelo ──────────────────────────────────────────────────────────────────
// `razonamiento` (opcional): cuánto "piensa" el modelo antes de responder (none, minimal, low,
// medium, high). Menos razonamiento = respuestas mucho más rápidas en los modelos de Gemini.
// Si el proveedor responde "saturado" (500/502/503/504), se reintenta una vez: suelen ser picos cortos.
export const ESPERA_REINTENTO = { ms: 1500 }
async function llamarModelo(env, mensajes, herramientas, { modelo, temperatura, espera, razonamiento }) {
  for (let intento = 1; ; intento++) {
    const res = await fetch(env('CHAT_URL') || URL_GEMINI, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env('CHAT_CLAVE')}` },
      body: JSON.stringify({
        model: modelo, messages: mensajes, tools: herramientas.length ? herramientas : undefined, temperature: temperatura,
        reasoning_effort: razonamiento || undefined,
      }),
      signal: AbortSignal.timeout(espera),
    })
    const texto = await res.text()
    if (res.ok) return JSON.parse(texto).choices?.[0]?.message ?? {}
    if (intento === 1 && res.status >= 500) { await new Promise((r) => setTimeout(r, ESPERA_REINTENTO.ms)); continue }
    const e = new Error(`El modelo respondió HTTP ${res.status}`)
    e.estado = res.status
    e.detalle = texto.slice(0, 2000)
    throw e
  }
}

function mensajeDeErrorDelModelo(e) {
  if (e.estado === 429) return 'El servicio del chat está saturado o llegó a su cupo gratuito. Probá en unos minutos.'
  if (e.estado === 401 || e.estado === 403) return 'La clave del chat no es válida. Avisale al administrador.'
  if (e.estado === 404 || e.estado === 400) return 'El modelo configurado no está disponible. Avisale al administrador (secretos CHAT_MODELO o CHAT_MODELO_ANALISIS).'
  if (e.estado === 500 || e.estado === 502 || e.estado === 503 || e.estado === 504) {
    return `El modelo está saturado o no respondió (HTTP ${e.estado}). Probá de nuevo en unos minutos; si se repite, conviene usar un modelo Flash.`
  }
  if (e.name === 'TimeoutError' || e.name === 'AbortError') return 'El modelo tardó demasiado en responder. Probá de nuevo o usá un modelo más rápido (Flash).'
  // Cualquier otro caso: se muestra el código para poder diagnosticarlo.
  const codigo = e.estado ? `HTTP ${e.estado}` : `${e.name ?? 'Error'}: ${String(e.message ?? '').slice(0, 120)}`
  return `El chat no pudo responder (${codigo}). Si se repite, pasale este mensaje al administrador.`
}


/** Texto del error que manda el proveedor (sin claves: los proveedores no las repiten). */
function detalleDelProveedor(e) {
  if (!e?.detalle) return e?.estado ? `HTTP ${e.estado}` : String(e?.message ?? e)
  try {
    const j = JSON.parse(e.detalle)
    const m = (Array.isArray(j) ? j[0] : j)?.error?.message
    if (m) return `HTTP ${e.estado}: ${m.slice(0, 250)}`
  } catch { /* no es JSON */ }
  return `HTTP ${e.estado}: ${e.detalle.slice(0, 250)}`
}

// ── Diagnóstico (solo admin: escribir /diagnostico en el chat) ──────────────
// Lista los modelos que habilita la clave y prueba si cada modelo configurado
// sabe usar herramientas (lo que necesita el chat para consultar los reportes).
export async function diagnosticar(env, pedidos = []) {
  const url = env('CHAT_URL') || URL_GEMINI
  const lineas = [`**Diagnóstico del chat**`, `Proveedor: ${new URL(url).host}`]
  try {
    const res = await fetch(url.replace(/chat\/completions$/, 'models'), { headers: { Authorization: `Bearer ${env('CHAT_CLAVE')}` }, signal: AbortSignal.timeout(20000) })
    const texto = await res.text()
    if (!res.ok) lineas.push(`- Lista de modelos: error ${detalleDelProveedor({ estado: res.status, detalle: texto })}`)
    else {
      const ids = (JSON.parse(texto).data ?? []).map((m) => String(m.id).replace(/^models\//, ''))
        .filter((id) => /flash|pro|llama|gpt|qwen|grok/i.test(id) && !/embed|image|tts|audio|live|vision/i.test(id)).sort()
      lineas.push(`- Modelos de texto que habilita la clave (${ids.length}): ${ids.slice(0, 40).join(', ') || 'ninguno'}`)
    }
  } catch (e) { lineas.push(`- Lista de modelos: ${e.name}: ${e.message}`) }

  // Pruebas: sin modelos pedidos, los configurados (con su razonamiento); con "/diagnostico a b c",
  // cada modelo pedido de dos formas: normal y con razonamiento bajo. Todas en paralelo.
  const pruebas = pedidos.length
    ? pedidos.slice(0, MAXIMO_MODELOS_DIAGNOSTICO).flatMap((modelo) => [{ modelo, uso: 'normal' }, { modelo, uso: 'razonamiento low', razonamiento: 'low' }])
    : [...new Set([env('CHAT_MODELO'), env('CHAT_MODELO_ANALISIS')].filter(Boolean))].map((modelo) => {
        const pregunta = modelo === env('CHAT_MODELO')
        const uso = pregunta ? (modelo === env('CHAT_MODELO_ANALISIS') ? 'preguntas y análisis' : 'preguntas') : 'análisis'
        return { modelo, uso, razonamiento: pregunta ? env('CHAT_RAZONAMIENTO') : env('CHAT_RAZONAMIENTO_ANALISIS') }
      })
  const resultados = await Promise.all(pruebas.map((p) => probarModelo(env, p)))
  lineas.push(...resultados)
  if (!pedidos.length) lineas.push('Para comparar otros modelos: /diagnostico modelo1 modelo2 … (hasta 6)')
  return lineas.join('\n')
}

const MAXIMO_MODELOS_DIAGNOSTICO = 6
const HERRAMIENTA_DE_PRUEBA = [{ type: 'function', function: { name: 'contar_alertas', description: 'Cuenta las alertas de un día.', parameters: { type: 'object', properties: { fecha: { type: 'string', description: 'AAAA-MM-DD' } }, required: ['fecha'] } } }]

async function probarModelo(env, { modelo, uso, razonamiento }) {
  const nombre = `- ${modelo} (${uso}${razonamiento && !uso.includes('razonamiento') ? `, razonamiento ${razonamiento}` : ''})`
  const inicio = Date.now()
  try {
    const m = await llamarModelo(env, [{ role: 'user', content: '¿Cuántas alertas hubo ayer? Usá la herramienta.' }], HERRAMIENTA_DE_PRUEBA, { modelo, temperatura: 0, espera: 35000, razonamiento })
    const s = ((Date.now() - inicio) / 1000).toFixed(1)
    return m.tool_calls?.length ? `${nombre}: OK, usa herramientas (${s} s)` : `${nombre}: responde, pero NO usó la herramienta (${s} s): no sirve para el chat`
  } catch (e) {
    return `${nombre}: FALLA ${e.name === 'TimeoutError' ? 'por tiempo (más de 35 s)' : detalleDelProveedor(e)}`
  }
}

// ── Atención del pedido ─────────────────────────────────────────────────────
export async function atender(req, { env, crearCliente, ahora = () => new Date() }) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return responder(405, { error: 'Solo POST.' })
  if (!env('CHAT_CLAVE') || !env('CHAT_MODELO')) return responder(500, { error: 'El chat no está configurado (faltan CHAT_CLAVE o CHAT_MODELO).' })

  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return responder(401, { error: 'Iniciá sesión para usar el chat.' })
  const db = await crearCliente(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY') || env('CLAVE_PUBLICA'), token)

  const cuerpo = await req.json().catch(() => ({}))
  const modulo = cuerpo.modulo
  const analisis = cuerpo.analisis === true
  if (!MODULOS[modulo]) return responder(400, { error: 'Falta el módulo (alertas o tarima).' })

  // Permisos y límite de uso (corre con la sesión del usuario).
  const { data: permisos, error: errorPermisos } = await db.rpc('chat_registrar_consulta', { p_analisis: analisis })
  if (errorPermisos) {
    const sinSesion = /jwt|token|401/i.test(errorPermisos.message)
    return responder(sinSesion ? 401 : 403, { error: sinSesion ? 'La sesión venció. Volvé a iniciar sesión.' : errorPermisos.message })
  }
  // El chat solo ve el módulo abierto (y solo si el usuario tiene ese reporte).
  const alcance = { alertas: modulo === 'alertas' && permisos.alertas, tarima: modulo === 'tarima' && permisos.tarima }
  if (!alcance.alertas && !alcance.tarima) return responder(403, { error: 'Tu usuario no tiene habilitado este reporte.' })
  const esAdmin = permisos.rol === 'admin'

  const historial = (Array.isArray(cuerpo.mensajes) ? cuerpo.mensajes : [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-MAXIMO_MENSAJES)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAXIMO_CARACTERES) }))
  if (!historial.length || historial[historial.length - 1].role !== 'user') return responder(400, { error: 'Falta la pregunta.' })
  const [comando, ...modelosPedidos] = historial[historial.length - 1].content.trim().split(/\s+/)
  if (esAdmin && comando.toLowerCase() === '/diagnostico') {
    return responder(200, { respuesta: await diagnosticar(env, modelosPedidos), consultas: [], modo: 'diagnostico' })
  }

  // Catálogos para que el modelo use los nombres exactos en los filtros.
  const leer = (tabla) => db.from(tabla).select('nombre').eq('activo', true).order('orden')
  const [ca, ct, co, zo] = await Promise.all([leer('categorias_alerta'), leer('categorias_tarima'), leer('comisarias'), leer('cgm')])
  const cat = {
    categoriasAlerta: ca.data?.map((x) => x.nombre) ?? [], categoriasTarima: ct.data?.map((x) => x.nombre) ?? [],
    comisarias: co.data?.map((x) => x.nombre) ?? [], zonas: zo.data?.map((x) => x.nombre) ?? [],
  }

  const hoy = hoyAR(ahora())
  const herramientas = definirHerramientas(alcance, cat)
  const mensajes = [{ role: 'system', content: instrucciones(alcance, hoy, modulo, analisis) }, ...historial]
  const consultas = []
  const opciones = analisis
    ? { modelo: env('CHAT_MODELO_ANALISIS') || env('CHAT_MODELO'), temperatura: 0.3, espera: 60000, razonamiento: env('CHAT_RAZONAMIENTO_ANALISIS') }
    : { modelo: env('CHAT_MODELO'), temperatura: 0.2, espera: 45000, razonamiento: env('CHAT_RAZONAMIENTO') }
  const rondas = analisis ? MAXIMO_RONDAS_ANALISIS : MAXIMO_RONDAS
  const inicio = Date.now()

  try {
    for (let ronda = 0; ronda < rondas; ronda++) {
      // Cerca del límite de la función (150 s), se le pide que responda con lo que ya tiene.
      const apurado = ronda === rondas - 1 || Date.now() - inicio > TIEMPO_PARA_CERRAR
      if (apurado && consultas.length) {
        mensajes.push({ role: 'user', content: 'Con los datos que ya consultaste, respondé ahora (no hagas más consultas).' })
      }
      const m = await llamarModelo(env, mensajes, apurado && consultas.length ? [] : herramientas, opciones)
      const llamadas = m.tool_calls ?? []
      if (!llamadas.length) {
        return responder(200, { respuesta: (m.content ?? '').trim() || 'No encontré una respuesta. Probá reformular la pregunta.', consultas, modo: analisis ? 'analisis' : 'pregunta' })
      }
      mensajes.push({ role: 'assistant', content: m.content ?? null, tool_calls: llamadas })
      for (const ll of llamadas) {
        let args = {}
        try { args = JSON.parse(ll.function?.arguments || '{}') } catch { /* argumentos inválidos */ }
        const nombre = ll.function?.name
        const permitida = herramientas.some((h) => h.function.name === nombre)
        const resultado = permitida ? await ejecutar(nombre, args, db, hoy) : { error: 'Esa consulta no está disponible en este módulo.' }
        consultas.push({ herramienta: nombre, desde: args.desde ?? null, hasta: args.hasta ?? null, error: resultado.error ?? null })
        mensajes.push({ role: 'tool', tool_call_id: ll.id, content: JSON.stringify(resultado) })
      }
    }
    return responder(200, { respuesta: 'La pregunta necesitó demasiadas consultas. Probá hacerla más concreta.', consultas })
  } catch (e) {
    console.error('chat-datos:', e.message, e.detalle ?? '')
    // Al admin se le agrega lo que dijo el proveedor, para poder diagnosticarlo.
    const error = mensajeDeErrorDelModelo(e) + (esAdmin ? ` · Detalle para el administrador: ${detalleDelProveedor(e)}` : '')
    return responder(502, { error, consultas })
  }
}

if (typeof Deno !== 'undefined') {
  Deno.serve((req) =>
    atender(req, {
      env: (nombre) => Deno.env.get(nombre),
      crearCliente: async (url, clave, token) => {
        const { createClient } = await import('npm:@supabase/supabase-js@2')
        return createClient(url, clave, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        })
      },
    }),
  )
}
