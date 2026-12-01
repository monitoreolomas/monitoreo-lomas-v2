#!/usr/bin/env node
/**
 * Bajada histórica de alertas desde la API de Novit a archivos CSV locales.
 *
 * No descarga datos de vecinos: no pide `configVecino` y no guarda dirección
 * ni ubicación exacta. Las fechas se convierten a hora Argentina.
 *
 * Uso (requiere Node 18 o superior, sin dependencias):
 *   node bajada-alertas.mjs --prueba 2026-10
 *       Baja un solo mes y muestra un resumen en pantalla. No escribe archivos.
 *
 *   node bajada-alertas.mjs --desde 2024-01 --hasta 2026-11
 *       Baja mes por mes a salida/alertas-AAAA-MM.csv y escribe salida/resumen.csv.
 *       Si se corta, al volver a correrlo saltea los meses ya bajados
 *       (agregá --forzar para bajarlos de nuevo).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
cargarEnv(join(DIR, ".env"));

const API = "https://apis2.novit.gpesistemas.ar/monitoreo/alertas";
const TOKEN = process.env.NOVIT_TOKEN;
const CENTRO = process.env.NOVIT_CENTRO_ID || "637d068478b7e1020fe3cec6";
const POR_PAGINA = Number(process.env.POR_PAGINA || 500);
const TZ = "America/Argentina/Buenos_Aires";
const SALIDA = join(DIR, "salida");

// Solo las relaciones que usa el reporte. Sin configVecino, usuario ni punto.
const POPULATE = JSON.stringify([
  { path: "categoria", select: "nombre" },
  { path: "boton", select: "nombre" },
  { path: "localidad", select: "nombre" },
  { path: "zona", select: "nombre" },
  { path: "centroDerivado", select: "nombre" },
  { path: "sirena", select: "chipId" },
]);

const COLUMNAS = [
  "novit_id", "numero", "fecha", "horario", "tipo", "categoria", "cgm", "zona",
  "estado", "prioridad", "novit_tipo", "tiempo_respuesta_seg", "tiempo_resolucion_seg",
  "derivada_a", "sirena_chip", "creada_por_operador", "activa", "fecha_creacion_utc",
];

// ── Utilidades ───────────────────────────────────────────────────────────────

function cargarEnv(ruta) {
  if (!existsSync(ruta)) return;
  for (const linea of readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    // Las líneas de comentario (#) no matchean la expresión, así que se ignoran solas.
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

function log(msg) {
  console.log(`[${new Date().toLocaleTimeString("es-AR", { timeZone: TZ })}] ${msg}`);
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function leerArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const clave = a.slice(2);
    const sig = argv[i + 1];
    if (sig && !sig.startsWith("--")) { args[clave] = sig; i++; }
    else args[clave] = true;
  }
  return args;
}

function parseMes(txt, nombre) {
  const m = String(txt || "").match(/^(\d{4})-(\d{2})$/);
  if (!m || +m[2] < 1 || +m[2] > 12) {
    throw new Error(`${nombre} tiene que tener el formato AAAA-MM, por ejemplo 2026-10.`);
  }
  return { y: +m[1], m: +m[2] };
}

function mesesEntre(desde, hasta) {
  const lista = [];
  let { y, m } = desde;
  while (y < hasta.y || (y === hasta.y && m <= hasta.m)) {
    lista.push({ y, m });
    m++; if (m > 12) { m = 1; y++; }
  }
  return lista;
}

const etiquetaMes = ({ y, m }) => `${y}-${String(m).padStart(2, "0")}`;

// Argentina es UTC-3 todo el año (sin horario de verano desde 2009):
// el día 1 a las 00:00 en Argentina son las 03:00 UTC.
function rangoMes({ y, m }) {
  return {
    desde: new Date(Date.UTC(y, m - 1, 1, 3)).toISOString(),
    hasta: new Date(Date.UTC(y, m, 1, 3)).toISOString(),
  };
}

const fmtAR = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
});

function partesAR(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { fecha: "", horario: "" };
  const p = Object.fromEntries(fmtAR.formatToParts(d).map((x) => [x.type, x.value]));
  const hora = p.hour === "24" ? "00" : p.hour;
  return { fecha: `${p.year}-${p.month}-${p.day}`, horario: `${hora}:${p.minute}:${p.second}` };
}

const msASeg = (v) => (typeof v === "number" && isFinite(v) ? Math.round(v / 1000) : "");

function mapear(a) {
  const { fecha, horario } = partesAR(a.fechaCreacion);
  return {
    novit_id: a._id,
    numero: a.counter ?? "",
    fecha,
    horario,
    tipo: "Sistema",
    categoria: a.boton?.nombre ?? "",
    cgm: a.localidad?.nombre ?? "",
    zona: a.zona?.nombre ?? "",
    estado: a.estadoActual ?? "",
    prioridad: a.categoria?.nombre ?? "",
    novit_tipo: a.tipo ?? "",
    tiempo_respuesta_seg: msASeg(a.tiempoRespuesta),
    tiempo_resolucion_seg: msASeg(a.tiempoResolucion),
    derivada_a: a.centroDerivado?.nombre ?? "",
    sirena_chip: a.sirena?.chipId ?? "",
    creada_por_operador: a.creadoPorMonitoreo === true,
    activa: a.activa === true,
    fecha_creacion_utc: a.fechaCreacion ?? "",
  };
}

function aCSV(filas) {
  const esc = (v) => {
    const s = String(v ?? "");
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lineas = [COLUMNAS.join(","), ...filas.map((f) => COLUMNAS.map((c) => esc(f[c])).join(","))];
  return "﻿" + lineas.join("\r\n") + "\r\n"; // BOM para que Excel lea bien las tildes
}

function contar(filas, campo) {
  const c = {};
  for (const f of filas) { const k = f[campo] || "(vacío)"; c[k] = (c[k] || 0) + 1; }
  return Object.entries(c).sort((a, b) => b[1] - a[1]);
}

// ── API ──────────────────────────────────────────────────────────────────────

async function pedirPagina(filtro, page, intentos = 4) {
  const url =
    `${API}?limit=${POR_PAGINA}&page=${page}&sort=fechaCreacion` +
    `&populate=${encodeURIComponent(POPULATE)}` +
    `&filter=${encodeURIComponent(JSON.stringify(filtro))}`;

  for (let i = 1; i <= intentos; i++) {
    let res;
    try {
      res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}` } });
    } catch (e) {
      if (i === intentos) throw new Error(`No se pudo conectar con Novit: ${e.message}`);
      await esperar(2000 * i);
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error(`Novit rechazó el token (HTTP ${res.status}). Revisá que NOVIT_TOKEN tenga permiso para leer alertas.`);
    }
    if (res.ok) {
      const json = await res.json();
      return { datos: json.datos || [], totalCount: Number(json.totalCount) || 0 };
    }
    if (i === intentos) {
      const cuerpo = (await res.text()).slice(0, 300);
      throw new Error(`Novit respondió HTTP ${res.status} en la página ${page}: ${cuerpo}`);
    }
    const espera = res.status === 429 ? 10000 * i : 2000 * i;
    log(`  Página ${page}: HTTP ${res.status}, reintento ${i}/${intentos - 1} en ${espera / 1000}s`);
    await esperar(espera);
  }
}

async function bajarMes(mes) {
  const { desde, hasta } = rangoMes(mes);
  const filtro = { idsCentrosMonitoreo: CENTRO, fechaCreacion: { $gte: desde, $lt: hasta } };
  const porId = new Map();
  let total = null;

  for (let page = 1; ; page++) {
    const { datos, totalCount } = await pedirPagina(filtro, page);
    if (total === null) {
      total = totalCount;
      // Si la API tiene un máximo menor al pedido, paginar con POR_PAGINA saltearía alertas.
      if (datos.length < Math.min(POR_PAGINA, total)) {
        throw new Error(
          `La API devolvió ${datos.length} alertas por página en lugar de ${POR_PAGINA}. ` +
          `Poné POR_PAGINA=${datos.length} en el archivo .env y volvé a correr.`
        );
      }
    }
    for (const a of datos) porId.set(a._id, mapear(a));
    if (datos.length === 0 || porId.size >= total) break;
    if (page > Math.ceil(total / POR_PAGINA) + 2) break; // corte de seguridad
    await esperar(250);
  }

  const filas = [...porId.values()].sort((a, b) =>
    a.fecha_creacion_utc < b.fecha_creacion_utc ? -1 : a.fecha_creacion_utc > b.fecha_creacion_utc ? 1 : 0
  );
  return { filas, total };
}

// ── Modos ────────────────────────────────────────────────────────────────────

async function modoPrueba(mes) {
  log(`Prueba con ${etiquetaMes(mes)} (no se escriben archivos)`);
  const { filas, total } = await bajarMes(mes);
  log(`Novit informa ${total} alertas; se bajaron ${filas.length}.`);
  if (filas.length !== total) log("⚠ Las cantidades no coinciden. Revisar antes de bajar todo.");

  const mostrar = (titulo, campo) => {
    console.log(`\n${titulo}:`);
    for (const [k, n] of contar(filas, campo).slice(0, 15)) console.log(`  ${String(n).padStart(6)}  ${k}`);
  };
  mostrar("Por categoría (botón)", "categoria");
  mostrar("Por zona (CGM)", "cgm");
  mostrar("Por estado", "estado");
  mostrar("Por prioridad", "prioridad");
  mostrar("Por tipo en Novit", "novit_tipo");

  console.log("\nPrimeras 3 filas tal como se guardarían:");
  for (const f of filas.slice(0, 3)) console.log(f);
  console.log(`\nCompará el total (${filas.length}) con la pantalla de Novit filtrando del 01 al último día de ${etiquetaMes(mes)}.`);
}

async function modoCompleto(desde, hasta, forzar) {
  mkdirSync(SALIDA, { recursive: true });
  const meses = mesesEntre(desde, hasta);
  log(`Bajando ${meses.length} meses: ${etiquetaMes(desde)} a ${etiquetaMes(hasta)}`);

  const resumen = [];
  for (const mes of meses) {
    const archivo = join(SALIDA, `alertas-${etiquetaMes(mes)}.csv`);
    if (existsSync(archivo) && !forzar) {
      log(`${etiquetaMes(mes)}: ya existe, se saltea`);
      continue;
    }
    const { filas, total } = await bajarMes(mes);
    writeFileSync(archivo, aCSV(filas), "utf8");
    const ok = filas.length === total;
    resumen.push({ mes: etiquetaMes(mes), total_novit: total, bajadas: filas.length, ok });
    log(`${etiquetaMes(mes)}: ${filas.length} de ${total}${ok ? "" : "  ⚠ no coincide"}`);
  }

  if (resumen.length) {
    const rutaResumen = join(SALIDA, "resumen.csv");
    const previo = existsSync(rutaResumen) ? readFileSync(rutaResumen, "utf8").trim().split(/\r?\n/).slice(1) : [];
    const nuevos = resumen.map((r) => `${r.mes},${r.total_novit},${r.bajadas},${r.ok ? "si" : "NO"}`);
    const porMes = new Map([...previo, ...nuevos].map((l) => [l.split(",")[0], l]));
    writeFileSync(rutaResumen, ["mes,total_novit,bajadas,coincide", ...[...porMes.values()].sort()].join("\r\n") + "\r\n");
  }
  const totalBajadas = resumen.reduce((s, r) => s + r.bajadas, 0);
  log(`Listo: ${totalBajadas} alertas en ${resumen.length} meses nuevos. Archivos en ${SALIDA}`);
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  if (!TOKEN) {
    throw new Error("Falta NOVIT_TOKEN. Copiá .env.example como .env en esta carpeta y completalo.");
  }
  const args = leerArgs(process.argv.slice(2));
  if (args.prueba) return modoPrueba(parseMes(args.prueba, "--prueba"));
  if (args.desde && args.hasta) {
    return modoCompleto(parseMes(args.desde, "--desde"), parseMes(args.hasta, "--hasta"), !!args.forzar);
  }
  console.log("Uso:\n  node bajada-alertas.mjs --prueba 2026-10\n  node bajada-alertas.mjs --desde 2024-01 --hasta 2026-11 [--forzar]");
}

main().catch((e) => {
  console.error(`\nError: ${e.message}`);
  process.exit(1);
});
