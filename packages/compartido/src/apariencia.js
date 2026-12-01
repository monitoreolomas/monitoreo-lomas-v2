// Ícono y color de cada tipo y categoría. Los usan la app de carga (formularios y
// listados) y la de reportes (gráficos), para que todo se vea igual.
// Si en la base se agrega una categoría nueva, aparece con el ícono y color genéricos.
// Los colores de tipos y categorías de alerta son variables CSS (estilos.css) con su versión
// para modo oscuro, validadas para daltonismo con el validador de paletas (pauta dataviz).
import {
  Ambulance, Bandage, Bot, CarFront, CircleEllipsis, Cross, Flame, Footprints, HandCoins, HandHeart,
  MessageCircle, Monitor, Shield, ShieldExclamationPoint, ShoppingBag, Siren, Users,
} from 'lucide-react'


const GENERICO = { icono: CircleEllipsis, color: '#64748b' }

export const TIPOS_ALERTA = {
  Sistema: { icono: Monitor, color: 'var(--serie-sistema)' },
  WhatsApp: { icono: MessageCircle, color: 'var(--serie-whatsapp)' },
  Botmarket: { icono: Bot, color: 'var(--serie-botmarket)' },
}

export const CATEGORIAS_ALERTA = {
  Sirena: { icono: Siren, color: 'var(--serie-sirena)' },
  'Policía': { icono: Shield, color: 'var(--serie-policia)' },
  Ambulancia: { icono: Ambulance, color: 'var(--serie-ambulancia)' },
  Bomberos: { icono: Flame, color: 'var(--serie-bomberos)' },
  'Violencia de Género': { icono: HandHeart, color: 'var(--serie-vg)' },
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
