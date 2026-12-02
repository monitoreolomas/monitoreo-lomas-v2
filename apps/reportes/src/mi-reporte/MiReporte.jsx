// "Mi reporte": cada usuario arma su propio reporte con los indicadores y gráficos que
// necesita (de los módulos que puede ver), lo guarda como plantilla y lo descarga en PDF.
// La plantilla guarda solo qué bloques y en qué orden; el período se elige al usarla.
// Plantillas: tabla plantillas_reporte (migración 0018), solo se agregan versiones.
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowDown, ArrowLeft, ArrowUp, ChartNoAxesColumn, Eye, CircleCheck, CircleExclamationPoint, FilePlus2, Gauge, LayoutDashboard, LoaderCircle,
  PencilRuler, Plus, Save, Trash2, X,
} from 'lucide-react'
import { supabase } from '@monitoreo/compartido/supabase.js'
import { useSesion } from '@monitoreo/compartido/sesion.jsx'
import { mensajeDeError } from '@monitoreo/compartido/errores.js'
import { puede } from '@monitoreo/compartido/roles.js'
import { calcularPeriodo } from '@monitoreo/compartido/periodos.js'
import { formatearFecha } from '@monitoreo/compartido/fechas.js'
import { fechaHoraAR } from '@monitoreo/compartido/formatos.js'
import { useCatalogosReporte, useFuncion } from '../datos.js'
import { SelectorPeriodo } from '../filtros/Filtros.jsx'
import { SinDatos } from '../graficos/base.jsx'
import { Indicador } from '../graficos/Indicador.jsx'
import { BotonPdf, EncabezadoImpresion } from '../impresion.jsx'
import { resumirSirenas } from '../alertas/ReporteSirenas.jsx'
import { BLOQUE, CATALOGO, FUENTES, actualizarBloques, parametrosDe } from './catalogo.jsx'

const VACIA = { plantilla: null, nombre: '', titulo: '', bloques: [] }
const mismoContenido = (a, b) => a.nombre === b.nombre && a.titulo === b.titulo && JSON.stringify(a.bloques) === JSON.stringify(b.bloques)

function usePlantillas() {
  const [estado, setEstado] = useState({ lista: null, error: '' })
  const cargar = useCallback(
    () =>
      supabase.rpc('mis_plantillas').then(({ data, error }) => {
        setEstado(error ? { lista: [], error: mensajeDeError(error) } : { lista: data ?? [], error: '' })
        return data ?? []
      }),
    [],
  )
  useEffect(() => { cargar() }, [cargar])
  return { ...estado, cargar }
}

