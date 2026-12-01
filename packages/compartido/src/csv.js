// Exportación a CSV pensada para abrir con doble clic en Excel configurado en español:
// separador punto y coma y marca BOM para que respete los acentos.

const SEPARADOR = ';'

function escapar(valor) {
  const texto = String(valor ?? '')
  return /[";\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
}

/** Arma el texto del CSV. `columnas`: títulos; `filas`: arreglos de valores. */
export function armarCSV(columnas, filas) {
  const lineas = [columnas, ...filas].map((fila) => fila.map(escapar).join(SEPARADOR))
  return '﻿' + lineas.join('\r\n')
}

/** Descarga el CSV en el navegador. */
export function descargarCSV(nombreArchivo, columnas, filas) {
  const blob = new Blob([armarCSV(columnas, filas)], { type: 'text/csv;charset=utf-8' })
  const enlace = document.createElement('a')
  enlace.href = URL.createObjectURL(blob)
  enlace.download = nombreArchivo
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000)
}
