// Exportación a PDF: usa la impresión del navegador ("Guardar como PDF") con una hoja
// preparada para papel (reportes.css, @media print): A4 apaisado, colores claros, sin
// botones, y un encabezado con el período y los filtros elegidos.
import { FileDown } from 'lucide-react'
import { useSesion } from '@monitoreo/compartido/sesion.jsx'
import { ahoraAR, formatearFecha } from '@monitoreo/compartido/fechas.js'
import { Logo } from '@monitoreo/compartido/Pantallas.jsx'

export function BotonPdf({ titulo }) {
  function exportar() {
    const anterior = document.title
    // El nombre sugerido del archivo sale del título de la página.
    document.title = `${titulo} ${ahoraAR().fecha}`
    const restaurar = () => { document.title = anterior; window.removeEventListener('afterprint', restaurar) }
    window.addEventListener('afterprint', restaurar)
    window.print()
  }
  return (
    <button type="button" className="boton boton-secundario no-imprimir" onClick={exportar} title="Descargar el reporte en PDF">
      <FileDown size={17} /> Descargar PDF
    </button>
  )
}

/** Encabezado que solo aparece en el PDF. `detalle`: líneas de texto (período, filtros...). */
export function EncabezadoImpresion({ titulo, detalle = [] }) {
  const { perfil } = useSesion()
  const ahora = ahoraAR()
  return (
    <div className="solo-impresion encabezado-impresion">
      <Logo className="logo-impresion" />
      <div className="encabezado-impresion-textos">
        <span className="sobretitulo">Monitoreo Lomas de Zamora</span>
        <h1>{titulo}</h1>
        {detalle.filter(Boolean).map((linea) => <p key={linea}>{linea}</p>)}
      </div>
      <p className="nota">Generado el {formatearFecha(ahora.fecha)} a las {ahora.hora} por {perfil?.nombre}</p>
    </div>
  )
}
