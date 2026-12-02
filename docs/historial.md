# Historial del proyecto

Recorrido de cómo se llegó al diseño actual (conversación del 30/11 y 01/12/2026), con los
motivos de cada decisión. Para el estado actual y las reglas, ver `../CLAUDE.md`.

## 1. Revisión del sistema anterior (30/11/2026)

El sistema anterior (`alertas_dashboard` + `alertas_formulario`, React + Vite en Vercel, datos en
Supabase y Google Sheets) se revisó completo. Problemas encontrados:

**Seguridad (críticos)**
- Token de la API de Novit escrito en el código del frontend (`App.jsx`) y en el historial de
  git: visible para cualquiera que abriera la página. Debe considerarse comprometido.
- La pantalla de Usuarios traía hasta 50.000 vecinos con todos sus campos (nombre, email, fecha
  de nacimiento) usando la clave pública de Supabase: cualquiera podía descargar la base.
- Ninguna de las dos apps tenía inicio de sesión. El formulario guardaba alertas con la clave
  pública (cualquiera podía cargar alertas falsas) y `/api/tarima-form` escribía en el Sheet sin control.
- El chat mandaba datos de vecinos (nombres, edades) a modelos gratuitos de OpenRouter.
- La planilla de Tarima estaba publicada en la web con el link en el código.

**Funcionamiento**
- 3 de las 4 tareas de GitHub Actions apuntaban a archivos inexistentes.
- Fechas fijas en el código (abril 2026) en filtros, en "hoy" y en el prompt del chat.
- La sincronización vaciaba la tabla y la volvía a llenar (el reporte la veía vacía mientras tanto).
- `APP_ENABLED` invertido; todo se calculaba en el navegador; `App.jsx` de ~1.900 líneas.

**Decisión**: arrancar de cero (el usuario quiere agregar funciones y hacerlo bien desde la
seguridad), reutilizando la lógica que funcionaba: normalización de datos de Novit, parser de
la planilla, cálculo de turno/franja/riesgo, polígonos de las zonas, herramientas y reglas del chat.

## 2. Diseño de v2

- Dos apps (carga y reportes) sobre una única base en Supabase, con login obligatorio y roles.
- Alertas: se evaluó conectarse en vivo a Novit vs. copiar los datos. Se eligió **copiar a
  Supabase** (token solo en servidor, la API pagina de a poco y tiene bugs, los reportes y el
  chat necesitan historia y agregaciones, no depender de la disponibilidad de Novit).
  Finalmente el usuario decidió: bajada histórica única + carga manual diaria de todas las alertas.
- Roles definidos con el usuario (ver tabla en CLAUDE.md). Los operadores no ven reportes;
  cada encargado ve solo el reporte de su área.
- Lo cargado no se borra ni se edita desde la app (ya había confirmación previa en el formulario
  viejo). Las correcciones las hace el admin desde la tabla. Se sugirió anular con motivo.
- Vecinos: solo edad, sexo, zona, DNI escaneado y plataforma (el nombre no interesa).
- Sirenas: se mantienen, "en vivo" (no hay exportación en Novit).
- Hosting: Cloudflare Pages en lugar de Vercel.
- Chat: gratuito por ahora; Claude más adelante si el dueño del proyecto lo aprueba.

## 3. API de Novit (hallazgos)

- Base: `https://apis2.novit.gpesistemas.ar/monitoreo/` (endpoints `alertas`, `configvecinos`,
  `sirenas`, `localidades`, `centrosMonitoreo`, `AlertaMensajes`). Autenticación `Bearer`.
- La web que usan los operadores es `https://monitoreo.grupocontrol.ar` (Angular con service
  worker: en DevTools las respuestas reales están en las filas con ⚙ de `ngsw-worker.js`).
- Parámetros: `limit`, `page`, `sort` (ej. `-fechaCreacion`), `populate` (JSON con relaciones)
  y `filter` (JSON estilo MongoDB: `$and`, `$or`, `$nor`, `$gte`, `$ne`...).
- Centro de monitoreo COM Lomas de Zamora: `637d068478b7e1020fe3cec6`. La pantalla no filtra por
  centro: Novit decide qué alertas ve cada usuario según su sesión.
