// Piezas comunes de los gráficos: contenedor con título y "ver tabla", tooltip y ancho.
// Pautas (dataviz): tooltips que suman pero no son el único acceso al dato (siempre hay
// tabla), marcas finas, grilla tenue, texto en colores de texto (nunca del color de la serie).
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { ChartColumn, Table2 } from 'lucide-react'

/** Ancho disponible del contenedor (se actualiza al cambiar el tamaño de la ventana). */
export function useAncho() {
  const ref = useRef(null)
  const [ancho, setAncho] = useState(0)
  useLayoutEffect(() => {
    if (!ref.current) return
    const obs = new ResizeObserver(([e]) => setAncho(Math.floor(e.contentRect.width)))
    obs.observe(ref.current)
    return () => obs.disconnect()
  }, [])
  return [ref, ancho]
}

/**
 * Tooltip que sigue al puntero (o al foco con teclado) dentro del contenedor.
 * contenido: { titulo, filas: [{ etiqueta, valor, color? }] }
 */
export function useTooltip() {
  const contenedor = useRef(null)
  const [estado, setEstado] = useState(null)

  const mostrar = useCallback((evento, contenido) => {
    const caja = contenedor.current?.getBoundingClientRect()
    if (!caja) return
    let x, y
    if (evento.clientX !== undefined && evento.type !== 'focus') {
      x = evento.clientX - caja.left
      y = evento.clientY - caja.top
    } else {
      const r = evento.currentTarget.getBoundingClientRect()
      x = r.left + r.width / 2 - caja.left
      y = r.top - caja.top
    }
    setEstado({ x, y, ancho: caja.width, contenido })
  }, [])
  const ocultar = useCallback(() => setEstado(null), [])

  const props = (contenido) => ({
    onPointerMove: (e) => mostrar(e, contenido),
    onPointerLeave: ocultar,
    onFocus: (e) => mostrar(e, contenido),
    onBlur: ocultar,
    tabIndex: 0,
    'aria-label': `${contenido.titulo}: ${contenido.filas.map((f) => `${f.etiqueta} ${f.valor}`).join(', ')}`,
  })

  const elemento = estado && (
    <div
      className="tooltip"
      role="presentation"
      style={{
        left: Math.min(Math.max(estado.x, 90), estado.ancho - 90),
        top: estado.y,
      }}
    >
      <div className="tooltip-titulo">{estado.contenido.titulo}</div>
      {estado.contenido.filas.map((f) => (
        <div key={f.etiqueta} className="tooltip-fila">
          {f.color && <span className="tooltip-clave" style={{ background: f.color }} />}
          <strong>{f.valor}</strong>
          <span>{f.etiqueta}</span>
        </div>
      ))}
    </div>
  )

  return { contenedor, props, elemento, ocultar }
}

/**
 * Tarjeta de un gráfico. `tabla`: { columnas: [texto], filas: [[valor]] } — el equivalente
 * accesible del gráfico, siempre disponible con "Ver tabla".
 */
export function Tarjeta({ titulo, subtitulo, icono: Icono, tabla, extra, ancho = 1, children }) {
  const [verTabla, setVerTabla] = useState(false)
  return (
    <section className={`tarjeta grafico ancho-${ancho}`} aria-label={titulo}>
      <header className="grafico-cabecera">
        {Icono && <span className="insignia insignia-chica"><Icono size={16} /></span>}
        <div className="grafico-titulos">
          <h2>{titulo}</h2>
          {subtitulo && <p>{subtitulo}</p>}
        </div>
        {extra}
        {tabla && (
          <button
            type="button"
            className="boton boton-texto boton-chico"
            onClick={() => setVerTabla(!verTabla)}
            aria-pressed={verTabla}
            title={verTabla ? 'Ver gráfico' : 'Ver tabla'}
          >
            {verTabla ? <ChartColumn size={15} /> : <Table2 size={15} />}
            {verTabla ? 'Gráfico' : 'Tabla'}
          </button>
        )}
      </header>
      {verTabla && tabla ? <TablaDatos {...tabla} /> : children}
    </section>
  )
}

export function TablaDatos({ columnas, filas }) {
  return (
    <div className="tabla-datos">
      <table>
        <thead>
          <tr>{columnas.map((c, i) => <th key={c} className={i ? 'numerico' : ''}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i}>{f.map((v, j) => <td key={j} className={j ? 'numerico' : ''}>{v}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Mensaje cuando no hay datos en el período/filtro. */
export function SinDatos({ texto = 'No hay alertas en este período con los filtros elegidos.' }) {
  return <div className="sin-datos">{texto}</div>
}
