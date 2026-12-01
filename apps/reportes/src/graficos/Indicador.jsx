// Indicadores (stat tiles): etiqueta, valor, aclaración y variación contra el período anterior.
// `principal` es la cifra grande con la que arranca el reporte (una sola por pantalla).
import { Variacion } from './Barras.jsx'

export function Indicador({ etiqueta, valor, aclaracion, actual, anterior, principal = false, icono: Icono, subirEsBueno = false }) {
  return (
    <div className={`indicador ${principal ? 'indicador-principal' : ''}`}>
      <span className="indicador-etiqueta">{Icono && <Icono size={15} />} {etiqueta}</span>
      <span className="indicador-valor">{valor}</span>
      <span className="indicador-pie">
        {anterior !== undefined && anterior !== null && <Variacion actual={actual} anterior={anterior} subirEsBueno={subirEsBueno} />}
        {aclaracion && <span className="nota">{aclaracion}</span>}
      </span>
    </div>
  )
}