export function MiReporte() {
  const { perfil } = useSesion()
  const { catalogos } = useCatalogosReporte()
  const plantillas = usePlantillas()
  const fuentes = useMemo(() => Object.keys(FUENTES).filter((f) => puede(perfil.rol, FUENTES[f].permiso)), [perfil.rol])

  const [borrador, setBorrador] = useState(VACIA)
  const [guardada, setGuardada] = useState(VACIA)
  const [editando, setEditando] = useState(true)
  const [previa, setPrevia] = useState(false) // vista previa del PDF
  const [aviso, setAviso] = useState(null) // { tipo: 'ok' | 'error', texto }
  const [guardando, setGuardando] = useState(false)
  const [f, setF] = useState({ preset: 'mes_anterior', personalizado: { desde: '', hasta: '' } })
  const periodo = useMemo(() => calcularPeriodo(f.preset, f.personalizado), [f.preset, f.personalizado])

  // Al entrar se abre la primera plantilla guardada (si hay).
  const [abierta, setAbierta] = useState(false)
  useEffect(() => {
    if (abierta || !plantillas.lista) return
    setAbierta(true)
    if (plantillas.lista.length) abrir(plantillas.lista[0])
  }, [plantillas.lista]) // eslint-disable-line react-hooks/exhaustive-deps

  function abrir(p) {
    const contenido = p ? { plantilla: p.plantilla, nombre: p.nombre, titulo: p.titulo ?? '', bloques: actualizarBloques(p.bloques) } : VACIA
    setBorrador(contenido)
    setGuardada(contenido)
    setAviso(null)
    setEditando(!p || !p.bloques.length)
  }

  // Solo bloques que existen en el catálogo y que este usuario puede ver.
  const bloques = borrador.bloques.filter((id) => BLOQUE[id] && fuentes.includes(BLOQUE[id].fuente))
  const omitidos = borrador.bloques.length - bloques.length
  const usadas = new Set(bloques.map((id) => BLOQUE[id].fuente))
  const pedir = (fuente) => (periodo && usadas.has(fuente) ? parametrosDe(fuente, periodo) : null)
  const datos = {
    alertas: useFuncion('reporte_alertas', pedir('alertas')),
    vecinos: useFuncion('reporte_vecinos', pedir('vecinos')),
    sirenas: useFuncion('reporte_sirenas', usadas.has('sirenas') ? {} : null),
    tarima: useFuncion('reporte_tarima', pedir('tarima')),
  }
  const sirenas = useMemo(() => (datos.sirenas.datos ? { r: datos.sirenas.datos, resumen: resumirSirenas(datos.sirenas.datos.sirenas) } : null), [datos.sirenas.datos])
  const de = (fuente) => (fuente === 'sirenas' ? sirenas : datos[fuente].datos)
  const errores = [...usadas].map((u) => datos[u].error).filter(Boolean)
  const listo = periodo && [...usadas].every((u) => de(u))
  const recargando = [...usadas].some((u) => datos[u].cargando)

  const cambiar = (c) => { setBorrador((b) => ({ ...b, ...c })); setAviso(null) }
  const alternar = (id) => cambiar({ bloques: borrador.bloques.includes(id) ? borrador.bloques.filter((x) => x !== id) : [...borrador.bloques, id] })
  const mover = (i, paso) => {
    const lista = [...bloques]
    const j = i + paso
    if (j < 0 || j >= lista.length) return
    ;[lista[i], lista[j]] = [lista[j], lista[i]]
    cambiar({ bloques: lista })
  }
  const sinGuardar = !mismoContenido(borrador, guardada)

  async function guardar(comoNueva = false) {
    const nombre = borrador.nombre.trim()
    if (!nombre) return setAviso({ tipo: 'error', texto: 'Poné un nombre a la plantilla (por ejemplo, "Informe mensual para Seguridad").' })
    if (!bloques.length) return setAviso({ tipo: 'error', texto: 'Agregá al menos un indicador o gráfico.' })
    setGuardando(true)
    const plantilla = comoNueva || !borrador.plantilla ? crypto.randomUUID() : borrador.plantilla
    const fila = { plantilla, nombre, titulo: borrador.titulo.trim(), bloques }
    const { error } = await supabase.from('plantillas_reporte').insert(fila)
    setGuardando(false)
    if (error) return setAviso({ tipo: 'error', texto: mensajeDeError(error) })
    await plantillas.cargar()
    const contenido = { ...fila, titulo: fila.titulo }
    setBorrador(contenido)
    setGuardada(contenido)
    setAviso({ tipo: 'ok', texto: comoNueva ? `Se guardó como una plantilla nueva: "${nombre}".` : `Plantilla "${nombre}" guardada.` })
  }

  async function borrar() {
    if (!borrador.plantilla || !window.confirm(`¿Borrar la plantilla "${guardada.nombre}"? No se puede deshacer desde la app.`)) return
    setGuardando(true)
    const { error } = await supabase.from('plantillas_reporte').insert({ plantilla: borrador.plantilla, nombre: guardada.nombre, titulo: guardada.titulo, bloques: guardada.bloques, borrada: true })
    setGuardando(false)
    if (error) return setAviso({ tipo: 'error', texto: mensajeDeError(error) })
    const lista = await plantillas.cargar()
    abrir(lista[0] ?? null)
    setAviso({ tipo: 'ok', texto: `Plantilla "${guardada.nombre}" borrada.` })
  }

  const titulo = borrador.titulo.trim() || borrador.nombre.trim() || 'Mi reporte'
  const conSirenas = usadas.has('sirenas')

  return (
    <div className="reporte mi-reporte">
      <div className="titulo-pagina">
        <span className="insignia insignia-grande" style={{ '--c': 'var(--acento)' }}><LayoutDashboard size={26} /></span>
        <div>
          <h1>{previa ? 'Vista previa del PDF' : 'Mi reporte'}</h1>
          <p>
            {previa
              ? 'Así va a salir el PDF (hoja A4 apaisada). La división en hojas la hace el navegador al descargarlo.'
              : 'Elegí los indicadores y gráficos que necesitás, guardalo como plantilla y descargalo en PDF.'}
          </p>
        </div>
        <div className="mr-botones-titulo">
          {previa ? (
            <button type="button" className="boton boton-secundario" onClick={() => setPrevia(false)}><ArrowLeft size={17} /> Volver al armado</button>
          ) : (
            bloques.length > 0 && <button type="button" className="boton boton-secundario" onClick={() => setPrevia(true)} disabled={!listo}><Eye size={17} /> Vista previa</button>
          )}
          {listo && bloques.length > 0 && <BotonPdf titulo={titulo} />}
        </div>
      </div>

      {/* El período va arriba de todo: define todos los números del reporte. */}
      <div className="filtros no-imprimir" role="search" aria-label="Período del reporte">
        <span className="mr-etiqueta-periodo">Período del reporte</span>
        <SelectorPeriodo preset={f.preset} personalizado={f.personalizado} periodo={periodo} alCambiar={(c) => setF({ ...f, ...c })} />
        {recargando && listo && <span className="nota filtro-cargando"><LoaderCircle size={15} className="girando" /> Actualizando…</span>}
      </div>
      {f.preset === 'personalizado' && !periodo && (
        <p className="aviso aviso-alerta"><CircleExclamationPoint size={18} /> Elegí las dos fechas (la primera no puede ser posterior a la segunda).</p>
      )}

      {!previa && (
        <>

      <section className="tarjeta mr-editor no-imprimir" aria-label="Armar el reporte">
        <div className="mr-cabecera">
          <label className="campo mr-campo">
            <span>Plantilla</span>
            <div className="control">
              <select
                value={borrador.plantilla ?? ''}
                onChange={(e) => {
                  if (sinGuardar && !window.confirm('Hay cambios sin guardar. ¿Abrir otra plantilla igual?')) return
                  abrir(plantillas.lista.find((p) => p.plantilla === e.target.value) ?? null)
                }}
                disabled={!plantillas.lista}
              >
                <option value="">+ Nueva plantilla</option>
                {(plantillas.lista ?? []).map((p) => <option key={p.plantilla} value={p.plantilla}>{p.nombre}</option>)}
              </select>
            </div>
          </label>
          <label className="campo mr-campo">
            <span>Nombre de la plantilla</span>
            <div className="control"><input value={borrador.nombre} maxLength={80} placeholder="Ej.: Informe mensual para Seguridad" onChange={(e) => cambiar({ nombre: e.target.value })} /></div>
          </label>
          <label className="campo mr-campo">
            <span>Título en el PDF <small className="nota">(opcional)</small></span>
            <div className="control"><input value={borrador.titulo} maxLength={120} placeholder={borrador.nombre || 'Mi reporte'} onChange={(e) => cambiar({ titulo: e.target.value })} /></div>
          </label>
          <div className="mr-acciones">
            <button type="button" className="boton boton-principal" onClick={() => guardar(false)} disabled={guardando || (!sinGuardar && !!borrador.plantilla)}>
              {guardando ? <LoaderCircle size={16} className="girando" /> : <Save size={16} />} {borrador.plantilla ? 'Guardar cambios' : 'Guardar plantilla'}
            </button>
            {borrador.plantilla && (
              <>
                <button type="button" className="boton boton-secundario" onClick={() => guardar(true)} disabled={guardando} title="Guardar una copia con otro nombre">
                  <FilePlus2 size={16} /> Guardar como nueva
                </button>
                <button type="button" className="boton boton-texto mr-borrar" onClick={borrar} disabled={guardando}>
                  <Trash2 size={16} /> Borrar
                </button>
              </>
            )}
            <button type="button" className="boton boton-texto" onClick={() => setEditando(!editando)} aria-expanded={editando}>
              <PencilRuler size={16} /> {editando ? 'Ocultar el armado' : 'Elegir indicadores y gráficos'}
            </button>
          </div>
        </div>

        {aviso && (
          <p className={`aviso ${aviso.tipo === 'ok' ? 'aviso-ok' : 'aviso-error'}`} role={aviso.tipo === 'ok' ? 'status' : 'alert'}>
            {aviso.tipo === 'ok' ? <CircleCheck size={17} /> : <CircleExclamationPoint size={17} />} {aviso.texto}
          </p>
        )}
        {plantillas.error && <p className="aviso aviso-error" role="alert"><CircleExclamationPoint size={17} /> No se pudieron leer tus plantillas: {plantillas.error}</p>}
        {sinGuardar && !aviso && borrador.bloques.length > 0 && <p className="nota mr-estado">Hay cambios sin guardar.</p>}
        {omitidos > 0 && <p className="nota mr-estado">{omitidos} {omitidos === 1 ? 'bloque de esta plantilla ya no existe o no está disponible para tu usuario' : 'bloques de esta plantilla ya no existen o no están disponibles para tu usuario'}.</p>}

        {editando && (
          <div className="mr-columnas">
            <Catalogo fuentes={fuentes} elegidos={bloques} alAlternar={alternar} />
            <Orden bloques={bloques} alMover={mover} alQuitar={alternar} />
          </div>
        )}
      </section>

        </>
      )}

      <div className={previa ? 'previa-marco' : undefined}>
      <div className={previa ? 'hoja-previa' : undefined}>
      <EncabezadoImpresion
        titulo={titulo}
        detalle={[
          periodo && [...usadas].some((u) => FUENTES[u].conPeriodo) &&
            `Período: ${formatearFecha(periodo.desde)} al ${formatearFecha(periodo.hasta)}${periodo.comparacion ? ` · comparado con ${formatearFecha(periodo.comparacion.desde)} al ${formatearFecha(periodo.comparacion.hasta)}` : ''}`,
          conSirenas && sirenas && `Sirenas: estado al ${fechaHoraAR(new Date().toISOString())}`,
          'Todo el municipio, sin filtros. Las cargas anuladas no se cuentan.',
        ]}
      />

      {errores.map((e) => <p key={e} className="aviso aviso-error" role="alert"><CircleExclamationPoint size={18} /> {e}</p>)}

      {!bloques.length ? (
        <SinDatos texto="Todavía no elegiste indicadores ni gráficos. Tocá “Elegir indicadores y gráficos” y sumá los que necesites." />
      ) : !listo ? (
        periodo && !errores.length && <div className="vacio"><LoaderCircle size={28} className="girando" /> Calculando el reporte…</div>
      ) : (
        <div className={`reporte-cuerpo mr-cuerpo ${recargando ? 'recargando' : ''}`}>
          {agrupar(bloques).map((g) =>
            g.tipo === 'indicador' ? (
              <div key={g.ids[0]} className="indicadores mr-indicadores">
                {g.ids.map((id) => {
                  const b = BLOQUE[id]
                  const props = b.props(de(b.fuente))
                  return <Indicador key={id} {...props} principal={false} etiqueta={`${FUENTES[b.fuente].corto} · ${props.etiqueta}`} />
                })}
              </div>
            ) : (
              <div key={g.ids[0]} className="reporte-grilla mr-grilla">
                {g.ids.map((id) => {
                  const b = BLOQUE[id]
                  return <Fragment key={id}>{b.render(de(b.fuente), { zonas: catalogos?.zonas ?? [] })}</Fragment>
                })}
              </div>
            ),
          )}
        </div>
      )}
      </div>
      </div>
    </div>
  )
}

