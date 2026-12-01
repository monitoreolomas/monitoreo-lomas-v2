# Monitoreo Lomas v2

Dos aplicaciones web sobre una única base de datos en Supabase:

- **Carga**: alertas (WhatsApp, Botmarket, Sistema) y novedades de Tarima.
- **Reportes**: Alertas (con vecinos y sirenas) y Tarima, con chat de datos.

Hosting: Cloudflare (Workers con archivos estáticos): carga https://monitoreo-lomas-carga.monitoreolomasapp.workers.dev · reportes https://monitoreo-lomas-reportes.monitoreolomasapp.workers.dev.

## Estructura

Manuales: `docs/manual-administracion.md` (administrador: usuarios, correcciones, tareas y arquitectura)
y `docs/manual-usuario.md` (quienes usan las apps: cómo cargar y cómo leer cada reporte).
Versiones en PDF en `docs/pdf/`. Para regenerarlas después de editar un manual: en `scripts/manuales`,
`npm install` (la primera vez) y `npm run generar`.

```
apps/carga/               App de carga de alertas y novedades de Tarima (React + Vite)
packages/compartido/      Código común: sesión, login, cambio de contraseña, fechas, CSV, estilos
scripts/bajada-alertas/   Bajada histórica única de alertas desde Novit a CSV
scripts/importar-tarima/  Conversión del histórico de Tarima (Google Sheet) a CSV
supabase/migrations/      Tablas, catálogos, roles y permisos (se aplican en orden)
supabase/importacion/     Importación del histórico de alertas
supabase/pruebas/         Prueba de las migraciones y permisos en un Postgres local
```

Más adelante se suma `apps/reportes/`.

## App de carga

Para probarla en la PC (requiere Node 20 o superior):

1. En `apps/carga/`, copiar `.env.example` como `.env` y completar
   `VITE_SUPABASE_PUBLISHABLE_KEY` con la clave publishable (Supabase → Project Settings →
   API Keys; empieza con `sb_publishable_`).
2. Desde la carpeta raíz del proyecto: `npm install` (solo la primera vez) y `npm run carga`.
3. Abrir `http://localhost:5173` e ingresar con el usuario (sin `@monitoreo-lomas.local`).

Pruebas de las funciones comunes (fechas, CSV, permisos, contraseñas): `npm run probar`.

Vista previa con datos inventados, sin Supabase ni usuario (para revisar el diseño):
`npm run vista-previa -w apps/carga` y abrir `http://localhost:5199` (agregar `?login` para ver
la pantalla de ingreso).

Cómo funciona:
- Cada persona ve solo los módulos de su rol; si tiene uno solo, entra directo.
- Con `debe_cambiar_clave = true` en su perfil, la app le pide una contraseña nueva antes de seguir.
- Antes de guardar muestra un resumen y avisa si la fecha no es hoy o si ya hay una carga
  parecida (misma categoría y zona/comisaría, a 15 minutos o menos).
- Debajo, lo cargado hoy y en el mes (las anuladas por el admin aparecen tachadas y no
  suman), con exportación a CSV (separado por punto y coma, para Excel en español).

## Puesta en marcha de Supabase

1. Crear el proyecto (el actual está en **East US (North Virginia)**; si aparece **South America (São Paulo)**, conviene esa por cercanía).
2. **Authentication → Sign In / Providers**:
   - desactivar *Allow new users to sign up* (las cuentas las crea solo el administrador);
   - en *Email*, desactivar *Confirm email* y subir el largo mínimo de contraseña a 12.
3. **SQL Editor**: pegar y correr, en orden, cada archivo de `supabase/migrations/`
   (0001 a 0007). Cada archivo se corre una sola vez; los cambios posteriores van
   siempre en un archivo nuevo con el número siguiente.
4. Importar los históricos siguiendo los pasos de `supabase/importacion/alertas_historico.sql`
   y `supabase/importacion/tarima_historico.sql`.
5. Crear los usuarios (ver abajo).

## Usuarios

Se inicia sesión con **usuario y contraseña**, sin correos. Cada usuario de las apps es,
para Supabase, el correo ficticio `<usuario>@monitoreo-lomas.local`. Ese correo nunca
recibe nada y la persona no lo ve: en la app escribe solo su usuario.

- Usuario: minúsculas, números y guion bajo (`director_operaciones`, `operador_alertas_1`).
- Una cuenta por persona, nunca compartida: cada carga queda registrada con su autor.
- Contraseña inicial: distinta para cada persona, al azar y de al menos 12 caracteres.
  La app obliga a cambiarla en el primer inicio de sesión.
- Si alguien la olvida, el administrador le asigna una nueva desde el panel y vuelve a
  marcar `debe_cambiar_clave = true` en su perfil.

Para crear un usuario:

1. **Authentication → Users → Add user → Create new user**: correo
   `director_operaciones@monitoreo-lomas.local`, contraseña inicial, *Auto Confirm User* tildado.
2. En el **SQL Editor**, asignarle nombre y rol:
   ```sql
   insert into public.perfiles (id, nombre, rol)
   select id, 'Director de Operaciones', 'direccion'
   from auth.users where email = 'director_operaciones@monitoreo-lomas.local';
   ```

Roles: `operador_alertas`, `encargado_alertas`, `operador_tarima`, `encargado_tarima`,
`direccion`, `admin`.

Para dar de baja a alguien: `update public.perfiles set activo = false where ...`
(pierde todo acceso, pero sus cargas conservan el autor).

## Probar la base localmente

Antes de aplicar un cambio en Supabase, se puede probar en un Postgres en memoria:

```
cd supabase/pruebas
npm install
npm run probar
```

Aplica las migraciones, importa el CSV del histórico y verifica los permisos de cada rol.

## Reglas del repositorio

- Ningún token, clave ni contraseña va en el código. Todo va en archivos `.env`
  (ignorados por git) o en los secretos de Supabase y Cloudflare.
- Ningún archivo con datos (`salida/`, `*.csv`) se sube a git.
- No se guardan nombre, DNI, email, teléfono ni dirección de vecinos.

## Bajada histórica de alertas

Requiere Node.js 18 o superior.

### Opción elegida: exportación a Excel de Novit

1. Exportá el histórico desde Novit, abrilo en Excel y guardalo con
   **Guardar como → CSV UTF-8** en `scripts/bajada-alertas/salida/`.
2. Convertilo:
   `node convertir-excel.mjs --archivo salida/NOMBRE.csv`
3. Revisá el resumen (totales por mes, zonas no reconocidas, filas descartadas).
   Genera `salida/alertas-historico.csv`, listo para importar a Supabase.

### Alternativa: API de Novit

1. En `scripts/bajada-alertas/`, copiá `.env.example` como `.env` y completá `NOVIT_TOKEN`.
2. Prueba con un mes (no escribe archivos):
   `node bajada-alertas.mjs --prueba 2026-10`
3. Compará el total con la pantalla de Novit para ese mes.
4. Bajada completa:
   `node bajada-alertas.mjs --desde 2024-01 --hasta 2026-11`
   Deja un CSV por mes y un `resumen.csv` en `scripts/bajada-alertas/salida/`.
