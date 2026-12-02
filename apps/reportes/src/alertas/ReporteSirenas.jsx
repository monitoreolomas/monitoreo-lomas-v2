// Sirenas en vivo: estado de cada sirena, mapa, situación por zona, disponibilidad de los
// últimos 7 días y las que están offline hace más tiempo.
// Al abrir se trae la foto completa (reporte_sirenas); después llegan solo los cambios por
// Supabase Realtime (unos pocos bytes cada uno) y se aplican sobre la lista. La disponibilidad
// (que sale del historial) se vuelve a pedir cada 10 minutos.
import { useEffect, useMemo, useState } from 'react'
import { CircleCheck, CircleExclamationPoint, CircleX, Clock, LoaderCircle, Map as IconoMapa, Radio, Siren, TriangleExclamationPoint } from 'lucide-react'
import { supabase } from '@monitoreo/compartido/supabase.js'
import { mensajeDeError } from '@monitoreo/compartido/errores.js'
import { fechaHoraAR, haceCuanto, numero, numeroDecimal, porcentaje } from '@monitoreo/compartido/formatos.js'
import { useCatalogosReporte } from '../datos.js'
import { SinDatos, Tarjeta } from '../graficos/base.jsx'
import { Barras } from '../graficos/Barras.jsx'
import { Indicador } from '../graficos/Indicador.jsx'
import { MapaPuntos } from '../graficos/MapaPuntos.jsx'
import { BotonPdf, EncabezadoImpresion } from '../impresion.jsx'

const DIEZ_MINUTOS = 10 * 60 * 1000
const UN_DIA = 24 * 3600 * 1000

function useSirenasEnVivo() {
  const [estado, setEstado] = useState({ r: null, sirenas: [], error: '', conectado: false, ultimoCambio: null })

  useEffect(() => {
    let vigente = true
    const cargar = () =>
      supabase.rpc('reporte_sirenas').then(({ data, error }) => {
        if (!vigente) return
        setEstado((e) => (error ? { ...e, error: mensajeDeError(error) } : { ...e, r: data, sirenas: data.sirenas, error: '' }))
      })
    cargar()
    const intervalo = setInterval(cargar, DIEZ_MINUTOS)

    // Cambios en vivo: se aplican sobre la lista sin volver a pedir todo.
    const canal = supabase
      .channel('sirenas-en-vivo')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sirenas' }, ({ new: n }) => {
        if (!n?.novit_id) return
        setEstado((e) => {
          const previa = e.sirenas.find((s) => s.id === n.novit_id)
          const cambioEstado = !previa || previa.online !== n.online
          const actualizada = {
            ...(previa ?? {}),
            id: n.novit_id, chip: n.chip_id, modelo: n.modelo, zona: n.cgm ?? 'Sin zona', direccion: n.direccion,
            lat: n.lat, lng: n.lng, online: n.online, error_sd: n.error_sd, error_actualizacion: n.error_actualizacion,
            desde: cambioEstado ? (n.online ? n.ultima_vez_online : n.ultima_vez_offline) ?? new Date().toISOString() : previa.desde,
          }
          const sirenas = n.activa
            ? previa ? e.sirenas.map((s) => (s.id === n.novit_id ? actualizada : s)) : [...e.sirenas, actualizada]
            : e.sirenas.filter((s) => s.id !== n.novit_id)
          return { ...e, sirenas, ultimoCambio: new Date().toISOString() }
        })
      })
      .subscribe((s) => vigente && setEstado((e) => ({ ...e, conectado: s === 'SUBSCRIBED' })))

    return () => {
      vigente = false
      clearInterval(intervalo)
      supabase.removeChannel(canal)
    }
  }, [])

  return estado
}

/** Conteos sobre la lista de sirenas (solo sumas: los cálculos de historial los hace la base). */
export function resumirSirenas(sirenas) {
  const porZona = {}
  for (const s of sirenas) {
    const z = (porZona[s.zona] ??= { zona: s.zona, total: 0, online: 0 })
    z.total++
    if (s.online) z.online++
  }
  const offline = sirenas.filter((s) => !s.online).sort((a, b) => (a.desde ?? '').localeCompare(b.desde ?? ''))
  return {
    total: sirenas.length,
    online: sirenas.length - offline.length,
    offline,
    offline24: offline.filter((s) => s.desde && Date.now() - new Date(s.desde) > UN_DIA).length,
    porZona: Object.values(porZona).sort((a, b) => a.online / a.total - b.online / b.total || b.total - a.total),
  }
}

