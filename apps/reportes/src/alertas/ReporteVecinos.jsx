// Vecinos registrados en la app de Novit (foto actual, sin datos personales) y altas por mes.
// Los datos se actualizan una vez por día (tarea automática de las 06:10).
import { useState } from 'react'
import { ChartNoAxesColumn, CircleExclamationPoint, IdCard, LoaderCircle, Map as IconoMapa, Smartphone, UserPlus, Users } from 'lucide-react'
import { fechaHoraAR, mesAnio, numero, porcentaje } from '@monitoreo/compartido/formatos.js'
import { useCatalogosReporte, useFuncion } from '../datos.js'
import { Multiseleccion, Restablecer } from '../filtros/Filtros.jsx'
import { SinDatos, Tarjeta } from '../graficos/base.jsx'
import { Barras } from '../graficos/Barras.jsx'
import { Columnas } from '../graficos/Columnas.jsx'
import { Indicador } from '../graficos/Indicador.jsx'
import { Mapa } from '../graficos/Mapa.jsx'
import { Segmentado } from '../graficos/Segmentado.jsx'
import { BotonPdf, EncabezadoImpresion } from '../impresion.jsx'

// Plataforma y sexo: 3 partes cada uno (cumple el tope de 3 colores para formas de "todas
// contra todas"); los colores son los 3 primeros de la paleta validada.
const COLORES_PLATAFORMA = { Android: 'var(--serie-whatsapp)', iPhone: 'var(--serie-sistema)', Web: 'var(--serie-botmarket)', 'Sin dato': 'var(--borde-fuerte)' }
const COLORES_SEXO = { Femenino: 'var(--serie-botmarket)', Masculino: 'var(--serie-sistema)', 'Sin dato': 'var(--borde-fuerte)' }

export function ReporteVecinos() {
  const { catalogos } = useCatalogosReporte()
  const [zonas, setZonas] = useState(null)
  const { datos: r, error, cargando } = useFuncion('reporte_vecinos', { p_zonas: zonas })
  const opcionesZona = [...(catalogos?.zonas.map((z) => z.nombre) ?? []), 'Sin zona'].map((z) => ({ valor: z, texto: z }))

  return (
    <div className="reporte">
      <div className="titulo-pagina">
        <span className="insignia insignia-grande" style={{ '--c': 'var(--serie-sistema)' }}><Users size={26} /></span>
        <div>
          <h1>Vecinos registrados</h1>
          <p>Usuarios de la app de alertas. Datos actualizados una vez por día{r?.sincronizado ? ` (último: ${fechaHoraAR(r.sincronizado)})` : ''}.</p>
        </div>
        {r && <BotonPdf titulo="Vecinos registrados" />}
      </div>
      <EncabezadoImpresion
        titulo="Vecinos registrados"
        detalle={[`Zona: ${zonas?.join(', ') ?? 'todas'}`, r?.sincronizado && `Datos al ${fechaHoraAR(r.sincronizado)}`]}
      />

      <div className="filtros" role="search" aria-label="Filtros del reporte">
        <Multiseleccion titulo="Zona" plural="zonas" opciones={opcionesZona} valor={zonas} alCambiar={setZonas} />
        <Restablecer visible={zonas} alHacerClic={() => setZonas(null)} />
        {cargando && r && <span className="nota filtro-cargando"><LoaderCircle size={15} className="girando" /> Actualizando…</span>}
      </div>

      {error && <p className="aviso aviso-error" role="alert"><CircleExclamationPoint size={18} /> {error}</p>}

      {!r ? (
        !error && <div className="vacio"><LoaderCircle size={28} className="girando" /> Calculando…</div>
      ) : r.activos === 0 ? (
        <SinDatos texto="Todavía no hay vecinos sincronizados (la tarea automática corre todos los días a las 06:10)." />
      ) : (
        <div className={`reporte-cuerpo ${cargando ? 'recargando' : ''}`}>
          <IndicadoresVecinos r={r} />
          <div className="reporte-grilla">
            <ZonasVecinos r={r} zonas={catalogos?.zonas ?? []} />
            <AltasPorMes r={r} />
            <Edades r={r} />
            <PlataformaYSexo r={r} />
          </div>
        </div>
      )}
    </div>
  )
}

function IndicadoresVecinos({ r }) {
  const lider = r.por_zona.find((z) => z.zona !== 'Sin zona')
  const android = r.por_plataforma.find((p) => p.plataforma === 'Android')
  return (
    <div className="indicadores indicadores-5">
      <Indicador principal etiqueta="Vecinos activos" valor={numero(r.activos)} aclaracion={`${numero(r.inactivos)} cuentas inactivas aparte`} />
      <Indicador icono={IdCard} etiqueta="Con DNI escaneado" valor={porcentaje(r.dni_escaneado, r.activos)} aclaracion={`${numero(r.dni_escaneado)} vecinos`} />
      <Indicador
        icono={UserPlus}
        etiqueta="Altas en el mes"
        valor={numero(r.altas_mes_actual)}
        actual={r.altas_mes_actual}
        anterior={r.altas_mismo_tramo_anterior}
        subirEsBueno
        aclaracion={`vs. ${numero(r.altas_mismo_tramo_anterior)} en el mismo tramo del mes anterior`}
      />
      <Indicador icono={IconoMapa} etiqueta="Zona con más vecinos" valor={lider?.zona ?? '—'} aclaracion={lider ? `${numero(lider.n)} · ${porcentaje(lider.n, r.activos)}` : ''} />
      <Indicador icono={Smartphone} etiqueta="Usan Android" valor={porcentaje(android?.n ?? 0, r.activos)} aclaracion={`${numero(android?.n ?? 0)} vecinos`} />
    </div>
  )
}

