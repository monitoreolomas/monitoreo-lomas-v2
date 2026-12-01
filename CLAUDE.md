# Monitoreo Lomas v2 · contexto del proyecto

Reemplazo desde cero del sistema anterior de alertas y Tarima del municipio de Lomas de Zamora.
El sistema anterior está en
`C:\Users\AD857964\OneDrive - Golden Arch Development Corp\Escritorio\Variado\Alertas Monitoreo\`
(`alertas_dashboard` y `alertas_formulario`) y se usa solo como fuente de código para reutilizar.
El documento de diseño completo está en esa misma carpeta: `diseno\diseno-monitoreo-lomas.html`.

Idioma: todo en español rioplatense (código, comentarios, textos de las apps y respuestas).

## Qué se construye

- **App de carga**: el usuario elige cargar una *alerta* (WhatsApp, Botmarket o Sistema) o una
  *novedad de Tarima*. Antes de guardar muestra un resumen y pide confirmación. Lo cargado no se
  edita ni se borra desde la app; las correcciones las hace el admin desde el panel de Supabase
  (preferentemente anulando, con motivo).
- **App de reportes**: el usuario elige el reporte de Alertas (incluye vecinos registrados y
  sirenas en vivo) o el de Tarima. Incluye un chat de datos.
- **Stack (todo gratuito)**: Supabase (base, Auth, Edge Functions, pg_cron, Realtime) y
  Cloudflare Pages para el hosting (no Vercel: su plan gratuito es solo para uso no comercial).
- **Chat**: hoy un modelo gratuito (Gemini, Groq u OpenRouter) detrás de una capa intermedia;
  más adelante Claude, cuando el dueño del proyecto lo apruebe. El chat solo consulta totales
  y agrupaciones mediante funciones definidas por nosotros, nunca registros de personas.

## Usuarios y roles (7 personas)

| Rol | Personas | Carga alertas | Carga Tarima | Reporte alertas | Reporte Tarima |
|---|---|---|---|---|---|
| operador_alertas | 2 | sí | | | |
| encargado_alertas | 1 | sí | | sí | |
| operador_tarima | 1 | | sí | | |
| encargado_tarima | 1 | | sí | | sí |
| direccion | 2 (director y ayudante) | | | sí | sí |
| admin | 1 (el dueño del repo) | sí | sí | sí | sí |

Quienes cargan ven lo cargado en el mes en curso (para evitar duplicados).

## Inicio de sesión

- **Usuario y contraseña, sin correos** (decisión del usuario). En Supabase Auth cada cuenta
  usa el correo ficticio `<usuario>@monitoreo-lomas.local`; la pantalla de login pide solo el
  usuario y le agrega el dominio. Sin recuperación por correo: el admin resetea desde el panel.
- Contraseña inicial al azar (mínimo 12 caracteres), distinta por persona. Si
  `perfiles.debe_cambiar_clave` es true, la app obliga a cambiarla (`supabase.auth.updateUser`)
  y después llama a `public.marcar_clave_cambiada()`.
- Una cuenta por persona, nunca compartida.
- Confirmado en el proyecto real: Supabase acepta el dominio `.local` (ya se creó un usuario).
- Primera versión: solo dos usuarios, el del director (rol `direccion`) y el del dueño del
  proyecto (rol `admin`). Los otros cinco se crean más adelante.

## Fuentes de datos

- **Alertas**: histórico exportado una vez desde Novit (monitoreo.grupocontrol.ar) como Excel,
  convertido con `scripts/bajada-alertas/convertir-excel.mjs` y cargado como tipo `Sistema`,
  origen `historico`. Desde el 01/12/2026 todas se cargan a mano en la app de carga.
  Histórico: 44.445 alertas, 12/06/2024 a 30/11/2026. Las horas del Excel ya están en hora Argentina.
- **Tarima**: histórico en un Google Sheet, convertido con `scripts/importar-tarima/convertir-sheet.mjs`
  (13.489 novedades, 10/03/2025 a 30/11/2026); después, solo el formulario. Decisiones (01/12/2026):
  "Otros" lleva `detalle` en texto libre; la zona (CGM) sale sola de la comisaría
  (`comisarias.cgm`); fechas de evento imposibles se reemplazan por la fecha de carga;
  cámara vacía en el histórico = sin dato (antes de sep-2025 no se preguntaba).
  Las reglas de la carga manual están en `privado.validar_tarima()` (migración 0007).
- **Vecinos**: tarea diaria desde la API de Novit (`apis2.novit.gpesistemas.ar/monitoreo/configvecinos`).
  La API no devuelve todo sin filtro: hay que pedir por `appType` (android, ios, web, null).
  Se guardan solo año de nacimiento, sexo, zona, barrio, DNI escaneado, plataforma, activo y alta.
- **Sirenas**: tarea cada 2 a 5 minutos desde `.../monitoreo/sirenas` (páginas de 15).
  La base registra sola el historial de cambios online/offline.
- Centro de monitoreo de Lomas en Novit: `637d068478b7e1020fe3cec6`.

## Reglas que no se negocian

- Ningún token, clave ni contraseña en el código ni en git: van en `.env` (ignorado) o en los
  secretos de Supabase/Cloudflare. El token de Novit solo lo usan funciones del servidor.
- No se guardan nombre, DNI, email, teléfono, foto ni dirección de vecinos (Ley 25.326).
  Nunca pedir `configVecino` a la API de Novit.
- Ningún archivo con datos (`salida/`, `*.csv`) se sube a git.
- Todas las tablas con RLS; los permisos se resuelven en `privado.*` (ver migración 0001).
- Fechas siempre en hora Argentina (`America/Argentina/Buenos_Aires`); nada de fechas fijas en el código.
- Los cálculos de los reportes se hacen en la base (vistas o funciones), no en el navegador.

## Estado (01/12/2026)

Hecho:
- `supabase/migrations/0001`–`0007`: roles, catálogos, alertas, Tarima, vecinos, sirenas,
  sync, datos iniciales, cambio de contraseña y ajustes de Tarima. Probado en PGlite con
  `supabase/pruebas/` (todas las pruebas OK).
- `supabase/importacion/`: importación de los históricos de alertas y Tarima (probadas con los CSV reales).
- `scripts/bajada-alertas/`: conversor del Excel de Novit y script alternativo por API.
- `scripts/importar-tarima/`: conversor del Google Sheet de Tarima.

Supabase (proyecto `ckmmpbcktrepfiiycemj`, URL `https://ckmmpbcktrepfiiycemj.supabase.co`):
- La clave publishable va en el `.env` de cada app (es pública por diseño; los permisos los da RLS).
  La clave secret/service_role nunca sale de Supabase.
