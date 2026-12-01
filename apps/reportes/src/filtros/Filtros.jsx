// Fila de filtros, arriba de todo el reporte: el período primero, después las dimensiones.
// Todo el reporte se recalcula con el mismo recorte.
import { useEffect, useRef, useState } from 'react'
import { CalendarRange, Check, ChevronDown, RotateCcw } from 'lucide-react'
import { PRESETS } from '@monitoreo/compartido/periodos.js'
import { formatearFecha, hoyAR } from '@monitoreo/compartido/fechas.js'

export function SelectorPeriodo({ preset, personalizado, periodo, alCambiar }) {
  return (
    <div className="filtro filtro-periodo">
      <div className="control">
        <CalendarRange size={17} />
        <select
          aria-label="Período"
          value={preset}
          onChange={(e) => alCambiar({ preset: e.target.value, personalizado })}
        >
          {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.texto}</option>)}
        </select>
      </div>
      {preset === 'personalizado' && (
        <div className="filtro-fechas">
          <input
            type="date"
            aria-label="Desde"
            value={personalizado.desde}
            max={hoyAR()}
            onChange={(e) => alCambiar({ preset, personalizado: { ...personalizado, desde: e.target.value } })}
          />
          <span>a</span>
          <input
            type="date"
            aria-label="Hasta"
            value={personalizado.hasta}
            max={hoyAR()}
            onChange={(e) => alCambiar({ preset, personalizado: { ...personalizado, hasta: e.target.value } })}
          />
        </div>
      )}
      {periodo && (
        <span className="filtro-resumen">
          {formatearFecha(periodo.desde)} al {formatearFecha(periodo.hasta)}
          {periodo.comparacion && (
            <> · comparado con {formatearFecha(periodo.comparacion.desde)} al {formatearFecha(periodo.comparacion.hasta)}</>
          )}
        </span>
      )}
    </div>
  )
}

/**
 * Selector de varias opciones. valor = null significa "todas".
 * opciones: [{ valor, texto, icono?, color? }]
 */
export function Multiseleccion({ titulo, plural, todas = "Todas", opciones, valor, alCambiar }) {
  const [abierto, setAbierto] = useState(false)
  const caja = useRef(null)

  useEffect(() => {
    if (!abierto) return
    const cerrar = (e) => !caja.current?.contains(e.target) && setAbierto(false)
    const tecla = (e) => e.key === 'Escape' && setAbierto(false)
    document.addEventListener('pointerdown', cerrar)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', cerrar)
      document.removeEventListener('keydown', tecla)
    }
  }, [abierto])

  // Con "Todas", tocar una opción deja solo esa; después se suman o quitan de a una.
  const alternar = (v) => {
    if (valor === null) return alCambiar([v])
    const nuevas = valor.includes(v) ? valor.filter((x) => x !== v) : [...valor, v]
    alCambiar(nuevas.length === opciones.length || nuevas.length === 0 ? null : nuevas)
  }
  const resumen =
    valor === null
      ? todas
      : valor.length === 1
        ? opciones.find((o) => o.valor === valor[0])?.texto
        : `${valor.length} ${plural}`

  return (
    <div className="filtro multiseleccion" ref={caja}>
      <button
        type="button"
        className={`boton boton-secundario ${valor ? 'filtro-activo' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}
        title={titulo}
      >
        <span className="multiseleccion-titulo">{titulo}:</span> {resumen} <ChevronDown size={15} />
      </button>
      {abierto && (
        <div className="desplegable" role="listbox" aria-multiselectable="true" aria-label={titulo}>
          <button type="button" className="desplegable-opcion" role="option" aria-selected={valor === null} onClick={() => alCambiar(null)}>
            <span className="tilde">{valor === null && <Check size={14} strokeWidth={3} />}</span> {todas}
          </button>
          <hr />
          {opciones.map((o) => {
            const Icono = o.icono
            const marcada = valor !== null && valor.includes(o.valor)
            return (
              <button key={o.valor} type="button" className="desplegable-opcion" role="option" aria-selected={marcada} onClick={() => alternar(o.valor)}>
                <span className="tilde">{marcada && <Check size={14} strokeWidth={3} />}</span>
                {Icono && <Icono size={15} style={{ color: o.color }} />}
                {o.texto}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function Restablecer({ visible, alHacerClic }) {
  if (!visible) return null
  return (
    <button type="button" className="boton boton-texto" onClick={alHacerClic}>
      <RotateCcw size={15} /> Quitar filtros
    </button>
  )
}
