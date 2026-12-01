// Sesión del usuario y su perfil (nombre, rol, si debe cambiar la contraseña).
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase.js'
import { mensajeDeError } from './errores.js'

const ContextoSesion = createContext(null)

export function SesionProvider({ children }) {
  // undefined = todavía no se sabe; null = no hay.
  const [sesion, setSesion] = useState(undefined)
  const [perfil, setPerfil] = useState(undefined)
  const [errorPerfil, setErrorPerfil] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSesion(data.session))
    const { data } = supabase.auth.onAuthStateChange((_evento, nueva) => setSesion(nueva))
    return () => data.subscription.unsubscribe()
  }, [])

  const idUsuario = sesion?.user?.id

  const recargarPerfil = useCallback(async () => {
    if (!idUsuario) return
    const { data, error } = await supabase
      .from('perfiles')
      .select('id, nombre, rol, activo, debe_cambiar_clave')
      .eq('id', idUsuario)
      .maybeSingle()
    setErrorPerfil(error ? mensajeDeError(error) : '')
    setPerfil(error ? null : data)
  }, [idUsuario])

  useEffect(() => {
    if (sesion === undefined) return
    if (!idUsuario) {
      setPerfil(null)
      return
    }
    setPerfil(undefined)
    recargarPerfil()
  }, [sesion === undefined, idUsuario, recargarPerfil]) // eslint-disable-line react-hooks/exhaustive-deps

  const salir = useCallback(() => supabase.auth.signOut(), [])

  const valor = {
    sesion,
    perfil,
    errorPerfil,
    cargando: sesion === undefined || (Boolean(sesion) && perfil === undefined),
    recargarPerfil,
    salir,
  }
  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>
}

export function useSesion() {
  const valor = useContext(ContextoSesion)
  if (!valor) throw new Error('useSesion tiene que usarse dentro de <SesionProvider>')
  return valor
}
