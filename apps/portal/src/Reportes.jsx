// La app de reportes dentro del portal.
import { puede } from '@monitoreo/compartido/roles.js'
import { MODULOS, Principal } from '../../reportes/src/App.jsx'

export default function Reportes({ rol, ...props }) {
  const modulos = MODULOS.filter((m) => (m.permisos ?? [m.permiso]).some((p) => puede(rol, p)))
  return <Principal modulos={modulos} {...props} />
}
