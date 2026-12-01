// Mapa de las zonas (CGM) coloreado por cantidad (escala secuencial de un tono).
// Se dibuja en SVG con los polígonos guardados en la tabla cgm: sin mapas de terceros.
import { numero } from '@monitoreo/compartido/formatos.js'
import { useAncho, useTooltip } from './base.jsx'
import { EscalaSecuencial, tonoSecuencial } from './Calor.jsx'

const anillos = (geo) =>
  geo?.type === 'Polygon' ? geo.coordinates : geo?.type === 'MultiPolygon' ? geo.coordinates.flat() : []

/**
 * zonas: [{ nombre, geojson }]; valores: { [nombre]: n }
 * activa / alActivar: resaltado sincronizado con el ranking.
 */
export function Mapa({ zonas, valores, activa, alActivar, texto = 'alertas' }) {
  const [ref, ancho] = useAncho()
  const tt = useTooltip()
  const conForma = zonas.filter((z) => anillos(z.geojson).length)
  const puntos = conForma.flatMap((z) => anillos(z.geojson).flat())
  // El contenedor se dibuja siempre, aunque los polígonos todavía no hayan llegado:
  // así se mide su ancho y el mapa aparece en cuanto llegan (antes quedaba vacío).
  if (!puntos.length) {
    return (
      <div ref={(el) => { ref.current = el; tt.contenedor.current = el }} className="lienzo">
        <div className="vacio" style={{ padding: '60px 0' }}>Cargando el mapa…</div>
      </div>
    )
  }

  const lons = puntos.map((p) => p[0])
  const lats = puntos.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)]
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180) // corrige la deformación este-oeste
  const relacion = (y1 - y0) / ((x1 - x0) * k)
  const w = ancho
  const h = Math.min(420, w * relacion)
  const escala = Math.min((w - 8) / ((x1 - x0) * k), (h - 8) / (y1 - y0))
  const ox = (w - (x1 - x0) * k * escala) / 2
  const oy = (h - (y1 - y0) * escala) / 2
  const proyectar = ([lon, lat]) => [ox + (lon - x0) * k * escala, oy + (y1 - lat) * escala]
  const camino = (geo) =>
    anillos(geo).map((anillo) => 'M' + anillo.map((p) => proyectar(p).map((v) => v.toFixed(1)).join(',')).join('L') + 'Z').join('')
  const max = Math.max(0, ...conForma.map((z) => valores[z.nombre] ?? 0))

  return (
    <div ref={(el) => { ref.current = el; tt.contenedor.current = el }} className="lienzo">
      {w > 0 && (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Mapa de zonas">
          {conForma.map((z) => {
            const n = valores[z.nombre] ?? 0
            return (
              <path
                key={z.nombre}
                d={camino(z.geojson)}
                fill={tonoSecuencial(n, max)}
                className={`zona marca ${activa === z.nombre ? 'activa' : ''}`}
                onPointerEnter={() => alActivar?.(z.nombre)}
                onPointerOut={() => alActivar?.(null)}
                {...tt.props({ titulo: z.nombre, filas: [{ etiqueta: texto, valor: numero(n) }] })}
              />
            )
          })}
        </svg>
      )}
      <EscalaSecuencial max={max} texto={texto} />
      {tt.elemento}
    </div>
  )
}
