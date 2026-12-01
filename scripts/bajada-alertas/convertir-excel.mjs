#!/usr/bin/env node
/**
 * Convierte la exportación de alertas de Novit (Excel guardado como CSV UTF-8)
 * al formato de la tabla `alertas` de Supabase.
 *
 * - Descarta las columnas con datos personales (Vecino, Dirección) y el Usuario.
 * - Pasa los tiempos ("8m 49s", "1h 59m") a segundos.
 * - Traduce las localidades a los nombres de zona (CGM) del mapa.
 * - Calcula una huella por fila para detectar duplicados sin necesitar el ID de Novit.
 * - Marca todo como tipo "Sistema" y origen "historico".
 *
 * Uso (Node 18 o superior, sin dependencias):
 *   node convertir-excel.mjs --archivo salida/alertas-novit.csv
 *
 * Escribe salida/alertas-historico.csv y muestra un resumen para validar.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const SALIDA = join(DIR, "salida");

// Nombres oficiales de las 14 zonas (CGM) del mapa.
const CGM = [
  "Banfield", "Ingeniero Budge", "Llavallol", "Lomas de Zamora", "Parque Barón",
  "San José", "Santa Catalina", "Santa Marta", "Temperley", "Turdera",
  "Villa Albertina", "Villa Centenario", "Villa Fiorito", "Villa Lamadrid",
];
// Nombres de Novit que no coinciden con el oficial (clave ya normalizada).
const ALIAS_CGM = {
  "lomas": "Lomas de Zamora",
  "budge": "Ingeniero Budge",
  "ing. budge": "Ingeniero Budge",
  "ing budge": "Ingeniero Budge",
  "fiorito": "Villa Fiorito",
  "centenario": "Villa Centenario",
  "albertina": "Villa Albertina",
  "lamadrid": "Villa Lamadrid",
  "baron": "Parque Barón",
};

// Valores que Novit usa cuando la alerta no tiene zona: quedan vacíos (sin zona).
const SIN_ZONA = new Set(["", "-", "no cargado", "sin dato", "sin localidad"]);

// Columnas del Excel (comparadas sin tildes ni mayúsculas).
const COL = {
  fecha: "fecha",
  hora: "hora",
  estado: "estado actual",
  respuesta: "tiempo de respuesta",
  resolucion: "tiempo de resolucion",
  localidad: "localidad",
  tipo: "tipo",
  categoria: "categoria",
  tipoOriginal: "tipo original",
  prioridad: "prioridad",
};
const OBLIGATORIAS = ["fecha", "hora", "tipo", "localidad", "estado"];

const COLUMNAS_SALIDA = [
  "huella", "fecha", "horario", "tipo", "categoria", "categoria_original", "cgm",
  "estado", "prioridad", "prioridad_nivel", "tiempo_respuesta_seg", "tiempo_resolucion_seg", "origen",
];

// ── Utilidades ───────────────────────────────────────────────────────────────

const normalizar = (s) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/\s+/g, " ");

const MAPA_CGM = new Map(CGM.map((n) => [normalizar(n), n]));

function leerArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const sig = argv[i + 1];
    if (sig && !sig.startsWith("--")) { args[argv[i].slice(2)] = sig; i++; }
    else args[argv[i].slice(2)] = true;
  }
  return args;
}

// Excel en español suele guardar el CSV con ";" en lugar de ",": se detecta solo.
function detectarSeparador(texto) {
  const fin = texto.search(/\r?\n/);
  const primera = fin < 0 ? texto : texto.slice(0, fin);
  return (primera.match(/;/g) || []).length > (primera.match(/,/g) || []).length ? ";" : ",";
}

function parseCSV(texto, sep) {
  const filas = [];
  let fila = [], campo = "", comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++; } else comillas = false;
      } else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { fila.push(campo); campo = ""; }
    else if (c === "\n") { fila.push(campo); filas.push(fila); fila = []; campo = ""; }
    else if (c !== "\r") campo += c;
  }
  if (campo.length || fila.length) { fila.push(campo); filas.push(fila); }
  return filas.filter((f) => f.some((v) => v.trim() !== ""));
}

// "02/11/2026" o "2/11/2026" → "2026-11-02"
function parseFecha(v) {
  const m = String(v ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (!m) return null;
  let [, d, mo, y] = m.map(Number);
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// "19:12:59" o "7:05" → "19:12:59" / "07:05:00"
function parseHora(v) {
  const m = String(v ?? "").trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m || +m[1] > 23 || +m[2] > 59 || +(m[3] || 0) > 59) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}:${m[3] || "00"}`;
}

// "1h 59m", "8m 49s", "12s", "1d 2h" → segundos. Vacío → "" ; ilegible → null
function parseDuracion(v) {
  const s = normalizar(v);
  if (!s || s === "-") return "";
  const re = /(\d+)\s*(d|h|m|s)/g;
  const factor = { d: 86400, h: 3600, m: 60, s: 1 };
  let total = 0, encontrado = false, m;
  while ((m = re.exec(s))) { total += Number(m[1]) * factor[m[2]]; encontrado = true; }
  if (!encontrado || s.replace(re, "").trim() !== "") return null;
  return total;
}

function cgmOficial(localidad) {
  const k = normalizar(localidad);
  return MAPA_CGM.get(k) || ALIAS_CGM[k] || null;
}

function aCSV(filas) {
  const esc = (v) => {
    const s = String(v ?? "");
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // Sin BOM: este archivo se importa en Supabase, que tomaría el BOM como parte del primer encabezado.
  return [COLUMNAS_SALIDA.join(","), ...filas.map((f) => COLUMNAS_SALIDA.map((c) => esc(f[c])).join(","))].join("\r\n") + "\r\n";
}

function contar(lista, clave) {
  const c = new Map();
  for (const x of lista) { const k = clave(x) || "(vacío)"; c.set(k, (c.get(k) || 0) + 1); }
  return [...c.entries()].sort((a, b) => b[1] - a[1]);
}

function imprimir(titulo, pares, max = 20) {
  console.log(`\n${titulo}:`);
  for (const [k, n] of pares.slice(0, max)) console.log(`  ${String(n).padStart(7)}  ${k}`);
  if (pares.length > max) console.log(`  … y ${pares.length - max} más`);
}

// ── Main ─────────────────────────────────────────────────────────────────────

function main() {
  const args = leerArgs(process.argv.slice(2));
  if (!args.archivo) {
    console.log("Uso: node convertir-excel.mjs --archivo salida/alertas-novit.csv");
    process.exit(1);
  }
  const ruta = resolve(DIR, args.archivo);
  const texto = readFileSync(ruta, "utf8").replace(/^﻿/, "");
  const sep = detectarSeparador(texto);
  const [encabezado, ...datos] = parseCSV(texto, sep);

  const idx = {};
  const cabeceras = encabezado.map(normalizar);
  for (const [clave, nombre] of Object.entries(COL)) idx[clave] = cabeceras.indexOf(nombre);
  const faltan = OBLIGATORIAS.filter((c) => idx[c] < 0).map((c) => COL[c]);
  if (faltan.length) {
    throw new Error(`Faltan columnas en el archivo: ${faltan.join(", ")}. Columnas encontradas: ${encabezado.join(" | ")}`);
  }
  const val = (fila, clave) => (idx[clave] >= 0 ? String(fila[idx[clave]] ?? "").trim() : "");

  const salida = [];
  const vistas = new Set();
  const problemas = { fecha: 0, hora: 0, duracion: 0, duplicadas: 0 };
  const localidadesDesconocidas = new Map();
  const ejemplosError = [];

  datos.forEach((fila, i) => {
    const nroFila = i + 2; // +1 por el encabezado, +1 porque Excel cuenta desde 1
    const fecha = parseFecha(val(fila, "fecha"));
    const horario = parseHora(val(fila, "hora"));
    if (!fecha) { problemas.fecha++; if (ejemplosError.length < 5) ejemplosError.push(`fila ${nroFila}: fecha "${val(fila, "fecha")}"`); return; }
    if (!horario) { problemas.hora++; if (ejemplosError.length < 5) ejemplosError.push(`fila ${nroFila}: hora "${val(fila, "hora")}"`); return; }

    // La huella usa la fila original completa (incluidas las columnas que se descartan),
    // así dos alertas distintas en el mismo segundo no se confunden.
    const huella = createHash("sha256").update(fila.map((v) => v.trim()).join("\u001f")).digest("hex").slice(0, 32);
    if (vistas.has(huella)) { problemas.duplicadas++; return; }
    vistas.add(huella);

    const resp = parseDuracion(val(fila, "respuesta"));
    const resol = parseDuracion(val(fila, "resolucion"));
    if (resp === null || resol === null) {
      problemas.duracion++;
      if (ejemplosError.length < 5) ejemplosError.push(`fila ${nroFila}: tiempo "${val(fila, "respuesta")}" / "${val(fila, "resolucion")}"`);
    }

    const localidad = val(fila, "localidad");
    let cgm = SIN_ZONA.has(normalizar(localidad)) ? "" : cgmOficial(localidad);
    if (cgm === null) {
      localidadesDesconocidas.set(localidad || "(vacía)", (localidadesDesconocidas.get(localidad || "(vacía)") || 0) + 1);
      cgm = localidad; // se conserva tal cual para revisarla
    }

    const tipoOriginal = val(fila, "tipoOriginal");
    const nivel = Number(val(fila, "prioridad"));
    salida.push({
      huella,
      fecha,
      horario,
      tipo: "Sistema",
      categoria: val(fila, "tipo"),
      categoria_original: tipoOriginal && tipoOriginal !== val(fila, "tipo") ? tipoOriginal : "",
      cgm,
      estado: val(fila, "estado"),
      prioridad: val(fila, "categoria"),
      prioridad_nivel: Number.isFinite(nivel) && val(fila, "prioridad") !== "" ? nivel : "",
      tiempo_respuesta_seg: resp ?? "",
      tiempo_resolucion_seg: resol ?? "",
      origen: "historico",
    });
  });

  salida.sort((a, b) => (a.fecha + a.horario < b.fecha + b.horario ? -1 : 1));
  mkdirSync(SALIDA, { recursive: true });
  const destino = join(SALIDA, "alertas-historico.csv");
  writeFileSync(destino, aCSV(salida), "utf8");

  // ── Resumen ──
  console.log(`Archivo: ${basename(ruta)} (separador "${sep}")`);
  console.log(`Filas leídas: ${datos.length}`);
  console.log(`Filas convertidas: ${salida.length}`);
  console.log(`Descartadas: ${problemas.fecha} por fecha ilegible, ${problemas.hora} por hora ilegible, ${problemas.duplicadas} duplicadas`);
  if (problemas.duracion) console.log(`Con tiempo ilegible (quedan vacíos): ${problemas.duracion}`);
  if (ejemplosError.length) { console.log("Ejemplos de problemas:"); ejemplosError.forEach((e) => console.log(`  ${e}`)); }
  if (salida.length) console.log(`Período: ${salida[0].fecha} a ${salida[salida.length - 1].fecha}`);

  imprimir("Por mes", contar(salida, (f) => f.fecha.slice(0, 7)).sort((a, b) => (a[0] < b[0] ? -1 : 1)), 120);
  imprimir("Por categoría", contar(salida, (f) => f.categoria));
  imprimir("Por zona (CGM)", contar(salida, (f) => f.cgm));
  imprimir("Por estado", contar(salida, (f) => f.estado));
  imprimir("Reclasificadas (tipo original → tipo)", contar(salida.filter((f) => f.categoria_original), (f) => `${f.categoria_original} → ${f.categoria}`));

  if (localidadesDesconocidas.size) {
    imprimir("⚠ Localidades que no coinciden con ninguna zona del mapa (agregarlas a ALIAS_CGM)", [...localidadesDesconocidas.entries()].sort((a, b) => b[1] - a[1]));
  }
  console.log(`\nListo: ${destino}`);
}

try { main(); } catch (e) { console.error(`\nError: ${e.message}`); process.exit(1); }
