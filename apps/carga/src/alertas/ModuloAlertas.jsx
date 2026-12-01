// Carga de alertas: formulario con confirmación + lo cargado hoy y en el mes.
import { useState } from 'react'
import { BellRing, CircleCheck, MapPin, Save } from 'lucide-react'
import { ahoraAR, formatearFecha, formatearHora, diaDeLaSemana } from '@monitoreo/compartido/fechas.js'
import { CATEGORIAS_ALERTA, TIPOS_ALERTA, apariencia, opcionesCon } from '@monitoreo/compartido/apariencia.js'
import { buscarParecidos, useCargadoDelMes } from '../datos.js'
import { Control, FechaHora, Opciones, Seccion } from '../componentes/Campos.jsx'
import { Confirmacion } from '../componentes/Confirmacion.jsx'
import { CeldaIcono, Listado } from '../componentes/Listado.jsx'
import { useGuardado } from '../componentes/useGuardado.js'
import { avisoDeFecha, avisoDeParecidos, errorDeFechaHora } from '../componentes/avisos.js'

// Los tres tipos están fijos en la base (check de la tabla alertas).
const TIPOS = opcionesCon(TIPOS_ALERTA, ['Sistema', 'WhatsApp', 'Botmarket'])
const COLUMNAS_SQL = 'id, fecha, horario, tipo, categoria, cgm, anulada, motivo_anulacion'

const COLUMNAS_LISTADO = [
  { titulo: 'Fecha', valor: (f) => formatearFecha(f.fecha) },
  { titulo: 'Hora', valor: (f) => formatearHora(f.horario) },
  { titulo: 'Tipo', valor: (f) => f.tipo, celda: (f) => <CeldaIcono mapa={TIPOS_ALERTA} valor={f.tipo} /> },
  { titulo: 'Categoría', valor: (f) => f.categoria, celda: (f) => <CeldaIcono mapa={CATEGORIAS_ALERTA} valor={f.categoria} /> },
  { titulo: 'Zona', valor: (f) => f.cgm ?? 'Sin zona' },
]

const formularioVacio = (tipo = '') => ({ tipo, categoria: '', cgm: '', ...ahoraAR() })

function validar(v) {
  const errores = {}
  if (!v.tipo) errores.tipo = 'Elegí el tipo.'
  if (!v.categoria) errores.categoria = 'Elegí la categoría.'
  if (!v.cgm) errores.cgm = 'Elegí la zona.'
  const errorFecha = errorDeFechaHora(v.fecha, v.hora)
  if (errorFecha) errores.fecha = errorFecha
  return errores
}

