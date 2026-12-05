// La app de carga dentro del portal.
import { puede } from '@monitoreo/compartido/roles.js'
import { MODULOS, Principal } from '../../carga/src/App.jsx'

export default function Carga({ rol, ...props }) {
  const modulos = MODULOS.filter((m) => (m.permisos ?? [m.permiso]).some((p) => puede(rol, p)))
  return <Principal modulos={modulos} {...props} />
}