function ZonasVecinos({ r, zonas }) {
  const [activa, setActiva] = useState(null)
  return (
    <>
      <Tarjeta
        titulo="Vecinos por zona"
        subtitulo="Activos; a la derecha, el porcentaje con DNI escaneado"
        icono={ChartNoAxesColumn}
        ancho="mitad"
        tabla={{
          columnas: ['Zona', 'Vecinos', '% del total', 'DNI escaneado', 'Altas este mes'],
          filas: r.por_zona.map((z) => [z.zona, numero(z.n), porcentaje(z.n, r.activos), porcentaje(z.dni_escaneado, z.n), numero(z.altas_mes_actual)]),
        }}
      >
        <Barras
          filas={r.por_zona.map((z) => ({ clave: z.zona, etiqueta: z.zona, n: z.n, textoExtra: `DNI ${porcentaje(z.dni_escaneado, z.n)}` }))}
          total={r.activos}
          activa={activa}
          alActivar={setActiva}
        />
      </Tarjeta>
      <Tarjeta titulo="Mapa de vecinos" subtitulo="Más oscuro, más vecinos registrados" icono={IconoMapa} ancho="mitad">
        <Mapa zonas={zonas} valores={Object.fromEntries(r.por_zona.map((z) => [z.zona, z.n]))} activa={activa} alActivar={setActiva} texto="vecinos" />
      </Tarjeta>
    </>
  )
}

function AltasPorMes({ r }) {
  return (
    <Tarjeta
      titulo="Altas por mes"
      subtitulo="Vecinos que se registraron cada mes (últimos 24 meses; el mes en curso está incompleto)"
      icono={UserPlus}
      ancho="completo"
      tabla={{ columnas: ['Mes', 'Altas'], filas: r.altas_por_mes.map((m) => [mesAnio(m.mes), numero(m.n)]) }}
    >
      <Columnas
        datos={r.altas_por_mes.map((m) => ({
          clave: m.mes,
          etiqueta: mesAnio(m.mes),
          n: m.n,
          tooltip: { titulo: mesAnio(m.mes), filas: [{ etiqueta: 'altas', valor: numero(m.n) }] },
        }))}
        cadaEtiqueta={2}
      />
    </Tarjeta>
  )
}

function Edades({ r }) {
  const conDato = r.por_edad.filter((e) => e.rango !== 'Sin dato')
  const sinDato = r.por_edad.find((e) => e.rango === 'Sin dato')
  return (
    <Tarjeta
      titulo="Edad"
      subtitulo={`Aproximada, según el año de nacimiento${sinDato?.n ? ` · ${numero(sinDato.n)} sin dato` : ''}`}
      icono={ChartNoAxesColumn}
      ancho="mitad"
      tabla={{
        columnas: ['Edad', 'Vecinos', '% del total', 'Mujeres', 'Varones'],
        filas: r.por_edad.map((e) => [e.rango, numero(e.n), porcentaje(e.n, r.activos), numero(e.femenino), numero(e.masculino)]),
      }}
    >
      <Barras
        filas={conDato.map((e) => ({
          clave: e.rango,
          etiqueta: e.rango === 'Menos de 18' || e.rango === '75 o más' ? e.rango : `${e.rango} años`,
          n: e.n,
          textoExtra: e.n ? `Mujeres ${porcentaje(e.femenino, e.n)}` : '',
        }))}
        total={r.activos}
      />
      <p className="nota" style={{ margin: '10px 0 0' }}>A la derecha, el porcentaje de mujeres en cada franja.</p>
    </Tarjeta>
  )
}

function PlataformaYSexo({ r }) {
  const partes = (lista, campo, colores) => lista.map((x) => ({ clave: x[campo], etiqueta: x[campo], n: x.n, color: colores[x[campo]] }))
  return (
    <Tarjeta
      titulo="Plataforma y sexo"
      subtitulo="Desde qué dispositivo usan la app, y sexo declarado"
      icono={Smartphone}
      ancho="mitad"
      tabla={{
        columnas: ['', 'Vecinos', '% del total'],
        filas: [
          ...r.por_plataforma.map((p) => [`Plataforma: ${p.plataforma}`, numero(p.n), porcentaje(p.n, r.activos)]),
          ...r.por_sexo.map((s) => [`Sexo: ${s.sexo}`, numero(s.n), porcentaje(s.n, r.activos)]),
        ],
      }}
    >
      <h3 className="subtitulo-grafico" style={{ marginTop: 0 }}>Plataforma</h3>
      <Segmentado partes={partes(r.por_plataforma, 'plataforma', COLORES_PLATAFORMA)} />
      <h3 className="subtitulo-grafico">Sexo</h3>
      <Segmentado partes={partes(r.por_sexo, 'sexo', COLORES_SEXO)} />
    </Tarjeta>
  )
}