- `fechaCreacion` viene en **UTC** (una alerta de las 21:48 del 30/11 figura como 01/12 00:48).
  En cambio, el **Excel exportado ya viene en hora Argentina** (verificado con la distribución por hora).
- Campos útiles de una alerta: `counter` (el "ID #" de la pantalla), `boton.nombre` (categoría:
  Ambulancia, Policía...), `localidad.nombre` (zona), `estadoActual`, `tiempoRespuesta` y
  `tiempoResolucion` (en ms), `centroDerivado`, `sirena.chipId`, `creadoPorMonitoreo`,
  `categoria.nombre` (prioridad: NORMAL...).
- `configVecino` trae nombre, DNI, email, teléfono, fecha de nacimiento, foto y domicilio:
  **nunca pedirlo**. `direccion` y `ubicacion` de la alerta suelen ser el domicilio del vecino.
- Volumen: unas 80 alertas por día; 44 mil en total desde jun-2024.
- El token que usaba el sistema viejo es de API (fijo) y servía para vecinos y sirenas; para
  alertas no se probó. Hay que pedir uno nuevo de solo lectura.

## 4. Histórico de alertas

- Se exportó a Excel desde la pantalla de Novit (columnas: Fecha, Hora, Vecino, Estado Actual,
  Zona, Dirección, Tiempo de Respuesta, Tiempo de Resolucion, Localidad, Tipo, Categoría,
  Tipo original, Categoría original, Prioridad, Usuario). No trae el ID de la alerta; el usuario
  decidió que no hace falta porque el histórico no cambia. Para evitar duplicados se usa una
  **huella** (SHA-256 de la fila original completa).
- Se descartan Vecino, Dirección y Usuario (operador). "Tipo" es la categoría (botón).
- "Lomas" se traduce a "Lomas de Zamora"; "No cargado" (960 alertas) queda sin zona.
- Tiempos en texto ("8m 49s", "1h 59m") pasados a segundos.
- Resultado: 44.445 alertas (1 duplicada exacta descartada), Sirena 42%, Policía 30%.
  "Tipo original" vino vacío en todo el histórico.
- Fecha de corte: histórico hasta el 30/11/2026; carga manual desde el 01/12/2026. Falta
  re-exportar el 30/11 completo (el export se hizo durante ese día).

## 5. Histórico de Tarima

- Hoja publicada del Google Sheet: 13.494 filas, columnas Marca temporal, Fecha evento, Horario
  (12 h con a.m./p.m.), ¿Se ve por cámara?, Camara del Evento, Categoria, Comisaria, una columna
  "Subcategoria X" por categoría, CGM y Subcategoria general.
- Hallazgos y decisiones del usuario (01/12/2026):
  - "Otros" tenía texto libre (497 descripciones): se guarda en `detalle` (decisión: detalle libre).
  - Cada comisaría corresponde siempre a la misma zona: la zona se completa sola (decisión).
  - ~27 fechas de evento imposibles (años 0026, 2029, posteriores a la carga): se usa la fecha
    de carga (decisión).
  - "Dto Bafield" → "Dto Banfield" (84 filas, que además tenían CGM "FALSE").
  - Cámara vacía de mar-2025 a ago-2025 (el campo no existía) = sin dato.
  - Variantes unificadas: "Violencia de género", "Vía pública", "Fuga" → "Fugó";
    "Con aprendido" corregido a "Con aprehendido".
- Resultado: 13.489 novedades (5 duplicadas descartadas), 10/03/2025 a 30/11/2026.

## 6. Usuarios e inicio de sesión

- El usuario prefirió **usuario y contraseña sin correos**. Se usa el correo ficticio
  `<usuario>@monitoreo-lomas.local`, que Supabase aceptó.
- Se desaconsejó una contraseña con patrón (ej. "lomasmuni2026"): contraseñas al azar,
  distintas por persona, y cambio obligatorio en el primer inicio (migración 0006).
- Primera versión: usuarios del director (`direccion`) y del admin.

## 7. Entorno y repositorio

- No se puede instalar Node en la máquina: se usa Node portable en `C:\Users\AD857964\tools\node`.
- El proyecto se movió de OneDrive a `C:\Users\AD857964\proyectos\Monitoreo Lomas v2` porque el
  Escritorio está redirigido a OneDrive y OneDrive no permite excluir carpetas (problema con
  `node_modules`). Acceso directo en el Escritorio.
