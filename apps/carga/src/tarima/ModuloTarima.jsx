// Carga de novedades de Tarima: formulario con confirmación + lo cargado hoy y en el mes.
// Las reglas definitivas las aplica la base (privado.validar_tarima, migración 0007).
import { useState } from 'react'
import { Building, Cctv, CircleCheck, Hash, MapPin, Save, Video, VideoOff } from 'lucide-react'
import { ahoraAR, diaDeLaSemana, formatearFecha, formatearHora } from '@monitoreo/compartido/fechas.js'
import { CATEGORIAS_TARIMA, apariencia, opcionesCon } from '@monitoreo/compartido/apariencia.js'
import { buscarParecidos, useCargadoDelMes } from '../datos.js'
import { Control, FechaHora, Opciones, Seccion } from '../componentes/Campos.jsx'
import { Confirmacion } from '../componentes/Confirmacion.jsx'
import { CeldaIcono, Listado } from '../componentes/Listado.jsx'
import { useGuardado } from '../componentes/useGuardado.js'
import { avisoDeFecha, avisoDeParecidos, errorDeFechaHora } from '../componentes/avisos.js'

const OTROS = 'Otros'
const LARGO_MAXIMO_DETALLE = 500
const COLUMNAS_SQL =
  'id, fecha, horario, categoria, subcategoria, detalle, comisaria, cgm, se_ve_por_camara, numero_camara, anulada, motivo_anulacion'

const textoCamara = (f) => (f.se_ve_por_camara === null ? 'Sin dato' : f.se_ve_por_camara ? 'Sí' : 'No')

const COLUMNAS_LISTADO = [
  { titulo: 'Fecha', valor: (f) => formatearFecha(f.fecha) },
  { titulo: 'Hora', valor: (f) => formatearHora(f.horario) },
  { titulo: 'Categoría', valor: (f) => f.categoria, celda: (f) => <CeldaIcono mapa={CATEGORIAS_TARIMA} valor={f.categoria} /> },
  { titulo: 'Subcategoría', valor: (f) => f.subcategoria ?? '', soloCsv: true },
  { titulo: 'Detalle', valor: (f) => f.detalle ?? '', soloCsv: true },
  // En pantalla: subcategoría, o el detalle si es "Otros".
  {
    titulo: 'Subcategoría / detalle',
    soloPantalla: true,
    ajustable: true,
    valor: (f) => f.detalle ?? f.subcategoria ?? '',
    celda: (f) => (f.detalle ? <span title={f.detalle}>{f.detalle}</span> : f.subcategoria ?? ''),
  },
  { titulo: 'Comisaría', valor: (f) => f.comisaria },
  { titulo: 'Zona', valor: (f) => f.cgm ?? '', soloCsv: true },
  {
    titulo: 'Cámara',
    valor: textoCamara,
    celda: (f) =>
      f.se_ve_por_camara ? (
        <span className="celda-icono" style={{ '--c': 'var(--ok)' }}><Video size={16} /> {f.numero_camara || 'Sí'}</span>
      ) : (
        <span className="celda-icono"><VideoOff size={16} /> {textoCamara(f)}</span>
      ),
  },
  { titulo: 'N° cámara', valor: (f) => f.numero_camara ?? '', soloCsv: true },
]

// En pantalla se resumen columnas para que entre la tabla; el CSV lleva todo por separado.
const COLUMNAS_PANTALLA = COLUMNAS_LISTADO.filter((c) => !c.soloCsv)
const COLUMNAS_CSV = COLUMNAS_LISTADO.filter((c) => !c.soloPantalla)

const CAMARA = [
  { valor: true, texto: 'Sí, se ve', icono: Video, color: '#15803d' },
  { valor: false, texto: 'No se ve', icono: VideoOff, color: '#64748b' },
]

const formularioVacio = () => ({
  categoria: '',
  subcategoria: '',
  detalle: '',
  comisaria: '',
  seVe: null,
  camara: '',
  ...ahoraAR(),
})

