// Chat de datos: preguntas en lenguaje común sobre el reporte abierto. Habla con la función
// chat-datos (Supabase), que consulta los reportes con los permisos de quien pregunta.
//   · Responde solo sobre el módulo abierto (Alertas o Tarima), para no mezclar datos.
//   · Modo "Análisis": diagnóstico con puntos críticos y plan de acción (más lento, límite propio).
// La conversación vive solo en pantalla: no se guarda en ningún lado.
import { useEffect, useRef, useState } from 'react'
import { ArrowUp, CircleExclamationPoint, LoaderCircle, MessageCircleQuestion, RotateCcw, Sparkles, X } from 'lucide-react'
import { supabase } from '@monitoreo/compartido/supabase.js'
import { useSesion } from '@monitoreo/compartido/sesion.jsx'
import { formatearFecha } from '@monitoreo/compartido/fechas.js'

const NOMBRE_CONSULTA = {
  consultar_alertas: 'alertas',
  consultar_tarima: 'Tarima',
  consultar_vecinos: 'vecinos',
  consultar_sirenas: 'sirenas (ahora)',
}

const MODULOS = {
  alertas: {
    nombre: 'Alertas',
    alcance: 'alertas, vecinos registrados y sirenas',
    pregunta: [
      '¿Cuántas alertas hubo este mes y cómo vamos contra el mes pasado?',
      '¿Qué zona tuvo más alertas de Policía el mes pasado?',
      '¿Cuántas sirenas están offline ahora?',
      '¿Cuántos vecinos se registraron el mes pasado?',
    ],
    analisis: [
      'Analizá las alertas del mes pasado: puntos críticos y plan de acción',
      '¿Dónde y en qué horarios se concentran las alertas? Proponé acciones',
      '¿Qué zonas usan menos el sistema en proporción a sus vecinos y cómo mejorarlo?',
    ],
  },
  tarima: {
    nombre: 'Tarima',
    alcance: 'novedades de Tarima',
    pregunta: [
      '¿Qué comisaría tuvo más robos el mes pasado?',
      '¿Cómo vino el índice de riesgo este mes?',
      '¿Qué porcentaje de novedades se vio por cámara el mes pasado?',
    ],
    analisis: [
      'Analizá Tarima del mes pasado: puntos críticos y plan de acción',
      '¿Qué comisarías empeoraron y qué acciones recomendás?',
      '¿En qué franjas horarias y zonas se concentran los hechos de mayor riesgo?',
    ],
  },
}

/** Texto con títulos "## ", **negrita** y listas ("- " o "1. "), armado como elementos (sin HTML crudo). */
function Texto({ contenido }) {
  const negrita = (linea) =>
    linea.split(/(\*\*[^*]+\*\*)/g).map((parte, i) =>
      parte.startsWith('**') && parte.endsWith('**') ? <strong key={i}>{parte.slice(2, -2)}</strong> : parte,
    )
  const bloques = []
  let items = []
  let numerada = false
  const cerrarLista = () => {
    if (items.length) bloques.push(numerada ? <ol key={`l${bloques.length}`}>{items}</ol> : <ul key={`l${bloques.length}`}>{items}</ul>)
    items = []
  }
  contenido.split('\n').forEach((linea, i) => {
    const t = linea.trim()
    const vineta = /^[-*•]\s+/.test(t)
    const numero = /^\d+[.)]\s+/.test(t)
    if (vineta || numero) {
      if (items.length && numerada !== numero) cerrarLista()
      numerada = numero
      items.push(<li key={i}>{negrita(t.replace(/^([-*•]|\d+[.)])\s+/, ''))}</li>)
      return
    }
    cerrarLista()
    if (/^#{1,4}\s+/.test(t)) bloques.push(<h4 key={i}>{negrita(t.replace(/^#{1,4}\s+/, ''))}</h4>)
    else if (t) bloques.push(<p key={i}>{negrita(t)}</p>)
  })
  cerrarLista()
  return <>{bloques}</>
}

async function errorDeLaFuncion(error) {
  try {
    const cuerpo = await error.context?.json?.()
    if (cuerpo?.error) return cuerpo.error
  } catch { /* sin cuerpo */ }
  return /fetch|network/i.test(error?.message ?? '') ? 'No hay conexión con el servidor.' : 'El chat no pudo responder. Probá de nuevo.'
}

