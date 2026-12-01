// Tabla de calor: filas × columnas con el número en cada celda y el fondo en escala
// secuencial de un tono (más oscuro, más casos). El texto cambia a blanco en celdas oscuras.
import { numero } from '@monitoreo/compartido/formatos.js'
import { EscalaSecuencial, tonoSecuencial } from './Calor.jsx'

/** filas: [{ nombre, valores: { [columna]: n } }]; columnas: [{ clave, texto, icono?, color? }] */
export function MatrizCalor({ filas, columnas, texto = 'casos' }) {
  const max = Math.max(0, ...filas.flatMap((f) => columnas.map((c) => f.valores[c.clave] ?? 0)))
  return (
    <>
      <div className="tabla-datos matriz">
        <table>
          <thead>
            <tr>
              <th />
              {columnas.map((c) => (
                <th key={c.clave} className="numerico" title={c.texto}>
                  <span className="matriz-columna">
                    {c.icono && <c.icono size={14} style={{ color: c.color }} />}
                    {c.texto}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.nombre}>
                <th scope="row">{f.nombre}</th>
                {columnas.map((c) => {
                  const v = f.valores[c.clave] ?? 0
                  return (
                    <td
                      key={c.clave}
                      className={`numerico celda-calor ${max && v / max > 0.55 ? 'oscura' : ''}`}
                      style={{ background: tonoSecuencial(v, max) }}
                      title={`${f.nombre} · ${c.texto}: ${numero(v)}`}
                    >
                      {v ? numero(v) : '·'}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <EscalaSecuencial max={max} texto={texto} />
    </>
  )
}