- Primer commit `3732d44` (01/12/2026). Repositorio de GitHub todavía sin crear.

## 8. App de carga (01/12/2026)

- Un solo repo con npm workspaces: `apps/carga`, `packages/compartido` (sesión, login, cambio
  de contraseña, fechas en hora Argentina, CSV, estilos) y más adelante `apps/reportes`.
  React 19 + Vite 8. Navegación con `#/...` (no hace falta configurar redirecciones en Cloudflare).
- Criterios tomados sin consultar (a confirmar con el usuario):
  - Zona obligatoria en las alertas (la base la permite vacía por el histórico).
  - Número de cámara obligatorio si "se ve por cámara" es Sí (la base no lo exige).
  - Al guardar una alerta se conserva el tipo elegido (suelen cargarse varias seguidas).
  - Aviso (no bloqueo) si la fecha no es hoy o si hay una carga parecida a ≤15 minutos.
  - CSV separado por punto y coma, para que Excel en español lo abra bien con doble clic.
- La carga no pide la fila guardada de vuelta: quien carga solo lee el mes en curso y un
  insert con fecha del mes anterior fallaría al devolverla (RLS de select).

## 9. Tareas automáticas de vecinos y sirenas (01/12/2026)

- Token de Novit: el usuario no tiene contacto con Novit. Aclaró que el token actual no está
  expuesto (solo lo vio él), así que se usa ese. Se copió del código viejo directo a un `.env`
  local sin mostrarlo, y en Supabase va como secreto.
- Sondeo de la API (`scripts/sondeo-novit/`, muestra solo totales y nombres de campos):
  - **La paginación empieza en `page=0`.** Con `page=1` se pierde siempre la primera página: ese
    era el supuesto bug por el que el sistema viejo pedía por `appType` (y por el que le "faltaban"
    sirenas). Desde la página 0 llegan los 41.798 vecinos sin filtro.
  - Acepta `limit=2000` (~0,5 s por página) y `select` con los campos separados por espacios:
    nombre, DNI, email, teléfono y dirección **no viajan**. Hay que incluir `direccion.idLocalidad`
    para que el `populate` de la localidad funcione. Barrio siempre viene vacío.
  - Sirenas: 1.040 en un solo pedido. Entre dos lecturas a 90 s solo cambiaron 2 (online/offline):
    se escriben solo las que cambian, para no gastar el cupo de Realtime.
  - Sexo viene como booleano: 68% `false`. Se mantuvo la interpretación del sistema viejo
    (`true` = Masculino); conviene confirmarlo con una cuenta conocida.
- Una sola Edge Function `sincronizar-novit` (`{"tarea": "vecinos" | "sirenas"}`), protegida con la
  clave `x-clave-tareas` (generada en Vault, nunca pasa por el chat). Se publica desde el editor del
  panel porque no hay CLI. pg_cron + pg_net la llaman: sirenas cada 2 min, vecinos 06:10.
- Migración 0008: zona por localidad de Novit (`cgm_equivalencias`, editable), historial de
  sirenas con la hora de Novit, triggers `security definer` (la función escribe como service_role,
  que no tiene acceso a `privado`) y columna `detalle` en `sync_ejecuciones`.
- Al aplicarlo: (1) en el editor del panel quedó pegada una línea de más al principio del código
  (`ReferenceError: supabase is not defined` en la línea 1); se resolvió copiando el archivo al
  portapapeles con PowerShell. (2) `permission denied for table sync_ejecuciones`: en este proyecto
  Supabase **no da permisos automáticos a service_role sobre tablas nuevas**. Migración 0009 con
  los grants; la simulación de `supabase/pruebas/` ya no los da por defecto, para detectarlo.
  Diagnóstico útil: `net._http_response` muestra la respuesta de la función a cada pedido de pg_cron.

## 10. Renovación visual de la app de carga (01/12/2026)

- Pedido del usuario: más profesional, con íconos como la versión vieja, tipo de alerta en una
  sola línea y renovar también Tarima.
- Íconos de línea Lucide (`lucide-react`) en lugar de emojis. Ícono y color de cada tipo y
  categoría en `packages/compartido/src/apariencia.js` (lo va a usar también la app de reportes).
