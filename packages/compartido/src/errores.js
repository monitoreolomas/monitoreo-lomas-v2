// Traduce los errores de Supabase a mensajes claros para quien usa la app.

export function mensajeDeError(error) {
  if (!error) return ''
  const mensaje = String(error.message || error)
  const codigo = error.code || ''

  if (/failed to fetch|networkerror|load failed|network request failed/i.test(mensaje)) {
    return 'No hay conexión con el servidor. Revisá internet y probá de nuevo.'
  }
  if (/invalid login credentials/i.test(mensaje)) return 'Usuario o contraseña incorrectos.'
  if (codigo === 'same_password' || /should be different from the old/i.test(mensaje)) {
    return 'La contraseña nueva tiene que ser distinta de la actual.'
  }
  if (codigo === 'weak_password' || /password should be|weak/i.test(mensaje)) {
    return 'La contraseña es muy débil. Usá al menos 12 caracteres mezclando letras, números y símbolos.'
  }
  if (/jwt expired|refresh token/i.test(mensaje)) {
    return 'La sesión venció. Volvé a iniciar sesión.'
  }
  if (codigo === '42501' || /row-level security|permission denied/i.test(mensaje)) {
    return 'Tu usuario no tiene permiso para esta acción.'
  }
  if (codigo === '23503') {
    return 'Alguna de las opciones elegidas ya no es válida. Recargá la página y volvé a intentar.'
  }
  // Los controles de la base (migraciones 0003 y 0007) devuelven mensajes en español.
  if (codigo === '23514' && !/violates check constraint/i.test(mensaje)) return mensaje

  return `Ocurrió un error inesperado (${codigo || 'sin código'}). Si se repite, avisale al administrador.`
}
