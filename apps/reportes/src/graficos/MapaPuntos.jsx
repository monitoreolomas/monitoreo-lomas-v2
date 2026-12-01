// Mapa de zonas (en gris) con un punto por elemento (sirenas), coloreado por estado.
// Los puntos tienen un anillo del color de fondo para que se distingan al superponerse,
// y los que importan (offline) se dibujan arriba y más grandes.
import { useAncho, useTooltip } from './base.jsx'

const anillos = (geo) =>
  geo?.type === 'Polygon' ? geo.coordinates : geo?.type === 'MultiPolygon' ? geo.coordinates.flat() : []

/**
 * zonas: [{ nombre, geojson }]
 * puntos: [{ id, lat, lng, destacado, color, tooltip: { titulo, filas } }]
 */
export function MapaPuntos({ zonas, puntos, alto = 460 }) {
  const [ref, ancho] = useAncho()
  const tt = useTooltip()
  const conForma = zonas.filter((z) => anillos(z.geojson).length)
  const vertices = conForma.flatMap((z) => anillos(z.geojson).flat())
  const fijar = (el) => { ref.current = el; tt.contenedor.current = el }

  if (!vertices.length) {
    return <div ref={fijar} className="lienzo"><div className="vacio" style={{ padding: '60px 0' }}>Cargando el mapa…</div></div>
  }

  const lons = vertices.map((p) => p[0])
  const lats = vertices.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)]
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180)
  const w = ancho
  const h = Math.min(alto, w * ((y1 - y0) / ((x1 - x0) * k)))
  const escala = Math.min((w - 8) / ((x1 - x0) * k), (h - 8) / (y1 - y0))
  const ox = (w - (x1 - x0) * k * escala) / 2
  const oy = (h - (y1 - y0) * escala) / 2
  const proyectar = (lon, lat) => [ox + (lon - x0) * k * escala, oy + (y1 - lat) * escala]
  const camino = (geo) =>
    anillos(geo).map((a) => 'M' + a.map(([lon, lat]) => proyectar(lon, lat).map((v) => v.toFixed(1)).join(',')).join('L') + 'Z').join('')
  // Los destacados (offline) al final, para que queden arriba.
  const ordenados = puntos.filter((p) => p.lat !== null && p.lng !== null).sort((a, b) => Number(a.destacado) - Number(b.destacado))

  return (
    <div ref={fijar} className="lienzo">
      {w > 0 && (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Mapa de sirenas">
          {conForma.map((z) => <path key={z.nombre} d={camino(z.geojson)} className="zona-fondo" />)}
          {ordenados.map((p) => {
            const [x, y] = proyectar(p.lng, p.lat)
            return (
              <circle
                key={p.id}
                cx={x}
                cy={y}
                r={p.destacado ? 5 : 3.5}
                fill={p.color}
                className="punto marca"
                {...tt.props(p.tooltip)}
              />
            )
          })}
        </svg>
      )}
      {tt.elemento}
    </div>
  )
}
