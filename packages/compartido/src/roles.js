// Qué puede hacer cada rol. Es solo para decidir qué mostrar en pantalla:
// los permisos reales los controla la base (privado.* en la migración 0001).

export const NOMBRES_DE_ROL = {
  operador_alertas: 'Operador de alertas',
  encargado_alertas: 'Encargado de alertas',
  operador_tarima: 'Operador de Tarima',
  encargado_tarima: 'Encargado de Tarima',
  direccion: 'Dirección',
  admin: 'Administrador',
}

const PERMISOS = {
  cargarAlertas: ['operador_alertas', 'encargado_alertas', 'admin'],
  cargarTarima: ['operador_tarima', 'encargado_tarima', 'admin'],
  verReporteAlertas: ['encargado_alertas', 'direccion', 'admin'],
  verReporteTarima: ['encargado_tarima', 'direccion', 'admin'],
}

export const puede = (rol, permiso) => PERMISOS[permiso]?.includes(rol) ?? false

// Usuario sin correos: Supabase usa el correo ficticio <usuario>@monitoreo-lomas.local.
export const DOMINIO_USUARIOS = 'monitoreo-lomas.local'

export function usuarioACorreo(usuario) {
  const limpio = usuario.trim().toLowerCase()
  return limpio.includes('@') ? limpio : `${limpio}@${DOMINIO_USUARIOS}`
}

export const correoAUsuario = (correo) => (correo || '').split('@')[0]