export function ModuloAlertas({ catalogos }) {
  const mes = useCargadoDelMes('alertas', COLUMNAS_SQL)
  const guardado = useGuardado('alertas', mes.recargar)
  const [v, setV] = useState(() => formularioVacio())
  const [errores, setErrores] = useState({})
  const [intentado, setIntentado] = useState(false)

  function cambiar(cambios) {
    const nuevo = { ...v, ...cambios }
    setV(nuevo)
    guardado.limpiarGuardado()
    if (intentado) setErrores(validar(nuevo))
  }

  function revisar(e) {
    e.preventDefault()
    setIntentado(true)
    const encontrados = validar(v)
    setErrores(encontrados)
    if (Object.keys(encontrados).length) return

    const parecidos = buscarParecidos(mes.filas, { ...v, horario: v.hora }, ['categoria', 'cgm'])
    guardado.pedirConfirmacion({
      fila: { fecha: v.fecha, horario: v.hora, tipo: v.tipo, categoria: v.categoria, cgm: v.cgm },
      ...apariencia(CATEGORIAS_ALERTA, v.categoria),
      resumen: [
        ['Tipo', v.tipo],
        ['Categoría', v.categoria],
        ['Zona', v.cgm],
        ['Fecha', `${diaDeLaSemana(v.fecha)} ${formatearFecha(v.fecha)}`],
        ['Hora', v.hora],
      ],
      avisos: [
        avisoDeFecha(v.fecha),
        avisoDeParecidos(parecidos, (p) => `${p.categoria}, ${p.cgm ?? 'sin zona'}`, 'alerta'),
      ].filter(Boolean),
      descripcion: `${v.categoria} · ${v.cgm} · ${formatearFecha(v.fecha)} ${v.hora}`,
    })
  }

  // Después de guardar: formulario limpio, se conserva el tipo (suelen cargarse varias seguidas).
  async function confirmar() {
    if (await guardado.confirmar()) {
      setV(formularioVacio(v.tipo))
      setIntentado(false)
      setErrores({})
    }
  }

  return (
    <div className="modulo">
      <form className="tarjeta formulario" onSubmit={revisar} noValidate>
        <div className="formulario-cabecera">
          <span className="insignia" style={{ '--c': '#d97706' }}><BellRing size={20} /></span>
          <div>
            <h2>Nueva alerta</h2>
            <p>Completá los pasos; antes de guardar vas a ver un resumen.</p>
          </div>
        </div>
        <div className="formulario-cuerpo">
          <Seccion numero={1} titulo="Tipo" hecho={Boolean(v.tipo)} error={errores.tipo}>
            {(id) => (
              <Opciones variante="segmento" columnas={3} opciones={TIPOS} valor={v.tipo} alCambiar={(tipo) => cambiar({ tipo })} etiquetadoPor={id} />
            )}
          </Seccion>
          <Seccion numero={2} titulo="Categoría" hecho={Boolean(v.categoria)} error={errores.categoria}>
            {(id) => (
              <Opciones
                opciones={opcionesCon(CATEGORIAS_ALERTA, catalogos.categoriasAlerta)}
                valor={v.categoria}
                alCambiar={(categoria) => cambiar({ categoria })}
                etiquetadoPor={id}
              />
            )}
          </Seccion>
          <Seccion numero={3} titulo="Zona (CGM)" hecho={Boolean(v.cgm)} error={errores.cgm}>
            {(id) => (
              <Control icono={MapPin}>
                <select aria-labelledby={id} value={v.cgm} onChange={(e) => cambiar({ cgm: e.target.value })}>
                  <option value="">Elegí una zona…</option>
                  {catalogos.zonas.map((z) => <option key={z}>{z}</option>)}
                </select>
              </Control>
            )}
          </Seccion>
          <Seccion numero={4} titulo="Fecha y hora" hecho={Boolean(v.fecha && v.hora) && !errores.fecha} error={errores.fecha}>
            <FechaHora fecha={v.fecha} hora={v.hora} alCambiar={cambiar} />
          </Seccion>

          {guardado.guardado && (
            <p className="aviso aviso-ok" role="status"><CircleCheck size={18} /> <span><strong>Alerta guardada:</strong> {guardado.guardado}</span></p>
          )}
          <button className="boton boton-principal boton-grande boton-ancho">
            <Save size={18} /> Revisar y guardar
          </button>
        </div>
      </form>

      <Listado
        titulo="Alertas cargadas"
        prefijoArchivo="alertas"
        columnas={COLUMNAS_LISTADO}
        filas={mes.filas}
        error={mes.error}
        actualizando={mes.actualizando}
        alActualizar={mes.recargar}
        agrupar={{ campo: 'categoria', mapa: CATEGORIAS_ALERTA }}
      />

      {guardado.pendiente && (
        <Confirmacion
          titulo="¿Guardar esta alerta?"
          icono={guardado.pendiente.icono}
          color={guardado.pendiente.color}
          datos={guardado.pendiente.resumen}
          avisos={guardado.pendiente.avisos}
          error={guardado.error}
          guardando={guardado.guardando}
          alConfirmar={confirmar}
          alVolver={guardado.volver}
        />
      )}
    </div>
  )
}
