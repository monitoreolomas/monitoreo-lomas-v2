// Flujo común de los formularios: resumen → confirmación → guardar.
import { useCallback, useRef, useState } from 'react'
import { supabase } from '@monitoreo/compartido/supabase.js'
import { mensajeDeError } from '@monitoreo/compartido/errores.js'

export function useGuardado(tabla, alGuardar) {
  // pendiente: { fila, resumen: [[etiqueta, valor]], avisos: [texto], descripcion }
  const [pendiente, setPendiente] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [guardado, setGuardado] = useState('')
  const enCurso = useRef(false)

  const pedirConfirmacion = useCallback((datos) => {
    setError('')
    setGuardado('')
    setPendiente(datos)
  }, [])

  const volver = useCallback(() => setPendiente(null), [])

  /** Guarda lo pendiente. Devuelve true si se guardó. */
  const confirmar = useCallback(async () => {
    if (!pendiente || enCurso.current) return false   // evita guardar dos veces con doble clic
    enCurso.current = true
    setGuardando(true)
    setError('')
    // Sin devolver la fila: quien carga solo puede leer el mes en curso, y una
    // carga con fecha del mes anterior haría fallar la lectura posterior.
    const { error } = await supabase.from(tabla).insert(pendiente.fila)
    enCurso.current = false
    setGuardando(false)
    if (error) {
      setError(mensajeDeError(error))
      return false
    }
    setGuardado(pendiente.descripcion)
    setPendiente(null)
    alGuardar()
    return true
  }, [pendiente, tabla, alGuardar])

  return { pendiente, guardando, error, guardado, pedirConfirmacion, volver, confirmar, limpiarGuardado: () => setGuardado('') }
}