- Formularios por pasos numerados (se marcan en verde al completarse), categorías como tarjetas
  con ícono, subcategorías como chips, tipo y cámara como segmentos de una fila. Barra superior
  azul institucional, login con fondo de marca, tema oscuro automático.
- Listado: resumen por categoría, íconos en las celdas. En Tarima, en pantalla se juntan
  subcategoría/detalle y se omite la zona para que entre la tabla; el CSV sigue con todo aparte.
- Vista previa sin Supabase: `npm run vista-previa -w apps/carga` (datos inventados en
  `apps/carga/vista-previa/`). Capturas con Edge vía playwright-core en `C:\Users\AD857964\tools\capturas`.

## 11. App de reportes · etapa 1: alertas (01/12/2026)

- Decisiones del usuario: reportes completos por etapas (1 alertas, 2 vecinos y sirenas en vivo,
  3 Tarima, 4 chat); al abrir, mes en curso comparado con el mismo tramo del mes anterior;
  turnos como el sistema viejo **pero los feriados y asuetos usan el horario de fin de semana**
  (el tablero viejo no lo contemplaba); tiempos de respuesta: mostrar el histórico.
- Migración 0010: tabla `feriados` (75 feriados nacionales 2024–2027 de api.argentinadatos.com;
  los asuetos los agrega el admin), `privado.turno()`, `privado.es_horario_finde()` y
  `public.reporte_alertas(...)`, que devuelve todo el reporte en un JSON. La primera versión
  tardaba 24 s con el histórico completo en PGlite (subconsultas por día); reescrita con
  agrupaciones: 2,4 s en PGlite (en Postgres real, bastante menos).
- Colores de tipos y categorías de alerta validados con el validador de la pauta dataviz
  (daltonismo, claro y oscuro): la paleta original fallaba (Ambulancia rojo vs Bomberos naranja).
  Quedó: Sirena ámbar, Policía azul, Ambulancia verde agua, Bomberos rojo, VG violeta; tipos
  Sistema azul, WhatsApp verde agua, Botmarket naranja. Variables `--serie-*` en estilos.css.
- Gráficos en SVG propio (sin librerías): columnas, barras, segmentado, mapa de calor y mapa
  de zonas dibujado con los polígonos de `cgm` (sin mapas de terceros). Todos con "ver tabla".
- Vista previa con datos inventados: `npm run vista-previa -w apps/reportes` (puerto 5198).

## 12. Cupo de tráfico de salida (01/12/2026)

- El usuario preguntó si la sincronización de sirenas cada 2 minutos afectaba los límites.
  Espacio en disco: no (las tablas de registro se limpian solas). **Tráfico de salida sí**: la
  función leía las 1.040 sirenas guardadas en cada corrida para comparar (~190 KB × 720/día
  ≈ 4 GB/mes, casi todo el cupo gratuito de 5 GB).
- Migración 0011: `public.sincronizar_sirenas(jsonb)` (solo service_role). La función manda las
  sirenas (tráfico de entrada, gratis) y la base escribe solo las que cambiaron y da de baja las
  que ya no vienen; responde `{cambiadas, bajas}`. Prueba nueva: la función no lee ninguna tabla.

## 13. Reporte de alertas: sin tiempos, con vecinos y "lo que cambió" (01/12/2026)

- El mapa no se veía con datos reales: si el reporte llegaba antes que los polígonos, el mapa
  se armaba sin medir su ancho y no se redibujaba. Corregido (el contenedor se dibuja siempre).
- El usuario pidió quitar los tiempos de respuesta (no los usan) y eligió dos reemplazos:
  · **Alertas cada 1.000 vecinos** por zona (vecinos activos registrados al final del período).
  · **Lo que cambió**: hasta 3 subas y 3 bajas (zonas y categorías) contra el período anterior,
    solo con al menos 5 alertas en alguno de los dos períodos (para no destacar 1 → 3).
- Migración 0012: reemplaza `reporte_alertas` (misma firma) con `vecinos_total`,
  `vecinos_por_zona` y `cambios`, sin `tiempos`. Los tiempos siguen guardados en `alertas`.

## 14. PDF, semáforo y etapa 2: vecinos y sirenas en vivo (01/12/2026)

