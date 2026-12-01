// Vista previa de la app con datos inventados, sin Supabase: `npm run vista-previa -w apps/reportes`.
// Reemplaza la conexión y la sesión reales por las de la carpeta vista-previa/.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const simulado = (archivo) => fileURLToPath(new URL(`./vista-previa/${archivo}`, import.meta.url))
const REEMPLAZOS = {
  'supabase.js': simulado('supabase-simulado.js'),
  'sesion.jsx': simulado('sesion-simulada.jsx'),
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'reemplazar-conexion',
      enforce: 'pre',
      async resolveId(fuente, importador, opciones) {
        const nombre = fuente.split('/').pop()
        if (!REEMPLAZOS[nombre] || importador?.includes('vista-previa')) return null
        const resuelto = await this.resolve(fuente, importador, { ...opciones, skipSelf: true })
        return resuelto?.id.replaceAll('\\', '/').includes('packages/compartido/src/') ? REEMPLAZOS[nombre] : null
      },
    },
  ],
  server: { port: 5198, strictPort: true },
})
