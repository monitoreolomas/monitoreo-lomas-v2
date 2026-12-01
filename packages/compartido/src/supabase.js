// Cliente de Supabase compartido por las apps.
// La URL y la clave publishable se leen del .env de cada app. La clave
// publishable es pública por diseño: lo que cada usuario puede ver o cargar
// lo deciden los permisos (RLS) de la base, no esta clave.
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const clave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const configuracionCompleta = Boolean(url && clave)

export const supabase = configuracionCompleta
  ? createClient(url, clave, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null