export function Chat({ modulo }) {
  const { perfil } = useSesion()
  const [abierto, setAbierto] = useState(false)
  const [analisis, setAnalisis] = useState(false)
  const [mensajes, setMensajes] = useState([])
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState(false)
  const [error, setError] = useState('')
  const final = useRef(null)
  const entrada = useRef(null)
  const m = MODULOS[modulo]

  // Al cambiar de módulo, la conversación arranca de cero (para no mezclar datos).
  useEffect(() => { setMensajes([]); setError('') }, [modulo])
  useEffect(() => { final.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [mensajes, pensando])
  useEffect(() => {
    if (!abierto) return
    entrada.current?.focus()
    const tecla = (e) => e.key === 'Escape' && setAbierto(false)
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [abierto])

  if (!m) return null

  async function enviar(pregunta) {
    const q = pregunta.trim()
    if (!q || pensando) return
    const nuevos = [...mensajes, { role: 'user', content: q, analisis }]
    setMensajes(nuevos)
    setTexto('')
    setError('')
    setPensando(true)
    const { data, error: e } = await supabase.functions.invoke('chat-datos', {
      body: { modulo, analisis, mensajes: nuevos.map(({ role, content }) => ({ role, content })) },
    })
    setPensando(false)
    if (e) {
      setError(await errorDeLaFuncion(e))
      return
    }
    setMensajes([...nuevos, { role: 'assistant', content: data.respuesta, consultas: data.consultas ?? [], analisis: data.modo === 'analisis' }])
  }

  return (
    <>
      {!abierto && (
        <button type="button" className="chat-boton no-imprimir" onClick={() => setAbierto(true)} aria-label={`Preguntar sobre ${m.nombre}`}>
          <MessageCircleQuestion size={20} /> <span>Preguntar</span>
        </button>
      )}
      {abierto && (
        <section className={`chat no-imprimir ${analisis ? 'chat-modo-analisis' : ''}`} role="dialog" aria-label={`Chat de datos de ${m.nombre}`}>
          <header className="chat-cabecera">
            <span className="insignia insignia-chica"><Sparkles size={16} /></span>
            <div>
              <strong>Preguntale a los datos · {m.nombre}</strong>
              <small>Solo sobre {m.alcance}</small>
            </div>
            {mensajes.length > 0 && (
              <button type="button" className="boton boton-texto boton-chico" onClick={() => { setMensajes([]); setError('') }} title="Empezar de nuevo">
                <RotateCcw size={15} />
              </button>
            )}
            <button type="button" className="boton boton-texto boton-chico" onClick={() => setAbierto(false)} title="Cerrar" aria-label="Cerrar">
              <X size={17} />
            </button>
          </header>

          <div className="chat-modo">
            <div className="segmento" role="tablist" aria-label="Tipo de pregunta">
              <button type="button" role="tab" aria-selected={!analisis} onClick={() => setAnalisis(false)}>Pregunta</button>
              <button type="button" role="tab" aria-selected={analisis} onClick={() => setAnalisis(true)}><Sparkles size={14} /> Análisis</button>
            </div>
            <small>{analisis ? 'Diagnóstico y plan de acción · tarda hasta un minuto' : 'Respuestas rápidas con cifras'}</small>
          </div>

          <div className="chat-mensajes" aria-live="polite">
            {mensajes.length === 0 && (
              <div className="chat-bienvenida">
                <p>
                  Hola{perfil?.nombre ? `, ${perfil.nombre.split(' ')[0]}` : ''}.{' '}
                  {analisis
                    ? 'En modo análisis reviso varios cortes de los datos y te propongo puntos críticos y un plan de acción. Por ejemplo:'
                    : 'Preguntame en palabras comunes. Por ejemplo:'}
                </p>
                <div className="chat-sugerencias">
                  {(analisis ? m.analisis : m.pregunta).map((s) => (
                    <button key={s} type="button" onClick={() => enviar(s)}>{s}</button>
                  ))}
                </div>
                <p className="nota">No tengo datos de personas (nombres, DNI, direcciones): solo totales y agrupaciones.</p>
              </div>
            )}
            {mensajes.map((x, i) => (
              <div key={i} className={`chat-mensaje ${x.role === 'user' ? 'chat-usuario' : 'chat-asistente'} ${x.analisis && x.role !== 'user' ? 'chat-analisis' : ''}`}>
                {x.role === 'user' ? <p>{x.analisis && <span className="chat-etiqueta">Análisis</span>}{x.content}</p> : <Texto contenido={x.content} />}
                {x.consultas?.length > 0 && (
                  <small className="chat-consultas">
                    Consultó: {x.consultas.map((c) => `${NOMBRE_CONSULTA[c.herramienta] ?? c.herramienta}${c.desde ? ` del ${formatearFecha(c.desde)} al ${formatearFecha(c.hasta)}` : ''}`).join(' · ')}
                  </small>
                )}
              </div>
            ))}
            {pensando && (
              <div className="chat-mensaje chat-asistente chat-pensando">
                <LoaderCircle size={16} className="girando" /> {analisis ? 'Analizando los datos (puede tardar hasta un minuto)…' : 'Consultando los datos…'}
              </div>
            )}
            {error && <p className="aviso aviso-error" role="alert"><CircleExclamationPoint size={17} /> {error}</p>}
            <div ref={final} />
          </div>

          <form className="chat-entrada" onSubmit={(e) => { e.preventDefault(); enviar(texto) }}>
            <textarea
              ref={entrada}
              rows={1}
              value={texto}
              maxLength={1000}
              placeholder={analisis ? 'Pedí un análisis…' : 'Escribí tu pregunta…'}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(texto) } }}
              aria-label="Pregunta"
            />
            <button className="boton boton-principal boton-icono" disabled={!texto.trim() || pensando} aria-label="Enviar">
              <ArrowUp size={18} />
            </button>
          </form>
          <p className="chat-pie">
            {analisis
              ? 'El plan es una sugerencia para evaluar con el equipo. Verificá las cifras en el reporte.'
              : 'Revisá en el reporte las cifras que vayas a usar en un informe.'}
          </p>
        </section>
      )}
    </>
  )
}
