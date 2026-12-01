// Chat de datos: preguntas en lenguaje común sobre los reportes. Habla con la función
// chat-datos (Supabase), que consulta los reportes con los permisos de quien pregunta.
// La conversación vive solo en pantalla: no se guarda en ningún lado.
import { useEffect, useRef, useState } from 'react'
import { ArrowUp, CircleExclamationPoint, LoaderCircle, MessageCircleQuestion, RotateCcw, Sparkles, X } from 'lucide-react'
import { supabase } from '@monitoreo/compartido/supabase.js'
import { useSesion } from '@monitoreo/compartido/sesion.jsx'
import { puede } from '@monitoreo/compartido/roles.js'
import { formatearFecha } from '@monitoreo/compartido/fechas.js'

const NOMBRE_CONSULTA = {
  consultar_alertas: 'alertas',
  consultar_tarima: 'Tarima',
  consultar_vecinos: 'vecinos',
  consultar_sirenas: 'sirenas (ahora)',
}

function sugerencias(rol) {
  const s = []
  if (puede(rol, 'verReporteAlertas')) {
    s.push('¿Cuántas alertas hubo este mes y cómo vamos contra el mes pasado?', '¿Qué zona tuvo más alertas de Policía el mes pasado?', '¿Cuántas sirenas están offline ahora?')
  }
  if (puede(rol, 'verReporteTarima')) {
    s.push('¿Qué comisaría tuvo más robos el mes pasado?', '¿Cómo vino el índice de riesgo de Tarima este mes?')
  }
  return s.slice(0, 4)
}

/** Texto con **negrita** y listas con "- ", armado como elementos (sin HTML crudo). */
function Texto({ contenido }) {
  const negrita = (linea) =>
    linea.split(/(\*\*[^*]+\*\*)/g).map((parte, i) =>
      parte.startsWith('**') && parte.endsWith('**') ? <strong key={i}>{parte.slice(2, -2)}</strong> : parte,
    )
  const bloques = []
  let items = []
  const cerrarLista = () => {
    if (items.length) bloques.push(<ul key={`l${bloques.length}`}>{items}</ul>)
    items = []
  }
  contenido.split('\n').forEach((linea, i) => {
    const t = linea.trim()
    if (/^[-*•]\s+/.test(t)) items.push(<li key={i}>{negrita(t.replace(/^[-*•]\s+/, ''))}</li>)
    else {
      cerrarLista()
      if (t) bloques.push(<p key={i}>{negrita(t)}</p>)
    }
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

export function Chat() {
  const { perfil } = useSesion()
  const [abierto, setAbierto] = useState(false)
  const [mensajes, setMensajes] = useState([])
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState(false)
  const [error, setError] = useState('')
  const final = useRef(null)
  const entrada = useRef(null)

  useEffect(() => { final.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [mensajes, pensando])
  useEffect(() => {
    if (!abierto) return
    entrada.current?.focus()
    const tecla = (e) => e.key === 'Escape' && setAbierto(false)
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [abierto])

  async function enviar(pregunta) {
    const q = pregunta.trim()
    if (!q || pensando) return
    const nuevos = [...mensajes, { role: 'user', content: q }]
    setMensajes(nuevos)
    setTexto('')
    setError('')
    setPensando(true)
    const { data, error: e } = await supabase.functions.invoke('chat-datos', {
      body: { mensajes: nuevos.map(({ role, content }) => ({ role, content })) },
    })
    setPensando(false)
    if (e) {
      setError(await errorDeLaFuncion(e))
      return
    }
    setMensajes([...nuevos, { role: 'assistant', content: data.respuesta, consultas: data.consultas ?? [] }])
  }

  return (
    <>
      {!abierto && (
        <button type="button" className="chat-boton no-imprimir" onClick={() => setAbierto(true)} aria-label="Preguntar a los datos">
          <MessageCircleQuestion size={20} /> <span>Preguntar</span>
        </button>
      )}
      {abierto && (
        <section className="chat no-imprimir" role="dialog" aria-label="Chat de datos">
          <header className="chat-cabecera">
            <span className="insignia insignia-chica"><Sparkles size={16} /></span>
            <div>
              <strong>Preguntale a los datos</strong>
              <small>Responde con los totales de los reportes</small>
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

          <div className="chat-mensajes" aria-live="polite">
            {mensajes.length === 0 && (
              <div className="chat-bienvenida">
                <p>Hola{perfil?.nombre ? `, ${perfil.nombre.split(' ')[0]}` : ''}. Preguntame en palabras comunes. Por ejemplo:</p>
                <div className="chat-sugerencias">
                  {sugerencias(perfil?.rol).map((s) => (
                    <button key={s} type="button" onClick={() => enviar(s)}>{s}</button>
                  ))}
                </div>
                <p className="nota">No tengo datos de personas (nombres, DNI, direcciones): solo totales y agrupaciones.</p>
              </div>
            )}
            {mensajes.map((m, i) => (
              <div key={i} className={`chat-mensaje ${m.role === 'user' ? 'chat-usuario' : 'chat-asistente'}`}>
                {m.role === 'user' ? <p>{m.content}</p> : <Texto contenido={m.content} />}
                {m.consultas?.length > 0 && (
                  <small className="chat-consultas">
                    Consultó: {m.consultas.map((c) => `${NOMBRE_CONSULTA[c.herramienta] ?? c.herramienta}${c.desde ? ` del ${formatearFecha(c.desde)} al ${formatearFecha(c.hasta)}` : ''}`).join(' · ')}
                  </small>
                )}
              </div>
            ))}
            {pensando && (
              <div className="chat-mensaje chat-asistente chat-pensando"><LoaderCircle size={16} className="girando" /> Consultando los datos…</div>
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
              placeholder="Escribí tu pregunta…"
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(texto) } }}
              aria-label="Pregunta"
            />
            <button className="boton boton-principal boton-icono" disabled={!texto.trim() || pensando} aria-label="Enviar">
              <ArrowUp size={18} />
            </button>
          </form>
          <p className="chat-pie">Revisá en el reporte las cifras que vayas a usar en un informe.</p>
        </section>
      )}
    </>
  )
}
