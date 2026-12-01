import { useState } from 'react'
import { ArrowLeft, CircleCheck, CircleExclamationPoint, KeyRound, LoaderCircle, Lock, LogOut, Save } from 'lucide-react'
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

  const largoOk = nueva.length >= LARGO_MINIMO_CLAVE

  return (
    <main className="pantalla-centrada pantalla-marca">
      <form className="tarjeta tarjeta-angosta login" onSubmit={guardar} noValidate>
        <div className="login-cabecera">
          <span className="insignia insignia-grande"><KeyRound size={26} /></span>
          <div>
            <span className="sobretitulo">Usuario: {usuario}</span>
            <h1>{obligatorio ? 'Elegí tu contraseña' : 'Cambiar contraseña'}</h1>
          </div>
          {obligatorio && (
            <p>Es tu primer ingreso o el administrador te asignó una contraseña provisoria. Elegí una propia que solo sepas vos.</p>
          )}
        </div>
        {listo ? (
          <>
            <p className="aviso aviso-ok" role="status"><CircleCheck size={18} /> Listo, tu contraseña se cambió.</p>
            <button type="button" className="boton boton-principal boton-grande boton-ancho" onClick={alTerminar}>
              <ArrowLeft size={18} /> Volver
            </button>
          </>
        ) : (
          <>
            <label className="campo">
              <span>Contraseña nueva</span>
              <div className="control">
                <Lock size={17} />
                <input type="password" value={nueva} onChange={(e) => setNueva(e.target.value)} autoComplete="new-password" autoFocus />
              </div>
              <span className="nota" style={{ color: largoOk ? 'var(--ok)' : undefined, fontWeight: 400 }}>
                {largoOk ? '✓ ' : ''}Al menos {LARGO_MINIMO_CLAVE} caracteres ({nueva.length}). Sirve una frase: tres o cuatro palabras con algún número.
              </span>
            </label>
            <label className="campo">
              <span>Repetila</span>
              <div className="control">
                <Lock size={17} />
                <input type="password" value={repetida} onChange={(e) => setRepetida(e.target.value)} autoComplete="new-password" />
              </div>
            </label>
            {error && <p className="aviso aviso-error" role="alert"><CircleExclamationPoint size={18} /> {error}</p>}
            <button className="boton boton-principal boton-grande boton-ancho" disabled={enviando}>
              {enviando ? <LoaderCircle size={18} className="girando" /> : <Save size={18} />}
              {enviando ? 'Guardando…' : 'Guardar contraseña'}
            </button>
            <button
              type="button"
              className="boton boton-texto boton-ancho"
              style={{ marginTop: 8 }}
              onClick={obligatorio ? salir : alTerminar}
            >
              {obligatorio ? <><LogOut size={16} /> Salir</> : <><ArrowLeft size={16} /> Cancelar</>}
            </button>
          </>
        )}
      </form>
    </main>
  )
}
