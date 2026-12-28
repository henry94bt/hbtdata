// Indexador del chat de hbtdata.es
//
// Trocea las páginas de la web y llms.txt en trozos con su título y URL y los
// guarda en servidor/chat-trozos.js, que importa la función /api/chat.
// No sube nada: los embeddings los calcula la propia función la primera vez
// que ve un trozo nuevo y los guarda en D1 (tabla chat_vectores).
//
// Uso (desde la raíz del repo, Node 18 o superior, sin dependencias):
//   node servidor/chat-indexar.mjs
// Hay que ejecutarlo cuando cambie el texto de la web, y subir el archivo generado.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = join(RAIZ, 'servidor', 'chat-trozos.js');
const WEB = 'https://hbtdata.es';
const MAX = 1000; // caracteres por trozo (aprox.)
const MIN = 80; // trozos más cortos no aportan nada (solo un título suelto)
// Textos de botones y enlaces que no dicen nada fuera de la página
const BOTONES = /^(entrar|abrir( la web| el mapa)?|código|ver( ejemplos| procesos con ia| mi portfolio de datos)?|pedir una propuesta|hablemos|cuéntame tu negocio|jugar|open( the site| the map)?|code|let's talk)$/i;

// Páginas que entran en el chat. Si se añade una sección nueva a la web, va aquí.
const PAGINAS = [
  { archivo: 'index.html', url: `${WEB}/`, nombre: 'Portfolio', idioma: 'es' },
  { archivo: 'webs/index.html', url: `${WEB}/webs/`, nombre: 'Webs para negocios', idioma: 'es' },
  { archivo: 'juegos/index.html', url: `${WEB}/juegos/`, nombre: 'Juegos', idioma: 'es' },
  { archivo: 'juegos/test/index.html', url: `${WEB}/juegos/test/`, nombre: 'Test de Canarias', idioma: 'es' },
  { archivo: 'juegos/donde-esta/index.html', url: `${WEB}/juegos/donde-esta/`, nombre: '¿Dónde está?', idioma: 'es' },
  { archivo: 'juegos/canarismos/index.html', url: `${WEB}/juegos/canarismos/`, nombre: 'Canarismos', idioma: 'es' },
  { archivo: 'juegos/mas-o-menos/index.html', url: `${WEB}/juegos/mas-o-menos/`, nombre: '¿Más o menos?', idioma: 'es' },
  { archivo: 'juegos/cuanto-crees/index.html', url: `${WEB}/juegos/cuanto-crees/`, nombre: '¿Cuánto crees?', idioma: 'es' },
  { archivo: 'juegos/red-guagua/index.html', url: `${WEB}/juegos/red-guagua/`, nombre: '¿Y la guagua?', idioma: 'es' },
  { archivo: 'datos/vivienda-vacacional/index.html', url: `${WEB}/datos/vivienda-vacacional/`, nombre: 'Vivienda vacacional', idioma: 'es' },
  { archivo: 'recursos/index.html', url: `${WEB}/recursos/`, nombre: 'Recursos', idioma: 'es' },
  { archivo: 'proyectos/canarias-gas-tracker/index.html', url: `${WEB}/proyectos/canarias-gas-tracker/`, nombre: 'Canarias Gas Tracker', idioma: 'es' },
  { archivo: 'datos/index.html', url: `${WEB}/datos/`, nombre: 'Datos', idioma: 'es' },
  { archivo: 'en/index.html', url: `${WEB}/en/`, nombre: 'Portfolio (English)', idioma: 'en' },
];

// Trozos escritos a mano: lo que no pone en ninguna página pero el chat debe saber.
const EXTRA = [
  {
    url: `${WEB}/webs/#contacto`,
    titulo: 'Webs para negocios · Este chat',
    idioma: 'es',
    texto:
      'Este asistente (el chat de la web) lo ha montado Henry. Responde solo con lo que pone en hbtdata.es, no guarda las conversaciones y cuesta muy poco de mantener. ' +
      'Henry puede montar un chat así en la web de un negocio, con su información (carta, servicios, horarios, preguntas frecuentes), como parte de los procesos con IA. ' +
      'Para pedirlo, se usa el formulario de contacto de /webs/ o se escribe a hbtdataanalyst@gmail.com. El precio y el plazo se dan por escrito antes de empezar.',
  },
  {
    url: `${WEB}/webs/#contacto`,
    titulo: 'Website for businesses · This chat',
    idioma: 'en',
    texto:
      'This assistant (the chat on the site) was built by Henry. It only answers with what is on hbtdata.es and does not store conversations. ' +
      'Henry can build a chat like this for a business website, using its own information (menu, services, opening hours, FAQ), as part of the AI processes service. ' +
      'To ask for one, use the contact form on /webs/ or email hbtdataanalyst@gmail.com. Price and timing are given in writing before starting.',
  },
];

// ---------------------------------------------------------------------------

function main() {
  const trozos = [...EXTRA];
  for (const p of PAGINAS) {
    const ruta = join(RAIZ, p.archivo);
    if (!existsSync(ruta)) {
      console.warn(`(se salta ${p.archivo}: no existe en esta rama)`);
      continue;
    }
    trozos.push(...trocearHtml(readFileSync(ruta, 'utf8'), p));
  }
  trozos.push(...trocearLlms(readFileSync(join(RAIZ, 'llms.txt'), 'utf8')));

  // Ids estables: si el texto de un trozo no cambia, su id tampoco.
  const vistos = new Set();
  for (const t of trozos) {
    let id = hash(`${t.url}|${t.titulo}|${t.texto}`);
    while (vistos.has(id)) id = hash(id);
    vistos.add(id);
    t.id = id;
  }

  const cabecera = '// Generado con `node servidor/chat-indexar.mjs`. No editar a mano.\n';
  writeFileSync(SALIDA, `${cabecera}export default ${JSON.stringify(trozos, null, 1)};\n`);
  const caracteres = trozos.reduce((s, t) => s + t.texto.length, 0);
  console.log(`${trozos.length} trozos (${caracteres} caracteres) en servidor/chat-trozos.js`);
  for (const t of trozos) console.log(`  ${String(t.texto.length).padStart(4)}  ${t.titulo}`);
}

// ---------------------------------------------------------------------------
// HTML -> trozos

function trocearHtml(html, pagina) {
  let cuerpo = (html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i) || [, html])[1];
  cuerpo = cuerpo
    .replace(/<(script|style|svg|noscript|template|form|canvas)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<ul\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/ul>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const trozos = [];
  const secciones = [...cuerpo.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/gi)];

  for (const [, attrs, contenido] of secciones) {
    const id = (attrs.match(/\bid="([^"]+)"/) || [])[1];
    const url = id ? `${pagina.url}#${id}` : pagina.url;
    const encabezado = (contenido.match(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/i) || contenido.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i) || [])[1];
    const titulo = `${pagina.nombre} · ${encabezado ? aTexto(encabezado).replace(/\n/g, ' ') : id || 'Inicio'}`;

    // Cada pregunta frecuente (<details>) va en su propio trozo.
    let resto = contenido;
    for (const [bloque, interior] of contenido.matchAll(/<details\b[^>]*>([\s\S]*?)<\/details>/gi)) {
      const pregunta = aTexto((interior.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i) || [])[1] || '');
      const respuesta = aTexto(interior.replace(/<summary\b[\s\S]*?<\/summary>/i, ''));
      if (pregunta && respuesta) {
        trozos.push({ url, titulo: `${pagina.nombre} · ${pregunta}`, texto: `${pregunta}\n${respuesta}`, idioma: pagina.idioma });
      }
      resto = resto.replace(bloque, ' ');
    }

    for (const texto of empaquetar(aTexto(resto))) trozos.push({ url, titulo, texto, idioma: pagina.idioma });
  }

  // Lo que queda fuera de las secciones (p. ej., la cinta de sectores de /webs/)
  const fuera = aTexto(cuerpo.replace(/<section\b[\s\S]*?<\/section>/gi, ' '));
  if (fuera.length > 60) {
    for (const texto of empaquetar(fuera)) trozos.push({ url: pagina.url, titulo: `${pagina.nombre} · Otros`, texto, idioma: pagina.idioma });
  }
  return trozos;
}

