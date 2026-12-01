// Reglas de la contraseña que elige cada usuario. Supabase además exige su
// propio largo mínimo (configurarlo en 12 en Authentication → Sign In / Providers → Email).

export const LARGO_MINIMO_CLAVE = 12

/** Devuelve el problema de la contraseña nueva, o '' si está bien. */
export function problemaDeClave(nueva, repetida, usuario) {
  if (nueva.length < LARGO_MINIMO_CLAVE) return `Tiene que tener al menos ${LARGO_MINIMO_CLAVE} caracteres.`
  if (usuario && nueva.toLowerCase().includes(usuario.toLowerCase())) return 'No puede contener tu usuario.'
  if (/^(.)\1+$/.test(nueva)) return 'No puede ser un mismo carácter repetido.'
  if (nueva !== repetida) return 'Las dos contraseñas no coinciden.'
  return ''
}
