// Lo cargado hoy y en el mes, con resumen por categoría y exportación a CSV.
import { useState } from 'react'
import { CircleExclamationPoint, ClipboardList, Download, Inbox, LoaderCircle, RefreshCw } from 'lucide-react'
import { descargarCSV } from '@monitoreo/compartido/csv.js'
import { hoyAR, nombreDelMes } from '@monitoreo/compartido/fechas.js'
import { apariencia } from '@monitoreo/compartido/apariencia.js'

/**
 * columnasCsv: si el CSV lleva otras columnas que la pantalla (por defecto, las mismas).
 * columnas: [{ titulo, valor: (fila) => texto para el CSV, celda?: (fila) => contenido en pantalla, ajustable? }]
 * agrupar: { campo, mapa } para el resumen por categoría (con ícono y color).
 * Las anuladas (por el administrador) se muestran tachadas y no suman.
 */
export function Listado({ titulo, prefijoArchivo, columnas, columnasCsv = columnas, filas, error, actualizando, alActualizar, agrupar }) {
  const [vista, setVista] = useState('hoy')
  const hoy = hoyAR()
  const todas = filas ?? []
  const deHoy = todas.filter((f) => f.fecha === hoy)
  const visibles = vista === 'hoy' ? deHoy : todas
  const validas = (lista) => lista.filter((f) => !f.anulada)
  const mes = nombreDelMes(hoy).split(' ')[0]

  const porGrupo = agrupar
    ? Object.entries(
        validas(visibles).reduce((a, f) => ({ ...a, [f[agrupar.campo]]: (a[f[agrupar.campo]] ?? 0) + 1 }), {}),
      ).sort((a, b) => b[1] - a[1])
    : []

  function exportar() {
    const encabezados = [...columnasCsv.map((c) => c.titulo), 'Anulada', 'Motivo de anulación']
    const datos = visibles.map((f) => [
      ...columnasCsv.map((c) => c.valor(f)),
      f.anulada ? 'Sí' : 'No',
      f.motivo_anulacion ?? '',
    ])
    const sufijo = vista === 'hoy' ? hoy : hoy.slice(0, 7)
    descargarCSV(`${prefijoArchivo}-${sufijo}.csv`, encabezados, datos)
  }

  return (
    <section className="tarjeta listado" aria-labelledby="titulo-listado">
      <div className="listado-cabecera">
        <span className="insignia"><ClipboardList size={20} /></span>
        <div>
          <h2 id="titulo-listado">{titulo}</h2>
          <span className="nota">Cargado por todo el equipo</span>
        </div>
        <div className="segmento" role="tablist" aria-label="Período">
          <button type="button" role="tab" aria-selected={vista === 'hoy'} onClick={() => setVista('hoy')}>
            Hoy <span className="contador">{validas(deHoy).length}</span>
          </button>
          <button type="button" role="tab" aria-selected={vista === 'mes'} onClick={() => setVista('mes')}>
            {mes[0].toUpperCase() + mes.slice(1)} <span className="contador">{validas(todas).length}</span>
          </button>
        </div>
        <div className="acciones">
          <button type="button" className="boton boton-secundario boton-icono" onClick={alActualizar} disabled={actualizando} title="Actualizar">
            <RefreshCw size={17} className={actualizando ? 'girando' : ''} />
          </button>
          <button type="button" className="boton boton-secundario" onClick={exportar} disabled={!visibles.length} title="Descargar en CSV (Excel)">
            <Download size={17} /> CSV
          </button>
        </div>
      </div>

      {porGrupo.length > 0 && (
        <div className="resumen-categorias" aria-label="Totales por categoría">
          {porGrupo.map(([nombre, n]) => {
            const { icono: Icono, color } = apariencia(agrupar.mapa, nombre)
            return (
              <span key={nombre} className="chip-dato" style={{ '--c': color }}>
                <Icono size={15} /> {nombre} <strong>{n}</strong>
              </span>
            )
          })}
        </div>
      )}

      {error && (
        <p className="aviso aviso-error" role="alert" style={{ margin: '12px 20px 0' }}>
          <CircleExclamationPoint size={18} /> {error}
        </p>
      )}

      <div className="tabla-contenedor">
        {filas === null && !error ? (
          <div className="vacio"><LoaderCircle size={28} className="girando" /> Cargando…</div>
        ) : visibles.length === 0 ? (
          <div className="vacio">
            <Inbox size={40} />
            {vista === 'hoy' ? 'Todavía no hay nada cargado hoy.' : `Todavía no hay nada cargado en ${mes}.`}
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                {columnas.map((c) => <th key={c.titulo}>{c.titulo}</th>)}
                <th><span className="oculto-visual">Estado</span></th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((f) => (
                <tr key={f.id} className={f.anulada ? 'anulada' : ''}>
                  {columnas.map((c) => (
                    <td key={c.titulo} className={c.ajustable ? 'ajustable' : 'numerico'}>
                      {c.celda ? c.celda(f) : c.valor(f)}
                    </td>
                  ))}
                  <td>
                    {f.anulada && (
                      <span className="etiqueta etiqueta-anulada" title={f.motivo_anulacion ?? ''}>Anulada</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}

/** Celda con el ícono y color de la categoría o tipo. */
export function CeldaIcono({ mapa, valor }) {
  const { icono: Icono, color } = apariencia(mapa, valor)
  return (
    <span className="celda-icono" style={{ '--c': color }}>
      <Icono size={16} /> {valor}
    </span>
  )
}
