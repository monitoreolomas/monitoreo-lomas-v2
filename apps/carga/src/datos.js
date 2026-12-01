// Lectura de catálogos y de lo cargado en el mes.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@monitoreo/compartido/supabase.js'
import { traerTodas } from '@monitoreo/compartido/consultas.js'
import { mensajeDeError } from '@monitoreo/compartido/errores.js'
import { inicioMesAR, minutosEntre, formatearHora } from '@monitoreo/compartido/fechas.js'

/** Opciones de los formularios (solo las activas, en el orden definido en la base). */
export function useCatalogos() {
  const [estado, setEstado] = useState({ catalogos: null, error: '' })

  useEffect(() => {
    let vigente = true
    const leer = (tabla, columnas) =>
      supabase.from(tabla).select(columnas).eq('activo', true).order('orden').order('nombre')
    Promise.all([
      leer('cgm', 'nombre'),
      leer('categorias_alerta', 'nombre'),
      leer('comisarias', 'nombre, cgm'),
      leer('categorias_tarima', 'nombre'),
      leer('subcategorias_tarima', 'categoria, nombre'),
    ]).then((respuestas) => {
      if (!vigente) return
      const fallida = respuestas.find((r) => r.error)
      if (fallida) {
        setEstado({ catalogos: null, error: mensajeDeError(fallida.error) })
        return
      }
      const [zonas, categoriasAlerta, comisarias, categoriasTarima, subcategorias] = respuestas.map((r) => r.data)
      setEstado({
        error: '',
        catalogos: {
          zonas: zonas.map((z) => z.nombre),
          categoriasAlerta: categoriasAlerta.map((c) => c.nombre),
          comisarias,
          categoriasTarima: categoriasTarima.map((c) => c.nombre),
          subcategorias,
        },
      })
    }).catch((e) => vigente && setEstado({ catalogos: null, error: mensajeDeError(e) }))
    return () => {
      vigente = false
    }
  }, [])

  return estado
}

/** Todo lo cargado en una tabla desde el 1° del mes en curso (incluye anuladas). */
export function useCargadoDelMes(tabla, columnas) {
  const [filas, setFilas] = useState(null)
  const [error, setError] = useState('')
  const [actualizando, setActualizando] = useState(false)

  const recargar = useCallback(async () => {
    setActualizando(true)
    try {
      const datos = await traerTodas(() =>
        supabase
          .from(tabla)
          .select(columnas)
          .gte('fecha', inicioMesAR())
          .order('fecha', { ascending: false })
          .order('horario', { ascending: false })
          .order('id', { ascending: false }),
      )
      setFilas(datos)
      setError('')
    } catch (e) {
      setError(mensajeDeError(e))
    } finally {
      setActualizando(false)
    }
  }, [tabla, columnas])

  useEffect(() => {
    recargar()
  }, [recargar])

  return { filas, error, actualizando, recargar }
}

/**
 * Registros ya cargados que parecen el mismo hecho: misma fecha, mismos valores
 * en `campos` y a 15 minutos o menos. Sirve para avisar antes de guardar.
 */
export function buscarParecidos(filas, nuevo, campos, margenMinutos = 15) {
  return (filas ?? []).filter(
    (f) =>
      !f.anulada &&
      campos.every((c) => f[c] === nuevo[c]) &&
      minutosEntre(f.fecha, formatearHora(f.horario), nuevo.fecha, nuevo.horario) <= margenMinutos,
  )
}