- **Descargar PDF**: usa la impresión del navegador ("Guardar como PDF") con hoja preparada
  (A4 apaisado, colores claros siempre, sin botones, encabezado con período/filtros/usuario).
  Se eligió sobre una librería de PDF: más nítido y sin peso extra. Los SVG tienen viewBox
  para escalar al papel.
- Pedidos del usuario: indicador "Zona con más alertas" y **semáforo** en las variaciones
  (alertas: subir = rojo, bajar = verde; vecinos: al revés; siempre con flecha y texto).
- Etapa 2 (pestañas dentro del reporte de alertas: Alertas · Vecinos registrados · Sirenas
  en vivo). Migración 0013: `reporte_vecinos(zonas)` y `reporte_sirenas()`.
  · Sirenas: foto completa al abrir y después solo los cambios por Realtime; la disponibilidad
    (7 días, desde el historial) se pide cada 10 min. Online/offline usan colores de estado.
  · Colores de plataforma y sexo: los tres primeros de la paleta validada (azul/violeta fallaba).
- **Rendimiento de RLS**: con 42 mil vecinos el reporte de alertas tardaba 16,7 s en PGlite
  porque las políticas llamaban a `privado.puede_*()` en cada fila. La 0013 las envuelve en
  `(select ...)` (se evalúan una vez por consulta): 0,7 s. No cambia quién ve qué (96 pruebas OK).
  Regla: toda política nueva usa `(select privado.funcion())`.

## 15. Vecinos con período (01/12/2026)

- Pedido del usuario: filtro de fechas en Vecinos como en Alertas. Migración 0014 reemplaza
  `reporte_vecinos`: registrados al final del período (activos hoy, dados de alta hasta esa fecha:
  Novit no informa el estado pasado), altas del período con comparación, evolución por día o mes,
  y el perfil (zona, edad, sexo, plataforma, DNI) de todos los registrados o solo de las altas.


## 16. Reporte de Tarima · etapa 3 (01/12/2026)

- Migración 0015: `reporte_tarima(desde, hasta, categorías, comisarías, zonas, comparación)`.
  Índice de riesgo como el tablero anterior: peso promedio por novedad (1 a 5) con
  `categorias_tarima.riesgo`. Cámara: % sobre las novedades con dato (antes de sep-2025 no se
  preguntaba). Histórico completo (13.492) en 1,1 s en PGlite.
- Pantalla: indicadores (total, riesgo, % por cámara, comisaría y zona líderes, hora pico),
  lo que cambió (zonas, categorías y comisarías), categorías con detalle de subcategorías al hacer
  clic, evolución, día × hora, turnos, comisarías y cobertura de cámara, zonas con mapa e índice
  de riesgo, y cruce comisaría × categoría (tabla de calor).
- Las 10 categorías de Tarima superan los colores distinguibles: en los gráficos las barras van
  en un solo color y el color de la categoría queda solo en el ícono.
- Secciones comunes a alertas y Tarima en `apps/reportes/src/secciones.jsx`.

## 17. Chat de datos · etapa 4 (01/12/2026)

- Proveedor elegido por el usuario: **Google Gemini** (cupo gratuito más generoso). Modelo por
  secreto `CHAT_MODELO` (búsqueda del 01/12/2026: estables `gemini-3.8-flash` y `gemini-3.6-flash`;
  no se pudo confirmar en la página de Google cuáles están en el plan gratuito).
- Función `chat-datos` (formato "chat completions" de OpenAI, que Gemini, Groq y OpenRouter
  aceptan: cambiar de proveedor = cambiar `CHAT_URL`, `CHAT_MODELO` y `CHAT_CLAVE`).
  El modelo no ve la base: tiene 4 herramientas (alertas, Tarima, vecinos, sirenas) que llaman
  a las funciones de reporte **con la sesión de quien pregunta** (rigen sus permisos), y
  devuelven versiones recortadas. De sirenas no se mandan direcciones ni identificadores.
  Se le dan la fecha de hoy y los períodos comunes ya calculados.
- Migración 0016: `chat_registrar_consulta()` (permisos + límite 40/hora y 200/día por persona);
  `chat_uso` guarda solo cuándo se preguntó, nunca el texto. La conversación no se guarda.
- Pruebas: `supabase/pruebas/probar-chat.mjs` (modelo y base simulados).

## 18. Chat por módulo y modo análisis (01/12/2026)

