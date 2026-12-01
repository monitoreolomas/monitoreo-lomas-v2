// Lectura de datos de los reportes. Los cálculos los hace la base (funciones reporte_*).
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@monitoreo/compartido/supabase.js'
import { mensajeDeError } from '@monitoreo/compartido/errores.js'

/**
 * Llama a una función de la base y guarda el resultado. Mientras recarga, conserva el
 * resultado anterior (el reporte se atenúa en lugar de vaciarse).
 */
export function useFuncion(nombre, parametros) {
  const [estado, setEstado] = useState({ datos: null, error: '', cargando: true })
  const clave = JSON.stringify(parametros)
  const ultima = useRef(0)

  useEffect(() => {
    if (!parametros) return
    const pedido = ++ultima.current
    setEstado((e) => ({ ...e, cargando: true }))
    supabase.rpc(nombre, parametros).then(({ data, error }) => {
      if (pedido !== ultima.current) return // llegó tarde: ya se pidió otra cosa
      setEstado((e) => (error ? { ...e, error: mensajeDeError(error), cargando: false } : { datos: data, error: '', cargando: false }))
    })
  }, [nombre, clave]) // eslint-disable-line react-hooks/exhaustive-deps

  return estado
}

/** Catálogos para filtros y mapa (se leen una vez). */
export function useCatalogosReporte() {
  const [estado, setEstado] = useState({ catalogos: null, error: '' })
  useEffect(() => {
    Promise.all([
      supabase.from('categorias_alerta').select('nombre').eq('activo', true).order('orden'),
      supabase.from('cgm').select('nombre, geojson').eq('activo', true).order('orden'),
      supabase.from('categorias_tarima').select('nombre').eq('activo', true).order('orden'),
      supabase.from('comisarias').select('nombre').eq('activo', true).order('orden'),
    ]).then(([cat, zonas, catTarima, comisarias]) => {
      const fallida = [cat, zonas, catTarima, comisarias].find((r) => r.error)
      if (fallida) return setEstado({ catalogos: null, error: mensajeDeError(fallida.error) })
      setEstado({
        error: '',
        catalogos: {
          categoriasAlerta: cat.data.map((c) => c.nombre),
          zonas: zonas.data,
          categoriasTarima: catTarima.data.map((c) => c.nombre),
          comisarias: comisarias.data.map((c) => c.nombre),
        },
      })
    })
  }, [])
  return estado
}