/** Agrupa bloques consecutivos del mismo tipo: los indicadores van en una fila, los gráficos en la grilla. */
function agrupar(ids) {
  const grupos = []
  for (const id of ids) {
    const tipo = BLOQUE[id].tipo
    const ultimo = grupos[grupos.length - 1]
    if (ultimo?.tipo === tipo) ultimo.ids.push(id)
    else grupos.push({ tipo, ids: [id] })
  }
  return grupos
}

// Primero todos los indicadores y después todos los gráficos; dentro de cada uno, por módulo
// (con su ícono y color) para distinguir de dónde sale cada bloque.
function Catalogo({ fuentes, elegidos, alAlternar }) {
  return (
    <div className="mr-catalogo">
      {[
        { tipo: 'indicador', titulo: 'Indicadores', icono: Gauge, clase: 'mr-chips' },
        { tipo: 'grafico', titulo: 'Gráficos', icono: ChartNoAxesColumn, clase: 'mr-lista' },
      ].map((t) => (
        <section key={t.tipo} className="mr-seccion-tipo" aria-label={t.titulo}>
          <h3 className="mr-titulo-columna"><t.icono size={17} /> {t.titulo}</h3>
          {fuentes.map((fuente) => {
            const F = FUENTES[fuente]
            const lista = CATALOGO.filter((b) => b.fuente === fuente && b.tipo === t.tipo)
            if (!lista.length) return null
            return (
              <div key={fuente} className="mr-grupo" style={{ '--c': F.color }}>
                <h4 className="mr-fuente-titulo"><span className="insignia insignia-mini" style={{ '--c': F.color }}><F.icono size={13} /></span> {F.titulo}</h4>
                <div className={t.clase}>
                  {lista.map((b) => {
                    const elegido = elegidos.includes(b.id)
                    return (
                      <button key={b.id} type="button" className={`mr-opcion ${elegido ? 'elegida' : ''}`} aria-pressed={elegido} onClick={() => alAlternar(b.id)} title={b.detalle ?? b.titulo}>
                        {elegido ? <CircleCheck size={15} /> : <Plus size={15} />}
                        <span>
                          {b.titulo}
                          {b.detalle && <small>{b.detalle}</small>}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}

function Orden({ bloques, alMover, alQuitar }) {
  return (
    <div className="mr-orden">
      <h3 className="mr-titulo-columna">En tu reporte <span className="contador">{bloques.length}</span></h3>
      {!bloques.length ? (
        <p className="nota">Tocá los indicadores y gráficos de la izquierda para sumarlos. Después podés cambiar el orden.</p>
      ) : (
        <>
          <ol className="mr-elegidos">
            {bloques.map((id, i) => {
              const b = BLOQUE[id]
              const F = FUENTES[b.fuente]
              return (
                <li key={id}>
                  <span className="mr-numero">{i + 1}</span>
                  <span className="insignia insignia-chica" style={{ '--c': F.color }}>{b.tipo === 'indicador' ? <Gauge size={14} /> : <ChartNoAxesColumn size={14} />}</span>
                  <span className="mr-elegido-texto">
                    {b.titulo}
                    <small>{F.corto} · {b.tipo === 'indicador' ? 'indicador' : 'gráfico'}</small>
                  </span>
                  <span className="mr-botones">
                    <button type="button" className="boton boton-texto boton-icono-chico" onClick={() => alMover(i, -1)} disabled={i === 0} aria-label={`Subir ${b.titulo}`} title="Subir"><ArrowUp size={15} /></button>
                    <button type="button" className="boton boton-texto boton-icono-chico" onClick={() => alMover(i, 1)} disabled={i === bloques.length - 1} aria-label={`Bajar ${b.titulo}`} title="Bajar"><ArrowDown size={15} /></button>
                    <button type="button" className="boton boton-texto boton-icono-chico" onClick={() => alQuitar(id)} aria-label={`Quitar ${b.titulo}`} title="Quitar"><X size={15} /></button>
                  </span>
                </li>
              )
            })}
          </ol>
          <p className="nota">Los indicadores seguidos se muestran en una misma fila; los gráficos, uno al lado del otro cuando entran.</p>
        </>
      )}
    </div>
  )
}
