// Vista previa del reporte: datos inventados (nada sale de la PC). Imita la función
// public.reporte_alertas de la base con el mismo formato de respuesta.
// Solo lo usa `npm run vista-previa -w apps/reportes`.
import { hoyAR } from '../../../packages/compartido/src/fechas.js'
import zonasGeo from './zonas.json'

const CATEGORIAS = ['Sirena', 'Policía', 'Ambulancia', 'Bomberos', 'Violencia de Género']
const TIPOS = ['Sistema', 'WhatsApp', 'Botmarket']
const ZONAS = zonasGeo.map((z) => z.nombre)
const PESO_ZONA = [8, 4, 6, 12, 5, 7, 4, 3, 10, 3, 4, 6, 7, 2]

let semilla = 11
const azar = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647 }
const elegir = (lista, pesos) => {
  const total = pesos.reduce((a, b) => a + b, 0)
  let r = azar() * total
  for (let i = 0; i < lista.length; i++) { r -= pesos[i]; if (r <= 0) return lista[i] }
  return lista[lista.length - 1]
}
const aFecha = (s) => new Date(`${s}T12:00:00Z`)
const sumar = (s, n) => { const d = aFecha(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const dow = (s) => ((aFecha(s).getUTCDay() + 6) % 7) + 1
const FERIADOS = new Set(['2026-11-23', '2026-12-07', '2026-12-08', '2026-12-25', '2026-10-12', '2026-11-09'])
const esFinde = (s) => dow(s) >= 6 || FERIADOS.has(s)
const turno = (h, finde) => (finde ? (h >= 6 && h < 18 ? 'Mañana' : 'Noche') : h >= 6 && h < 14 ? 'Mañana' : h >= 14 && h < 22 ? 'Tarde' : 'Noche')
const PESO_HORA = [3, 2, 2, 1, 1, 1, 2, 3, 4, 5, 5, 5, 5, 5, 6, 6, 6, 6, 7, 8, 8, 7, 6, 4]

// Unas 50 alertas por día desde junio de 2024. Desde el 01/12/2026, sin tiempos y con WhatsApp/Botmarket.
const hoy = hoyAR()
const ALERTAS = []
for (let f = '2024-06-12'; f <= hoy; f = sumar(f, 1)) {
  const manual = f >= '2026-12-01'
  const cantidad = Math.round(38 + azar() * 24 + (esFinde(f) ? 8 : 0))
  for (let i = 0; i < cantidad; i++) {
    const categoria = elegir(CATEGORIAS, [42, 30, 14, 9, 5])
    const hora = elegir([...Array(24).keys()], PESO_HORA)
    ALERTAS.push({
      fecha: f,
      hora,
      tipo: manual ? elegir(TIPOS, [70, 22, 8]) : 'Sistema',
      categoria,
      zona: azar() < 0.02 ? 'Sin zona' : elegir(ZONAS, PESO_ZONA),
      resp: manual ? null : Math.round(60 + azar() ** 2 * 900),
      resol: manual ? null : Math.round(300 + azar() ** 2 * 7000),
    })
  }
}

const contar = (lista, clave) => lista.reduce((a, x) => ((a[x[clave]] = (a[x[clave]] ?? 0) + 1), a), {})
const percentil = (valores, p) => {
  const v = valores.filter((x) => x !== null).sort((a, b) => a - b)
  if (!v.length) return null
  const i = (v.length - 1) * p
  return v[Math.floor(i)] + (v[Math.ceil(i)] - v[Math.floor(i)]) * (i - Math.floor(i))
}

// Vecinos inventados por zona (aprox. 42 mil en total) y subas/bajas como en la 0012.
const VECINOS = Object.fromEntries(ZONAS.map((z, i) => [z, Math.round(PESO_ZONA[i] * 520 * (0.7 + azar() * 0.6))]))
function vecinosYCambios(act, ant, zonasFiltro, categorias) {
  const zonas = ZONAS.filter((z) => !zonasFiltro || zonasFiltro.includes(z))
  const contarEn = (lista, clave, valor) => lista.filter((a) => a[clave] === valor).length
  const vecinos_por_zona = zonas
    .map((z) => {
      const alertas = contarEn(act, 'zona', z)
      return { zona: z, vecinos: VECINOS[z], alertas, cada_mil: Math.round((alertas * 10000) / VECINOS[z]) / 10 }
    })
    .sort((a, b) => b.cada_mil - a.cada_mil)
  let cambios = null
  if (ant) {
    const todos = [
      ...zonas.map((z) => ({ dimension: 'zona', nombre: z, n: contarEn(act, 'zona', z), n_anterior: contarEn(ant, 'zona', z) })),
      ...categorias.map((c) => ({ dimension: 'categoria', nombre: c, n: contarEn(act, 'categoria', c), n_anterior: contarEn(ant, 'categoria', c) })),
    ]
      .map((c) => ({ ...c, diferencia: c.n - c.n_anterior }))
      .filter((c) => Math.max(c.n, c.n_anterior) >= 5 && c.diferencia !== 0)
    cambios = {
      subas: todos.filter((c) => c.diferencia > 0).sort((a, b) => b.diferencia - a.diferencia).slice(0, 3),
      bajas: todos.filter((c) => c.diferencia < 0).sort((a, b) => a.diferencia - b.diferencia).slice(0, 3),
    }
  }
  return { vecinos_total: zonas.reduce((a, z) => a + VECINOS[z], 0), vecinos_por_zona, cambios }
}

function reporte({ p_desde, p_hasta, p_tipos, p_categorias, p_zonas, p_comp_desde, p_comp_hasta }) {
  const pasa = (a) => (!p_tipos || p_tipos.includes(a.tipo)) && (!p_categorias || p_categorias.includes(a.categoria)) && (!p_zonas || p_zonas.includes(a.zona))
  const dias = []
  for (let f = p_desde; f <= p_hasta; f = sumar(f, 1)) dias.push({ fecha: f, finde: esFinde(f) })
  const act = ALERTAS.filter((a) => a.fecha >= p_desde && a.fecha <= p_hasta && pasa(a)).map((a) => ({ ...a, finde: esFinde(a.fecha), dow: dow(a.fecha), turno: turno(a.hora, esFinde(a.fecha)) }))
  const ant = p_comp_desde ? ALERTAS.filter((a) => a.fecha >= p_comp_desde && a.fecha <= p_comp_hasta && pasa(a)) : null
  const nAnt = (clave, valor) => (ant ? ant.filter((a) => a[clave] === valor).length : null)
  const porDia = contar(act, 'fecha')
  const porHora = contar(act, 'hora')
  const porDow = contar(act, 'dow')
  const porTurno = contar(act, 'turno')
  const tiempos = act.filter((a) => a.resp !== null)
  const meses = {}
  dias.forEach((d) => { const m = d.fecha.slice(0, 7); meses[m] = meses[m] ?? { mes: m, n: 0, dias: 0 }; meses[m].dias++; meses[m].n += porDia[d.fecha] ?? 0 })
  const pico = (obj, claves) => { const c = claves.filter((k) => obj[k]).sort((a, b) => obj[b] - obj[a])[0]; return c ?? null }
  return {
    periodo: { desde: p_desde, hasta: p_hasta, dias: dias.length, dias_habiles: dias.filter((d) => !d.finde).length, dias_finde: dias.filter((d) => d.finde).length },
    comparacion: p_comp_desde ? { desde: p_comp_desde, hasta: p_comp_hasta, dias: Math.round((aFecha(p_comp_hasta) - aFecha(p_comp_desde)) / 864e5) + 1 } : null,
    total: act.length,
    total_anterior: ant ? ant.length : null,
    promedio_diario: Math.round((act.length / dias.length) * 10) / 10,
    por_tipo: TIPOS.map((t) => ({ tipo: t, n: act.filter((a) => a.tipo === t).length, n_anterior: nAnt('tipo', t) })),
    por_categoria: CATEGORIAS.map((c) => ({ categoria: c, n: act.filter((a) => a.categoria === c).length, n_anterior: nAnt('categoria', c) })),
    por_dia: dias.map((d) => ({ ...d, n: porDia[d.fecha] ?? 0, por_categoria: contar(act.filter((a) => a.fecha === d.fecha), 'categoria') })),
    por_mes: Object.values(meses),
    por_hora: [...Array(24).keys()].map((h) => ({ hora: h, n: porHora[h] ?? 0 })),
    por_dia_semana: [1, 2, 3, 4, 5, 6, 7].map((d) => ({ dow: d, n: porDow[d] ?? 0 })),
    calor: [1, 2, 3, 4, 5, 6, 7].map((d) => [...Array(24).keys()].map((h) => act.filter((a) => a.dow === d && a.hora === h).length)),
    por_turno: ['Mañana', 'Tarde', 'Noche'].map((t) => ({ turno: t, n: porTurno[t] ?? 0 })),
    habil_finde: [false, true].map((finde) => ({
      grupo: finde ? 'Fin de semana y feriados' : 'Hábiles',
      dias: dias.filter((d) => d.finde === finde).length,
      n: act.filter((a) => a.finde === finde).length,
      por_categoria: contar(act.filter((a) => a.finde === finde), 'categoria'),
    })),
    por_zona: [...ZONAS, 'Sin zona']
      .filter((z) => !p_zonas || p_zonas.includes(z))
      .map((z) => ({ zona: z, n: act.filter((a) => a.zona === z).length, n_anterior: nAnt('zona', z), por_categoria: contar(act.filter((a) => a.zona === z), 'categoria') }))
      .sort((a, b) => b.n - a.n),
    picos: {
      hora: pico(porHora, [...Array(24).keys()]),
      dow: pico(porDow, [1, 2, 3, 4, 5, 6, 7]),
      turno: pico(porTurno, ['Mañana', 'Tarde', 'Noche']),
    },
    ...vecinosYCambios(act, ant, p_zonas, CATEGORIAS),
    generado: new Date().toISOString(),
  }
}

const TABLAS = {
  categorias_alerta: CATEGORIAS.map((nombre) => ({ nombre })),
  cgm: zonasGeo.map(({ nombre, geojson }) => ({ nombre, geojson })),
}

// Plantillas de "Mi reporte" (como la tabla plantillas_reporte de la 0018: solo se agregan versiones).
const PLANTILLAS = [
  { id: 1, plantilla: "00000000-0000-4000-8000-000000000001", nombre: "Informe mensual para Seguridad", titulo: "Informe de seguridad", borrada: false,
    bloques: ["alertas.total", "tarima.total", "tarima.riesgo", "sirenas.online", "alertas.zonas", "tarima.comisarias", "alertas.evolucion"], creado_en: new Date().toISOString() },
]
function misPlantillas() {
  const ultimas = {}
  for (const p of PLANTILLAS) ultimas[p.plantilla] = p
  return Object.values(ultimas).filter((p) => !p.borrada).sort((a, b) => a.nombre.localeCompare(b.nombre))
    .map(({ plantilla, nombre, titulo, bloques, creado_en }) => ({ plantilla, nombre, titulo, bloques, guardada: creado_en }))
}

function consulta(tabla) {
  const p = new Proxy({}, {
    get(_, prop) {
      if (prop === "insert" && tabla === "plantillas_reporte") {
        return (fila) => ({ then: (ok) => setTimeout(() => { PLANTILLAS.push({ borrada: false, ...fila, id: PLANTILLAS.length + 1, creado_en: new Date().toISOString() }); ok({ data: null, error: null }) }, 300) })
      }
      // Los polígonos llegan después que el reporte (como puede pasar en la base real).
      if (prop === "then") return (ok) => setTimeout(() => ok({ data: TABLAS[tabla] ?? [], error: null }), tabla === "cgm" ? 1200 : 150)
      return () => p
    },
  })
  return p
}

// ── Vecinos y sirenas inventados (etapa 2) ──────────────────────────────────
// Imita reporte_vecinos(desde, hasta, zonas, comp_desde, comp_hasta) de la 0014.
function reporteVecinos({ p_desde, p_hasta, p_zonas, p_comp_desde }) {
  const zonas = [...ZONAS, 'Sin zona'].filter((z) => !p_zonas || p_zonas.includes(z))
  const dias = Math.round((aFecha(p_hasta) - aFecha(p_desde)) / 864e5) + 1
  const altasPorDia = 34
  const perfil = (escala, tono) => {
    const porZona = zonas.map((z) => {
      const n = Math.round((z === 'Sin zona' ? 1800 : VECINOS[z]) * escala * (0.8 + azar() * 0.4))
      return { zona: z, n, dni_escaneado: Math.round(n * tono) }
    }).sort((a, b) => b.n - a.n)
    const total = porZona.reduce((a, z) => a + z.n, 0)
    const parte = (f) => Math.round(total * f)
    const edades = escala < 1
      ? [['Menos de 18', 0.03], ['18 a 29', 0.24], ['30 a 44', 0.34], ['45 a 59', 0.22], ['60 a 74', 0.12], ['75 o más', 0.04], ['Sin dato', 0.01]]
      : [['Menos de 18', 0.01], ['18 a 29', 0.12], ['30 a 44', 0.3], ['45 a 59', 0.29], ['60 a 74', 0.19], ['75 o más', 0.08], ['Sin dato', 0.01]]
    return {
      total, dni_escaneado: parte(tono), por_zona: porZona,
      por_plataforma: [['Android', 0.83], ['iPhone', 0.12], ['Web', 0.001], ['Sin dato', 0.049]].map(([plataforma, f]) => ({ plataforma, n: parte(f) })),
      por_sexo: [['Femenino', 0.66], ['Masculino', 0.33], ['Sin dato', 0.01]].map(([sexo, f]) => ({ sexo, n: parte(f) })),
      por_categoria: [['Normal', 0.907], ['Violencia de género', 0.093], ['Sin dato', 0]].map(([categoria, f]) => ({ categoria, n: parte(f) })),
      por_edad: edades.map(([rango, f]) => ({ rango, n: parte(f), femenino: parte(f * 0.66), masculino: parte(f * 0.33) })),
    }
  }
  const altas = perfil(Math.min(1, (dias * altasPorDia) / 44000), 0.48)
  const registrados = perfil(1, 0.62)
  const porDia = dias <= 92
  const puntos = []
  for (let d = p_desde; d <= p_hasta; d = sumar(d, 1)) {
    const clave = porDia ? d : d.slice(0, 7)
    const n = Math.round(altasPorDia * (0.6 + azar() * 0.8))
    const ultimo = puntos[puntos.length - 1]
    if (ultimo && ultimo.clave === clave) ultimo.n += n
    else puntos.push({ clave, n })
  }
  return {
    periodo: { desde: p_desde, hasta: p_hasta, dias },
    comparacion: p_comp_desde ? { desde: p_comp_desde, hasta: p_hasta } : null,
    registrados, altas,
    altas_anterior: p_comp_desde ? Math.round(altas.total * 1.12) : null,
    registrados_al_inicio: registrados.total - altas.total,
    evolucion: { agrupado: porDia ? 'dia' : 'mes', puntos },
    inactivos: 1333,
    sincronizado: new Date(Date.now() - 5 * 3600e3).toISOString(),
    generado: new Date().toISOString(),
  }
}

const centro = (z) => {
  const pts = (z.geojson.type === 'Polygon' ? z.geojson.coordinates : z.geojson.coordinates.flat()).flat()
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]
}
const SIRENAS = Array.from({ length: 1040 }, (_, i) => {
  const z = zonasGeo[[0, 1, 2, 3, 3, 4, 5, 6, 7, 8, 8, 9, 10, 11, 12, 13][Math.floor(azar() * 16)]]
  const [lng, lat] = centro(z)
  const online = azar() > 0.06
  return {
    id: `s${i}`, chip: `AV-${String(10000 + i)}`, modelo: azar() > 0.2 ? 'Avatis' : 'NAC', zona: z.nombre,
    direccion: `Calle ${Math.floor(azar() * 400)} ${Math.floor(azar() * 3000)}`,
    lat: lat + (azar() - 0.5) * 0.012, lng: lng + (azar() - 0.5) * 0.014, online,
    desde: new Date(Date.now() - (online ? 30 : azar() * 90) * 3600e3).toISOString(),
    error_sd: !online && azar() > 0.7, error_actualizacion: false,
  }
})
const reporteSirenas = () => ({
  sirenas: SIRENAS.map((s) => ({ ...s })),
  inactivas: 4,
  disponibilidad: {
    desde: new Date(Date.now() - 7 * 86400e3).toISOString(),
    general: 94.3,
    por_zona: ZONAS.map((z) => ({ zona: z, porcentaje: Math.round((88 + azar() * 11) * 10) / 10 })),
  },
  sincronizado: new Date(Date.now() - 60e3).toISOString(),
  generado: new Date().toISOString(),
})

// ── Tarima inventada (etapa 3): imita reporte_tarima de la 0015 ─────────────
const CAT_TARIMA = [['Robo', 3, ['Moto', 'Auto', 'Via pública', 'Finca', 'Comercio', 'Tentativa'], 22], ['Hurto', 2, ['Moto', 'Auto', 'Via pública', 'Finca', 'Comercio', 'Escuela', 'Tentativa'], 14],
  ['Accidente de tránsito', 2, ['Daños materiales', 'Con lesiones'], 18], ['Conflicto', 2, ['Vecinal', 'Familiar', 'Pareja'], 12],
  ['Violencia', 4, ['Violencia de Género', 'Maltrato animal', 'Violencia Infantil', 'Violencia Familia'], 8], ['Heridos', 5, ['Arma de fuego', 'Arma blanca'], 3],
  ['Persecución', 3, ['Con aprehendido', 'Fugó'], 6], ['Obito', 5, ['Homicidio', 'Natural', 'Suicidio'], 2], ['Incendios', 3, ['Via pública', 'Comercio', 'Automotor', 'Finca', 'Escuela'], 4], ['Otros', 1, ['Otros'], 11]]
const COMISARIAS_T = [['Cria 1ra', 'Lomas de Zamora', 14], ['Cria 2da', 'Banfield', 10], ['Cria 3ra', 'Temperley', 11], ['Cria 4ta', 'Llavallol', 7], ['Cria 5ta', 'Villa Fiorito', 9],
  ['Cria 6ta', 'San José', 8], ['Cria 7ma', 'Villa Centenario', 7], ['Cria 8va', 'Temperley', 6], ['Cria 9na', 'Parque Barón', 6], ['Cria 10ma', 'Ingeniero Budge', 7],
  ['Dto Turdera', 'Turdera', 3], ['Dto Banfield', 'Banfield', 4], ['Dto Villa Rita', 'Santa Marta', 3]]
const NOVEDADES = []
for (let f = '2025-03-10'; f <= hoy; f = sumar(f, 1)) {
  const cantidad = Math.round(14 + azar() * 16 + (esFinde(f) ? 5 : 0))
  for (let i = 0; i < cantidad; i++) {
    const [categoria, riesgo, subs] = elegir(CAT_TARIMA, CAT_TARIMA.map((c) => c[3]))
    const [comisaria, zona] = elegir(COMISARIAS_T, COMISARIAS_T.map((c) => c[2]))
    NOVEDADES.push({ fecha: f, hora: elegir([...Array(24).keys()], PESO_HORA), categoria, riesgo, subcategoria: subs[Math.floor(azar() * subs.length)], comisaria, zona,
      camara: f < '2025-09-01' ? null : azar() < 0.42 })
  }
}
function reporteTarima({ p_desde, p_hasta, p_categorias, p_comisarias, p_zonas, p_comp_desde, p_comp_hasta }) {
  const pasa = (x) => (!p_categorias || p_categorias.includes(x.categoria)) && (!p_comisarias || p_comisarias.includes(x.comisaria)) && (!p_zonas || p_zonas.includes(x.zona))
  const dias = []
  for (let f = p_desde; f <= p_hasta; f = sumar(f, 1)) dias.push({ fecha: f, finde: esFinde(f) })
  const act = NOVEDADES.filter((x) => x.fecha >= p_desde && x.fecha <= p_hasta && pasa(x)).map((x) => ({ ...x, finde: esFinde(x.fecha), dow: dow(x.fecha), turno: turno(x.hora, esFinde(x.fecha)) }))
  const ant = p_comp_desde ? NOVEDADES.filter((x) => x.fecha >= p_comp_desde && x.fecha <= p_comp_hasta && pasa(x)) : null
  const prom = (l) => (l.length ? Math.round((l.reduce((s, x) => s + x.riesgo, 0) / l.length) * 100) / 100 : null)
  const cam = (l) => ({ con_camara: l.filter((x) => x.camara).length, con_dato_camara: l.filter((x) => x.camara !== null).length })
  const nAnt = (k, v) => (ant ? ant.filter((x) => x[k] === v).length : null)
  const porDia = contar(act, 'fecha'), porHora = contar(act, 'hora'), porDow = contar(act, 'dow'), porTurno = contar(act, 'turno')
  const meses = {}
  dias.forEach((d) => { const m = d.fecha.slice(0, 7); meses[m] = meses[m] ?? { mes: m, n: 0, dias: 0 }; meses[m].dias++; meses[m].n += porDia[d.fecha] ?? 0 })
  const cats = CAT_TARIMA.filter(([c]) => !p_categorias || p_categorias.includes(c))
  const coms = COMISARIAS_T.filter(([c]) => !p_comisarias || p_comisarias.includes(c))
  const zonas = ZONAS.filter((z) => !p_zonas || p_zonas.includes(z))
  const pico = (obj, claves) => claves.filter((k) => obj[k]).sort((a, b) => obj[b] - obj[a])[0] ?? null
  let cambios = null
  if (ant) {
    const todos = [
      ...zonas.map((z) => ({ dimension: 'zona', nombre: z, n: act.filter((x) => x.zona === z).length, n_anterior: nAnt('zona', z) })),
      ...cats.map(([c]) => ({ dimension: 'categoria', nombre: c, n: act.filter((x) => x.categoria === c).length, n_anterior: nAnt('categoria', c) })),
      ...coms.map(([c]) => ({ dimension: 'comisaria', nombre: c, n: act.filter((x) => x.comisaria === c).length, n_anterior: nAnt('comisaria', c) })),
    ].map((c) => ({ ...c, diferencia: c.n - c.n_anterior })).filter((c) => Math.max(c.n, c.n_anterior) >= 5 && c.diferencia)
    cambios = { subas: todos.filter((c) => c.diferencia > 0).sort((a, b) => b.diferencia - a.diferencia).slice(0, 3), bajas: todos.filter((c) => c.diferencia < 0).sort((a, b) => a.diferencia - b.diferencia).slice(0, 3) }
  }
  return {
    periodo: { desde: p_desde, hasta: p_hasta, dias: dias.length, dias_habiles: dias.filter((d) => !d.finde).length, dias_finde: dias.filter((d) => d.finde).length },
    comparacion: p_comp_desde ? { desde: p_comp_desde, hasta: p_comp_hasta, dias: Math.round((aFecha(p_comp_hasta) - aFecha(p_comp_desde)) / 864e5) + 1 } : null,
    total: act.length, total_anterior: ant ? ant.length : null, promedio_diario: Math.round((act.length / dias.length) * 10) / 10,
    riesgo: { indice: prom(act), indice_anterior: ant ? prom(ant) : null },
    camara: { con: act.filter((x) => x.camara).length, sin: act.filter((x) => x.camara === false).length, sin_dato: act.filter((x) => x.camara === null).length,
      con_anterior: ant ? ant.filter((x) => x.camara).length : null, con_dato_anterior: ant ? ant.filter((x) => x.camara !== null).length : null },
    por_categoria: cats.map(([c, riesgo]) => {
      const l = act.filter((x) => x.categoria === c)
      return { categoria: c, riesgo, n: l.length, n_anterior: nAnt('categoria', c), ...cam(l),
        subcategorias: Object.entries(contar(l, 'subcategoria')).map(([subcategoria, n]) => ({ subcategoria, n })).sort((a, b) => b.n - a.n) }
    }),
    por_comisaria: coms.map(([c, zona]) => { const l = act.filter((x) => x.comisaria === c); return { comisaria: c, zona, n: l.length, n_anterior: nAnt('comisaria', c), ...cam(l), indice_riesgo: prom(l), por_categoria: contar(l, 'categoria') } }).sort((a, b) => b.n - a.n),
    por_zona: zonas.map((z) => { const l = act.filter((x) => x.zona === z); return { zona: z, n: l.length, n_anterior: nAnt('zona', z), ...cam(l), indice_riesgo: prom(l) } }).sort((a, b) => b.n - a.n),
    por_dia: dias.map((d) => ({ ...d, n: porDia[d.fecha] ?? 0, por_categoria: contar(act.filter((x) => x.fecha === d.fecha), 'categoria') })),
    por_mes: Object.values(meses),
    por_hora: [...Array(24).keys()].map((h) => ({ hora: h, n: porHora[h] ?? 0 })),
    por_dia_semana: [1, 2, 3, 4, 5, 6, 7].map((d) => ({ dow: d, n: porDow[d] ?? 0 })),
    calor: [1, 2, 3, 4, 5, 6, 7].map((d) => [...Array(24).keys()].map((h) => act.filter((x) => x.dow === d && x.hora === h).length)),
    por_turno: ['Mañana', 'Tarde', 'Noche'].map((t) => ({ turno: t, n: porTurno[t] ?? 0 })),
    habil_finde: [false, true].map((finde) => ({ grupo: finde ? 'Fin de semana y feriados' : 'Hábiles', dias: dias.filter((d) => d.finde === finde).length, n: act.filter((x) => x.finde === finde).length })),
    picos: { hora: pico(porHora, [...Array(24).keys()]), dow: pico(porDow, [1, 2, 3, 4, 5, 6, 7]), turno: pico(porTurno, ['Mañana', 'Tarde', 'Noche']) },
    cambios,
    generado: new Date().toISOString(),
  }
}
TABLAS.categorias_tarima = CAT_TARIMA.map(([nombre]) => ({ nombre }))
TABLAS.comisarias = COMISARIAS_T.map(([nombre]) => ({ nombre }))

// Realtime simulado: cada 4 segundos una sirena cambia de estado.
function canal() {
  let alCambio = null
  const c = {
    on: (_tipo, _filtro, fn) => { alCambio = fn; return c },
    subscribe: (fn) => {
      setTimeout(() => fn?.('SUBSCRIBED'), 300)
      c.intervalo = setInterval(() => {
        const s = SIRENAS[Math.floor(azar() * SIRENAS.length)]
        s.online = !s.online
        alCambio?.({ new: { novit_id: s.id, chip_id: s.chip, modelo: s.modelo, cgm: s.zona, direccion: s.direccion, lat: s.lat, lng: s.lng,
          online: s.online, activa: true, error_sd: false, error_actualizacion: false, ultima_vez_online: new Date().toISOString(), ultima_vez_offline: new Date().toISOString() } })
      }, 4000)
      return c
    },
  }
  return c
}

export const configuracionCompleta = true
export const supabase = {
  from: consulta,
  rpc: (nombre, params) => new Promise((ok) => setTimeout(() => ok({
    data: nombre === 'mis_plantillas' ? misPlantillas() : nombre === 'reporte_vecinos' ? reporteVecinos(params) : nombre === 'reporte_sirenas' ? reporteSirenas() : nombre === 'reporte_tarima' ? reporteTarima(params) : reporte(params),
    error: null,
  }), 400)),
  channel: canal,
  // Chat simulado: arma una respuesta de ejemplo con el reporte inventado del mes anterior.
  functions: {
    invoke: (_nombre, { body }) => new Promise((ok) => setTimeout(() => {
      const pregunta = body.mensajes[body.mensajes.length - 1].content.toLowerCase()
      const [a, m] = hoy.split('-').map(Number)
      const ini = `${m === 1 ? a - 1 : a}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}-01`
      const fin = sumar(`${hoy.slice(0, 8)}01`, -1)
      const r = reporte({ p_desde: ini, p_hasta: fin })
      const z = r.por_zona[0]
      if (body.analisis) {
        const t = reporteTarima({ p_desde: ini, p_hasta: fin, p_comp_desde: sumar(ini, -31), p_comp_hasta: sumar(ini, -1) })
        const c = t.por_comisaria[0]
        return ok({ data: { modo: 'analisis', respuesta: `## Resumen\nEntre el ${ini.split('-').reverse().join('/')} y el ${fin.split('-').reverse().join('/')} hubo **${t.total} novedades** (vista previa), con un índice de riesgo de **${String(t.riesgo.indice).replace('.', ',')}**.\n## Puntos críticos\n- **${c.comisaria}** concentra ${c.n} novedades.\n- La franja de las ${t.picos.hora} h es la de más actividad.\n- Solo el ${Math.round((t.camara.con / (t.camara.con + t.camara.sin)) * 100)} % de los hechos se vio por cámara.\n## Posibles causas\n- Podría deberse a mayor circulación en horario comercial (hipótesis a verificar).\n## Plan de acción\n1. **Alta**: reforzar la presencia en la zona de ${c.zona} entre las ${t.picos.hora} y las ${t.picos.hora + 2} h.\n2. **Media**: revisar la cobertura de cámaras de ${c.comisaria}.\n3. **Baja**: seguimiento semanal de Robo y Hurto.\n## Qué medir\n- Novedades de ${c.comisaria} y % vistas por cámara el mes siguiente.\nEstas acciones son sugerencias para evaluar con el equipo.`,
          consultas: [{ herramienta: 'consultar_tarima', desde: ini, hasta: fin, error: null }, { herramienta: 'consultar_tarima', desde: ini, hasta: fin, error: null }] }, error: null })
      }
      const respuesta = pregunta.includes('sirena')
        ? `Ahora hay **${SIRENAS.filter((s) => !s.online).length} sirenas offline** de ${SIRENAS.length} (vista previa).`
        : `Entre el ${ini.split('-').reverse().join('/')} y el ${fin.split('-').reverse().join('/')} hubo **${r.total.toLocaleString('es-AR')} alertas**.\n- La zona con más alertas fue **${z.zona}** (${z.n.toLocaleString('es-AR')}).\n- La categoría principal fue ${r.por_categoria.sort((x, y) => y.n - x.n)[0].categoria}.`
      ok({ data: { respuesta, consultas: [{ herramienta: pregunta.includes('sirena') ? 'consultar_sirenas' : 'consultar_alertas', desde: pregunta.includes('sirena') ? null : ini, hasta: fin, error: null }] }, error: null })
    }, 1200)),
  },
  removeChannel: (c) => clearInterval(c.intervalo),
  auth: { updateUser: async () => ({ error: null }), signInWithPassword: async () => ({ error: { message: 'Invalid login credentials' } }), signOut: async () => {} },
}
