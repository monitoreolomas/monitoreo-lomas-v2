// Vista previa: sesión inventada. Con ?login en la dirección muestra la pantalla de ingreso.
import { createContext, useContext } from 'react'

const Contexto = createContext(null)
const conLogin = new URLSearchParams(window.location.search).has('login')
const rol = new URLSearchParams(window.location.search).get('rol') ?? 'admin'

export function SesionProvider({ children }) {
  const valor = {
    sesion: conLogin ? null : { user: { id: 'prueba', email: 'usuario_prueba@monitoreo-lomas.local' } },
    perfil: conLogin ? null : { id: 'prueba', nombre: 'Usuaria de Prueba', rol, activo: true, debe_cambiar_clave: false },
    errorPerfil: '',
    cargando: false,
    recargarPerfil: async () => {},
    salir: () => {},
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export const useSesion = () => useContext(Contexto)