function validar(v) {
  const errores = {}
  if (!v.categoria) errores.categoria = 'Elegí la categoría.'
  else if (v.categoria === OTROS && !v.detalle.trim()) errores.detalle = 'Describí brevemente qué pasó.'
  else if (v.categoria !== OTROS && !v.subcategoria) errores.detalle = 'Elegí la subcategoría.'
  if (!v.comisaria) errores.comisaria = 'Elegí la comisaría.'
  if (v.seVe === null) errores.camara = 'Indicá si se ve por cámara.'
  else if (v.seVe && !v.camara.trim()) errores.camara = 'Escribí el número de cámara.'
  const errorFecha = errorDeFechaHora(v.fecha, v.hora)
  if (errorFecha) errores.fecha = errorFecha
  return errores
}

export function ModuloTarima({ catalogos }) {
  const mes = useCargadoDelMes('tarima_novedades', COLUMNAS_SQL)
  const guardado = useGuardado('tarima_novedades', mes.recargar)
  const [v, setV] = useState(formularioVacio)
  const [errores, setErrores] = useState({})
  const [intentado, setIntentado] = useState(false)

  const esOtros = v.categoria === OTROS
  const subcategorias = catalogos.subcategorias.filter((s) => s.categoria === v.categoria).map((s) => s.nombre)
  const zona = catalogos.comisarias.find((c) => c.nombre === v.comisaria)?.cgm ?? ''
  const colorCategoria = v.categoria ? apariencia(CATEGORIAS_TARIMA, v.categoria).color : undefined

  function cambiar(cambios) {
    const nuevo = { ...v, ...cambios }
    if ('categoria' in cambios && cambios.categoria !== v.categoria) nuevo.subcategoria = ''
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

    const fila = {
      fecha: v.fecha,
      horario: v.hora,
      categoria: v.categoria,
      subcategoria: esOtros ? OTROS : v.subcategoria,
      detalle: esOtros ? v.detalle.trim() : null,
      comisaria: v.comisaria,
      se_ve_por_camara: v.seVe,
      numero_camara: v.seVe ? v.camara.trim() : null,
      // La zona la completa la base a partir de la comisaría.
    }
    const parecidos = buscarParecidos(mes.filas, fila, ['categoria', 'comisaria'])
    guardado.pedirConfirmacion({
      fila,
      ...apariencia(CATEGORIAS_TARIMA, v.categoria),
      resumen: [
        ['Categoría', v.categoria],
        esOtros ? ['Detalle', fila.detalle] : ['Subcategoría', fila.subcategoria],
        ['Comisaría', v.comisaria],
        ['Zona', zona || 'Sin zona asignada'],
        ['¿Se ve por cámara?', v.seVe ? `Sí, cámara ${fila.numero_camara}` : 'No'],
        ['Fecha', `${diaDeLaSemana(v.fecha)} ${formatearFecha(v.fecha)}`],
        ['Hora', v.hora],
      ],
      avisos: [
        avisoDeFecha(v.fecha),
        avisoDeParecidos(parecidos, (p) => `${p.categoria}, ${p.comisaria}`, 'novedad'),
      ].filter(Boolean),
      descripcion: `${v.categoria} · ${v.comisaria} · ${formatearFecha(v.fecha)} ${v.hora}`,
    })
  }

  async function confirmar() {
    if (await guardado.confirmar()) {
      setV(formularioVacio())
      setIntentado(false)
      setErrores({})
    }
  }

  const detalleHecho = esOtros ? Boolean(v.detalle.trim()) : Boolean(v.subcategoria)

  return (
    <div className="modulo modulo-ancho">
      <form className="tarjeta formulario" onSubmit={revisar} noValidate>
        <div className="formulario-cabecera">
          <span className="insignia" style={{ '--c': '#0891b2' }}><Cctv size={20} /></span>
          <div>
            <h2>Nueva novedad de Tarima</h2>
            <p>Completá los pasos; antes de guardar vas a ver un resumen.</p>
          </div>
        </div>
        <div className="formulario-cuerpo">
          <Seccion numero={1} titulo="Categoría" hecho={Boolean(v.categoria)} error={errores.categoria}>
            {(id) => (
              <Opciones
                opciones={opcionesCon(CATEGORIAS_TARIMA, catalogos.categoriasTarima)}
                valor={v.categoria}
                alCambiar={(categoria) => cambiar({ categoria })}
                etiquetadoPor={id}
              />
            )}
          </Seccion>

          <Seccion
            numero={2}
            titulo={esOtros ? 'Detalle' : 'Subcategoría'}
            hecho={detalleHecho}
            error={errores.detalle}
            extra={esOtros && <span className="nota">{v.detalle.length}/{LARGO_MAXIMO_DETALLE}</span>}
          >
            {(id) =>
              !v.categoria ? (
                <div className="pendiente">Elegí primero la categoría.</div>
              ) : esOtros ? (
                <>
                  <div className="control">
                    <textarea
                      aria-labelledby={id}
                      value={v.detalle}
                      maxLength={LARGO_MAXIMO_DETALLE}
                      placeholder="Qué pasó, en pocas palabras"
                      onChange={(e) => cambiar({ detalle: e.target.value })}
                    />
                  </div>
                  <span className="nota" style={{ display: 'block', marginTop: 6 }}>No escribas nombres, DNI ni domicilios.</span>
                </>
              ) : (
                <Opciones
                  variante="chip"
                  opciones={subcategorias.map((s) => ({ valor: s, texto: s, color: colorCategoria }))}
                  valor={v.subcategoria}
                  alCambiar={(subcategoria) => cambiar({ subcategoria })}
                  etiquetadoPor={id}
                />
              )
            }
          </Seccion>

          <Seccion numero={3} titulo="Comisaría" hecho={Boolean(v.comisaria)} error={errores.comisaria}>
            {(id) => (
              <>
                <Control icono={Building}>
                  <select aria-labelledby={id} value={v.comisaria} onChange={(e) => cambiar({ comisaria: e.target.value })}>
                    <option value="">Elegí una comisaría…</option>
                    {catalogos.comisarias.map((c) => <option key={c.nombre}>{c.nombre}</option>)}
                  </select>
                </Control>
                {zona && <span className="etiqueta-zona"><MapPin size={14} /> Zona {zona}</span>}
              </>
            )}
          </Seccion>

          <Seccion
            numero={4}
            titulo="¿Se ve por cámara?"
            hecho={v.seVe === false || (v.seVe === true && Boolean(v.camara.trim()))}
            error={errores.camara}
          >
            {(id) => (
              <>
                <Opciones variante="segmento" columnas={2} opciones={CAMARA} valor={v.seVe} alCambiar={(seVe) => cambiar({ seVe })} etiquetadoPor={id} />
                {v.seVe && (
                  <div style={{ marginTop: 10 }}>
                    <Control icono={Hash}>
                      <input
                        aria-label="Número de cámara"
                        placeholder="Número de cámara"
                        value={v.camara}
                        maxLength={50}
                        onChange={(e) => cambiar({ camara: e.target.value })}
                      />
                    </Control>
                  </div>
                )}
              </>
            )}
          </Seccion>

          <Seccion numero={5} titulo="Fecha y hora" hecho={Boolean(v.fecha && v.hora) && !errores.fecha} error={errores.fecha}>
            <FechaHora fecha={v.fecha} hora={v.hora} alCambiar={cambiar} />
          </Seccion>

          {guardado.guardado && (
            <p className="aviso aviso-ok" role="status"><CircleCheck size={18} /> <span><strong>Novedad guardada:</strong> {guardado.guardado}</span></p>
          )}
          <button className="boton boton-principal boton-grande boton-ancho">
            <Save size={18} /> Revisar y guardar
          </button>
        </div>
      </form>

      <Listado
        titulo="Novedades cargadas"
        prefijoArchivo="tarima"
        columnas={COLUMNAS_PANTALLA}
        columnasCsv={COLUMNAS_CSV}
        filas={mes.filas}
        error={mes.error}
        actualizando={mes.actualizando}
        alActualizar={mes.recargar}
        agrupar={{ campo: 'categoria', mapa: CATEGORIAS_TARIMA }}
      />

      {guardado.pendiente && (
        <Confirmacion
          titulo="¿Guardar esta novedad?"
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
