// Vecinos registrados en la app de Novit (sin datos personales), con período como en alertas:
// registrados al final del período, altas dentro del período (con comparación) y el perfil
// (zona, edad, sexo, plataforma, DNI) de todos los registrados o solo de las altas.
// Los datos de Novit se actualizan una vez por día (tarea automática de las 06:10).
import { useMemo, useState } from 'react'
import { ChartNoAxesColumn, CircleExclamationPoint, IdCard, LoaderCircle, Map as IconoMapa, Smartphone, UserPlus, Users } from 'lucide-react'
import { calcularPeriodo } from '@monitoreo/compartido/periodos.js'
import { diaDeLaSemana, formatearFecha } from '@monitoreo/compartido/fechas.js'
import { diaMes, fechaHoraAR, mesAnio, numero, numeroDecimal, porcentaje } from '@monitoreo/compartido/formatos.js'
import { useCatalogosReporte, useFuncion } from '../datos.js'
import { Multiseleccion, Restablecer, SelectorPeriodo } from '../filtros/Filtros.jsx'
import { SinDatos, Tarjeta } from '../graficos/base.jsx'
import { Barras } from '../graficos/Barras.jsx'
import { Columnas } from '../graficos/Columnas.jsx'
import { Indicador } from '../graficos/Indicador.jsx'
import { Mapa } from '../graficos/Mapa.jsx'
import { Segmentado } from '../graficos/Segmentado.jsx'
import { BotonPdf, EncabezadoImpresion } from '../impresion.jsx'

// Plataforma y sexo: los tres primeros colores de la paleta validada.
const COLORES_PLATAFORMA = { Android: 'var(--serie-whatsapp)', iPhone: 'var(--serie-sistema)', Web: 'var(--serie-botmarket)', 'Sin dato': 'var(--borde-fuerte)' }
const COLORES_SEXO = { Femenino: 'var(--serie-botmarket)', Masculino: 'var(--serie-sistema)', 'Sin dato': 'var(--borde-fuerte)' }

export function ReporteVecinos() {
  const { catalogos } = useCatalogosReporte()
  const [f, setF] = useState({ preset: 'mes', personalizado: { desde: '', hasta: '' }, zonas: null })
  const [perfilDe, setPerfilDe] = useState('registrados')
  const periodo = useMemo(() => calcularPeriodo(f.preset, f.personalizado), [f.preset, f.personalizado])
  const { datos: r, error, cargando } = useFuncion(
    'reporte_vecinos',
    periodo && {
      p_desde: periodo.desde,
      p_hasta: periodo.hasta,
      p_zonas: f.zonas,
      p_comp_desde: periodo.comparacion?.desde ?? null,
      p_comp_hasta: periodo.comparacion?.hasta ?? null,
    },
  )
  const opcionesZona = [...(catalogos?.zonas.map((z) => z.nombre) ?? []), 'Sin zona'].map((z) => ({ valor: z, texto: z }))

  return (
    <div className="reporte">
      <div className="titulo-pagina">
        <span className="insignia insignia-grande" style={{ '--c': 'var(--serie-sistema)' }}><Users size={26} /></span>
        <div>
          <h1>Vecinos registrados</h1>
          <p>Usuarios de la app de alertas. Datos de Novit actualizados una vez por día{r?.sincronizado ? ` (último: ${fechaHoraAR(r.sincronizado)})` : ''}.</p>
        </div>
        {r && <BotonPdf titulo="Vecinos registrados" />}
      </div>
      <EncabezadoImpresion
        titulo="Vecinos registrados"
        detalle={[
          periodo && `Período: ${formatearFecha(periodo.desde)} al ${formatearFecha(periodo.hasta)}${periodo.comparacion ? ` · comparado con ${formatearFecha(periodo.comparacion.desde)} al ${formatearFecha(periodo.comparacion.hasta)}` : ''}`,
          `Zona: ${f.zonas?.join(', ') ?? 'todas'} · Perfil de: ${perfilDe === 'altas' ? 'altas del período' : 'todos los registrados'}`,
          r?.sincronizado && `Datos de Novit al ${fechaHoraAR(r.sincronizado)}`,
        ]}
      />

      <div className="filtros" role="search" aria-label="Filtros del reporte">
        <SelectorPeriodo preset={f.preset} personalizado={f.personalizado} periodo={periodo} alCambiar={(c) => setF({ ...f, ...c })} />
        <Multiseleccion titulo="Zona" plural="zonas" opciones={opcionesZona} valor={f.zonas} alCambiar={(zonas) => setF({ ...f, zonas })} />
        <Restablecer visible={f.zonas} alHacerClic={() => setF({ ...f, zonas: null })} />
        {cargando && r && <span className="nota filtro-cargando"><LoaderCircle size={15} className="girando" /> Actualizando…</span>}
      </div>

      {f.preset === 'personalizado' && !periodo && (
        <p className="aviso aviso-alerta"><CircleExclamationPoint size={18} /> Elegí las dos fechas (la primera no puede ser posterior a la segunda).</p>
      )}
      {error && <p className="aviso aviso-error" role="alert"><CircleExclamationPoint size={18} /> {error}</p>}

      {!r ? (
        periodo && !error && <div className="vacio"><LoaderCircle size={28} className="girando" /> Calculando…</div>
      ) : r.registrados.total === 0 && r.altas.total === 0 ? (
        <SinDatos texto="No hay vecinos para este período y zona (la sincronización con Novit corre todos los días a las 06:10)." />
      ) : (
        <div className={`reporte-cuerpo ${cargando ? 'recargando' : ''}`}>
          <IndicadoresVecinos r={r} />
          <div className="reporte-grilla">
            <EvolucionAltas r={r} />
            <ZonasVecinos r={r} zonas={catalogos?.zonas ?? []} />
            <div className="ancho-completo selector-perfil">
              <span className="sobretitulo">Perfil de</span>
              <div className="segmento" role="tablist" aria-label="Perfil de">
                <button type="button" role="tab" aria-selected={perfilDe === 'registrados'} onClick={() => setPerfilDe('registrados')}>
                  Todos los registrados <span className="contador">{numero(r.registrados.total)}</span>
                </button>
                <button type="button" role="tab" aria-selected={perfilDe === 'altas'} onClick={() => setPerfilDe('altas')}>
                  Altas del período <span className="contador">{numero(r.altas.total)}</span>
                </button>
              </div>
            </div>
            <Edades p={r[perfilDe]} />
            <PlataformaYSexo p={r[perfilDe]} />
          </div>
        </div>
      )}
    </div>
  )
}