function aTexto(html) {
  const lineas = decodificar(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|li|h[1-6]|div|summary|tr|dt|dd|figcaption|blockquote|header|footer|ol|ul)>/gi, '\n')
      .replace(/<li\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .split('\n')
    .map((l) => l.replace(/[ \t ]+/g, ' ').trim())
    .filter((l) => l && !/^\/\/$/.test(l) && !BOTONES.test(l));
  // Quita líneas repetidas seguidas
  return lineas.filter((l, i) => l !== lineas[i - 1]).join('\n');
}

function decodificar(s) {
  const nombres = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', middot: '·', mdash: '—', ndash: '–', hellip: '…', euro: '€', copy: '©', iexcl: '¡', iquest: '¿' };
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => nombres[n.toLowerCase()] ?? m);
}

// Junta líneas en trozos de hasta MAX caracteres sin partir frases.
function empaquetar(texto) {
  const trozos = [];
  let actual = '';
  for (const linea of texto.split('\n')) {
    if (actual && actual.length + linea.length + 1 > MAX) {
      trozos.push(actual);
      actual = '';
    }
    actual = actual ? `${actual}\n${linea}` : linea.slice(0, MAX * 2);
  }
  if (actual.length >= MIN) trozos.push(actual);
  return trozos;
}

// ---------------------------------------------------------------------------
// llms.txt -> un trozo por apartado "## "

function trocearLlms(texto) {
  const trozos = [];
  const partes = texto.split(/^## /m);
  const cabecera = partes.shift().trim();
  if (cabecera) trozos.push({ url: `${WEB}/`, titulo: 'Resumen · hbtdata', texto: cabecera.replace(/^# .*\n/, '').trim(), idioma: 'es' });

  for (const parte of partes) {
    const [primera, ...resto] = parte.split('\n');
    const cuerpo = resto.join('\n').trim();
    const ingles = /^english/i.test(primera.trim());
    const enlace = (cuerpo.match(/https:\/\/hbtdata\.es\/[\w\-/]*/) || [])[0];
    const url = ingles ? `${WEB}/en/` : enlace || `${WEB}/`;
    for (const t of empaquetar(cuerpo)) {
      trozos.push({ url, titulo: `Resumen · ${primera.trim()}`, texto: t, idioma: ingles ? 'en' : 'es' });
    }
  }
  return trozos;
}

function hash(s) {
  return createHash('sha1').update(s).digest('hex').slice(0, 20);
}

main();
