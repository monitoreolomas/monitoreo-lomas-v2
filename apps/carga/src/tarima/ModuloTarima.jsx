// Carga de novedades de Tarima: formulario con confirmación + lo cargado hoy y en el mes.
// Las reglas definitivas las aplica la base (privado.validar_tarima, migración 0007).
import { useState } from 'react'
import { ahoraAR, diaDeLaSemana, formatearFecha, formatearHora } from '@monitoreo/compartido/fechas.js'
import { buscarParecidos, useCargadoDelMes } from '../datos.js'
import { Campo, FechaHora, Opciones } from '../componentes/Campos.jsx'
import { Confirmacion } from '../componentes/Confirmacion.jsx'
import { Listado } from '../componentes/Listado.jsx'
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
  { titulo: 'Categoría', valor: (f) => f.categoria },
  { titulo: 'Subcategoría', valor: (f) => f.subcategoria ?? '' },
  { titulo: 'Detalle', valor: (f) => f.detalle ?? '', ajustable: true },
  { titulo: 'Comisaría', valor: (f) => f.comisaria },
  { titulo: 'Zona', valor: (f) => f.cgm ?? '' },
  { titulo: 'Por cámara', valor: textoCamara },
  { titulo: 'N° cámara', valor: (f) => f.numero_camara ?? '' },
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
  else if (v.categoria !== OTROS && !v.subcategoria) errores.subcategoria = 'Elegí la subcategoría.'
  if (!v.comisaria) errores.comisaria = 'Elegí la comisaría.'
  if (v.seVe === null) errores.seVe = 'Indicá si se ve por cámara.'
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

  const subcategorias = catalogos.subcategorias.filter((s) => s.categoria === v.categoria).map((s) => s.nombre)
  const zonaDeComisaria = (nombre) => catalogos.comisarias.find((c) => c.nombre === nombre)?.cgm ?? ''
  const zona = zonaDeComisaria(v.comisaria)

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

    const esOtros = v.categoria === OTROS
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
    const parecidos = buscarParecidos(mes.filas, { ...fila }, ['categoria', 'comisaria'])
    guardado.pedirConfirmacion({
      fila,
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

  return (
    <div className="modulo">
      <form className="tarjeta" onSubmit={revisar} noValidate>
        <h2>Nueva novedad de Tarima</h2>
        <Opciones
          titulo="Categoría"
          opciones={catalogos.categoriasTarima}
          valor={v.categoria}
          alCambiar={(categoria) => cambiar({ categoria })}
          error={errores.categoria}
        />
        {v.categoria === OTROS ? (
          <Campo
            titulo="Detalle"
            error={errores.detalle}
            ayuda={`Qué pasó, en pocas palabras (hasta ${LARGO_MAXIMO_DETALLE} caracteres). No escribas nombres, DNI ni domicilios.`}
          >
            <textarea
              value={v.detalle}
              maxLength={LARGO_MAXIMO_DETALLE}
              onChange={(e) => cambiar({ detalle: e.target.value })}
            />
          </Campo>
        ) : v.categoria ? (
          <Opciones
            titulo="Subcategoría"
            opciones={subcategorias}
            valor={v.subcategoria}
            alCambiar={(subcategoria) => cambiar({ subcategoria })}
            error={errores.subcategoria}
          />
        ) : null}
        <Campo titulo="Comisaría" error={errores.comisaria} ayuda={zona ? `Zona: ${zona}` : undefined}>
          <select value={v.comisaria} onChange={(e) => cambiar({ comisaria: e.target.value })}>
            <option value="">Elegí una comisaría…</option>
            {catalogos.comisarias.map((c) => <option key={c.nombre}>{c.nombre}</option>)}
          </select>
        </Campo>
        <Opciones
          titulo="¿Se ve por cámara?"
          opciones={[{ valor: true, texto: 'Sí' }, { valor: false, texto: 'No' }]}
          valor={v.seVe}
          alCambiar={(seVe) => cambiar({ seVe })}
          error={errores.seVe}
        />
        {v.seVe && (
          <Campo titulo="Número de cámara" error={errores.camara}>
            <input value={v.camara} maxLength={50} onChange={(e) => cambiar({ camara: e.target.value })} />
          </Campo>
        )}
        <FechaHora fecha={v.fecha} hora={v.hora} alCambiar={cambiar} error={errores.fecha} />
        {guardado.guardado && <p className="aviso aviso-ok" role="status">Guardada: {guardado.guardado}</p>}
        <button className="boton boton-principal boton-ancho">Revisar y guardar</button>
      </form>

      <Listado
        titulo="Novedades cargadas"
        prefijoArchivo="tarima"
        columnas={COLUMNAS_LISTADO}
        filas={mes.filas}
        error={mes.error}
        actualizando={mes.actualizando}
        alActualizar={mes.recargar}
      />

      {guardado.pendiente && (
        <Confirmacion
          titulo="¿Guardar esta novedad?"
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
