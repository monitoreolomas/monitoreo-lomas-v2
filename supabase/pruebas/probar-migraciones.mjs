// Prueba las migraciones de Monitoreo Lomas v2 en un Postgres en memoria (PGlite),
// simulando lo mínimo de Supabase: esquema auth, auth.uid(), roles y publicación realtime.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const RAIZ = process.argv[2];
const MIG = join(RAIZ, "supabase", "migrations");
const IMPORTACIONES = [
  { nombre: "alertas", tabla: "importacion_alertas",
    csv: join(RAIZ, "scripts", "bajada-alertas", "salida", "alertas-historico.csv"),
    sql: join(RAIZ, "supabase", "importacion", "alertas_historico.sql") },
  { nombre: "tarima", tabla: "importacion_tarima",
    csv: join(RAIZ, "scripts", "importar-tarima", "salida", "tarima-historico.csv"),
    sql: join(RAIZ, "supabase", "importacion", "tarima_historico.sql") },
];

const db = new PGlite();
let fallas = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const mal = (m) => { fallas++; console.log(`  ✘ ${m}`); };

async function espera(desc, fn, debeFallar = false, patron) {
  try {
    const r = await fn();
    if (debeFallar) mal(`${desc} (se esperaba error y no hubo)`);
    else ok(desc);
    return r;
  } catch (e) {
    if (debeFallar && (!patron || patron.test(e.message))) ok(`${desc} → rechazado: ${e.message.split("\n")[0]}`);
    else mal(`${desc} → error inesperado: ${e.message}`);
  }
}

// ── Simulación de Supabase ──────────────────────────────────────────────────
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  -- Como en el proyecto real: las tablas nuevas no dan permisos automáticos a service_role.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid());
  grant usage on schema auth to anon, authenticated;
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant execute on function auth.uid() to anon, authenticated;
  create publication supabase_realtime;
