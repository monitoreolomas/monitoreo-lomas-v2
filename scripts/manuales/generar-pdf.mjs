/**
 * Genera los PDF de los manuales a partir de docs/manual-*.md.
 * Usa el navegador Edge instalado en la PC (no descarga nada).
 *
 * Uso (desde esta carpeta):  npm install  (solo la primera vez)  ·  npm run generar
 * Salida: docs/pdf/
 */
import { readFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Marked } from 'marked'
import { chromium } from 'playwright-core'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SALIDA = join(RAIZ, 'docs', 'pdf')
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

const MANUALES = [
  {
    archivo: 'manual-usuario.md',
    salida: 'Manual de usuario - Monitoreo Lomas.pdf',
    titulo: 'Manual de usuario',
    subtitulo: 'Apps de carga y de reportes',
    para: 'Operadores, encargados y Dirección',
  },
  {
    archivo: 'manual-administracion.md',
    salida: 'Manual de administración y arquitectura - Monitoreo Lomas.pdf',
    titulo: 'Manual de administración',
    subtitulo: 'Gestión del sistema y arquitectura',
    para: 'Administrador del sistema · uso interno',
  },
]

// Mismo formato de anclas que GitHub, para que funcionen los enlaces del índice.
const ancla = (texto) =>
  texto.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s/g, '-')

const fechaEdicion = () => {
  const p = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', month: 'long', year: 'numeric' }).format(new Date())
  return p[0].toUpperCase() + p.slice(1)
}

