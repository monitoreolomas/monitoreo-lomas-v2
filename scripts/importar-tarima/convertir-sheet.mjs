#!/usr/bin/env node
/**
 * Convierte el histórico de Tarima (Google Sheet) al formato de la tabla
 * `tarima_novedades` de Supabase.
 *
 * Uso (Node 18 o superior, sin dependencias):
 *   node convertir-sheet.mjs                     → descarga la hoja desde TARIMA_CSV_URL (.env)
 *   node convertir-sheet.mjs --archivo hoja.csv  → usa un CSV ya descargado
 *
 * Escribe salida/tarima-historico.csv y muestra un resumen para validar.
 *
 * Limpieza que aplica:
 *   · Horario de 12 h ("4:33:00 p.m.") a 24 h; si falta, usa la hora de carga.
 *   · Fecha del evento imposible (anterior a 2025 o posterior a la carga) → fecha de carga.
 *   · Nombres de subcategoría y comisaría unificados con los catálogos.
 *   · La zona (CGM) sale de la comisaría, igual que en el formulario nuevo.
 *   · Categoría "Otros": subcategoría "Otros" y el texto libre va a `detalle`.
 *   · Cámara vacía = sin dato (antes de sep-2025 no se preguntaba).
 *   · Huella por fila para no importar dos veces la misma novedad.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const SALIDA = join(DIR, "salida");
cargarEnv(join(DIR, ".env"));

// ── Catálogos (mismos valores que supabase/migrations 0005 y 0007) ─────────
const SUBCATEGORIAS = {
  Robo: ["Moto", "Auto", "Via pública", "Finca", "Comercio", "Tentativa"],
  Hurto: ["Moto", "Auto", "Via pública", "Finca", "Comercio", "Escuela", "Tentativa"],
  "Accidente de tránsito": ["Daños materiales", "Con lesiones"],
  Conflicto: ["Vecinal", "Familiar", "Pareja"],
  Violencia: ["Violencia de Género", "Maltrato animal", "Violencia Infantil", "Violencia Familia"],
  Heridos: ["Arma de fuego", "Arma blanca"],
  "Persecución": ["Con aprehendido", "Fugó"],
  Obito: ["Homicidio", "Natural", "Suicidio"],
  Incendios: ["Via pública", "Comercio", "Automotor", "Finca", "Escuela"],
  Otros: ["Otros"],
};
// Variantes del histórico (clave normalizada) → nombre del catálogo.
const ALIAS_SUBCATEGORIA = {
  "fuga": "Fugó",
  "con aprendido": "Con aprehendido",
};
const COMISARIA_CGM = {
  "Cria 1ra": "Lomas de Zamora", "Cria 2da": "Banfield", "Cria 3ra": "Temperley",
  "Cria 4ta": "Llavallol", "Cria 5ta": "Villa Fiorito", "Cria 6ta": "San José",
  "Cria 7ma": "Villa Centenario", "Cria 8va": "Temperley", "Cria 9na": "Parque Barón",
  "Cria 10ma": "Ingeniero Budge", "Dto Turdera": "Turdera", "Dto Banfield": "Banfield",
  "Dto Villa Rita": "Santa Marta",
};
const ALIAS_COMISARIA = { "dto bafield": "Dto Banfield" };
const FECHA_MINIMA = "2025-01-01";

const COLUMNAS_SALIDA = [
  "huella", "fecha", "horario", "categoria", "subcategoria", "detalle", "comisaria", "cgm",
  "se_ve_por_camara", "numero_camara", "cargado_en", "origen",
];

// ── Utilidades ───────────────────────────────────────────────────────────────

function cargarEnv(ruta) {
  if (!existsSync(ruta)) return;
  for (const linea of readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

function leerArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const sig = argv[i + 1];
    if (sig && !sig.startsWith("--")) { a[argv[i].slice(2)] = sig; i++; } else a[argv[i].slice(2)] = true;
  }
  return a;
}

const normalizar = (s) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/\s+/g, " ");

const limpiarTexto = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

function parseCSV(texto) {
  const filas = [];
  let fila = [], campo = "", comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else comillas = false; }
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ",") { fila.push(campo); campo = ""; }
    else if (c === "\n") { fila.push(campo); filas.push(fila); fila = []; campo = ""; }
    else if (c !== "\r") campo += c;
  }
  if (campo.length || fila.length) { fila.push(campo); filas.push(fila); }
  return filas.filter((f) => f.some((v) => v.trim() !== ""));
}

const dosDig = (n) => String(n).padStart(2, "0");

// "20/5/2026" → "2026-05-20" (sin validar el rango)
function parseFecha(v) {
  const m = String(v ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{1,4})$/);
  if (!m) return null;
  const [d, mo, y] = [+m[1], +m[2], +m[3]];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (y < 1000 || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return { invalida: `${m[3]}-${dosDig(mo)}-${dosDig(d)}` };
  return { iso: `${y}-${dosDig(mo)}-${dosDig(d)}` };
}

// "20/5/2026 17:17:37" → { fecha, hora }
function parseMarca(v) {
  const m = String(v ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  return { fecha: `${m[3]}-${dosDig(m[2])}-${dosDig(m[1])}`, hora: `${dosDig(m[4])}:${m[5]}:${m[6] || "00"}` };
}

// "4:33:00 p.m." / "12:05 a. m." / "16:33" → "16:33:00"
function parseHorario(v) {
  const s = String(v ?? "").trim().toLowerCase();
  const m12 = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?$/);
  if (m12) {
    let h = +m12[1];
    if (h < 1 || h > 12) return null;
    if (m12[4] === "p" && h !== 12) h += 12;
    if (m12[4] === "a" && h === 12) h = 0;
    return `${dosDig(h)}:${m12[2]}:${m12[3] || "00"}`;
  }
  const m24 = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m24 && +m24[1] < 24) return `${dosDig(m24[1])}:${m24[2]}:${m24[3] || "00"}`;
  return null;
}

function buscarSubcategoria(categoria, texto) {
  const k = normalizar(texto);
  if (!k) return null;
  const alias = ALIAS_SUBCATEGORIA[k];
  if (alias) return alias;
  return (SUBCATEGORIAS[categoria] || []).find((s) => normalizar(s) === k) || undefined; // undefined = no reconocida
}

function aCSV(filas) {
  const esc = (v) => { const s = String(v ?? ""); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [COLUMNAS_SALIDA.join(","), ...filas.map((f) => COLUMNAS_SALIDA.map((c) => esc(f[c])).join(","))].join("\r\n") + "\r\n";
}

function contar(lista, clave) {
  const c = new Map();
  for (const x of lista) { const k = clave(x) ?? "(vacío)"; c.set(k, (c.get(k) || 0) + 1); }
  return [...c.entries()].sort((a, b) => b[1] - a[1]);
}

function imprimir(titulo, pares, max = 25) {
  console.log(`\n${titulo}:`);
  for (const [k, n] of pares.slice(0, max)) console.log(`  ${String(n).padStart(6)}  ${k}`);
  if (pares.length > max) console.log(`  … y ${pares.length - max} más`);
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function leerOrigen(args) {
  if (args.archivo) return readFileSync(resolve(DIR, args.archivo), "utf8").replace(/^﻿/, "");
  const url = process.env.TARIMA_CSV_URL;
  if (!url) throw new Error("Falta TARIMA_CSV_URL. Copiá .env.example como .env y completalo, o usá --archivo.");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`No se pudo descargar la hoja (HTTP ${res.status}).`);
  return res.text();
}

async function main() {
  const args = leerArgs(process.argv.slice(2));
  const [encabezado, ...datos] = parseCSV(await leerOrigen(args));
  const idx = (nombre) => encabezado.findIndex((h) => normalizar(h) === normalizar(nombre));
  const req = ["Marca temporal", "Fecha evento", "Horario", "¿Se ve por cámara?", "Camara del Evento", "Categoria", "Comisaria"];
  const faltan = req.filter((c) => idx(c) < 0);
  if (faltan.length) throw new Error(`Faltan columnas: ${faltan.join(", ")}`);
  const val = (fila, nombre) => { const i = idx(nombre); return i < 0 ? "" : String(fila[i] ?? "").trim(); };

  const salida = [];
  const vistas = new Set();
  const avisos = { duplicadas: 0, sinMarca: 0, horarioDeCarga: 0, fechaCorregida: [], subNoReconocida: new Map(), sinSub: 0,
    comisariaDesconocida: new Map(), categoriaDesconocida: new Map(), cgmDistinta: 0 };

  datos.forEach((fila, i) => {
    const nro = i + 2;
    const marca = parseMarca(val(fila, "Marca temporal"));
    if (!marca) { avisos.sinMarca++; return; }

    const huella = createHash("sha256").update(fila.map((v) => v.trim()).join("\u001f")).digest("hex").slice(0, 32);
    if (vistas.has(huella)) { avisos.duplicadas++; return; }
    vistas.add(huella);

    // Fecha del evento: si es imposible, se usa la de carga.
    const fe = parseFecha(val(fila, "Fecha evento"));
    let fecha = fe?.iso;
    if (!fecha || fecha < FECHA_MINIMA || fecha > marca.fecha) {
      avisos.fechaCorregida.push(`fila ${nro}: "${val(fila, "Fecha evento")}" → ${marca.fecha}`);
      fecha = marca.fecha;
    }

    let horario = parseHorario(val(fila, "Horario"));
    if (!horario) { horario = marca.hora; avisos.horarioDeCarga++; }

    const categoria = val(fila, "Categoria");
    if (!SUBCATEGORIAS[categoria]) avisos.categoriaDesconocida.set(categoria || "(vacía)", (avisos.categoriaDesconocida.get(categoria || "(vacía)") || 0) + 1);

    // Subcategoría: primero la columna propia de la categoría, después la general.
    const textoSub = val(fila, `Subcategoria ${categoria}`) || val(fila, "Subcategoria");
    let subcategoria = null, detalle = null;
    if (categoria === "Otros") {
      subcategoria = "Otros";
      const t = limpiarTexto(textoSub);
      detalle = t && normalizar(t) !== "otros" ? t : null;
    } else if (textoSub) {
      const s = buscarSubcategoria(categoria, textoSub);
      if (s) subcategoria = s;
      else { const k = `${categoria} / ${textoSub}`; avisos.subNoReconocida.set(k, (avisos.subNoReconocida.get(k) || 0) + 1); }
    } else avisos.sinSub++;

    let comisaria = val(fila, "Comisaria");
    comisaria = ALIAS_COMISARIA[normalizar(comisaria)] || comisaria;
    const cgm = COMISARIA_CGM[comisaria] ?? null;
    if (!cgm) avisos.comisariaDesconocida.set(comisaria || "(vacía)", (avisos.comisariaDesconocida.get(comisaria || "(vacía)") || 0) + 1);
    const cgmHoja = val(fila, "CGM");
    if (cgm && cgmHoja && cgmHoja !== "FALSE" && normalizar(cgmHoja) !== normalizar(cgm)) avisos.cgmDistinta++;

    const cam = normalizar(val(fila, "¿Se ve por cámara?"));
    const seVe = cam === "si" ? true : cam === "no" ? false : null;

    salida.push({
      huella, fecha, horario, categoria, subcategoria, detalle, comisaria, cgm,
      se_ve_por_camara: seVe,
      numero_camara: seVe ? limpiarTexto(val(fila, "Camara del Evento")) || null : null,
      cargado_en: `${marca.fecha}T${marca.hora}-03:00`,
      origen: "historico",
    });
  });

  salida.sort((a, b) => (a.fecha + a.horario < b.fecha + b.horario ? -1 : 1));
  mkdirSync(SALIDA, { recursive: true });
  const destino = join(SALIDA, "tarima-historico.csv");
  writeFileSync(destino, aCSV(salida), "utf8");

  // ── Resumen ──
  console.log(`Filas leídas: ${datos.length}`);
  console.log(`Filas convertidas: ${salida.length}`);
  console.log(`Descartadas: ${avisos.duplicadas} duplicadas, ${avisos.sinMarca} sin marca temporal`);
  console.log(`Horario tomado de la hora de carga: ${avisos.horarioDeCarga}`);
  console.log(`Sin subcategoría (no Otros): ${avisos.sinSub}`);
  console.log(`Zona de la hoja distinta a la de la comisaría: ${avisos.cgmDistinta}`);
  if (salida.length) console.log(`Período: ${salida[0].fecha} a ${salida[salida.length - 1].fecha}`);

  console.log(`\nFechas del evento corregidas con la fecha de carga (${avisos.fechaCorregida.length}):`);
  avisos.fechaCorregida.forEach((x) => console.log(`  ${x}`));

  imprimir("Por mes", contar(salida, (f) => f.fecha.slice(0, 7)).sort((a, b) => (a[0] < b[0] ? -1 : 1)), 60);
  imprimir("Por categoría", contar(salida, (f) => f.categoria));
  imprimir("Por comisaría (zona)", contar(salida, (f) => `${f.comisaria} (${f.cgm})`));
  imprimir("Cámara", contar(salida, (f) => (f.se_ve_por_camara === null ? "sin dato" : f.se_ve_por_camara ? "SI" : "NO")));
  imprimir("Otros: detalles más frecuentes", contar(salida.filter((f) => f.categoria === "Otros"), (f) => f.detalle ?? "(sin detalle)"), 15);

  const problemas = [
    ["⚠ Categorías desconocidas", avisos.categoriaDesconocida],
    ["⚠ Comisarías desconocidas", avisos.comisariaDesconocida],
    ["⚠ Subcategorías no reconocidas (quedan vacías)", avisos.subNoReconocida],
  ].filter(([, m]) => m.size);
  for (const [t, m] of problemas) imprimir(t, [...m.entries()].sort((a, b) => b[1] - a[1]));
  console.log(`\nListo: ${destino}`);
}

main().catch((e) => { console.error(`\nError: ${e.message}`); process.exit(1); });
