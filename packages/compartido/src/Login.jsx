import { useState } from 'react'
import { supabase } from './supabase.js'
import { mensajeDeError } from './errores.js'
import { usuarioACorreo } from './roles.js'

export function Login({ titulo }) {
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function ingresar(e) {
    e.preventDefault()
    if (!usuario.trim() || !clave) {
      setError('Completá el usuario y la contraseña.')
      return
    }
    setEnviando(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({
      email: usuarioACorreo(usuario),
      password: clave,
    })
    setEnviando(false)
    if (error) {
      setError(mensajeDeError(error))
      setClave('')
    }
  }

  return (
    <main className="pantalla-centrada">
      <form className="tarjeta tarjeta-angosta" onSubmit={ingresar} noValidate>
        <p className="sobretitulo">Monitoreo Lomas de Zamora</p>
        <h1>{titulo}</h1>
        <label className="campo">
          <span>Usuario</span>
          <input
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck="false"
            autoFocus
          />
        </label>
        <label className="campo">
          <span>Contraseña</span>
          <input
            type="password"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        {error && <p className="aviso aviso-error" role="alert">{error}</p>}
        <button className="boton boton-principal boton-ancho" disabled={enviando}>
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
        <p className="nota">¿Olvidaste la contraseña? Pedile al administrador que te asigne una nueva.</p>
      </form>
    </main>
  )
}