`);

console.log("Migraciones:");
for (const f of readdirSync(MIG).filter((f) => f.endsWith(".sql")).sort()) {
  await espera(f, () => db.exec(readFileSync(join(MIG, f), "utf8")));
}

const n = async (sql) => Number((await db.query(sql)).rows[0].n);
console.log("\nCatálogos:");
console.log(`  zonas=${await n("select count(*) n from cgm")} con polígono=${await n("select count(*) n from cgm where geojson->>'type'='Polygon'")}, ` +
  `categorías alerta=${await n("select count(*) n from categorias_alerta")}, comisarías=${await n("select count(*) n from comisarias")}, ` +
  `subcategorías tarima=${await n("select count(*) n from subcategorias_tarima")}`);

// ── Importación de los históricos ───────────────────────────────────────────
// Parser CSV de archivo completo (los campos de texto libre pueden traer comas y comillas).
const parseCSV = (t) => { const filas = []; let f = [], c = "", q = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { f.push(c); c = ""; }
    else if (ch === "\n") { f.push(c); filas.push(f); f = []; c = ""; } else if (ch !== "\r") c += ch; }
  if (c || f.length) { f.push(c); filas.push(f); }
  return filas.filter((x) => x.some((v) => v !== "")); };

for (const imp of IMPORTACIONES) {
  console.log(`\nImportación del histórico de ${imp.nombre}:`);
  if (!existsSync(imp.csv)) { console.log(`  (sin archivo ${imp.csv}, se saltea)`); continue; }
  const pasos = readFileSync(imp.sql, "utf8").split(/-- ── PASO \d ·.*\n/).slice(1);
  await db.exec(pasos[0]);
  const [cab, ...filas] = parseCSV(readFileSync(imp.csv, "utf8"));
  if (cab[0] !== "huella") mal(`el CSV empieza con "${cab[0]}" (¿BOM?)`); else ok("encabezado del CSV sin BOM");
  for (let i = 0; i < filas.length; i += 1000) {
    const lote = filas.slice(i, i + 1000);
    const vals = lote.map((_, j) => `(${cab.map((_, k) => `$${j * cab.length + k + 1}`).join(",")})`).join(",");
    await db.query(`insert into ${imp.tabla} (${cab.join(",")}) values ${vals}`, lote.flat().map((v) => (v === "" ? null : v)));
  }
  ok(`${filas.length} filas en la tabla temporal`);
  const verif = await db.query(pasos[1]);
  verif.rows.length ? mal(`valores fuera de catálogo: ${JSON.stringify(verif.rows)}`) : ok("todos los valores existen en los catálogos");
  const res = (await db.query(pasos[2])).rows[0];
  const tot = (await db.query(pasos[3])).rows[0];
  Number(tot.total_historico) === filas.length
    ? ok(`paso 3 insertó ${res.filas_nuevas}; paso 4 informa ${tot.total_historico} (${tot.desde.toISOString().slice(0, 10)} a ${tot.hasta.toISOString().slice(0, 10)})`)
    : mal(`totales no coinciden: ${JSON.stringify(res)} ${JSON.stringify(tot)}`);
  const res2 = (await db.query(pasos[2])).rows[0];
  res2.filas_nuevas == 0 ? ok("reimportar el mismo archivo no duplica (0 filas nuevas)") : mal(`reimportación agregó ${res2.filas_nuevas}`);
  await db.exec(pasos[4]);
  ok("tabla temporal borrada");
}
const historicoTarima = await n("select count(*) n from tarima_novedades");
// Alertas de meses anteriores, por si no está el CSV del histórico (como en la importación: sin usuario).
await db.exec(`insert into alertas (fecha, horario, tipo, categoria, cgm, origen) values
  ('2025-01-10', '10:00', 'Sistema', 'Sirena', 'Banfield', 'historico'),
  ('2025-02-11', '11:00', 'Sistema', 'Policía', null, 'historico');`);
const totalAlertasPrevias = await n("select count(*) n from alertas");

// ── Usuarios de prueba ──────────────────────────────────────────────────────
const crear = async (nombre, rol) => {
  const id = (await db.query("insert into auth.users default values returning id")).rows[0].id;
  await db.query("insert into perfiles (id, nombre, rol) values ($1,$2,$3)", [id, nombre, rol]);
  return id;
};
const U = {
  opAlertas: await crear("op alertas", "operador_alertas"),
  encAlertas: await crear("enc alertas", "encargado_alertas"),
  opTarima: await crear("op tarima", "operador_tarima"),
  encTarima: await crear("enc tarima", "encargado_tarima"),
  direccion: await crear("dirección", "direccion"),
  admin: await crear("admin", "admin"),
};
const inactivo = await crear("dado de baja", "encargado_alertas");
await db.query("update perfiles set activo=false where id=$1", [inactivo]);

// sirenas de prueba (como service_role / postgres)
await db.exec(`insert into sirenas (novit_id, online) values ('s1', true);
  insert into vecinos (novit_id, sexo, cgm) values ('v1', 'Femenino', 'Banfield');`);

const como = async (uid, fn) => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid || ""]);
  await db.exec(uid ? "set role authenticated" : "set role anon");
  try { return await fn(); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.sub', '', false)"); }
};
const hoy = (await db.query("select privado.hoy_ar()::text d")).rows[0].d;
const insAlerta = (fecha = hoy, horario = "00:00:01", extra = "") =>
  db.query(`insert into alertas (fecha, horario, tipo, categoria, cgm${extra ? ", " + extra.split("=")[0] : ""}) values ($1, $2, 'WhatsApp', 'Policía', 'Banfield'${extra ? ", '" + extra.split("=")[1] + "'" : ""}) returning id`, [fecha, horario]);

console.log("\nSin sesión (anon):");
await como(null, async () => {
  await espera("anon no puede leer alertas", () => db.query("select 1 from alertas limit 1"), true, /permission denied/);
  await espera("anon no puede cargar alertas", () => insAlerta(), true, /permission denied/);
  await espera("anon no puede leer vecinos", () => db.query("select 1 from vecinos"), true, /permission denied/);
  await espera("anon no puede leer catálogos", () => db.query("select 1 from cgm"), true, /permission denied/);
});

console.log("\nOperador de alertas:");
let idCargada;
await como(U.opAlertas, async () => {
  const r = await espera("carga una alerta de WhatsApp de hoy", () => insAlerta());
  idCargada = r?.rows?.[0]?.id;
  await espera("no puede cargar con fecha futura", () => insAlerta("2099-01-01"), true, /futuras/);
  await espera("no puede editar", () => db.query("update alertas set categoria='Bomberos' where id=$1", [idCargada]), true, /permission denied/);
  await espera("no puede borrar", () => db.query("delete from alertas where id=$1", [idCargada]), true, /permission denied/);
  const visibles = await n("select count(*) n from alertas");
  const delMes = await n("select count(*) n from alertas where fecha < privado.inicio_mes_ar()");
  delMes === 0 ? ok(`ve solo el mes en curso (${visibles} alertas, ninguna anterior)`) : mal(`ve ${delMes} alertas de meses anteriores`);
  await espera("no puede leer vecinos", async () => { const c = await n("select count(*) n from vecinos"); if (c) throw new Error(`ve ${c}`); });
  await espera("no puede cargar Tarima", () => db.query(`insert into tarima_novedades (fecha,horario,categoria,subcategoria,comisaria,se_ve_por_camara) values ($1,'00:00:01','Robo','Moto','Cria 1ra',false)`, [hoy]), true, /row-level security/);
});
await como(U.opAlertas, async () => {
  await espera("intento de falsear origen y autor se ignora", async () => {
    const r = await db.query(`insert into alertas (fecha,horario,tipo,categoria,origen,cargado_por,huella,estado,anulada,motivo_anulacion) values ($1,'00:00:02','Botmarket','Bomberos','historico',$2,'falsa','Finalizada',true,'x') returning id`, [hoy, U.admin]);
    return r;
  });
});
const fila = (await db.query("select origen, cargado_por, huella, estado, anulada from alertas order by id desc limit 1")).rows[0];
fila.origen === "manual" && fila.cargado_por === U.opAlertas && fila.huella === null && fila.estado === null && fila.anulada === false
  ? ok("la base forzó origen=manual, autor real, sin huella, estado ni anulación")
  : mal(`campos no forzados: ${JSON.stringify(fila)}`);

console.log("\nEncargado de alertas / Dirección / Admin:");
await como(U.encAlertas, async () => {
  const c = await n("select count(*) n from alertas");
  c === totalAlertasPrevias + 2 ? ok(`encargado de alertas ve todo el histórico (${c})`) : mal(`encargado ve ${c} de ${totalAlertasPrevias + 2}`);
  (await n("select count(*) n from vecinos")) === 1 ? ok("encargado de alertas ve vecinos") : mal("encargado no ve vecinos");
});
await como(U.direccion, async () => {
  (await n("select count(*) n from alertas")) === totalAlertasPrevias + 2 ? ok("dirección ve todas las alertas") : mal("dirección no ve alertas");
  await espera("dirección no puede cargar", () => insAlerta(), true, /row-level security/);
});
await como(U.admin, async () => {
  (await n("select count(*) n from perfiles")) === 7 ? ok("admin ve todos los perfiles") : mal("admin no ve todos los perfiles");
});
await como(U.direccion, async () => {
  await espera("marca su contraseña como cambiada", () => db.query("select public.marcar_clave_cambiada()"));
  await espera("no puede cambiarse el rol", () => db.query("update perfiles set rol='admin' where id=$1", [U.direccion]), true, /permission denied/);
});
const flags = (await db.query("select id, debe_cambiar_clave from perfiles where id in ($1,$2)", [U.direccion, U.opAlertas])).rows;
flags.find((f) => f.id === U.direccion).debe_cambiar_clave === false && flags.find((f) => f.id === U.opAlertas).debe_cambiar_clave === true
  ? ok("solo cambió su propio perfil; los demás siguen obligados a cambiarla")
  : mal(`marcar_clave_cambiada afectó otros perfiles: ${JSON.stringify(flags)}`);
await como(null, async () => {
  await espera("sin sesión no puede llamar a marcar_clave_cambiada", () => db.query("select public.marcar_clave_cambiada()"), true, /permission denied/);
});
await como(inactivo, async () => {
  (await n("select count(*) n from alertas")) === 0 ? ok("un perfil dado de baja no ve nada") : mal("perfil inactivo ve alertas");
});

console.log("\nTarima:");
await como(U.opTarima, async () => {
  const insT = (cols, vals) => db.query(`insert into tarima_novedades (fecha,horario,${cols}) values ($1,'00:00:01',${vals}) returning cgm, subcategoria, detalle, numero_camara`, [hoy]);
  const r1 = await espera("operador de Tarima carga una novedad", () =>
    insT("categoria,subcategoria,comisaria,cgm,se_ve_por_camara,numero_camara", "'Robo','Moto','Cria 1ra','Banfield',true,'LMC 08'"));
  r1?.rows[0]?.cgm === "Lomas de Zamora" ? ok("la zona sale de la comisaría (ignora la que manda la app)") : mal(`zona inesperada: ${r1?.rows[0]?.cgm}`);
  await espera("subcategoría que no corresponde a la categoría", () =>
    insT("categoria,subcategoria,comisaria,se_ve_por_camara", "'Robo','Homicidio','Cria 1ra',false"), true, /subcategoria_valida/);
  await espera("sin subcategoría (no Otros) se rechaza", () =>
    insT("categoria,comisaria,se_ve_por_camara", "'Robo','Cria 1ra',false"), true, /subcategoría/);
  await espera("sin indicar cámara se rechaza", () =>
    insT("categoria,subcategoria,comisaria", "'Robo','Moto','Cria 1ra'"), true, /cámara/);
  await espera("Otros sin detalle se rechaza", () =>
    insT("categoria,comisaria,se_ve_por_camara", "'Otros','Cria 2da',false"), true, /detalle/);
  const r2 = await espera("Otros con detalle se acepta", () =>
    insT("categoria,comisaria,se_ve_por_camara,detalle,numero_camara", "'Otros','Cria 2da',false,'  Alarma comercio ','XX 1'"));
  const o = r2?.rows[0];
  o?.subcategoria === "Otros" && o?.detalle === "Alarma comercio" && o?.numero_camara === null && o?.cgm === "Banfield"
    ? ok("Otros: subcategoría Otros, detalle limpio, sin número de cámara si no se ve, zona Banfield")
    : mal(`Otros guardó: ${JSON.stringify(o)}`);
  const r3 = await espera("el detalle se descarta si la categoría no es Otros", () =>
    insT("categoria,subcategoria,comisaria,se_ve_por_camara,detalle", "'Hurto','Auto','Cria 3ra',true,'texto'"));
  r3?.rows[0]?.detalle === null ? ok("detalle vacío para categorías que no son Otros") : mal("guardó detalle en una categoría que no es Otros");
  (await n("select count(*) n from alertas")) === 0 ? ok("operador de Tarima no ve alertas") : mal("operador de Tarima ve alertas");
  (await n("select count(*) n from perfiles")) === 1 ? ok("ve solo su propio perfil") : mal("ve otros perfiles");
});
await como(U.encTarima, async () => {
  (await n("select count(*) n from tarima_novedades")) === historicoTarima + 3
    ? ok(`encargado de Tarima ve todas las novedades (${historicoTarima} históricas + 3 nuevas)`)
    : mal("encargado de Tarima no ve todas las novedades");
  (await n("select count(*) n from subcategorias_tarima where nombre='Con aprehendido'")) === 1
    ? ok("subcategoría corregida a 'Con aprehendido'") : mal("falta 'Con aprehendido' en el catálogo");
  (await n("select count(*) n from sirenas")) === 0 ? ok("encargado de Tarima no ve sirenas") : mal("encargado de Tarima ve sirenas");
});

console.log("\nSirenas (historial automático):");
await db.exec("update sirenas set online=false where novit_id='s1'; update sirenas set rssi=10 where novit_id='s1'; update sirenas set online=true where novit_id='s1';");
const h = (await db.query("select online, hasta is null abierto from sirenas_historial where sirena_id='s1' order by id")).rows;
h.length === 3 && h[2].abierto && !h[0].abierto && !h[1].abierto
  ? ok("3 tramos (online, offline, online), solo el último abierto; cambiar rssi no genera tramo")
  : mal(`historial inesperado: ${JSON.stringify(h)}`);

console.log("\nZonas de Novit y sincronización (0008):");
await db.exec("set role service_role");
await espera("service_role (la función) escribe vecinos y sirenas", () => db.exec(`
  insert into vecinos (novit_id, sexo, localidad_novit) values
    ('v2', 'Masculino', 'Lomas'), ('v3', 'Femenino', 'Ingeniero Budge '), ('v4', null, 'SAN JOSE'),
    ('v5', null, 'Localidad nueva'), ('v6', null, null)
  on conflict (novit_id) do update set localidad_novit = excluded.localidad_novit;
  insert into sirenas (novit_id, online, localidad_novit, ultima_vez_online) values ('s2', true, 'Lomas', '2026-11-01 10:00+00');`));
await espera("service_role registra la ejecución, lee sirenas y borra vecinos (como la función)", () => db.exec(`
  insert into sync_ejecuciones (tarea) values ('vecinos');
  update sync_ejecuciones set estado = 'ok', fin = now(), filas = 1, detalle = 'prueba' where tarea = 'vecinos';
  select count(*) from sync_ejecuciones where tarea = 'sirenas' and estado = 'en_curso';
  select novit_id, online from sirenas order by novit_id;
  delete from vecinos where sincronizado_en < now() - interval '1 day';`));
await db.exec("reset role");
const zonas =Object.fromEntries((await db.query("select novit_id, cgm, localidad_novit from vecinos where novit_id in ('v2','v3','v4','v5','v6')")).rows.map((r) => [r.novit_id, r]));
zonas.v2?.cgm === "Lomas de Zamora" && zonas.v3?.cgm === "Ingeniero Budge" && zonas.v3?.localidad_novit === "Ingeniero Budge"
  && zonas.v4?.cgm === "San José" && zonas.v5?.cgm === null && zonas.v6?.cgm === null
  ? ok("zona asignada: 'Lomas' por equivalencia; espacios, tildes y mayúsculas ignorados; desconocida queda sin zona")
  : mal(`zonas inesperadas: ${JSON.stringify(zonas)}`);
await db.exec("insert into cgm_equivalencias (texto_novit, cgm) values ('localidad nueva', 'Turdera')");
await db.exec("update vecinos set localidad_novit = localidad_novit where novit_id = 'v5'");
(await db.query("select cgm from vecinos where novit_id='v5'")).rows[0].cgm === "Turdera"
  ? ok("una equivalencia nueva se aplica en la próxima sincronización") : mal("la equivalencia nueva no se aplicó");
await espera("equivalencia con mayúsculas se rechaza (tiene que ir normalizada)", () => db.exec("insert into cgm_equivalencias values ('Otra', 'Turdera')"), true, /check/);
await db.exec("set role service_role");
await espera("service_role actualiza sirenas (historial con la hora de Novit)", () => db.exec(`
  update sirenas set online=false, ultima_vez_offline='2026-11-20 08:30+00' where novit_id='s2';
  update sirenas set online=true, ultima_vez_online='2099-01-01 00:00+00' where novit_id='s2';`));
await db.exec("reset role");
const h2 = (await db.query("select online, desde, hasta from sirenas_historial where sirena_id='s2' order by id")).rows;
h2.length === 3 && h2[0].desde.toISOString() === "2026-11-01T10:00:00.000Z" && h2[0].hasta.toISOString() === "2026-11-20T08:30:00.000Z"
  && h2[1].desde.toISOString() === "2026-11-20T08:30:00.000Z" && h2[2].desde < new Date("2099-01-01") && h2[2].hasta === null
  ? ok("historial con la hora de Novit; una fecha futura se reemplaza por la actual")
  : mal(`historial s2: ${JSON.stringify(h2)}`);
await como(U.encAlertas, async () => {
  (await n("select count(*) n from cgm_equivalencias")) >= 9 ? ok("encargado puede leer las equivalencias") : mal("no lee equivalencias");
  await espera("pero no modificarlas", () => db.query("insert into cgm_equivalencias values ('x', 'Turdera')"), true, /permission denied/);
});
await como(U.encAlertas, async () => {
  await espera("las funciones privadas nuevas no se pueden llamar desde las apps", () => db.query("select privado.cgm_de_localidad('Lomas')"), true, /permission denied/);
});

console.log("\nSincronización de sirenas en la base (0011):");
{
  const sirena = (id, online, extra = {}) => ({ novit_id: id, chip_id: `c-${id}`, modelo: "Avatis", localidad_novit: "Lomas ", direccion: "Calle 1",
    lat: -34.7, lng: -58.4, online, activa: true, rssi: null, error_sd: false, error_actualizacion: false,
    ultima_vez_online: "2026-11-30T10:00:00.000Z", ultima_vez_offline: "2026-11-29T08:00:00.000Z", ...extra });
  const activasAntes = await n("select count(*) n from sirenas where activa");
  const llamar = async (lista) => {
    await db.exec("set role service_role");
    try { return (await db.query("select public.sincronizar_sirenas($1::jsonb) r", [JSON.stringify(lista)])).rows[0].r; }
    finally { await db.exec("reset role"); }
  };
  const r1 = await llamar([sirena("n1", true), sirena("n2", false)]);
  r1.cambiadas === 2 && r1.bajas === activasAntes
    ? ok(`primera vez: 2 nuevas; ${activasAntes} que ya no vienen quedan inactivas`) : mal(`primera llamada: ${JSON.stringify(r1)}`);
  const r2 = await llamar([sirena("n1", true), sirena("n2", false)]);
  r2.cambiadas === 0 && r2.bajas === 0 ? ok("mismos datos: no escribe nada (Realtime no avisa nada)") : mal(`segunda llamada: ${JSON.stringify(r2)}`);
  const r3 = await llamar([sirena("n1", true), sirena("n2", true, { ultima_vez_online: "2026-11-30T20:00:00.000Z" })]);
  const h = (await db.query("select online, desde from sirenas_historial where sirena_id='n2' order by id")).rows;
  r3.cambiadas === 1 && h.length === 2 && h[1].online && h[1].desde.toISOString() === "2026-11-30T20:00:00.000Z"
    ? ok("una sirena que pasa a online: 1 cambio y su tramo con la hora de Novit") : mal(`tercera llamada: ${JSON.stringify(r3)} ${JSON.stringify(h)}`);
  (await db.query("select cgm from sirenas where novit_id='n1'")).rows[0].cgm === "Lomas de Zamora"
    ? ok("la zona se asigna también por este camino") : mal("sin zona en n1");
  await como(U.admin, async () => {
    await espera("ni el admin puede llamarla desde la app", () => db.query("select public.sincronizar_sirenas('[]')"), true, /permission denied/);
  });
  await espera("lista vacía se rechaza", () => llamar([]), true, /lista de sirenas/);
}

console.log("\nReporte de alertas y turnos (0010):");
await db.exec(`insert into alertas (fecha, horario, tipo, categoria, cgm, origen, tiempo_respuesta_seg, tiempo_resolucion_seg, anulada, motivo_anulacion) values
  ('2024-12-25', '15:00', 'Sistema',   'Sirena',   'Banfield',  'historico', 100, 1000, false, null),
  ('2024-12-26', '15:00', 'Sistema',   'Sirena',   'Banfield',  'historico', 300, 3000, false, null),
  ('2024-12-26', '23:30', 'WhatsApp',  'Policía',  null,        'historico', null, null, false, null),
  ('2024-12-28', '10:00', 'Botmarket', 'Bomberos', 'Temperley', 'historico', null, null, false, null),
  ('2024-12-28', '10:00', 'Sistema',   'Sirena',   'Banfield',  'historico', null, null, true, 'Duplicada'),
  ('2024-11-15', '12:00', 'Sistema',   'Sirena',   'Banfield',  'historico', null, null, false, null);`);
const turnos = (await db.query(`select privado.turno(15, privado.es_horario_finde('2024-12-25')) a, privado.turno(15, privado.es_horario_finde('2024-12-26')) b,
  privado.turno(17, true) c, privado.turno(18, true) d, privado.turno(5, false) e, privado.turno(22, false) f, privado.turno(6, false) g`)).rows[0];
turnos.a === "Mañana" && turnos.b === "Tarde" && turnos.c === "Mañana" && turnos.d === "Noche" && turnos.e === "Noche" && turnos.f === "Noche" && turnos.g === "Mañana"
  ? ok("turnos: feriado 15 h = Mañana (horario de finde), hábil 15 h = Tarde, bordes 6/18/22 correctos")
  : mal(`turnos inesperados: ${JSON.stringify(turnos)}`);
(await n("select count(*) n from feriados")) === 75 ? ok("75 feriados nacionales 2024–2027 cargados") : mal("cantidad de feriados inesperada");
const rep = async (args = "") => (await db.query(`select public.reporte_alertas('2024-12-01', '2024-12-31'${args}) r`)).rows[0].r;
await como(U.encAlertas, async () => {
  const r = await rep(", null, null, null, '2024-11-01', '2024-11-30'");
  const tipo = Object.fromEntries(r.por_tipo.map((t) => [t.tipo, t.n]));
  const turno = Object.fromEntries(r.por_turno.map((t) => [t.turno, t.n]));
  const zona = Object.fromEntries(r.por_zona.map((z) => [z.zona, z]));
  const finde = Number((await db.query(`select count(*) n from generate_series('2024-12-01'::date, '2024-12-31', '1 day') d where privado.es_horario_finde(d::date)`)).rows[0].n);
  const chequeos = {
    "total 4 (sin la anulada)": r.total === 4,
    "período anterior 1": r.total_anterior === 1,
    "WhatsApp y Botmarket siempre presentes": tipo.Sistema === 2 && tipo.WhatsApp === 1 && tipo.Botmarket === 1,
    "turnos Mañana 2 / Tarde 1 / Noche 1": turno["Mañana"] === 2 && turno.Tarde === 1 && turno.Noche === 1,
    "31 días, finde incluye el feriado del 25": r.periodo.dias === 31 && r.periodo.dias_finde === finde && finde === 10,
    "zona Banfield 2 (anterior 1) y 'Sin zona' 1": zona.Banfield?.n === 2 && zona.Banfield?.n_anterior === 1 && zona["Sin zona"]?.n === 1,
    "las 14 zonas aparecen aunque estén en 0": r.por_zona.length === 15,
    "hora pico 15": r.picos.hora === 15,
    "por día: 31 filas, el 26 con 2": r.por_dia.length === 31 && r.por_dia.find((d) => d.fecha === "2024-12-26").n === 2,
    "calor 7×24 con miércoles 15 h = 1": r.calor.length === 7 && r.calor[2][15] === 1,
    "categorías en el orden del catálogo": r.por_categoria.map((c) => c.categoria).join(",") === "Sirena,Policía,Ambulancia,Bomberos,Violencia de Género",
    "sin la sección de tiempos (0012)": r.tiempos === undefined,
  };
  const fallidos = Object.entries(chequeos).filter(([, v]) => !v).map(([k]) => k);
  fallidos.length ? mal(`reporte: falló ${fallidos.join("; ")} → ${JSON.stringify({ total: r.total, tipo, turno, periodo: r.periodo, picos: r.picos })}`)
    : ok(`reporte de alertas: ${Object.keys(chequeos).length} chequeos (totales, comparación, turnos con feriado, zonas, calor)`);
  // Vecinos por zona (0012): v2 Lomas, v3 Budge, v4 San José, v5 Turdera (los de la sección 0008).
  const vz = Object.fromEntries(r.vecinos_por_zona.map((z) => [z.zona, z]));
  r.vecinos_total === 4 && vz["Lomas de Zamora"].vecinos === 1 && vz["Lomas de Zamora"].cada_mil === 0
    && vz.Banfield.vecinos === 0 && vz.Banfield.cada_mil === null && r.vecinos_por_zona.length === 14
    ? ok("vecinos por zona: totales, tasa cada 1.000 y zonas sin vecinos sin tasa")
    : mal(`vecinos por zona: ${JSON.stringify({ total: r.vecinos_total, lomas: vz["Lomas de Zamora"], banfield: vz.Banfield })}`);
  r.cambios.subas.length === 0 && r.cambios.bajas.length === 0
    ? ok("subas y bajas: con menos de 5 alertas no aparece nada") : mal(`cambios con pocos datos: ${JSON.stringify(r.cambios)}`);
  const f = await rep(", array['WhatsApp']");
  f.total === 1 && f.total_anterior === null && f.por_tipo.find((t) => t.tipo === "Sistema").n === 0
    ? ok("filtro por tipo y sin período de comparación") : mal(`filtro: ${JSON.stringify({ total: f.total, ant: f.total_anterior })}`);
  const z = await rep(", null, null, array['Sin zona']");
  z.total === 1 && z.por_zona.length === 1 ? ok("filtro por 'Sin zona'") : mal(`filtro zona: ${z.total} / ${z.por_zona.length}`);
  await espera("período invertido se rechaza", () => db.query("select public.reporte_alertas('2024-12-31', '2024-12-01')"), true, /Período inválido/);
});
// Subas y bajas: enero 2024 contra diciembre 2023.
await db.exec(`insert into alertas (fecha, horario, tipo, categoria, cgm, origen)
  select '2024-01-10', '10:00', 'Sistema', 'Policía', 'Turdera', 'historico' from generate_series(1, 6);
  insert into alertas (fecha, horario, tipo, categoria, cgm, origen) values ('2023-12-10', '10:00', 'Sistema', 'Policía', 'Turdera', 'historico');
  insert into alertas (fecha, horario, tipo, categoria, cgm, origen)
  select '2023-12-11', '10:00', 'Sistema', 'Sirena', 'Banfield', 'historico' from generate_series(1, 5);`);
await como(U.encAlertas, async () => {
  const c = (await db.query("select public.reporte_alertas('2024-01-01', '2024-01-31', null, null, null, '2023-12-01', '2023-12-31') r")).rows[0].r.cambios;
  const texto = (l) => l.map((x) => `${x.dimension}:${x.nombre}:${x.diferencia}`).join(",");
  texto(c.subas) === "categoria:Policía:5,zona:Turdera:5" && texto(c.bajas) === "zona:Banfield:-5,categoria:Sirena:-5"
    ? ok("subas y bajas: Turdera y Policía +5; Banfield y Sirena −5") : mal(`cambios: ${JSON.stringify(c)}`);
  const sin = (await db.query("select public.reporte_alertas('2024-01-01', '2024-01-31') r")).rows[0].r.cambios;
  sin === null ? ok("sin período de comparación no hay subas ni bajas") : mal(`cambios sin comparación: ${JSON.stringify(sin)}`);
});
await como(U.direccion, async () => {
  (await rep()).total === 4 ? ok("dirección puede ver el reporte") : mal("dirección no ve el reporte");
});
await como(U.opAlertas, async () => {
  await espera("operador de alertas no puede ver el reporte", () => rep(), true, /no puede ver el reporte/);
});
await como(null, async () => {
  await espera("sin sesión no puede llamar al reporte", () => rep(), true, /permission denied/);
});

console.log("\nReportes de vecinos y sirenas (0013):");
await db.exec(`update vecinos set anio_nacimiento = 1985, dni_escaneado = true, plataforma = 'android', fecha_alta = now() where novit_id = 'v2';
  update vecinos set anio_nacimiento = 1950, plataforma = 'ios', fecha_alta = '2025-06-10 12:00+00' where novit_id = 'v3';
  update vecinos set activo = false where novit_id = 'v6';
  update vecinos set categoria = 'Violencia de género' where novit_id = 'v2';
  update vecinos set categoria = 'Normal' where novit_id = 'v3';`);
await espera("0019: una categoría que no es Normal ni Violencia de género se rechaza", () => db.query("update vecinos set categoria = 'VG ALTO RIESGO' where novit_id = 'v4'"), true, /check/);
const esperado = (await db.query(`select count(*) filter (where activo) as activos, count(*) filter (where not activo) as inactivos,
  count(*) filter (where activo and dni_escaneado) as dni from vecinos`)).rows[0];
const sirenasActivas = await n("select count(*) n from sirenas where activa");
await como(U.encAlertas, async () => {
  // 0014: con período. v2 se dio de alta hoy; v3 en junio de 2025; el resto sin fecha de alta.
  const hoyAr = (await db.query("select privado.hoy_ar()::text d")).rows[0].d;
  const inicioMes = hoyAr.slice(0, 8) + "01";
  const v = (await db.query(`select public.reporte_vecinos('${inicioMes}', '${hoyAr}', null, '2025-06-01', '2025-06-30') r`)).rows[0].r;
  const reg = v.registrados;
  const suma = (lista) => lista.reduce((a, x) => a + x.n, 0);
  const rango = Object.fromEntries(reg.por_edad.map((e) => [e.rango, e.n]));
  const chequeos = {
    "registrados al final del período e inactivos": reg.total === Number(esperado.activos) && v.inactivos === Number(esperado.inactivos),
    "DNI escaneado": reg.dni_escaneado === Number(esperado.dni),
    "zonas, plataformas, sexo y edad suman el total": [reg.por_zona, reg.por_plataforma, reg.por_sexo, reg.por_edad].every((l) => suma(l) === reg.total),
    "edad por franjas (1985 → 30 a 44, 1950 → 75 o más)": rango["30 a 44"] === 1 && rango["75 o más"] === 1,
    "altas en el período (1) y en la comparación (1)": v.altas.total === 1 && v.altas_anterior === 1,
    "registrados al inicio = total menos el alta de hoy": v.registrados_al_inicio === reg.total - 1,
    "evolución por día, un punto por día": v.evolucion.agrupado === "dia" && v.evolucion.puntos.length === v.periodo.dias,
    "plataformas en orden fijo": reg.por_plataforma.map((p) => p.plataforma).join(",") === "Android,iPhone,Web,Sin dato",
    "0019: categoría (1 VG, 1 Normal, el resto Sin dato) y suma el total": reg.por_categoria.map((c) => c.categoria).join(",") === "Normal,Violencia de género,Sin dato" && reg.por_categoria[1].n === 1 && reg.por_categoria[0].n === 1 && suma(reg.por_categoria) === reg.total && v.altas.por_categoria[1].n === 1,
  };
  const fallidos = Object.entries(chequeos).filter(([, x]) => !x).map(([k]) => k);
  fallidos.length ? mal(`reporte de vecinos: ${fallidos.join("; ")} → ${JSON.stringify(v).slice(0, 400)}`) : ok(`reporte de vecinos con período: ${Object.keys(chequeos).length} chequeos`);
  const anual = (await db.query("select public.reporte_vecinos('2025-01-01', '2025-12-31') r")).rows[0].r;
  anual.evolucion.agrupado === "mes" && anual.evolucion.puntos.length === 12 && anual.altas.total === 1 && anual.altas_anterior === null
    ? ok("período largo: altas por mes y sin comparación") : mal(`período anual: ${JSON.stringify(anual.evolucion).slice(0, 200)}`);
  const lomas = (await db.query(`select public.reporte_vecinos('${inicioMes}', '${hoyAr}', array['Lomas de Zamora']) r`)).rows[0].r;
  lomas.registrados.total === 1 && lomas.registrados.por_zona.length === 1 ? ok("vecinos filtrados por zona") : mal(`filtro de vecinos: ${lomas.registrados.total}`);
  await espera("período invertido se rechaza", () => db.query("select public.reporte_vecinos('2025-12-31', '2025-01-01')"), true, /Período inválido/);
  const s = (await db.query("select public.reporte_sirenas() r")).rows[0].r;
  const disp = s.disponibilidad.general;
  s.sirenas.length === sirenasActivas && s.sirenas.every((x) => "online" in x && "desde" in x) && (disp === null || (disp >= 0 && disp <= 100))
    ? ok(`reporte de sirenas: ${s.sirenas.length} activas con estado y desde cuándo; disponibilidad ${disp} %`)
    : mal(`reporte de sirenas: ${JSON.stringify({ n: s.sirenas.length, esperado: sirenasActivas, disp })}`);
});
for (const [quien, uid] of [["operador de alertas", U.opAlertas], ["encargado de Tarima", U.encTarima]]) {
  await como(uid, async () => {
    await espera(`${quien} no ve el reporte de vecinos`, () => db.query("select public.reporte_vecinos('2025-01-01', '2025-01-31')"), true, /no puede ver/);
    await espera(`${quien} no ve el reporte de sirenas`, () => db.query("select public.reporte_sirenas()"), true, /no puede ver/);
  });
}

console.log("\nReporte de Tarima (0015):");
{
  const hoyT = (await db.query("select privado.hoy_ar()::text d")).rows[0].d;
  const inicioT = hoyT.slice(0, 8) + "01";
  const repT = (extra = "") => db.query(`select public.reporte_tarima('${inicioT}', '${hoyT}'${extra}) r`).then((x) => x.rows[0].r);
  await como(U.encTarima, async () => {
    // Las 3 novedades cargadas hoy por el operador: Robo (Cria 1ra, cámara), Otros (Cria 2da, sin cámara), Hurto (Cria 3ra, cámara).
    const r = await repT();
    const cat = Object.fromEntries(r.por_categoria.map((c) => [c.categoria, c]));
    const com = Object.fromEntries(r.por_comisaria.map((c) => [c.comisaria, c]));
    const chequeos = {
      "total 3": r.total === 3,
      "índice de riesgo = promedio de pesos (3 + 1 + 2) / 3 = 2": r.riesgo.indice === 2,
      "cámara: 2 con, 1 sin": r.camara.con === 2 && r.camara.sin === 1 && r.camara.sin_dato === 0,
      "categorías con su peso y subcategorías": cat.Robo?.n === 1 && cat.Robo?.riesgo === 3 && cat.Robo?.subcategorias[0]?.subcategoria === "Moto",
      "las 10 categorías aparecen aunque estén en 0": r.por_categoria.length === 10,
      "comisaría con su zona y su cruce por categoría": com["Cria 1ra"]?.n === 1 && com["Cria 1ra"]?.zona === "Lomas de Zamora" && com["Cria 1ra"]?.por_categoria.Robo === 1,
      "las 13 comisarías aparecen": r.por_comisaria.length === 13,
      "calor 7×24 y 24 horas": r.calor.length === 7 && r.por_hora.length === 24,
    };
    const fallidos = Object.entries(chequeos).filter(([, x]) => !x).map(([k]) => k);
    fallidos.length ? mal(`reporte de Tarima: ${fallidos.join("; ")} → ${JSON.stringify({ total: r.total, riesgo: r.riesgo, camara: r.camara })}`)
      : ok(`reporte de Tarima: ${Object.keys(chequeos).length} chequeos (riesgo, cámara, categorías, comisarías)`);
    const robo = await repT(", array['Robo']");
    robo.total === 1 && robo.por_categoria.length === 1 ? ok("filtro por categoría") : mal(`filtro Tarima: ${robo.total}`);
    const t0 = Date.now();
    const todo = (await db.query(`select public.reporte_tarima('2025-03-01', '${hoyT}', null, null, null, '2024-03-01', '2025-02-28') r`)).rows[0].r;
    const ms = Date.now() - t0;
    todo.total === historicoTarima + 3 && todo.camara.sin_dato > 0 && todo.cambios !== null
      ? ok(`histórico completo: ${todo.total} novedades en ${ms} ms (índice ${todo.riesgo.indice}; ${todo.camara.sin_dato} sin dato de cámara)`)
      : mal(`histórico de Tarima: ${todo.total} de ${historicoTarima + 3}`);
  });
  await como(U.direccion, async () => { (await repT()).total === 3 ? ok("dirección ve el reporte de Tarima") : mal("dirección no ve Tarima"); });
  for (const [quien, uid] of [["encargado de alertas", U.encAlertas], ["operador de Tarima", U.opTarima]]) {
    await como(uid, async () => { await espera(`${quien} no ve el reporte de Tarima`, () => repT(), true, /no puede ver el reporte de Tarima/); });
  }
}

console.log("\nChat: límite de uso (0016):");
await como(U.direccion, async () => {
  const r = (await db.query("select public.chat_registrar_consulta() r")).rows[0].r;
  r.alertas === true && r.tarima === true && r.usadas_ultima_hora === 1
    ? ok("dirección puede usar el chat (ve alertas y Tarima)") : mal(`chat dirección: ${JSON.stringify(r)}`);
  await espera("no puede leer el registro de uso", async () => { const c = await n("select count(*) n from chat_uso"); if (c) throw new Error(`ve ${c}`); });
});
await como(U.encAlertas, async () => {
  const r = (await db.query("select public.chat_registrar_consulta() r")).rows[0].r;
  r.alertas === true && r.tarima === false ? ok("encargado de alertas: chat solo con alertas") : mal(`chat encargado: ${JSON.stringify(r)}`);
});
await como(U.opAlertas, async () => {
  await espera("un operador (no ve reportes) no puede usar el chat", () => db.query("select public.chat_registrar_consulta()"), true, /quienes ven reportes/);
});
await db.exec(`insert into chat_uso (perfil_id) select '${U.admin}' from generate_series(1, 40)`);
await como(U.admin, async () => {
  await espera("al llegar a 40 en una hora se corta", () => db.query("select public.chat_registrar_consulta()"), true, /límite de preguntas/);
  (await n("select count(*) n from chat_uso")) >= 42 ? ok("el admin ve el registro de uso") : mal("admin no ve el uso");
});
const textoGuardado = (await db.query("select column_name from information_schema.columns where table_name = 'chat_uso'")).rows.map((x) => x.column_name);
!textoGuardado.some((c) => /texto|pregunta|contenido|mensaje/.test(c)) ? ok("no se guarda el texto de las preguntas") : mal(`columnas: ${textoGuardado}`);

console.log("\nChat: modo análisis (0017):");
await como(U.encTarima, async () => {
  for (let i = 0; i < 10; i++) await db.query("select public.chat_registrar_consulta(true)");
  await espera("el análisis número 11 en una hora se corta", () => db.query("select public.chat_registrar_consulta(true)"), true, /límite de análisis/);
  const r = (await db.query("select public.chat_registrar_consulta() r")).rows[0].r;
  r.tarima === true && r.alertas === false ? ok("las preguntas comunes siguen con su propio límite") : mal(`chat común tras análisis: ${JSON.stringify(r)}`);
});

console.log("\nMi reporte: plantillas (0018):");
const P1 = "11111111-1111-4111-8111-111111111111";
const guardar = (plantilla, nombre, bloques, borrada = false) =>
  db.query("insert into plantillas_reporte (plantilla, nombre, titulo, bloques, borrada) values ($1, $2, $3, $4, $5)", [plantilla, nombre, "Informe", JSON.stringify(bloques), borrada]);
const mias = async () => (await db.query("select * from public.mis_plantillas()")).rows;
await como(U.direccion, async () => {
  await espera("dirección guarda una plantilla", () => guardar(P1, "Mensual Seguridad", ["alertas.total", "tarima.riesgo"]));
  await espera("y la vuelve a guardar con cambios (versión nueva)", () => guardar(P1, "Mensual Seguridad", ["alertas.total", "alertas.zonas", "tarima.riesgo"]));
  const v = await mias();
  v.length === 1 && v[0].bloques.length === 3 ? ok("mis_plantillas devuelve solo la última versión") : mal(`plantillas: ${JSON.stringify(v)}`);
  await espera("bloques que no son identificadores se rechazan", () => guardar(P1, "X", ["<script>"]), true, /check/);
  await espera("bloques que no son una lista se rechazan", () => db.query(`insert into plantillas_reporte (plantilla, nombre, bloques) values ($1, 'X', '{"a":1}')`, [P1]), true, /check/);
  await espera("sin nombre se rechaza", () => guardar(P1, "  ", []), true, /check/);
  await espera("no se puede modificar una fila (solo agregar)", () => db.query("update plantillas_reporte set nombre='Z'"), true, /permission denied/);
  await espera("no se puede borrar una fila", () => db.query("delete from plantillas_reporte"), true, /permission denied/);
  await espera("no se puede guardar a nombre de otro", () => db.query("insert into plantillas_reporte (plantilla, autor, nombre) values (gen_random_uuid(), $1, 'Ajena')", [U.admin]), true, /row-level security/);
});
await como(U.admin, async () => {
  (await mias()).length === 0 ? ok("el admin no ve las plantillas del director") : mal("el admin ve plantillas ajenas");
  await espera("no puede agregar versiones a la plantilla de otro", () => guardar(P1, "Pisada", []), true, /row-level security/);
});
await como(U.opAlertas, async () => {
  await espera("un operador (no ve reportes) no guarda plantillas", () => guardar("22222222-2222-4222-8222-222222222222", "Op", []), true, /row-level security/);
});
await como(null, async () => {
  await espera("sin sesión no se leen plantillas", () => db.query("select * from public.mis_plantillas()"), true, /permission denied/);
});
await como(U.direccion, async () => {
  await espera("borrar = agregar una versión borrada", () => guardar(P1, "Mensual Seguridad", [], true));
  (await mias()).length === 0 ? ok("la plantilla borrada ya no aparece") : mal("la borrada sigue apareciendo");
});

console.log("\nAnulación (desde el panel, como administrador de la base):");
await espera("anular sin motivo se rechaza", () => db.query("update alertas set anulada=true where id=$1", [idCargada]), true, /anulacion_con_motivo/);
await espera("anular con motivo funciona", () => db.query("update alertas set anulada=true, motivo_anulacion='Duplicada', anulada_en=now() where id=$1", [idCargada]));

console.log(fallas ? `\n${fallas} PRUEBA(S) FALLARON` : "\nTodas las pruebas pasaron");
process.exit(fallas ? 1 : 0);