/** Indicadores. `d` = { r (reporte_sirenas), resumen (resumirSirenas) }. Los usa también "Mi reporte". */
export const KPIS_SIRENAS = [
  { id: 'online', titulo: 'Sirenas online', props: ({ resumen: s }) => ({ principal: true, etiqueta: 'Sirenas online', valor: numero(s.online), aclaracion: `de ${numero(s.total)} · ${porcentaje(s.online, s.total)} funcionando ahora` }) },
  { id: 'offline', titulo: 'Offline ahora', props: ({ resumen: s }) => ({ icono: CircleX, etiqueta: 'Offline ahora', valor: numero(s.offline.length), aclaracion: porcentaje(s.offline.length, s.total) }) },
  { id: 'offline24', titulo: 'Offline hace más de 24 h', props: ({ resumen: s }) => ({ icono: TriangleExclamationPoint, etiqueta: 'Offline hace más de 24 h', valor: numero(s.offline24), aclaracion: 'para revisar' }) },
  {
    id: 'disponibilidad',
    titulo: 'Disponibilidad 7 días',
    props: ({ r }) => ({
      icono: Clock,
      etiqueta: 'Disponibilidad 7 días',
      valor: r.disponibilidad.general === null ? '—' : `${numeroDecimal(r.disponibilidad.general)} %`,
      aclaracion: `tiempo online desde ${fechaHoraAR(r.disponibilidad.desde).slice(0, 10)}`,
    }),
  },
  { id: 'bajas', titulo: 'Dadas de baja', props: ({ r }) => ({ icono: Radio, etiqueta: 'Dadas de baja', valor: numero(r.inactivas), aclaracion: 'ya no figuran en Novit' }) },
  {
    id: 'zona_afectada',
    titulo: 'Zona más afectada',
    props: ({ resumen: s }) => {
      const z = s.porZona[0]
      return { icono: IconoMapa, etiqueta: 'Zona más afectada', valor: z?.online < z?.total ? z.zona : '—', aclaracion: z ? `${porcentaje(z.online, z.total)} online` : '' }
    },
  },
]

export function ReporteSirenas() {
  const { catalogos } = useCatalogosReporte()
  const { r, sirenas, error, conectado, ultimoCambio } = useSirenasEnVivo()
  const [, refrescar] = useState(0)
  useEffect(() => { const t = setInterval(() => refrescar((x) => x + 1), 60000); return () => clearInterval(t) }, []) // "hace X min"
  const resumen = useMemo(() => resumirSirenas(sirenas), [sirenas])

  return (
    <div className="reporte">
      <div className="titulo-pagina">
        <span className="insignia insignia-grande" style={{ '--c': 'var(--serie-sirena)' }}><Siren size={26} /></span>
        <div>
          <h1>Sirenas en vivo</h1>
          <p className="en-vivo">
            <span className={`punto-vivo ${conectado ? 'conectado' : ''}`} aria-hidden="true" />
            {conectado ? 'Conectado: los cambios aparecen solos' : 'Conectando…'}
            {r?.sincronizado && ` · última lectura de Novit: ${fechaHoraAR(ultimoCambio && ultimoCambio > r.sincronizado ? ultimoCambio : r.sincronizado)}`}
          </p>
        </div>
        {r && <BotonPdf titulo="Sirenas" />}
      </div>
      <EncabezadoImpresion titulo="Estado de las sirenas" detalle={[r && `Foto al ${fechaHoraAR(new Date().toISOString())}`]} />

      {error && <p className="aviso aviso-error" role="alert"><CircleExclamationPoint size={18} /> {error}</p>}

      {!r ? (
        !error && <div className="vacio"><LoaderCircle size={28} className="girando" /> Cargando sirenas…</div>
      ) : resumen.total === 0 ? (
        <SinDatos texto="Todavía no hay sirenas sincronizadas." />
      ) : (
        <>
          <div className="indicadores">{KPIS_SIRENAS.map((k) => <Indicador key={k.id} {...k.props({ r, resumen })} />)}</div>
          <div className="reporte-grilla">
            <MapaSirenas sirenas={sirenas} resumen={resumen} zonas={catalogos?.zonas ?? []} />
            <OfflinePorZona r={r} resumen={resumen} />
            <ListaOffline offline={resumen.offline} />
          </div>
        </>
      )}
    </div>
  )
}

