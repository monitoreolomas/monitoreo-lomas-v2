# Monitoreo Lomas v2 · contexto del proyecto

Reemplazo desde cero del sistema anterior de alertas y Tarima del municipio de Lomas de Zamora.
El recorrido completo de cómo se llegó hasta acá (decisiones, motivos, hallazgos) está en
`docs/historial.md`. Leerlo antes de tomar decisiones de diseño.

Manuales: `docs/manual-administracion.md` (gestión y arquitectura) y `docs/manual-usuario.md`
(uso de las apps). **Actualizarlos cuando cambie algo que describen** y regenerar los PDF
(`docs/pdf/`, con `npm run generar` en `scripts/manuales`).

Idioma: todo en español rioplatense (código, comentarios, textos de las apps y respuestas).

## Cómo trabajar con el usuario

- El usuario (admin y dueño del proyecto) no es desarrollador de tiempo completo: explicar en
  lenguaje claro, paso a paso, con la ruta exacta de cada botón en Supabase/GitHub/Cloudflare.
- El usuario aplica los cambios en Supabase a mano desde el **SQL Editor** (no hay CLI de
  Supabase instalada). Darle archivos SQL listos para pegar y decirle qué resultado esperar.
- **Migraciones: una vez aplicada, nunca se edita.** Cualquier cambio va en un archivo nuevo con
  el número siguiente (ya pasó: editar la 0001 después de aplicada rompió una consulta).
  Siempre probar con `supabase/pruebas/` antes de pasarle una migración.
- Antes de decisiones que cambian el producto, preguntar (con opciones y una recomendada).
- Nunca pedir ni escribir en el chat tokens, contraseñas ni la clave secret de Supabase.
  Si el usuario pega datos personales de vecinos, no repetirlos.

## Qué se construye

- **App de carga**: el usuario elige cargar una *alerta* o una *novedad de Tarima*. Antes de
  guardar muestra un resumen y pide confirmación. Lo cargado no se edita ni se borra desde la
  app; las correcciones las hace el admin desde el panel de Supabase (anulando, con motivo).
  Muestra lo cargado hoy y en el mes, con exportación a CSV.
  - Alerta: tipo (WhatsApp, Botmarket, Sistema), categoría (Sirena, Policía, Ambulancia,
    Bomberos, Violencia de Género), zona (CGM), fecha y hora (por defecto, ahora; no futuras).
  - Tarima: categoría → subcategoría dependiente (o *detalle* libre si es "Otros"), comisaría
    (la zona se completa sola), ¿se ve por cámara? y número de cámara, fecha y hora.
- **App de reportes**: el usuario elige el reporte de Alertas (incluye vecinos registrados y
  sirenas en vivo, y tiempos de respuesta/resolución) o el de Tarima. Incluye un chat de datos.
  WhatsApp y Botmarket se muestran siempre (en 0 mientras no haya cargas).
- **Stack (todo gratuito)**: Supabase (base, Auth, Edge Functions, pg_cron, Realtime) y
  Cloudflare (Workers con archivos estáticos) para el hosting (no Vercel: su plan gratuito es solo para uso no comercial).
  Frontend previsto: React + Vite (como el sistema viejo), un repo con las dos apps y código compartido.
- **Chat**: hoy Google Gemini (elegido por el usuario) detrás de la función `chat-datos`;
  más adelante Claude, cuando el dueño del proyecto lo apruebe (cambiar secretos `CHAT_*`). El chat solo consulta totales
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
Primera versión: solo existen dos usuarios, el del director (`direccion`) y el del admin.

## Inicio de sesión

- **Usuario y contraseña, sin correos** (decisión del usuario). En Supabase Auth cada cuenta
  usa el correo ficticio `<usuario>@monitoreo-lomas.local` (confirmado: Supabase lo acepta);
  la pantalla de login pide solo el usuario y le agrega el dominio. Sin recuperación por correo:
  el admin resetea desde el panel y vuelve a poner `debe_cambiar_clave = true`.
- Contraseña inicial al azar (mínimo 12 caracteres), distinta por persona. Si
  `perfiles.debe_cambiar_clave` es true, la app obliga a cambiarla (`supabase.auth.updateUser`)
  y después llama a `public.marcar_clave_cambiada()`.
- Una cuenta por persona, nunca compartida (la base registra el autor de cada carga).

## Fuentes de datos

- **Alertas**: histórico exportado una vez desde Novit como Excel, convertido con
  `scripts/bajada-alertas/convertir-excel.mjs` y cargado como tipo `Sistema`, origen `historico`
  (44.445 alertas, 12/06/2024 a 30/11/2026). Desde el 01/12/2026 todas se cargan a mano.
  No hay histórico de WhatsApp ni Botmarket.