function aHtml(md) {
  const marked = new Marked({ gfm: true })
  marked.use({
    renderer: {
      heading({ tokens, depth, text }) {
        const contenido = this.parser.parseInline(tokens)
        return `<h${depth} id="${ancla(text)}">${contenido}</h${depth}>\n`
      },
      blockquote({ tokens }) {
        return `<aside class="aviso">${this.parser.parse(tokens)}</aside>\n`
      },
    },
  })
  // El título principal va en la portada; el título del índice lleva su propia clase (recuadro).
  const cuerpo = md
    .replace(/^# .*\r?\n/, '')
    .replace(/^\*\*Índice\*\*\s*$/m, '<p class="titulo-indice">Índice</p>\n')
  return marked.parse(cuerpo)
}

const CSS = `
@page { size: A4; margin: 22mm 18mm 20mm 18mm; }
@page :first { margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html { font-family: 'Segoe UI', 'Segoe UI Variable Text', system-ui, sans-serif; font-size: 10.2pt; color: #1b2433; line-height: 1.5; }
body { margin: 0; }
.portada {
  height: 297mm; width: 210mm; position: relative; overflow: hidden; break-after: page;
  background: radial-gradient(900px 600px at 0% 0%, #1f4f9a 0%, transparent 60%), linear-gradient(160deg, #0b2545 0%, #133a6b 100%);
  color: #fff; padding: 48mm 22mm 0;
}
.portada .logo { width: 22mm; height: 22mm; border-radius: 6mm; background: rgb(255 255 255 / 12%); display: grid; place-items: center; margin-bottom: 18mm; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 18%); }
.portada .sobre { font-size: 10pt; letter-spacing: 0.16em; text-transform: uppercase; opacity: 0.75; font-weight: 600; }
.portada h1 { font-size: 34pt; line-height: 1.1; margin: 6mm 0 4mm; font-weight: 700; letter-spacing: -0.01em; }
.portada .sub { font-size: 15pt; opacity: 0.9; margin: 0; }
.portada .datos { position: absolute; left: 22mm; right: 22mm; bottom: 26mm; display: flex; gap: 14mm; border-top: 1px solid rgb(255 255 255 / 25%); padding-top: 7mm; font-size: 10pt; }
.portada .datos div { display: flex; flex-direction: column; gap: 1mm; }
.portada .datos small { opacity: 0.65; text-transform: uppercase; letter-spacing: 0.1em; font-size: 7.5pt; font-weight: 600; }
.portada .banda { position: absolute; right: -40mm; top: 120mm; width: 160mm; height: 160mm; border-radius: 50%; border: 1px solid rgb(255 255 255 / 10%); }
.portada .banda.b2 { right: -10mm; top: 150mm; width: 100mm; height: 100mm; }

.contenido > p:first-of-type { font-size: 11pt; color: #3a4658; }
.portada h1 { color: #fff !important; border: 0 !important; padding: 0 !important; break-before: auto !important; }
h1 { font-size: 19pt; color: #0b2545; margin: 0 0 4mm; padding-bottom: 2.5mm; border-bottom: 2px solid #0b2545; break-before: page; }
h2 { font-size: 14pt; color: #0b2545; margin: 9mm 0 3mm; break-after: avoid; }
h3 { font-size: 11.5pt; color: #133a6b; margin: 6mm 0 2mm; break-after: avoid; }
h2 + *, h3 + * { break-before: avoid; }
p { margin: 0 0 2.6mm; }
a { color: #1f5fbf; text-decoration: none; }
strong { color: #0f172a; }
ul, ol { margin: 0 0 3mm; padding-left: 6mm; }
li { margin-bottom: 1mm; }
hr { border: 0; border-top: 1px solid #d5dbe3; margin: 6mm 0; }

/* Índice */
.titulo-indice { font-size: 12pt; font-weight: 700; color: #0b2545; margin: 5mm 0 2mm; }
.titulo-indice + ul, .titulo-indice + ol { background: #f4f7fb; border: 1px solid #dde3ec; border-radius: 3mm; padding: 4mm 6mm 3mm 11mm; }
.titulo-indice + ul a, .titulo-indice + ol a { color: #1b2433; }

table { width: 100%; border-collapse: collapse; margin: 2mm 0 4mm; font-size: 8.8pt; break-inside: auto; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th { background: #0b2545; color: #fff; text-align: left; font-weight: 600; padding: 1.8mm 2.4mm; }
td { padding: 1.6mm 2.4mm; border-bottom: 1px solid #e3e8ef; vertical-align: top; }
tbody tr:nth-child(even) td { background: #f6f8fb; }
th[align='center'], td[align='center'] { text-align: center; }

code { font-family: 'Cascadia Mono', Consolas, monospace; font-size: 8.4pt; background: #eef2f7; padding: 0.2mm 1.2mm; border-radius: 1mm; color: #102a4c; }
pre { background: #f3f6fa; border: 1px solid #dde3ec; border-left: 3px solid #1f5fbf; border-radius: 2mm; padding: 3mm 3.5mm; margin: 2mm 0 4mm; overflow: hidden; white-space: pre-wrap; break-inside: avoid; }
pre code { background: none; padding: 0; font-size: 7.9pt; line-height: 1.45; color: #13233b; }

aside.aviso { background: #fff7e6; border: 1px solid #f2d59a; border-left: 4px solid #d98e04; border-radius: 2mm; padding: 3mm 4mm; margin: 3mm 0 4mm; break-inside: avoid; }
aside.aviso p { margin: 0; }
`

const LOGO = `<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.9 16.1C1 12.2 1 5.8 4.9 1.9"/><path d="M7.8 4.7a6.14 6.14 0 0 0-.8 7.5"/><circle cx="12" cy="9" r="2"/><path d="M16.2 4.8c2 2 2.26 5.11.8 7.47"/><path d="M19.1 1.9a9.96 9.96 0 0 1 0 14.1"/><path d="M9.5 18h5"/><path d="m8 22 4-11 4 11"/></svg>`

function documento(m, cuerpo) {
  return `<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><title>${m.titulo} · Monitoreo Lomas</title><style>${CSS}</style></head>
<body>
  <section class="portada">
    <div class="banda"></div><div class="banda b2"></div>
    <div class="logo">${LOGO}</div>
    <div class="sobre">Monitoreo Lomas · Municipio de Lomas de Zamora</div>
    <h1>${m.titulo}</h1>
    <p class="sub">${m.subtitulo}</p>
    <div class="datos">
      <div><small>Para</small>${m.para}</div>
      <div><small>Edición</small>${fechaEdicion()}</div>
    </div>
  </section>
  <main class="contenido">${cuerpo}</main>
</body></html>`
}

const pie = (titulo) => `
<div style="width:100%; font-family:'Segoe UI',sans-serif; font-size:7.5pt; color:#7a8699; padding:0 18mm; display:flex; justify-content:space-between;">
  <span>Monitoreo Lomas · ${titulo}</span>
  <span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>
</div>`

mkdirSync(SALIDA, { recursive: true })
const navegador = await chromium.launch({ executablePath: EDGE })
for (const m of MANUALES) {
  const md = readFileSync(join(RAIZ, 'docs', m.archivo), 'utf8')
  const pagina = await navegador.newPage()
  await pagina.setContent(documento(m, aHtml(md)), { waitUntil: 'load' })
  await pagina.pdf({
    path: join(SALIDA, m.salida),
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: pie(m.titulo),
    margin: { top: '22mm', bottom: '20mm', left: '18mm', right: '18mm' },
  })
  await pagina.close()
  console.log(`PDF generado: docs/pdf/${m.salida}`)
}
await navegador.close()