export function MapaSirenas({ sirenas, resumen, zonas }) {
  return (
    <Tarjeta titulo="Mapa de sirenas" subtitulo="Cada punto es una sirena. Pasá el mouse para ver el detalle." icono={IconoMapa} ancho="dos-tercios">
      <MapaPuntos
        zonas={zonas}
        puntos={sirenas.map((s) => ({
          id: s.id,
          lat: s.lat,
          lng: s.lng,
          destacado: !s.online,
          color: s.online ? 'var(--estado-bien)' : 'var(--estado-mal)',
          tooltip: {
            titulo: `Sirena ${s.chip ?? s.id}`,
            filas: [
              { etiqueta: s.zona, valor: s.online ? 'Online' : 'Offline' },
              { etiqueta: 'en este estado', valor: haceCuanto(s.desde) },
              ...(s.direccion ? [{ etiqueta: s.direccion, valor: '' }] : []),
            ],
          },
        }))}
      />
      <ul className="leyenda" role="list">
        <li><span className="leyenda-muestra redonda" style={{ background: 'var(--estado-bien)' }} /><CircleCheck size={14} className="leyenda-icono" /> Online <strong>{numero(resumen.online)}</strong></li>
        <li><span className="leyenda-muestra redonda" style={{ background: 'var(--estado-mal)' }} /><CircleX size={14} className="leyenda-icono" /> Offline <strong>{numero(resumen.offline.length)}</strong></li>
      </ul>
    </Tarjeta>
  )
}

export function OfflinePorZona({ r, resumen }) {
  return (
    <Tarjeta
      titulo="Offline por zona"
      subtitulo="Sirenas sin conexión ahora; a la derecha, el % online de la zona"
      icono={Siren}
      ancho="tercio"
      tabla={{
        columnas: ['Zona', 'Sirenas', 'Online', 'Offline', '% online', 'Disponibilidad 7 días'],
        filas: resumen.porZona.map((z) => {
          const d = r.disponibilidad.por_zona.find((x) => x.zona === z.zona)
          return [z.zona, numero(z.total), numero(z.online), numero(z.total - z.online), porcentaje(z.online, z.total), d?.porcentaje == null ? '—' : `${numeroDecimal(d.porcentaje)} %`]
        }),
      }}
    >
      <Barras
        filas={[...resumen.porZona]
          .sort((a, b) => b.total - b.online - (a.total - a.online) || a.zona.localeCompare(b.zona))
          .map((z) => ({
            clave: z.zona,
            etiqueta: z.zona,
            n: z.total - z.online,
            textoDetalle: `de ${numero(z.total)}`,
            textoExtra: `${porcentaje(z.online, z.total)} on`,
          }))}
      />
    </Tarjeta>
  )
}

export function ListaOffline({ offline }) {
  return (
    <Tarjeta
      titulo="Sirenas offline"
      subtitulo="De la que lleva más tiempo sin conexión a la más reciente"
      icono={CircleX}
      ancho="completo"
    >
      {offline.length === 0 ? (
        <SinDatos texto="Todas las sirenas están online." />
      ) : (
        <div className="tabla-datos">
          <table>
            <thead>
              <tr><th>Sirena</th><th>Zona</th><th>Dirección</th><th>Offline desde</th><th className="numerico">Hace</th><th>Avisos</th></tr>
            </thead>
            <tbody>
              {offline.map((s) => (
                <tr key={s.id}>
                  <td><span className="celda-icono" style={{ '--c': 'var(--estado-mal)' }}><CircleX size={15} /> {s.chip ?? s.id}</span></td>
                  <td>{s.zona}</td>
                  <td className="ajustable">{s.direccion ?? '—'}</td>
                  <td>{fechaHoraAR(s.desde)}</td>
                  <td className="numerico">{haceCuanto(s.desde).replace('hace ', '')}</td>
                  <td>{[s.error_sd && 'Error de memoria', s.error_actualizacion && 'Error de actualización'].filter(Boolean).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Tarjeta>
  )
}
