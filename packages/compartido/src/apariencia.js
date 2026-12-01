// Ícono y color de cada tipo y categoría. Los usan la app de carga (formularios y
// listados) y la de reportes (gráficos), para que todo se vea igual.
// Si en la base se agrega una categoría nueva, aparece con el ícono y color genéricos.
import {
  Ambulance, Bandage, Bot, CarFront, CircleEllipsis, Cross, Flame, Footprints, HandCoins, HandHeart,
  MessageCircle, Monitor, Shield, ShieldExclamationPoint, ShoppingBag, Siren, Users,
} from 'lucide-react'


const GENERICO = { icono: CircleEllipsis, color: '#64748b' }

export const TIPOS_ALERTA = {
  Sistema: { icono: Monitor, color: '#4f46e5' },
  WhatsApp: { icono: MessageCircle, color: '#16a34a' },
  Botmarket: { icono: Bot, color: '#0891b2' },
}

export const CATEGORIAS_ALERTA = {
  Sirena: { icono: Siren, color: '#d97706' },
  'Policía': { icono: Shield, color: '#2563eb' },
  Ambulancia: { icono: Ambulance, color: '#dc2626' },
  Bomberos: { icono: Flame, color: '#ea580c' },
  'Violencia de Género': { icono: HandHeart, color: '#9333ea' },
}

export const CATEGORIAS_TARIMA = {
  Robo: { icono: HandCoins, color: '#dc2626' },
  Hurto: { icono: ShoppingBag, color: '#d97706' },
  'Accidente de tránsito': { icono: CarFront, color: '#0891b2' },
  Conflicto: { icono: Users, color: '#7c3aed' },
  Violencia: { icono: ShieldExclamationPoint, color: '#be185d' },
  Heridos: { icono: Bandage, color: '#e11d48' },
  'Persecución': { icono: Footprints, color: '#2563eb' },
  Obito: { icono: Cross, color: '#475569' },
  Incendios: { icono: Flame, color: '#ea580c' },
  Otros: { icono: CircleEllipsis, color: '#0f766e' },
}

/** Ícono y color de un valor dentro de uno de los mapas de arriba. */
export const apariencia = (mapa, nombre) => mapa[nombre] ?? GENERICO

/** Arma las opciones de un grupo de botones a partir de una lista de nombres. */
export const opcionesCon = (mapa, nombres) =>
  nombres.map((n) => ({ valor: n, texto: n, ...apariencia(mapa, n) }))
