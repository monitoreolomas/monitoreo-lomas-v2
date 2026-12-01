// Lo cargado hoy y en el mes, con exportación a CSV.
import { useState } from 'react'
import { descargarCSV } from '@monitoreo/compartido/csv.js'
import { hoyAR, nombreDelMes } from '@monitoreo/compartido/fechas.js'

/**
 * `columnas`: [{ titulo, valor: (fila) => texto, ajustable? }]. Las anuladas se
 * muestran tachadas (las anula el administrador) y no se cuentan en los totales.
 */
export function Listado({ titulo, prefijoArchivo, columnas, filas, error, actualizando, alActualizar }) {
  const [vista, setVista] = useState('hoy')
  const hoy = hoyAR()
  const todas = filas ?? []
  const deHoy = todas.filter((f) => f.fecha === hoy)
  const visibles = vista === 'hoy' ? deHoy : todas
  const validas = (lista) => lista.filter((f) => !f.anulada).length

  function exportar() {
    const encabezados = [...columnas.map((c) => c.titulo), 'Anulada', 'Motivo de anulación']
    const datos = visibles.map((f) => [
      ...columnas.map((c) => c.valor(f)),
      f.anulada ? 'Sí' : 'No',
      f.motivo_anulacion ?? '',
    ])
    const sufijo = vista === 'hoy' ? hoy : hoy.slice(0, 7)
    descargarCSV(`${prefijoArchivo}-${sufijo}.csv`, encabezados, datos)
  }

  return (
    <section className="tarjeta" aria-labelledby="titulo-listado">
      <div className="listado-cabecera">
        <h2 id="titulo-listado" style={{ margin: 0 }}>{titulo}</h2>
        <div className="pestanias" role="tablist">
          <button type="button" role="tab" className="pestania" aria-selected={vista === 'hoy'} onClick={() => setVista('hoy')}>
            Hoy <span className="contador">{validas(deHoy)}</span>
          </button>
          <button type="button" role="tab" className="pestania" aria-selected={vista === 'mes'} onClick={() => setVista('mes')}>
            En {nombreDelMes(hoy).split(' ')[0]} <span className="contador">{validas(todas)}</span>
          </button>
        </div>
        <div className="botonera" style={{ marginTop: 0 }}>
          <button type="button" className="boton boton-texto" onClick={alActualizar} disabled={actualizando}>
            {actualizando ? 'Actualizando…' : 'Actualizar'}
          </button>
          <button type="button" className="boton boton-secundario" onClick={exportar} disabled={!visibles.length}>
            Exportar CSV
          </button>
        </div>
      </div>

      {error && <p className="aviso aviso-error" role="alert" style={{ marginTop: 10 }}>{error}</p>}

      <div className="tabla-contenedor">
        {filas === null && !error ? (
          <p className="vacio">Cargando…</p>
        ) : visibles.length === 0 ? (
          <p className="vacio">{vista === 'hoy' ? 'Todavía no hay nada cargado hoy.' : 'Todavía no hay nada cargado este mes.'}</p>
        ) : (
          <table>
            <thead>
              <tr>
                {columnas.map((c) => <th key={c.titulo}>{c.titulo}</th>)}
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((f) => (
                <tr key={f.id} className={f.anulada ? 'anulada' : ''}>
                  {columnas.map((c) => (
                    <td key={c.titulo} className={c.ajustable ? 'ajustable' : ''}>{c.valor(f)}</td>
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
