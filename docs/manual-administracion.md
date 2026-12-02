# Monitoreo Lomas · Manual de administración y arquitectura

Documento para el administrador del sistema. Explica cómo gestionar usuarios y datos día a día
y cómo está armado todo por dentro.

> **Regla de oro:** ninguna clave, token ni contraseña se escribe en este documento, en el código,
> en GitHub ni en un chat. Las claves viven solo en los **secretos de Supabase** (o en archivos
> `.env` de la PC, que nunca se suben).

**Índice**

- [Parte 1 · Gestión del sistema](#parte-1--gestión-del-sistema)
  - [1. Dónde está cada cosa](#1-dónde-está-cada-cosa)
  - [2. Roles y permisos](#2-roles-y-permisos)
  - [3. Usuarios](#3-usuarios)
  - [4. Corregir cargas (anular)](#4-corregir-cargas-anular)
  - [5. Opciones de los formularios (catálogos)](#5-opciones-de-los-formularios-catálogos)
  - [6. Feriados y asuetos](#6-feriados-y-asuetos)
  - [7. Tareas automáticas (vecinos y sirenas)](#7-tareas-automáticas-vecinos-y-sirenas)
  - [8. Chat de datos](#8-chat-de-datos)
  - [9. Consumo del plan gratuito](#9-consumo-del-plan-gratuito)
  - [10. Respaldo y exportación de datos](#10-respaldo-y-exportación-de-datos)
  - [11. Cambios en la base (migraciones)](#11-cambios-en-la-base-migraciones)
  - [12. Pendientes conocidos](#12-pendientes-conocidos)
- [Parte 2 · Arquitectura](#parte-2--arquitectura)
  - [13. Vista general](#13-vista-general)
  - [14. Stack tecnológico y herramientas](#14-stack-tecnológico-y-herramientas)
  - [15. Base de datos](#15-base-de-datos)
  - [16. Seguridad y privacidad](#16-seguridad-y-privacidad)
  - [17. Flujos de datos](#17-flujos-de-datos)
  - [18. Código y entorno de desarrollo](#18-código-y-entorno-de-desarrollo)

---

# Parte 1 · Gestión del sistema

## 1. Dónde está cada cosa

| Qué | Dónde |
|---|---|
| Base de datos, usuarios, funciones y tareas | Supabase, proyecto `ckmmpbcktrepfiiycemj` (región East US · North Virginia) — supabase.com → iniciar sesión → el proyecto |
| Código de las dos apps y de la base | GitHub, repositorio privado `monitoreolomas/monitoreo-lomas-v2` |
| Código en la PC | `C:\Users\AD857964\proyectos\Monitoreo Lomas v2` (acceso directo en el Escritorio) |
| Clave del chat (Gemini) | Google AI Studio (aistudio.google.com) |
| Token de la API de Novit | Secreto `NOVIT_TOKEN` en Supabase |
| Publicación de las apps en internet | Cloudflare (Workers & Pages): app de carga https://monitoreo-lomas-carga.monitoreolomasapp.workers.dev · app de reportes https://monitoreo-lomas-reportes.monitoreolomasapp.workers.dev |
| Historial de decisiones del proyecto | `docs/historial.md` |

Pantallas de Supabase que se usan seguido:

- **SQL Editor**: para correr comandos (los de este manual). *New query* → pegar → **Run**.
- **Table Editor**: para ver y filtrar tablas como en una planilla.
- **Authentication → Users**: cuentas de acceso.
- **Edge Functions**: las funciones `sincronizar-novit` y `chat-datos`, sus **Logs** y sus **Secrets**.

## 2. Roles y permisos

Cada persona tiene una sola cuenta y un rol. El rol decide qué ve en cada app; los permisos los
controla la base de datos (aunque alguien modificara la app, la base no le daría más datos).

| Rol (valor exacto) | Para quién | Carga alertas | Carga Tarima | Reporte alertas (+ vecinos y sirenas) | Reporte Tarima | Chat |
|---|---|:-:|:-:|:-:|:-:|:-:|
| `operador_alertas` | Operadores de monitoreo | ✔ | | | | |
| `encargado_alertas` | Encargado de monitoreo | ✔ | | ✔ | | Alertas |
| `operador_tarima` | Operador del Centro de Operaciones | | ✔ | | | |
| `encargado_tarima` | Encargado de Tarima | | ✔ | | ✔ | Tarima |
| `direccion` | Director y ayudante | | | ✔ | ✔ | Ambos |
| `admin` | Administrador | ✔ | ✔ | ✔ | ✔ | Ambos |

**Mi reporte** (armar un reporte propio y guardarlo como plantilla) está disponible para todos los
roles que ven al menos un reporte, solo con los bloques de los módulos que pueden ver.

Quienes cargan ven, en la app de carga, lo cargado en el **mes en curso** (para evitar duplicados).
Los reportes muestran todo el histórico.

## 3. Usuarios

Se ingresa con **usuario y contraseña, sin correo**. Para Supabase, cada usuario es el correo
ficticio `<usuario>@monitoreo-lomas.local` (nunca recibe mails). En la app la persona escribe solo
su usuario.

### 3.1 Crear un usuario

**Antes de empezar, definí:**

- **Usuario**: minúsculas, números y guion bajo, sin espacios ni tildes. Ejemplos:
  `jperez`, `operador_alertas_2`, `encargado_tarima`. Conviene uno que identifique a la persona
  (cada carga queda registrada con su autor).
- **Contraseña inicial**: al azar, de **12 caracteres o más**, distinta para cada persona.
  Podés generarla con el administrador de contraseñas del navegador o inventar 3–4 palabras
  sueltas con un número (ej.: `ventana-rio-mate-48`). No uses patrones (`lomas2026`).
- **Nombre** (como se va a ver en la app) y **rol** (tabla de la sección 2).

**Paso 1 · Crear la cuenta de acceso**

1. Supabase → **Authentication → Users → Add user → Create new user**.
2. **Email**: `jperez@monitoreo-lomas.local` (el usuario + `@monitoreo-lomas.local`).
3. **Password**: la contraseña inicial.
4. Tildá **Auto Confirm User**.
5. **Create user**.

**Paso 2 · Asignarle nombre y rol** (SQL Editor → New query):

```sql
insert into public.perfiles (id, nombre, rol)
select id, 'Juan Pérez', 'operador_alertas'
from auth.users
where email = 'jperez@monitoreo-lomas.local';
```

Resultado esperado: *Success. 1 row affected*. Si dice *0 rows*, el email no coincide con el del paso 1.

**Paso 3 · Entregarle el acceso**

- Decile el **usuario** y la **contraseña inicial** en persona o por un canal privado (nunca en un
  grupo). En el primer ingreso la app le pide elegir una contraseña propia (no puede seguir sin hacerlo).
- Pasale la dirección de su app: carga https://monitoreo-lomas-carga.monitoreolomasapp.workers.dev · reportes https://monitoreo-lomas-reportes.monitoreolomasapp.workers.dev.

> Sin el paso 2, la persona puede iniciar sesión pero ve "Usuario sin acceso": la cuenta existe
> pero no tiene rol.

### 3.2 La persona olvidó la contraseña

Como no hay correos reales, el "olvidé mi contraseña" lo resuelve el administrador:

1. Elegí una **contraseña provisoria** nueva (mismas reglas que la inicial).
2. SQL Editor → New query (reemplazá el usuario y la contraseña):

```sql
-- Asigna una contraseña provisoria y obliga a cambiarla en el próximo ingreso.
update auth.users
set encrypted_password = extensions.crypt('ventana-rio-mate-48', extensions.gen_salt('bf')),
    updated_at = now()
where email = 'jperez@monitoreo-lomas.local';

update public.perfiles
set debe_cambiar_clave = true
where id = (select id from auth.users where email = 'jperez@monitoreo-lomas.local');
```

3. Resultado esperado: *1 row affected* en cada comando.
4. Pasale la provisoria por un canal privado. Al ingresar, la app le pide una nueva.
5. **No guardes esta consulta** en el SQL Editor (no uses *Save*): tiene la contraseña escrita.
   Cerrá la pestaña sin guardar.

### 3.3 Cambiar el rol de alguien

```sql
update public.perfiles
set rol = 'encargado_alertas'
where id = (select id from auth.users where email = 'jperez@monitoreo-lomas.local');
```

El cambio rige en cuanto la persona recarga la app.

### 3.4 Dar de baja a un usuario (alguien que deja el área)

```sql
update public.perfiles
set activo = false
where id = (select id from auth.users where email = 'jperez@monitoreo-lomas.local');
```

- Desde ese momento **no ve ni carga nada** (la base le niega todo), aunque tenga la sesión abierta:
  la app le muestra "Usuario sin acceso".
- Sus cargas se conservan con su autor.
- Para mayor seguridad, cambiale además la contraseña por una al azar (sección 3.2) así ni siquiera
  puede iniciar sesión.
- **Para reactivarlo**: el mismo comando con `activo = true`.

> **No borres usuarios** (ni desde Authentication ni desde la tabla). Las cargas guardan quién las
> hizo; borrar la cuenta rompe esa referencia o falla. La baja se hace siempre con `activo = false`.

### 3.5 Ver quién tiene acceso

```sql
select u.email as usuario, p.nombre, p.rol, p.activo, p.debe_cambiar_clave,
       u.last_sign_in_at as ultimo_ingreso
from public.perfiles p
join auth.users u on u.id = p.id
order by p.activo desc, p.rol, p.nombre;
```

`debe_cambiar_clave = true` indica que todavía no eligió su contraseña.

### 3.6 Otros casos de usuarios

| Situación | Qué hacer |
|---|---|
| Una persona cambia de área (por ejemplo, de alertas a Tarima) | Cambiarle el rol (3.3). Su historial de cargas queda igual. |
| Dos personas comparten una cuenta | No permitirlo: crear una cuenta para cada una (las cargas registran el autor). |
| Alguien escribe mal su usuario o le da "Usuario o contraseña incorrectos" | Verificar el usuario con la consulta 3.5; si no recuerda la contraseña, 3.2. |
| Un usuario aparece como "Usuario sin acceso" | No tiene perfil (falta el paso 2 de 3.1) o está dado de baja (`activo = false`). |
| Sospecha de que alguien conoce la contraseña de otro | Asignar una provisoria nueva (3.2). |
| Alguien borró una plantilla de Mi reporte por error | Recuperarla con la consulta de la sección 15.1 (plantillas). |
| Evitar que cualquiera se cree una cuenta | Authentication → Sign In / Providers → **Allow new users to sign up** apagado (ver pendientes). Aun encendido, una cuenta nueva sin perfil no ve nada. |

## 4. Corregir cargas (anular)

Desde las apps no se edita ni se borra nada. Si una alerta o novedad se cargó mal, el administrador
la **anula** (queda guardada con el motivo, pero no se cuenta en ningún reporte). Si hacía falta un
dato correcto, la persona vuelve a cargarla bien.

**1. Encontrar la carga.** Table Editor → `alertas` (o `tarima_novedades`) → filtrar por `fecha`.
O por SQL, las últimas cargas a mano con su autor:

```sql
select a.id, a.fecha, a.horario, a.tipo, a.categoria, a.cgm, p.nombre as cargo, a.cargado_en, a.anulada
from public.alertas a left join public.perfiles p on p.id = a.cargado_por
where a.origen = 'manual'
order by a.cargado_en desc
limit 30;
```

(Para Tarima, la misma consulta con `public.tarima_novedades` y las columnas
`categoria, subcategoria, comisaria`.)

**2. Anularla** (reemplazá el número de `id`, el motivo y tu usuario de admin):

```sql
update public.alertas
set anulada = true,
    motivo_anulacion = 'Duplicada: es la misma que la 45210',
    anulada_por = (select id from auth.users where email = 'TU_USUARIO@monitoreo-lomas.local'),
    anulada_en = now()
where id = 45211;
```

- Sin motivo, la base no la deja anular (es obligatorio).
- En la app de carga la anulada aparece tachada con la etiqueta "Anulada".
- **Revertir una anulación**: `set anulada = false, motivo_anulacion = null, anulada_por = null, anulada_en = null`.

## 5. Opciones de los formularios (catálogos)

Las opciones de los formularios salen de tablas. Los cambios se ven al recargar la app.

| Tabla | Qué contiene |
|---|---|
| `categorias_alerta` | Sirena, Policía, Ambulancia, Bomberos, Violencia de Género |
| `cgm` | Las 14 zonas, con su polígono para los mapas |
| `comisarias` | Comisarías y destacamentos, cada una con su zona (`cgm`) |
| `categorias_tarima` | Categorías de Tarima y su **peso de riesgo** (1 a 5) |
| `subcategorias_tarima` | Subcategorías de cada categoría de Tarima |
| `cgm_equivalencias` | Cómo se traducen los nombres de localidad de Novit a zonas |

**Agregar una opción** (ejemplo, una subcategoría de Robo):

```sql
insert into public.subcategorias_tarima (categoria, nombre, orden) values ('Robo', 'Bicicleta', 7);
```

**Quitar una opción** (deja de aparecer en el formulario; los registros viejos se conservan):

```sql
update public.subcategorias_tarima set activo = false where categoria = 'Robo' and nombre = 'Bicicleta';
```

**Corregir un nombre**: se cambia en la tabla y se corrige solo en todos los registros
(por ejemplo `update public.comisarias set nombre = 'Comisaría 1ra' where nombre = 'Cria 1ra';`).
Ojo: cambia lo que ven todos los reportes; hacelo solo si es una corrección real.

**Cambiar el peso de riesgo de una categoría de Tarima** (afecta el índice de riesgo de todos los
períodos, incluso los pasados):

```sql
update public.categorias_tarima set riesgo = 4 where nombre = 'Persecución';
```

**Nunca borres opciones con `delete`**: usá `activo = false`.

Notas:

- Una categoría de alerta nueva aparece con un ícono genérico hasta que se le asigne uno en el código
  (`packages/compartido/src/apariencia.js`).
- La zona de una novedad de Tarima sale siempre de su comisaría (tabla `comisarias`, columna `cgm`).
- Si un vecino o una sirena aparece "Sin zona" porque Novit escribe la localidad de otra forma,
  agregá la equivalencia (en minúsculas y sin tildes):
  `insert into public.cgm_equivalencias (texto_novit, cgm) values ('v. fiorito', 'Villa Fiorito');`
  Se aplica en la próxima sincronización.

## 6. Feriados y asuetos

Los días en la tabla `feriados` usan el **horario de turnos del fin de semana** (mañana 6–18,
noche 18–6) y se marcan en los gráficos. Vienen cargados los feriados nacionales 2024–2027.

**Agregar un asueto** (por ejemplo, municipal):

```sql
insert into public.feriados (fecha, nombre, tipo) values ('2027-03-15', 'Asueto municipal', 'asueto');
```

- `tipo`: `feriado`, `puente` o `asueto`.
- Si un día no laborable **no** debe usar horario de fin de semana:
  `update public.feriados set horario_finde = false where fecha = '2027-03-15';`
- **Cada fin de año hay que cargar los feriados del año siguiente** (desde 2028 en adelante). Se
  pueden pedir los valores de la lista oficial y cargarlos con un `insert` como el de arriba.

## 7. Tareas automáticas (vecinos y sirenas)

Las hace la función `sincronizar-novit`, que llama a la API de Novit:

| Tarea | Cuándo | Qué hace |
|---|---|---|
| Sirenas | Cada 2 minutos | Estado de las 1.040 sirenas; guarda solo las que cambiaron y su historial online/offline |
| Vecinos | Todos los días a las 06:10 | Los ~42 mil vecinos de la app, **sin datos personales** |
| Mantenimiento | Todos los días a las 06:40 | Limpia registros viejos y marca como error las corridas cortadas |

**Ver si están funcionando** (SQL Editor):

```sql
select tarea, inicio, estado, filas, detalle, mensaje_error
from public.sync_ejecuciones order by id desc limit 10;
```

Tiene que haber filas de sirenas cada 2 minutos con estado `ok`. Si la tabla está vacía o no hay
filas nuevas, mirá la respuesta de la función a los últimos pedidos:

```sql
select id, status_code, left(content, 300) as respuesta, error_msg, created
from net._http_response order by id desc limit 5;
```

| Mensaje | Causa | Solución |
|---|---|---|
| `Novit rechazó el token (HTTP 401/403)` | Token vencido o dado de baja | Pedir uno nuevo y cargarlo en **Edge Functions → Secrets → `NOVIT_TOKEN`** |
| `Novit respondió HTTP 5xx` | Novit caído | Se recupera solo en la próxima corrida |
| `La API de Novit mandó datos personales…` | Novit cambió su API y dejó de respetar el filtro de campos | La tarea se frena a propósito para no guardar datos personales. Avisar para revisar la función |
| `permission denied for table …` | Falta un permiso en la base | Revisar la última migración aplicada |
| Respuesta `No autorizado` (401) en `net._http_response` | La clave `CLAVE_TAREAS` no coincide con la de Vault | Ver la sección 7.1 |

**Pausar y reanudar** (por ejemplo, si Novit pide dejar de consultar):

```sql
select cron.unschedule('sincronizar-sirenas');   -- pausa sirenas
select cron.unschedule('sincronizar-vecinos');   -- pausa vecinos
select jobname, schedule, active from cron.job;  -- ver qué está programado
```

Para reanudar, correr de nuevo `supabase/tareas/2-programar.sql`.

**Forzar una sincronización ahora**: `select privado.llamar_sincronizacion('vecinos');` (o `'sirenas'`).

### 7.1 Secretos de las funciones

| Secreto | Para qué |
|---|---|
| `NOVIT_TOKEN` | Token de la API de Novit |
| `CLAVE_TAREAS` | Clave con la que pg_cron llama a `sincronizar-novit`; tiene que ser igual a la guardada en Vault (`clave_tareas`) |
| `CHAT_CLAVE`, `CHAT_MODELO`, `CHAT_MODELO_ANALISIS`, `CHAT_URL`, `CHAT_RAZONAMIENTO`, `CHAT_RAZONAMIENTO_ANALISIS` | Chat de datos (sección 8) |
| `CLAVE_PUBLICA` | Solo si hiciera falta: la clave publishable para el chat |

Para comprobar `CLAVE_TAREAS` sin mostrarla, se compara la "huella" (SHA256) que muestra la
pantalla de Secrets con la de Vault:

```sql
select left(encode(extensions.digest(decrypted_secret, 'sha256'), 'hex'), 20) as huella
from vault.decrypted_secrets where name = 'clave_tareas';
```

### 7.2 Actualizar el código de una función

Las funciones se publican desde el panel (no hay CLI instalada):
**Edge Functions → la función → Code** → borrar todo → pegar el contenido de
`supabase/functions/<función>/index.ts` → **Deploy**. La primera línea tiene que ser
`// @ts-nocheck…`. Las dos funciones tienen **"Verify JWT" apagado** (verifican por su cuenta).

## 8. Chat de datos

> **Estado: en pausa** (diciembre 2026). Falta definir el modelo: con Gemini respondió con error.

- Función `chat-datos`. El modelo **no ve la base**: solo puede pedir consultas armadas por nosotros
  (alertas, Tarima, vecinos, sirenas) que corren con los permisos de quien pregunta. No recibe datos
  de personas.
- Secretos: `CHAT_CLAVE` (clave del proveedor), `CHAT_MODELO` (modelo para preguntas rápidas),
  `CHAT_MODELO_ANALISIS` (opcional, modelo para el botón "Análisis"), `CHAT_RAZONAMIENTO` y
  `CHAT_RAZONAMIENTO_ANALISIS` (opcionales: `low` hace que el modelo piense menos y responda más rápido), `CHAT_URL` (opcional; si no
  está, usa Gemini).
- **Cambiar de proveedor**: cualquier proveedor con formato "chat completions" de OpenAI sirve
  (Gemini, Groq, OpenRouter y, más adelante, Claude). Se cambian `CHAT_URL`, `CHAT_MODELO` y
  `CHAT_CLAVE`, sin tocar código.
- **Límites por persona**: 40 preguntas por hora y 200 por día; 10 análisis por hora y 30 por día
  (migraciones 0016 y 0017). Solo se guarda cuándo preguntó cada uno, nunca el texto.
- **Diagnóstico**: con el usuario admin, escribir `/diagnostico` en el chat: lista los modelos que
  habilita la clave y prueba si cada modelo configurado responde y sabe consultar datos.
  `/diagnostico modelo1 modelo2` (hasta 6) compara esos modelos, normal y con razonamiento bajo,
  con el tiempo de cada uno. Además, al
  admin los errores del chat le muestran el detalle que devolvió el proveedor. También: Edge
  Functions → chat-datos → **Logs** → líneas que empiezan con `chat-datos:`.

## 9. Consumo del plan gratuito

Todo corre en planes gratuitos. Límites de Supabase que conviene vigilar (organización → **Usage**):

| Recurso | Límite gratuito | Uso esperado |
|---|---|---|
| Espacio de la base | 500 MB | Decenas de MB; el historial de sirenas es lo que más crece |
| Tráfico de salida (egress) | 5 GB/mes | Bajo: las tareas no leen tablas grandes y los reportes devuelven resúmenes |
| Ejecuciones de funciones | 500.000/mes | ~22.000/mes (sirenas cada 2 minutos) + el chat |
| Mensajes en vivo (Realtime) | 2 millones/mes | Solo los cambios de estado de sirenas mientras alguien mira la pantalla |

Para ver el tamaño de la base y del historial de sirenas:

```sql
select pg_size_pretty(pg_database_size(current_database())) as base_completa,
       (select count(*) from public.sirenas_historial) as tramos_de_sirenas;
```

Si algún día el historial de sirenas crece demasiado, se puede resumir lo viejo (pedirlo como cambio).

Los proyectos gratuitos de Supabase pueden **pausarse por inactividad**. Si pasa, se reactivan
desde el panel del proyecto (*Restore*).

## 10. Respaldo y exportación de datos

- **El código** está en GitHub (respaldo completo de las apps, la base y la documentación).
- **Los datos** están en Supabase. Revisá en **Database → Backups** qué copias ofrece el plan
  gratuito; conviene además **exportar periódicamente** (por ejemplo, una vez por mes) las tablas
  `alertas` y `tarima_novedades`: Table Editor → la tabla → **Export → CSV**. Guardá esos archivos
  en un lugar seguro: **nunca en GitHub** (tienen datos operativos).
- Los usuarios de la app de carga pueden exportar a CSV lo cargado en el día y el mes.

## 11. Cambios en la base (migraciones)

- Cada cambio de la base es un archivo numerado en `supabase/migrations/` (0001, 0002…).
- Se aplican en orden, **una sola vez**, pegándolos en el SQL Editor.
- **Una migración aplicada nunca se edita**: cualquier ajuste va en un archivo nuevo con el número
  siguiente.
- Antes de aplicarlas se prueban en una base local (`supabase/pruebas/`).
- Aplicadas al 01/12/2026: de la 0001 a la 0017.

## 12. Pendientes conocidos

- Aplicar la migración 0018 (Mi reporte: plantillas) en el SQL Editor.
- Re-exportar desde Novit el día 30/11/2026 completo y reimportarlo (el histórico se exportó durante ese día).
- Chat (en pausa): el plan gratuito de Gemini hoy no responde (saturado o sin cupo). Opciones: probar
  los modelos Flash Lite con `/diagnostico`, activar la facturación de Gemini o pasar a Groq.
- Cargar los feriados de 2028 a fines de 2027.

---

# Parte 2 · Arquitectura

## 13. Vista general

```
                 ┌──────────────────────────┐      ┌──────────────────────────┐
  Operadores ──▶ │  App de carga            │      │  App de reportes         │ ◀── Dirección,
  y encargados   │  (alertas y Tarima)      │      │  (alertas, vecinos,      │     encargados
                 │                          │      │  sirenas, Tarima, chat)  │
                 └────────────┬─────────────┘      └─────┬──────────┬─────────┘
                              │ inicio de sesión,         │ reportes │ chat
                              │ cargas (insert)           │ (RPC)    │
                 ┌────────────▼───────────────────────────▼──────┐   │
                 │                  SUPABASE                     │   │
                 │  Auth (usuarios)   ·   Postgres + RLS         │   │
                 │  Funciones SQL reporte_* (cálculos)           │   │
                 │  Realtime (sirenas en vivo)                   │   │
                 │  pg_cron (relojes) ─▶ pg_net (pedidos web)    │   │
                 │          │                                    │   │
                 │  Edge Function sincronizar-novit              │   │
                 │  Edge Function chat-datos  ◀──────────────────┼───┘
                 └──────────┬──────────────────────────┬─────────┘
                            │                          │
                  API de Novit (vecinos,        Modelo de lenguaje
                  sirenas; solo lectura)        (Gemini; solo recibe totales)
```

- **Dos apps web** (carga y reportes) que corren en el navegador. Están publicadas en **Cloudflare**
  (direcciones `*.workers.dev`).
- **Supabase** es todo el "servidor": base de datos, inicio de sesión, funciones y tareas programadas.
- Las apps solo usan la **clave publishable** (pública por diseño): lo que cada usuario puede ver o
  hacer lo decide la base con **RLS** (permisos por fila).
- **Los cálculos de los reportes se hacen en la base** (funciones `reporte_*`), no en el navegador.

## 14. Stack tecnológico y herramientas

| Capa | Herramienta | Para qué | Costo |
|---|---|---|---|
| Interfaz | **React 19** + **Vite 8** | Las dos apps (un solo repositorio, con código compartido) | Gratis |
| Íconos | **Lucide** (`lucide-react`) | Íconos de línea de categorías, botones y tarjetas | Gratis |
| Gráficos | SVG propio | Columnas, barras, mapas de calor, mapas de zonas y de sirenas (sin librerías) | — |
| Base de datos | **Supabase Postgres** | Tablas, permisos (RLS) y funciones de reporte | Plan gratuito |
| Inicio de sesión | **Supabase Auth** | Usuario y contraseña (correo ficticio `@monitoreo-lomas.local`) | Plan gratuito |
| Funciones de servidor | **Supabase Edge Functions** (Deno) | `sincronizar-novit` y `chat-datos` | Plan gratuito |
| Tareas programadas | **pg_cron** + **pg_net** | Disparan la sincronización cada 2 minutos y cada día | Incluido |
| Claves internas | **Supabase Vault** | Guarda cifrada la clave con la que pg_cron llama a la función | Incluido |
| En vivo | **Supabase Realtime** | Cambios de estado de sirenas al instante | Plan gratuito |
| Fuente externa | **API de Novit** | Vecinos y sirenas (solo lectura) | — |
| Chat | **Google Gemini** (formato OpenAI) | Modelo de lenguaje del chat (en pausa) | Plan gratuito |
| Hosting | **Cloudflare Workers** (archivos estáticos) | Publicar las apps en internet | Gratis (Vercel no: su plan gratuito no admite uso no comercial) |
| Código | **GitHub** (repositorio privado) | Versionado y respaldo | Gratis |
| Pruebas de la base | **PGlite** | Postgres en memoria para probar migraciones y permisos antes de aplicarlas | Gratis |
| Pruebas de funciones | Node 26 + **Deno** | Probar las Edge Functions con datos simulados | Gratis |
| Revisión visual | **Playwright** + Edge | Capturas automáticas de la vista previa para revisar el diseño | Gratis |
| Feriados | **ArgentinaDatos** (api.argentinadatos.com) | Fuente de los feriados nacionales cargados | Gratis |

Convenciones: todo en castellano (código, comentarios, textos); fechas siempre en hora Argentina
(`America/Argentina/Buenos_Aires`); paleta de colores de los gráficos validada para daltonismo.

## 15. Base de datos

### 15.1 Tablas

| Tabla | Contenido | Quién escribe |
|---|---|---|
| `perfiles` | Nombre, rol, activo y "debe cambiar clave" de cada usuario | Administrador (SQL) |
| `alertas` | Alertas: histórico de Novit (44.445, jun-2024 a nov-2026) + carga manual desde 01/12/2026 | App de carga / importación |
| `tarima_novedades` | Novedades de Tarima: histórico del Google Sheet (13.489, mar-2025 a nov-2026) + carga manual | App de carga / importación |
| `vecinos` | Vecinos de la app de Novit, **solo**: año de nacimiento, sexo, zona, DNI escaneado (sí/no), plataforma, activo, fecha de alta | Tarea automática diaria |
| `sirenas` | Estado actual de cada sirena (online, zona, ubicación, errores) | Tarea automática (cada 2 min) |
| `sirenas_historial` | Tramos online/offline de cada sirena (para la disponibilidad) | La base, sola, ante cada cambio |
| `sync_ejecuciones` | Registro de cada corrida de las tareas automáticas | Tareas automáticas |
| `feriados` | Feriados, puentes y asuetos | Administrador |
| Catálogos | `categorias_alerta`, `cgm`, `comisarias`, `categorias_tarima`, `subcategorias_tarima`, `cgm_equivalencias` | Administrador |
| `chat_uso` | Solo cuándo preguntó cada persona al chat (para el límite) | Función del chat |
| `plantillas_reporte` | Plantillas de Mi reporte: qué bloques y en qué orden (nunca datos). Cada guardado agrega una versión; borrar agrega una versión marcada como borrada | Cada usuario, desde la app de reportes |

**Plantillas de Mi reporte.** Cada persona ve solo las suyas (`mis_plantillas()` devuelve la última
versión de cada una). Desde el SQL Editor, para ver las de todos o recuperar una borrada:

```sql
-- Última versión de cada plantilla (incluidas las borradas), con su autor
select distinct on (p.plantilla) p.plantilla, f.nombre as autor, p.nombre, p.borrada, p.creado_en
from plantillas_reporte p join perfiles f on f.id = p.autor
order by p.plantilla, p.id desc;

-- Recuperar una borrada: volver a agregar su última versión no borrada (cambiar el id)
insert into plantillas_reporte (plantilla, autor, nombre, titulo, bloques)
select plantilla, autor, nombre, titulo, bloques from plantillas_reporte
where plantilla = 'ID-DE-LA-PLANTILLA' and not borrada
order by id desc limit 1;
```

Los bloques se guardan con identificadores como `alertas.total` o `tarima.riesgo` (lista en
`apps/reportes/src/mi-reporte/catalogo.jsx`). **No cambiar esos identificadores** en el código: las
plantillas que los usan perderían ese bloque.

### 15.2 Funciones de reporte (los cálculos)

| Función | Devuelve |
|---|---|
| `reporte_alertas(desde, hasta, tipos, categorías, zonas, comparación)` | Todo el reporte de alertas en un solo resultado |
| `reporte_vecinos(desde, hasta, zonas, comparación)` | Registrados, altas, perfil y evolución |
| `reporte_sirenas()` | Estado de cada sirena y disponibilidad de 7 días |
| `reporte_tarima(desde, hasta, categorías, comisarías, zonas, comparación)` | Todo el reporte de Tarima |
| `mis_plantillas()` | Las plantillas de Mi reporte de quien consulta (última versión de cada una) |

Todas verifican el rol de quien consulta. Con el histórico completo responden en menos de un segundo.

### 15.3 Migraciones aplicadas

| N.º | Qué hizo |
|---|---|
| 0001 | Roles, perfiles y funciones de permisos (`privado.*`) |
| 0002 | Tablas de catálogos |
| 0003 | Tablas de alertas y Tarima; reglas de carga (sin fechas futuras, autor automático) |
| 0004 | Vecinos, sirenas, historial de sirenas y registro de sincronizaciones |
| 0005 | Datos de los catálogos (zonas con polígonos, categorías, comisarías) |
| 0006 | Cambio obligatorio de la contraseña inicial |
| 0007 | Ajustes de Tarima (zona por comisaría, "Otros" con detalle, validaciones) |
| 0008 | Zona de vecinos y sirenas según la localidad de Novit; historial con la hora real |
| 0009 | Permisos para la función de sincronización |
| 0010 | Feriados, turnos y función del reporte de alertas |
| 0011 | Comparación de sirenas dentro de la base (ahorro de tráfico) |
| 0012 | Reporte de alertas: alertas cada 1.000 vecinos y "lo que cambió" (sin tiempos de respuesta) |
| 0013 | Reportes de vecinos y sirenas; permisos más rápidos |
| 0014 | Reporte de vecinos con período |
| 0015 | Reporte de Tarima |
| 0016 | Chat: límite de uso |
| 0017 | Chat: modo análisis con límite propio |
| 0018 | Mi reporte: plantillas por usuario (pendiente de aplicar) |

## 16. Seguridad y privacidad

- **Inicio de sesión obligatorio** en las dos apps; una cuenta por persona.
- **Permisos en la base (RLS)**: todas las tablas tienen reglas por rol. Sin sesión, la base no
  devuelve nada (verificado). Desde las apps solo se puede **leer y agregar**; nunca modificar ni borrar.
- **La base completa los datos de control**: autor, fecha de carga y origen los pone la base, no la
  app; tampoco acepta fechas futuras.
- **Datos personales (Ley 25.326)**: no se guardan nombre, DNI, email, teléfono, foto ni domicilio
  de vecinos. La sincronización ni siquiera los recibe (pide a Novit solo los campos necesarios) y se
  frena si llegaran. El chat no recibe direcciones ni identificadores.
- **Claves**: la publishable está en las apps (es pública por diseño); la clave secreta de Supabase
  nunca sale de Supabase; el token de Novit y la clave del chat están solo en los secretos de las
  funciones; ningún archivo con datos se sube a GitHub (`*.csv`, `salida/`, `.env` están excluidos).
- **Anulación con motivo** en lugar de borrado: siempre queda rastro.

## 17. Flujos de datos

| Dato | Origen | Cómo llega | Frecuencia |
|---|---|---|---|
| Alertas (hasta 30/11/2026) | Exportación Excel de Novit | Importación única (histórico, tipo Sistema) | Una vez |
| Alertas (desde 01/12/2026) | Operadores | App de carga | En el momento |
| Tarima (hasta 30/11/2026) | Google Sheet anterior | Importación única | Una vez |
| Tarima (desde 01/12/2026) | Operador de Tarima | App de carga | En el momento |
| Vecinos | API de Novit | `sincronizar-novit` | Diario, 06:10 |
| Sirenas | API de Novit | `sincronizar-novit` + Realtime | Cada 2 minutos |
| Feriados | ArgentinaDatos + administrador | Migración 0010 + SQL | Anual |

Detalles de la API de Novit: la paginación empieza en la página 0; se piden páginas de 2.000; los
campos se limitan con el parámetro `select`. Más detalle en `docs/historial.md`.

## 18. Código y entorno de desarrollo

```
apps/carga/               App de carga
apps/reportes/            App de reportes (alertas, vecinos, sirenas, Tarima, chat)
packages/compartido/      Código común: sesión, login, fechas, formatos, estilos, colores
supabase/migrations/      Cambios de la base, en orden
supabase/functions/       Funciones sincronizar-novit y chat-datos
supabase/tareas/          Programación de las tareas automáticas (pg_cron)
supabase/pruebas/         Pruebas de la base, de la sincronización y del chat
scripts/                  Conversión de históricos y sondeos de la API de Novit
docs/                     Historial de decisiones y manuales
```

Comandos (desde la carpeta del proyecto, en PowerShell):

| Comando | Qué hace |
|---|---|
| `npm install` | Instala lo necesario (solo la primera vez o tras cambios) |
| `npm run carga` | Abre la app de carga en `http://localhost:5173` |
| `npm run reportes` | Abre la app de reportes en `http://localhost:5174` |
| `npm run vista-previa -w apps/reportes` | Reportes con datos inventados, sin Supabase (`http://localhost:5198`) |
| `npm run vista-previa -w apps/carga` | Carga con datos inventados (`http://localhost:5199`) |
| `npm run probar` | Pruebas de las funciones comunes |

Cada app necesita su archivo `.env` (copiado de `.env.example`) con la URL de Supabase y la clave
publishable.

**Publicación (Cloudflare)**: dos Workers de Cloudflare (con archivos estáticos) conectados al
repositorio de GitHub, uno por app (`monitoreo-lomas-carga` y `monitoreo-lomas-reportes`). Cada vez que se sube un cambio a `main`, Cloudflare compila y publica solo
(Workers & Pages → el Worker → Deployments muestra cada publicación; ahí también se puede volver
a una anterior con "Rollback").

| Ajuste | App de carga | App de reportes |
|---|---|---|
| Build command | `npm run build:carga` | `npm run build:reportes` |
| Build output directory | `apps/carga/dist` | `apps/reportes/dist` |
| Deploy command | `npx wrangler deploy --config apps/carga/wrangler.jsonc` | `npx wrangler deploy --config apps/reportes/wrangler.jsonc` |
| Root directory | (vacío: la raíz del repositorio) | (vacío) |
| Variables de compilación (Settings → Build) | `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` | las mismas |

Los archivos `apps/*/public/_headers` agregan encabezados de seguridad (entre ellos, una política
que solo permite conectarse a Supabase y que impide que buscadores indexen las apps). Si en el
futuro las apps usan otro servicio externo, hay que sumarlo ahí o el navegador lo va a bloquear.

Entorno de la PC: Node portable en `C:\Users\AD857964\tools\node` (no se puede instalar Node en el
equipo); el proyecto está fuera de OneDrive a propósito; el respaldo del código es GitHub.