- Verificado desde afuera: sin sesión, todas las tablas devuelven permission denied.

- No hay histórico de WhatsApp ni Botmarket (decisión del usuario, 01/12/2026): esas alertas
  existen solo desde que se cargan en el formulario nuevo. El reporte las muestra igual,
  en 0 mientras no haya cargas (no ocultar los indicadores).

Pendiente del usuario:
- Pedir a Novit un token nuevo de solo lectura (el viejo quedó expuesto en el código anterior).
- Desactivar el registro abierto en Supabase (Authentication → Sign In / Providers →
  "Allow new users to sign up"). Al 01/12/2026 seguía activo (`/auth/v1/settings` → disable_signup: false).
- Borrar el export crudo de Novit (`scripts/bajada-alertas/salida/alertas historico.csv`):
  tiene nombres y direcciones de vecinos y ya no hace falta (el histórico está importado).
- Crear el repositorio privado `monitoreo-lomas-v2` en GitHub y una cuenta de Cloudflare.
- Re-exportar el 30/11/2026 completo y reimportarlo (la huella evita duplicados).

Aplicado en el Supabase real (01/12/2026): migraciones 0001–0007, histórico de alertas,
histórico de Tarima, usuarios del director y del admin.

Próximos pasos de desarrollo:
1. ~~Importación del Google Sheet de Tarima~~ (hecho y aplicado).
2. ~~Importación de WhatsApp y Botmarket~~ (descartado: no hay histórico).
3. App de carga.
4. Tareas automáticas de vecinos y sirenas (Edge Functions + pg_cron).
5. App de reportes (con tiempos de respuesta y resolución, nuevos respecto del sistema viejo).
6. Chat.

## Entorno

- Node portable v26.13.1 en `C:\Users\AD857964\tools\node` (no se puede instalar Node en la
  máquina). Está en el PATH del usuario.
- El proyecto está en `C:\Users\AD857964\proyectos\Monitoreo Lomas v2`, fuera de OneDrive a
  propósito (por `node_modules`). El respaldo es GitHub: commitear y pushear seguido.