- Pedidos del usuario: que el chat haga análisis profundos con plan de acción, y que responda
  solo sobre el módulo abierto (en Alertas no se pregunta por Tarima y viceversa), para no
  confundir al chat ni al usuario. Se eligió un **botón "Análisis"** (más predecible que detectarlo).
- Modo análisis: hasta 8 consultas, respuesta con secciones fijas (Resumen, Puntos críticos,
  Posibles causas como hipótesis, Plan de acción con prioridad, Qué medir) y aclaración de que
  las acciones son sugerencias. Modelo propio (`CHAT_MODELO_ANALISIS`, el usuario vio
  `gemini-4-hydrogen` en AI Studio) y límite propio (10/hora, 30/día; migración 0017).
  Cerca de los 85 s se le pide responder con lo juntado (la función tiene 150 s).
- Por módulo: la app manda `modulo`; la función da solo esas herramientas y las instrucciones
  dicen que lo otro se consulta desde el otro módulo. En el inicio no hay chat; al cambiar de
  módulo la conversación se borra.

## 19. Diagnóstico del chat, publicación y región (01–02/12/2026)

- La red de la PC del usuario bloquea las APIs de IA (Gemini, Groq): las pruebas del chat se
  hacen desde Supabase con `/diagnostico` (solo admin). Resultado: el plan gratuito de Gemini no
  sirve hoy (Flash 503 saturado, Pro 429 sin cupo, 2.5 no disponible para cuentas nuevas). Chat en
  pausa; opciones: Flash Lite, Gemini con facturación, Groq o Claude (pago, a aprobar).
- Supabase está en East US (North Virginia): al crear el proyecto no había São Paulo. Se decidió
  no mudarlo (no hay datos personales de vecinos; mudarlo es rehacer todo).
- Publicación: el panel de Cloudflare creó Workers (no Pages). Se publica con
  `apps/*/wrangler.jsonc`; `_headers` con CSP (solo Supabase), noindex y sin iframes.

## 20. Mi reporte (02/12/2026)

- Pedido del usuario: el director arma PDFs para otras áreas y no necesita todos los gráficos.
  Opciones: pestaña propia con catálogo (elegida) o casillas dentro de cada reporte; plantillas
  guardadas en la base (elegido) o en el navegador.
- Los reportes se refactorizaron para exportar sus indicadores (`KPIS_*`, funciones que devuelven
  las props de `<Indicador>`) y sus bloques; el catálogo (`mi-reporte/catalogo.jsx`) los reusa, sin
  cálculos nuevos. 49 bloques: alertas, vecinos, sirenas (foto al generar) y Tarima.
- Período único para todo el reporte y sin filtros (todo el municipio). Los indicadores llevan el
  módulo delante ("Tarima · Hora pico").
- Migración 0018: `plantillas_reporte` solo con select + insert (regla del proyecto): cada
  guardado es una versión nueva y borrar es una versión `borrada`; `mis_plantillas()` da la
  última. Cada uno ve solo las suyas; no se pueden agregar versiones a la plantilla de otro.

## 21. Categoría de vecinos (02/12/2026)

- Pedido del usuario: sumar la categoría al gráfico de plataforma y sexo, y en Mi reporte poder
  elegir plataforma, sexo y categoría por separado; en el catálogo, todos los indicadores juntos
  y todos los gráficos juntos (separados por módulo).
- Novit: campo `categoria` (`categoria.categoria.nombre`, con `desde`/`hasta`). Sondeo
  (`scripts/sondeo-novit/sondear-categorias.mjs`, solo conteos): 37.762 sin categoría,
  3.200 VIOLENCIA DE GENERO, 828 VG ALTO RIESGO, 49 NORMAL, 1 Sirena Externos.
- Decisiones del usuario: Normal = sin categoría + NORMAL + otras; Violencia de género =
  VIOLENCIA DE GENERO + VG ALTO RIESGO; **no usar los vencimientos** (casi todos dicen 2077).
- Se guarda solo el grupo (columna `vecinos.categoria`, migración 0019), nunca el nombre original
  ni las fechas. Colores: verde (Normal) y violeta (el de Violencia de Género), par validado.
- Mi reporte: los bloques "perfil" se dividieron en plataforma / sexo / categoría; las plantillas
  viejas se abren con los tres (`actualizarBloques` en el catálogo).
