import { useState } from 'react'
import { CircleExclamationPoint, LoaderCircle, Lock, LogIn, RadioTower, User } from 'lucide-react'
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
    <main className="pantalla-centrada pantalla-marca">
      <form className="tarjeta tarjeta-angosta login" onSubmit={ingresar} noValidate>
        <div className="login-cabecera">
          <span className="insignia insignia-grande"><RadioTower size={26} /></span>
          <div>
            <span className="sobretitulo">Monitoreo Lomas de Zamora</span>
            <h1>{titulo}</h1>
          </div>
          <p>Ingresá con tu usuario y contraseña.</p>
        </div>
        <label className="campo">
          <span>Usuario</span>
          <div className="control">
            <User size={17} />
            <input
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck="false"
              placeholder="tu_usuario"
              autoFocus
            />
          </div>
        </label>
        <label className="campo">
          <span>Contraseña</span>
          <div className="control">
            <Lock size={17} />
            <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" />
          </div>
        </label>
        {error && (
          <p className="aviso aviso-error" role="alert"><CircleExclamationPoint size={18} /> {error}</p>
        )}
        <button className="boton boton-principal boton-grande boton-ancho" disabled={enviando}>
          {enviando ? <LoaderCircle size={18} className="girando" /> : <LogIn size={18} />}
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
        <p className="nota" style={{ textAlign: 'center', margin: '16px 0 0' }}>
          ¿Olvidaste la contraseña? Pedile al administrador que te asigne una nueva.
        </p>
      </form>
    </main>
  )
}