- **Tarima**: histórico del Google Sheet, convertido con `scripts/importar-tarima/convertir-sheet.mjs`
  (13.489 novedades, 10/03/2025 a 30/11/2026). Desde ahora, solo el formulario nuevo.
  Reglas de la carga manual: `privado.validar_tarima()` (migración 0007).
- **Vecinos** (~41.800): tarea diaria, Edge Function `sincronizar-novit` (`configvecinos`).
  **La paginación de Novit empieza en `page=0`** (el sistema viejo arrancaba en 1 y perdía la
  primera página: ese era el "bug" que obligaba a pedir por `appType`). Páginas de 2000 y
  parámetro `select` para que **solo viajen** año de nacimiento, sexo, localidad, DNI escaneado,
  plataforma, activo, alta y categoría (solo el grupo: Normal o Violencia de género = VIOLENCIA DE
  GENERO + VG ALTO RIESGO, sin mirar vencimientos; migración 0019); si la API manda datos personales, la función cancela.
  Sexo: `true` = Masculino (como el sistema viejo; sin verificar).
- **Sirenas** (1.040): cada 2 minutos, un solo pedido. Se escriben solo las que cambiaron
  (Realtime). La base registra sola el historial online/offline con la hora de Novit (0008).
- La zona de vecinos y sirenas la asigna la base desde `localidad_novit` (+ `cgm_equivalencias`).
- Detalles de la API de Novit (endpoints, filtros, zonas horarias): ver `docs/historial.md`.

## Reglas que no se negocian

- Ningún token, clave ni contraseña en el código ni en git: van en `.env` (ignorado) o en los
  secretos de Supabase/Cloudflare. El token de Novit solo lo usan funciones del servidor.
- No se guardan nombre, DNI, email, teléfono, foto ni dirección de vecinos (Ley 25.326).
  Nunca pedir `configVecino` a la API de Novit.
- Ningún archivo con datos (`salida/`, `*.csv`) se sube a git.
- Todas las tablas con RLS; los permisos se resuelven en `privado.*` (migración 0001).
  Desde las apps solo se puede agregar (select + insert), nunca update/delete.
  En las políticas, las funciones van envueltas: `using ((select privado.puede_x()))`, para
  que se evalúen una vez por consulta y no por fila (ver 0013).
- Cupo de tráfico de salida (egress) del plan gratuito: 5 GB/mes. Las tareas automáticas no
  leen tablas de la base: mandan los datos a una función de la base que compara y responde
  poco (ver 0011; leer las sirenas cada 2 min gastaba ~4 GB/mes).
- En este proyecto las tablas nuevas no dan permisos automáticos a `service_role`: si una
  Edge Function escribe en una tabla, otorgarlos explícitamente en la migración (ver 0009).
- Fechas siempre en hora Argentina (`America/Argentina/Buenos_Aires`); nada de fechas fijas en el código.
- Los cálculos de los reportes se hacen en la base (vistas o funciones), no en el navegador.

## Supabase

- Proyecto `ckmmpbcktrepfiiycemj`, URL `https://ckmmpbcktrepfiiycemj.supabase.co`, región East US (North Virginia, `us-east-1`): al crearlo no había otra disponible.
- La clave **publishable** va en el `.env` de cada app (es pública por diseño; los permisos los
  da RLS). El usuario la tiene; pedírsela si hace falta (empieza con `sb_publishable_`).
  La clave secret/service_role nunca sale de Supabase.
- Aplicado en el proyecto real: migraciones 0001–0018, función chat-datos (con `/diagnostico`), históricos de alertas y Tarima,
  usuarios del director y del admin, función `sincronizar-novit` (publicada desde el editor del
  panel, "Verify JWT" apagado, secretos `NOVIT_TOKEN` y `CLAVE_TAREAS`) y `supabase/tareas/`.
  Primera sincronización OK el 01/12/2026: 41.798 vecinos y 1.040 sirenas (983 online).
  Función republicada con la 0011 (sirenas comparadas en la base) el 01/12/2026.
  Diagnóstico: `sync_ejecuciones` y, si está vacía, `net._http_response`.
- Verificado desde afuera (01/12/2026): sin sesión, todas las tablas devuelven permission denied.

## Estado y próximos pasos (01/12/2026)

Hecho (commit `3732d44`): base de datos (0001–0007), importaciones, scripts de conversión,
prueba de migraciones y permisos (`supabase/pruebas/`, todas OK).

