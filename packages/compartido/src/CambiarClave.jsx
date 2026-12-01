import { useState } from 'react'
import { supabase } from './supabase.js'
import { mensajeDeError } from './errores.js'
import { correoAUsuario } from './roles.js'
import { useSesion } from './sesion.jsx'
import { LARGO_MINIMO_CLAVE, problemaDeClave } from './claves.js'

/**
 * Cambio de contraseña. Con `obligatorio`, es la pantalla que aparece cuando
 * el perfil tiene debe_cambiar_clave = true (primer ingreso o reseteo del admin).
 */
export function CambiarClave({ obligatorio = false, alTerminar }) {
  const { sesion, recargarPerfil, salir } = useSesion()
  const usuario = correoAUsuario(sesion?.user?.email)
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState(false)

  async function guardar(e) {
    e.preventDefault()
    const problema = problemaDeClave(nueva, repetida, usuario)
    if (problema) {
      setError(problema)
      return
    }
    setEnviando(true)
    setError('')
    const { error } = await supabase.auth.updateUser({ password: nueva })
    if (error) {
      setEnviando(false)
      setError(mensajeDeError(error))
      return
    }
    const { error: errorMarca } = await supabase.rpc('marcar_clave_cambiada')
    setEnviando(false)
    if (errorMarca) {
      setError(`La contraseña se cambió, pero no se pudo registrar: ${mensajeDeError(errorMarca)}`)
      return
    }
    setNueva('')
    setRepetida('')
    if (obligatorio) await recargarPerfil()
    else setListo(true)
  }

  return (
    <main className="pantalla-centrada">
      <form className="tarjeta tarjeta-angosta" onSubmit={guardar} noValidate>
        <p className="sobretitulo">Usuario: {usuario}</p>
        <h1>{obligatorio ? 'Elegí tu contraseña' : 'Cambiar contraseña'}</h1>
        {obligatorio && (
          <p>
            Es tu primer ingreso o el administrador te asignó una contraseña provisoria.
            Antes de seguir, elegí una propia que solo sepas vos.
          </p>
        )}
        {listo ? (
          <>
            <p className="aviso aviso-ok" role="status">Listo, tu contraseña se cambió.</p>
            <button type="button" className="boton boton-principal boton-ancho" onClick={alTerminar}>
              Volver
            </button>
          </>
        ) : (
          <>
            <label className="campo">
              <span>Contraseña nueva</span>
              <input
                type="password"
                value={nueva}
                onChange={(e) => setNueva(e.target.value)}
                autoComplete="new-password"
                autoFocus
              />
            </label>
            <label className="campo">
              <span>Repetila</span>
              <input
                type="password"
                value={repetida}
                onChange={(e) => setRepetida(e.target.value)}
                autoComplete="new-password"
              />
            </label>
            <p className="nota">
              Al menos {LARGO_MINIMO_CLAVE} caracteres. Conviene una frase fácil de recordar para vos
              y difícil de adivinar para otros (por ejemplo, tres o cuatro palabras con algún número).
            </p>
            {error && <p className="aviso aviso-error" role="alert">{error}</p>}
            <button className="boton boton-principal boton-ancho" disabled={enviando}>
              {enviando ? 'Guardando…' : 'Guardar contraseña'}
            </button>
            {obligatorio ? (
              <button type="button" className="boton boton-texto boton-ancho" onClick={salir}>
                Salir
              </button>
            ) : (
              <button type="button" className="boton boton-texto boton-ancho" onClick={alTerminar}>
                Cancelar
              </button>
            )}
          </>
        )}
      </form>
    </main>
  )
}
