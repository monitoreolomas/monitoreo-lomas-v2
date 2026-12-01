// Vista previa: reemplaza la conexión a Supabase por datos inventados (nada sale de la PC).
// Solo lo usa `npm run vista-previa`; la app real nunca carga este archivo.
import { hoyAR } from '../../../packages/compartido/src/fechas.js'

const ZONAS = ['Banfield', 'Ingeniero Budge', 'Llavallol', 'Lomas de Zamora', 'Parque Barón', 'San José', 'Santa Catalina',
  'Santa Marta', 'Temperley', 'Turdera', 'Villa Albertina', 'Villa Centenario', 'Villa Fiorito', 'Villa Lamadrid']
const COMISARIAS = [['Cria 1ra', 'Lomas de Zamora'], ['Cria 2da', 'Banfield'], ['Cria 3ra', 'Temperley'], ['Cria 4ta', 'Llavallol'],
  ['Cria 5ta', 'Villa Fiorito'], ['Cria 6ta', 'San José'], ['Cria 7ma', 'Villa Centenario'], ['Cria 8va', 'Temperley'],
  ['Cria 9na', 'Parque Barón'], ['Cria 10ma', 'Ingeniero Budge'], ['Dto Turdera', 'Turdera'], ['Dto Banfield', 'Banfield'],
  ['Dto Villa Rita', 'Santa Marta']]
const SUB = {
  Robo: ['Moto', 'Auto', 'Via pública', 'Finca', 'Comercio', 'Tentativa'],
  Hurto: ['Moto', 'Auto', 'Via pública', 'Finca', 'Comercio', 'Escuela', 'Tentativa'],
  'Accidente de tránsito': ['Daños materiales', 'Con lesiones'],
  Conflicto: ['Vecinal', 'Familiar', 'Pareja'],
  Violencia: ['Violencia de Género', 'Maltrato animal', 'Violencia Infantil', 'Violencia Familia'],
  Heridos: ['Arma de fuego', 'Arma blanca'],
  'Persecución': ['Con aprehendido', 'Fugó'],
  Obito: ['Homicidio', 'Natural', 'Suicidio'],
  Incendios: ['Via pública', 'Comercio', 'Automotor', 'Finca', 'Escuela'],
  Otros: ['Otros'],
}
const CAT_ALERTA = ['Sirena', 'Policía', 'Ambulancia', 'Bomberos', 'Violencia de Género']
const TIPOS = ['Sistema', 'WhatsApp', 'Botmarket']

// Números pseudoaleatorios fijos, para que la vista previa se vea siempre igual.
let semilla = 7
const azar = (n) => { semilla = (semilla * 16807) % 2147483647; return semilla % n }
const hoy = hoyAR()
const dia = (menos) => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - menos); return d.toISOString().slice(0, 10) }
const hora = () => `${String(azar(24)).padStart(2, '0')}:${String(azar(60)).padStart(2, '0')}:00`

const alertas = Array.from({ length: 46 }, (_, i) => ({
  id: 1000 - i,
  fecha: dia(i < 18 ? 0 : 1 + azar(Math.max(1, Number(hoy.slice(8)) - 1) || 1)),
  horario: hora(),
  tipo: TIPOS[azar(10) < 7 ? 0 : 1 + azar(2)],
  categoria: CAT_ALERTA[[0, 0, 0, 1, 1, 2, 3, 4][azar(8)]],
  cgm: ZONAS[azar(ZONAS.length)],
  anulada: i === 5,
  motivo_anulacion: i === 5 ? 'Duplicada' : null,
})).filter((a) => a.fecha >= hoy.slice(0, 8) + '01')

const categoriasTarima = Object.keys(SUB)
const tarima = Array.from({ length: 30 }, (_, i) => {
  const categoria = categoriasTarima[azar(categoriasTarima.length)]
  const [comisaria, cgm] = COMISARIAS[azar(COMISARIAS.length)]
  const seVe = azar(3) > 0
  return {
    id: 500 - i,
    fecha: dia(i < 12 ? 0 : 1 + azar(3)),
    horario: hora(),
    categoria,
    subcategoria: SUB[categoria][azar(SUB[categoria].length)],
    detalle: categoria === 'Otros' ? 'Alarma activada en comercio, sin novedad al llegar el móvil' : null,
    comisaria,
    cgm,
    se_ve_por_camara: seVe,
    numero_camara: seVe ? `LMZ ${String(azar(400)).padStart(3, '0')}` : null,
    anulada: false,
    motivo_anulacion: null,
  }
}).filter((t) => t.fecha >= hoy.slice(0, 8) + '01')

const recientes = (a, b) => (b.fecha + b.horario).localeCompare(a.fecha + a.horario)
alertas.sort(recientes)
tarima.sort(recientes)

const TABLAS = {
  cgm: ZONAS.map((nombre) => ({ nombre })),
  categorias_alerta: CAT_ALERTA.map((nombre) => ({ nombre })),
  comisarias: COMISARIAS.map(([nombre, cgm]) => ({ nombre, cgm })),
  categorias_tarima: categoriasTarima.map((nombre) => ({ nombre })),
  subcategorias_tarima: Object.entries(SUB).flatMap(([categoria, s]) => s.map((nombre) => ({ categoria, nombre }))),
  alertas,
  tarima_novedades: tarima,
}

function consulta(tabla) {
  const ops = []
  const p = new Proxy({}, {
    get(_, prop) {
      if (prop === 'then') {
        return (ok) => setTimeout(() => {
          if (ops[0]?.[0] === 'insert') {
            const fila = { id: Date.now(), anulada: false, motivo_anulacion: null, ...ops[0][1] }
            TABLAS[tabla].unshift(fila)
            return ok({ data: null, error: null })
          }
          const rango = ops.find(([o]) => o === 'range')
          const filas = TABLAS[tabla] ?? []
          ok({ data: rango ? filas.slice(rango[1], rango[2] + 1) : filas, error: null })
        }, 250)
      }
      return (...args) => { ops.push([prop, ...args]); return p }
    },
  })
  return p
}

export const configuracionCompleta = true
export const supabase = {
  from: consulta,
  rpc: async () => ({ error: null }),
  auth: { updateUser: async () => ({ error: null }), signInWithPassword: async () => ({ error: { message: 'Invalid login credentials' } }), signOut: async () => {} },
}