Pendiente del usuario:
- (Hecho 01/12/2026: registro abierto apagado, verificado `disable_signup: true`.)
- (Hecho 01/12/2026: export crudo de Novit borrado; repo en GitHub
  `https://github.com/monitoreolomas/monitoreo-lomas-v2`, privado, push funcionando.)
- Token de Novit: el usuario no tiene contacto con Novit. Decidió (01/12/2026) usar el token
  actual: según él, solo lo vio él (corrige lo dicho en el historial). Va únicamente en los
  secretos de Supabase (`NOVIT_TOKEN`) y en `.env` locales ignorados.
- Re-exportar el 30/11/2026 completo de Novit y reimportarlo (la huella evita duplicados).

Hecho (01/12/2026): **app de carga** (`apps/carga` + `packages/compartido`, npm workspaces,
React 19 + Vite 8): login con usuario, cambio de contraseña obligatorio, módulos según rol,
formularios con confirmación y aviso de posibles duplicados, listado hoy/mes con CSV.
Compila y pasan las pruebas de `npm run probar`; **falta probarla con un usuario real**
(el usuario tiene que crear `apps/carga/.env` con la clave publishable).

Hecho (01/12/2026): **tareas automáticas** (`supabase/functions/sincronizar-novit`, migración
0008, `supabase/tareas/`). Probadas con `supabase/pruebas/probar-sincronizacion.mjs`
(`--novit` lee la API real sin escribir) y la prueba de migraciones. Aplicadas y funcionando.

Hecho (01/12/2026): app de carga probada por el usuario y renovada visualmente; **app de
reportes etapa 1 (alertas)** con migración 0010 (feriados, turnos, `reporte_alertas`).
Falta: aplicar la 0010 en Supabase y probar el reporte con datos reales.

Hecho (01/12/2026): botón PDF, semáforo, etapa 2 (vecinos y sirenas en vivo, 0013).

Chat (en pausa por decisión del usuario, 01/12/2026): 0017 aplicada y función con `/diagnostico`
publicada. El plan gratuito de Gemini no sirve hoy: Flash 503 (saturado), Pro 429 (sin cupo),
2.5 no disponible para cuentas nuevas, gemini-4-hydrogen no figura. Opciones ofrecidas: A) probar
los Flash Lite con `/diagnostico`; B) Gemini con facturación (recomendada para el análisis);
C) Groq gratis. La red de la PC del usuario bloquea las APIs de IA: probar siempre desde Supabase.

Hecho (02/12/2026): **Mi reporte** (pestaña para armar un reporte propio y guardarlo como plantilla;
migración 0018 aplicada; catálogo en `apps/reportes/src/mi-reporte/catalogo.jsx`).

Hecho (01/12/2026): **publicadas en Cloudflare**: carga https://monitoreo-lomas-carga.monitoreolomasapp.workers.dev y reportes https://monitoreo-lomas-reportes.monitoreolomasapp.workers.dev
(subdominio de cuenta `monitoreolomasapp`). El panel creó Workers, no Pages: se publica con
`apps/*/wrangler.jsonc` y deploy command `npx wrangler deploy --config apps/<app>/wrangler.jsonc`; `_headers` con
CSP en `apps/*/public`; si se agrega un servicio externo, sumarlo a `connect-src`).

## Entorno

- Node portable v26.13.1 en `C:\Users\AD857964\tools\node` (no se puede instalar Node en la
  máquina; está en el PATH del usuario). Si un comando no encuentra `node`, anteponer
  `$env:Path = "C:\Users\AD857964\tools\node;$env:Path"`.
- El proyecto está en `C:\Users\AD857964\proyectos\Monitoreo Lomas v2`, fuera de OneDrive a
  propósito (el Escritorio está redirigido a OneDrive y no se pueden excluir carpetas).
  Hay un acceso directo en el Escritorio. El respaldo es GitHub: commitear y pushear seguido.
- Las pruebas de la base usan PGlite; ya está instalado en `C:\Users\AD857964\tools\pg-prueba`
  (ahí también corre `probar.mjs`, que es el mismo que `supabase/pruebas/probar-migraciones.mjs`).
- Sistema viejo (solo para reutilizar código):
  `C:\Users\AD857964\OneDrive - Golden Arch Development Corp\Escritorio\Variado\Alertas Monitoreo\`
  (`alertas_dashboard`, `alertas_formulario`). Documento de diseño v2 en esa carpeta:
  `diseno\diseno-monitoreo-lomas.html`.