/** Indicadores (los usan este reporte y "Mi reporte"). */
export const KPIS_VECINOS = [
  {
    id: 'registrados',
    titulo: 'Vecinos registrados',
    props: (r) => {
      const crecimiento = r.registrados.total - r.registrados_al_inicio
      return {
        principal: true,
        etiqueta: `Registrados al ${formatearFecha(r.periodo.hasta)}`,
        valor: numero(r.registrados.total),
        aclaracion: `${crecimiento >= 0 ? '+' : '−'}${numero(Math.abs(crecimiento))} en el período · ${numero(r.inactivos)} cuentas inactivas aparte`,
      }
    },
  },
  {
    id: 'altas',
    titulo: 'Altas en el período',
    props: (r) => ({
      icono: UserPlus,
      etiqueta: 'Altas en el período',
      valor: numero(r.altas.total),
      actual: r.altas.total,
      anterior: r.altas_anterior,
      subirEsBueno: true,
      aclaracion: r.comparacion ? `vs. ${numero(r.altas_anterior)} del ${formatearFecha(r.comparacion.desde)} al ${formatearFecha(r.comparacion.hasta)}` : '',
    }),
  },
  {
    id: 'altas_dia',
    titulo: 'Altas por día',
    props: (r) => ({ icono: UserPlus, etiqueta: 'Altas por día', valor: numeroDecimal(r.altas.total / r.periodo.dias), aclaracion: 'promedio del período' }),
  },
  {
    id: 'zona_altas',
    titulo: 'Zona con más altas',
    props: (r) => {
      const z = r.altas.por_zona.find((x) => x.zona !== 'Sin zona' && x.n > 0)
      return { icono: IconoMapa, etiqueta: 'Zona con más altas', valor: z?.zona ?? '—', aclaracion: z ? `${numero(z.n)} · ${porcentaje(z.n, r.altas.total)}` : '' }
    },
  },
  {
    id: 'dni',
    titulo: 'Con DNI escaneado',
    props: (r) => ({ icono: IdCard, etiqueta: 'Con DNI escaneado', valor: porcentaje(r.registrados.dni_escaneado, r.registrados.total), aclaracion: `de los registrados · ${numero(r.registrados.dni_escaneado)}` }),
  },
  {
    id: 'android',
    titulo: 'Usan Android',
    props: (r) => {
      const a = r.registrados.por_plataforma.find((p) => p.plataforma === 'Android')
      return { icono: Smartphone, etiqueta: 'Usan Android', valor: porcentaje(a?.n ?? 0, r.registrados.total), aclaracion: `${numero(a?.n ?? 0)} vecinos` }
    },
  },
]

function IndicadoresVecinos({ r }) {
  return <div className="indicadores">{KPIS_VECINOS.map((k) => <Indicador key={k.id} {...k.props(r)} />)}</div>
}

export function EvolucionAltas({ r }) {
  const porDia = r.evolucion.agrupado === 'dia'
  const datos = r.evolucion.puntos.map((p) => ({
    clave: p.clave,
    etiqueta: porDia ? diaMes(p.clave) : mesAnio(p.clave),
    n: p.n,
    tooltip: { titulo: porDia ? `${diaDeLaSemana(p.clave)} ${formatearFecha(p.clave)}` : mesAnio(p.clave), filas: [{ etiqueta: 'altas', valor: numero(p.n) }] },
  }))
  return (
    <Tarjeta
      titulo={porDia ? 'Altas por día' : 'Altas por mes'}
      subtitulo={porDia ? 'Vecinos que se registraron cada día del período' : 'En períodos de más de tres meses se agrupa por mes (el mes en curso puede estar incompleto)'}
      icono={UserPlus}
      ancho="completo"
      tabla={{ columnas: [porDia ? 'Fecha' : 'Mes', 'Altas'], filas: datos.map((d) => [porDia ? formatearFecha(d.clave) : d.etiqueta, numero(d.n)]) }}
    >
      {r.altas.total ? <Columnas datos={datos} cadaEtiqueta={Math.max(1, Math.ceil(datos.length / 16))} /> : <SinDatos texto="No hubo altas en este período." />}
    </Tarjeta>
  )
}

