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

function consulta(tabla) {
  const p = new Proxy({}, {
    get(_, prop) {
      // Los polígonos llegan después que el reporte (como puede pasar en la base real).
      if (prop === "then") return (ok) => setTimeout(() => ok({ data: TABLAS[tabla] ?? [], error: null }), tabla === "cgm" ? 1200 : 150)
      return () => p
    },
  })
  return p
}

export const configuracionCompleta = true
export const supabase = {
  from: consulta,
  rpc: (nombre, params) => new Promise((ok) => setTimeout(() => ok({ data: reporte(params), error: null }), 400)),
  auth: { updateUser: async () => ({ error: null }), signInWithPassword: async () => ({ error: { message: 'Invalid login credentials' } }), signOut: async () => {} },
}