export function ZonasVecinos({ r, zonas }) {
  const [activa, setActiva] = useState(null)
  const altas = Object.fromEntries(r.altas.por_zona.map((z) => [z.zona, z.n]))
  return (
    <>
      <Tarjeta
        titulo="Vecinos por zona"
        subtitulo={`Registrados al ${formatearFecha(r.periodo.hasta)}; a la derecha, las altas del período`}
        icono={ChartNoAxesColumn}
        ancho="mitad"
        tabla={{
          columnas: ['Zona', 'Registrados', '% del total', 'DNI escaneado', 'Altas del período'],
          filas: r.registrados.por_zona.map((z) => [z.zona, numero(z.n), porcentaje(z.n, r.registrados.total), porcentaje(z.dni_escaneado, z.n), numero(altas[z.zona] ?? 0)]),
        }}
      >
        <Barras
          filas={r.registrados.por_zona.map((z) => ({ clave: z.zona, etiqueta: z.zona, n: z.n, textoExtra: `+${numero(altas[z.zona] ?? 0)}` }))}
          total={r.registrados.total}
          activa={activa}
          alActivar={setActiva}
        />
      </Tarjeta>
      <Tarjeta titulo="Mapa de vecinos" subtitulo="Más oscuro, más vecinos registrados" icono={IconoMapa} ancho="mitad">
        <Mapa zonas={zonas} valores={Object.fromEntries(r.registrados.por_zona.map((z) => [z.zona, z.n]))} activa={activa} alActivar={setActiva} texto="vecinos" />
      </Tarjeta>
    </>
  )
}

export function Edades({ p }) {
  const conDato = p.por_edad.filter((e) => e.rango !== 'Sin dato')
  const sinDato = p.por_edad.find((e) => e.rango === 'Sin dato')
  return (
    <Tarjeta
      titulo="Edad"
      subtitulo={`Aproximada, según el año de nacimiento${sinDato?.n ? ` · ${numero(sinDato.n)} sin dato` : ''}`}
      icono={ChartNoAxesColumn}
      ancho="mitad"
      tabla={{
        columnas: ['Edad', 'Vecinos', '% del total', 'Mujeres', 'Varones'],
        filas: p.por_edad.map((e) => [e.rango, numero(e.n), porcentaje(e.n, p.total), numero(e.femenino), numero(e.masculino)]),
      }}
    >
      {p.total ? (
        <>
          <Barras
            filas={conDato.map((e) => ({
              clave: e.rango,
              etiqueta: e.rango === 'Menos de 18' || e.rango === '75 o más' ? e.rango : `${e.rango} años`,
              n: e.n,
              textoExtra: e.n ? `Mujeres ${porcentaje(e.femenino, e.n)}` : '',
            }))}
            total={p.total}
          />
          <p className="nota" style={{ margin: '10px 0 0' }}>A la derecha, el porcentaje de mujeres en cada franja.</p>
        </>
      ) : (
        <SinDatos texto="Sin vecinos en este grupo." />
      )}
    </Tarjeta>
  )
}

export function PlataformaYSexo({ p }) {
  const partes = (lista, campo, colores) => lista.map((x) => ({ clave: x[campo], etiqueta: x[campo], n: x.n, color: colores[x[campo]] }))
  return (
    <Tarjeta
      titulo="Plataforma, sexo y DNI"
      subtitulo={`Desde qué dispositivo usan la app y sexo declarado · ${porcentaje(p.dni_escaneado, p.total)} con DNI escaneado`}
      icono={Smartphone}
      ancho="mitad"
      tabla={{
        columnas: ['', 'Vecinos', '% del total'],
        filas: [
          ...p.por_plataforma.map((x) => [`Plataforma: ${x.plataforma}`, numero(x.n), porcentaje(x.n, p.total)]),
          ...p.por_sexo.map((x) => [`Sexo: ${x.sexo}`, numero(x.n), porcentaje(x.n, p.total)]),
          ['Con DNI escaneado', numero(p.dni_escaneado), porcentaje(p.dni_escaneado, p.total)],
        ],
      }}
    >
      {p.total ? (
        <>
          <h3 className="subtitulo-grafico" style={{ marginTop: 0 }}>Plataforma</h3>
          <Segmentado partes={partes(p.por_plataforma, 'plataforma', COLORES_PLATAFORMA)} />
          <h3 className="subtitulo-grafico">Sexo</h3>
          <Segmentado partes={partes(p.por_sexo, 'sexo', COLORES_SEXO)} />
        </>
      ) : (
        <SinDatos texto="Sin vecinos en este grupo." />
      )}
    </Tarjeta>
  )
}
