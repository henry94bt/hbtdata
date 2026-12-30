// Lógica del servidor de los juegos de hbtdata.es (Cloudflare Pages Functions + D1).
// La usan los archivos de functions/api/. No se ejecuta en el navegador.
//
// Necesita en Cloudflare (Pages → hbtdata → Configuración), ver servidor/LEEME.md:
//   · Enlace D1 con el nombre de variable DB.
//   · Secreto SAL: texto largo al azar. Firma los retos, cifra las IP y decide el orden de cada día.
//   · Secreto ADMIN (opcional): contraseña de la página de avisos /juegos/avisos/.
// Las tablas se crean solas la primera vez (ver ESQUEMA). Sin DB los retos se pueden jugar igual;
// solo falla guardar la puntuación y ver el ranking.
//
// Presupuesto del plan gratuito (lo que hay que cuidar):
//   · 100.000 peticiones al día a /api/ (Pages Functions). Los archivos estáticos no cuentan.
//   · D1: 5 millones de filas leídas y 100.000 escritas al día. Por eso el ranking se lee de una tabla
//     ya sumada (totales) con su índice y se guarda en caché 30 s (unas 11 filas por lectura), y el puesto propio
//     lee solo las filas que van por delante (con tope). Guardar una partida escribe unas 9 filas.
//   Cuentas aproximadas: hasta ~1.000 jugadores al día caben de sobra. Por encima, el plan Workers Paid (5 $/mes)
//   quita los dos límites. Ver servidor/LEEME.md.

export const LANZAMIENTO = '2026-12-07';       // día del Reto #1 y de la Semana 1. Si se retrasa, cambiar aquí y en assets/juegos/comun.js
const EPOCA = '2026-11-30';                     // lunes desde el que se cuentan los ciclos sin repetir preguntas

export const JUEGOS = {
  'test': { nombre: 'Test de Canarias', datos: '/juegos/datos/preguntas-canarias.json', minMs: 8000, tipo: 'quiz' },
  'canarismos': { nombre: 'Canarismos', datos: '/juegos/datos/canarismos.json', minMs: 8000, tipo: 'quiz' },
  'donde-esta': { nombre: '¿Dónde está?', datos: '/juegos/datos/sitios-canarias.json', minMs: 5000 },
  'mas-o-menos': { nombre: '¿Más o menos?', datos: '/juegos/datos/municipios-canarias.json', minMs: 0 },
  'cuanto-crees': { nombre: '¿Cuánto crees?', datos: '/juegos/datos/cifras-canarias.json', minMs: 5000, tipo: 'cifra' },
};
// Juegos sin reto diario: se juega las veces que se quiera y cuenta la mejor partida (ver functions/api/record.js).
// Van aparte de JUEGOS para no entrar en la clasificación general ni en los retos.
export const RECORDS = {
  'red-guagua': { nombre: '¿Y la guagua?', duracionMax: 12 * 60 * 60 * 1000 },
  // Contrarreloj de /lascanteras: gana quien tarda menos. minMs: ni con todas las pellas de gofio se baja de 34 s
  // (290 m a 9,2 m/s). maxMs: a los 49 s se va la guagua. Si cambia el recorrido en el juego, cambiar aquí.
  'carrera-canteras': { nombre: 'La carrera de la guagua', duracionMax: 60 * 60 * 1000, tiempo: true, minMs: 33000, maxMs: 52000 },
  // Un minuto de gaviota, también en /lascanteras. Salen como mucho 57 tiros (3 de salida y uno cada 1,1 s) y el que más
  // da son 120 puntos (30 a quien corre, por 4 de racha). Los puntos van de 5 en 5.
  'gaviota-canteras': { nombre: 'Un minuto de gaviota', duracionMax: 60 * 60 * 1000, segundos: 60, maxPuntos: 57 * 120, paso: 5 },
  // Palas y toques, en la arena de /lascanteras. Cuentan los golpes; entre uno y el siguiente pasan como poco 0,49 s.
  'palas-canteras': { nombre: 'Echar unas palas', duracionMax: 2 * 60 * 60 * 1000, msPorPunto: 480 },
  // Parapente de Los Giles a La Cícer: 300 de térmicas, 200 de altura, 400 de diana y 100 por posarse suave. De 5 en 5.
  'parapente-canteras': { nombre: 'Parapente desde Los Giles', duracionMax: 2 * 60 * 60 * 1000, msPorPunto: 100, maxPuntos: 1000, paso: 5 },
  'toques-canteras': { nombre: 'Dar toques', duracionMax: 2 * 60 * 60 * 1000, msPorPunto: 480 },
};
const ZONA = 'Atlantic/Canary';
const DURACION_MAX = 2 * 60 * 60 * 1000;     // un reto empezado vale durante 2 horas
const TOPE_PUESTO = 2000;                    // a partir de aquí el puesto propio se da como «más allá del 2.000»

// ---------------------------------------------------------------- base de datos

const VERSION = '2';
const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)`,
  `CREATE TABLE IF NOT EXISTS jugadores (
     id TEXT PRIMARY KEY, alias TEXT NOT NULL, alias_norm TEXT NOT NULL UNIQUE,
     codigo_hash TEXT NOT NULL UNIQUE, creado TEXT NOT NULL, oculto INTEGER NOT NULL DEFAULT 0,
     racha INTEGER NOT NULL DEFAULT 0, mejor INTEGER NOT NULL DEFAULT 0, ultimo TEXT)`,
  `CREATE TABLE IF NOT EXISTS partidas (
     jugador TEXT NOT NULL, juego TEXT NOT NULL, fecha TEXT NOT NULL, semana TEXT NOT NULL,
     puntos INTEGER NOT NULL, ms INTEGER NOT NULL, detalle TEXT, creado TEXT NOT NULL,
     PRIMARY KEY (jugador, juego, fecha))`,
  // Los índices de la versión 1 ya no se usan (el ranking sale de totales) y cada uno costaba una escritura por partida.
  `DROP INDEX IF EXISTS partidas_dia`,
  `DROP INDEX IF EXISTS partidas_semana`,
  // Ranking ya sumado: una fila por juego, periodo ('dia' | 'semana'), clave (fecha o lunes) y jugador.
  `CREATE TABLE IF NOT EXISTS totales (
     juego TEXT NOT NULL, periodo TEXT NOT NULL, clave TEXT NOT NULL, jugador TEXT NOT NULL, alias TEXT NOT NULL,
     oculto INTEGER NOT NULL DEFAULT 0, puntos INTEGER NOT NULL, ms INTEGER NOT NULL, dias INTEGER NOT NULL DEFAULT 1,
     PRIMARY KEY (juego, periodo, clave, jugador))`,
  `CREATE INDEX IF NOT EXISTS totales_orden ON totales (juego, periodo, clave, oculto, puntos DESC, ms)`,
  `CREATE TABLE IF NOT EXISTS conteos (juego TEXT NOT NULL, periodo TEXT NOT NULL, clave TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (juego, periodo, clave))`,
  `CREATE TABLE IF NOT EXISTS limites (clave TEXT NOT NULL, fecha TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (clave, fecha))`,
  `CREATE TABLE IF NOT EXISTS avisos (
     id INTEGER PRIMARY KEY AUTOINCREMENT, creado TEXT NOT NULL, tipo TEXT NOT NULL, juego TEXT, pagina TEXT,
     texto TEXT NOT NULL, contexto TEXT, navegador TEXT, alias TEXT, estado TEXT NOT NULL DEFAULT 'nuevo', nota TEXT)`,
  `CREATE INDEX IF NOT EXISTS avisos_estado ON avisos (estado, id)`,
];
// Para bases creadas con la versión 1 (sin racha y sin totales). Si la columna ya existe, el ALTER falla y no pasa nada.
const MIGRACIONES = [
  `ALTER TABLE jugadores ADD COLUMN racha INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE jugadores ADD COLUMN mejor INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE jugadores ADD COLUMN ultimo TEXT`,
];
const RELLENO = [
  `INSERT OR IGNORE INTO totales (juego, periodo, clave, jugador, alias, oculto, puntos, ms, dias)
     SELECT p.juego, 'dia', p.fecha, p.jugador, j.alias, j.oculto, p.puntos, p.ms, 1 FROM partidas p JOIN jugadores j ON j.id = p.jugador`,
  `INSERT OR IGNORE INTO totales (juego, periodo, clave, jugador, alias, oculto, puntos, ms, dias)
     SELECT p.juego, 'semana', p.semana, p.jugador, j.alias, j.oculto, SUM(p.puntos), SUM(p.ms), COUNT(*) FROM partidas p JOIN jugadores j ON j.id = p.jugador GROUP BY p.juego, p.semana, p.jugador`,
  `INSERT OR REPLACE INTO conteos (juego, periodo, clave, n) SELECT juego, periodo, clave, COUNT(*) FROM totales GROUP BY juego, periodo, clave`,
];

let esquema = null;
async function preparaBD(env) {
  if (!esquema) {
    esquema = (async () => {
      let v = null;
      try { v = (await env.DB.prepare(`SELECT v FROM meta WHERE k = 'version'`).first())?.v ?? null; } catch { v = null; }
      if (v === VERSION) return;
      await env.DB.batch(ESQUEMA.map((s) => env.DB.prepare(s)));
      for (const m of MIGRACIONES) { try { await env.DB.prepare(m).run(); } catch { /* ya estaba */ } }
      await env.DB.batch(RELLENO.map((s) => env.DB.prepare(s)));
      await env.DB.prepare(`INSERT INTO meta (k, v) VALUES ('version', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v`).bind(VERSION).run();
    })().catch((e) => { esquema = null; throw e; });
  }
  return esquema;
}
// Devuelve la base de datos lista, o lanza un fallo 503 que el navegador entiende como «temporal».
export async function bd(env) {
  if (!env.DB) throw new Fallo(503, 'El ranking no está configurado todavía. El juego funciona igual.');
  await preparaBD(env);
  return env.DB;
}

// ---------------------------------------------------------------- respuestas

export function json(datos, estado = 200, cabeceras = {}) {
  return new Response(JSON.stringify(datos), {
    status: estado,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff', ...cabeceras },
  });
}
export class Fallo extends Error {
  constructor(estado, mensaje) { super(mensaje); this.estado = estado; }
}
export async function maneja(contexto, fn) {
  try {
    if (!contexto.env.SAL) throw new Fallo(503, 'El ranking no está configurado todavía. El juego funciona igual.');
    return await fn(contexto);
  } catch (e) {
    if (e instanceof Fallo) return json({ error: e.message }, e.estado);
    // Casi siempre es la base de datos (límite diario del plan gratuito, corte momentáneo…): se trata como temporal.
    console.error(e && e.stack ? e.stack : e);
    return json({ error: 'El ranking no está disponible ahora mismo. El juego funciona igual; prueba a guardar dentro de un rato.' }, 503);
  }
}
// Lee el cuerpo JSON de un POST. Exige JSON y mismo origen: un formulario de otra web no puede crear alias ni partidas.
export async function cuerpo(request, max = 20000) {
  const tipo = request.headers.get('content-type') || '';
  if (!tipo.includes('application/json')) throw new Fallo(415, 'Formato no admitido.');
  const origen = request.headers.get('origin');
  if (origen && origen !== new URL(request.url).origin) throw new Fallo(403, 'Origen no permitido.');
  const texto = await request.text();
  if (texto.length > max) throw new Fallo(413, 'Demasiados datos.');
  let d;
  try { d = JSON.parse(texto || '{}'); } catch { throw new Fallo(400, 'Datos mal formados.'); }
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Fallo(400, 'Datos mal formados.');
  return d;
}

// ---------------------------------------------------------------- fechas (hora de Canarias)

export function fechaCanaria(ms = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}
export function semanaDe(fecha) {                       // lunes de esa semana
  const d = new Date(fecha + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function sumaDias(fecha, n) {
  const d = new Date(fecha + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
export function diasEntre(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000); }
export const esFecha = (f) => /^\d{4}-\d{2}-\d{2}$/.test(f || '') && !isNaN(Date.parse(f + 'T12:00:00Z'));
// Reto #1 = día del lanzamiento. Antes: null (fase de pruebas).
export function numeroReto(fecha) { const n = diasEntre(LANZAMIENTO, fecha) + 1; return n >= 1 ? n : null; }
export function numeroSemana(lunes) { const n = Math.floor(diasEntre(semanaDe(LANZAMIENTO), lunes) / 7) + 1; return n >= 1 ? n : null; }

// ---------------------------------------------------------------- cifrado

const cod = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function sha256(texto) { return hex(await crypto.subtle.digest('SHA-256', cod.encode(texto))); }
const claves = new Map();
async function clave(sal) {
  if (!claves.has(sal)) claves.set(sal, crypto.subtle.importKey('raw', cod.encode(sal), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']));
  return claves.get(sal);
}
async function hmac(sal, texto) { return hex(await crypto.subtle.sign('HMAC', await clave(sal), cod.encode(texto))); }
// Comparación de textos sin atajos (para firmas y contraseñas).
export async function iguales(a, b) {
  const [x, y] = await Promise.all([sha256('cmp:' + a), sha256('cmp:' + b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

const b64 = (s) => btoa(String.fromCharCode(...cod.encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export async function firmaReto(env, juego, fecha) {
  const carga = b64(JSON.stringify({ j: juego, f: fecha, t: Date.now() }));
  return carga + '.' + (await hmac(env.SAL, 'reto:' + carga));
}
export async function compruebaReto(env, token, juego, duracionMax = DURACION_MAX) {
  const [carga, firma, sobra] = String(token || '').split('.');
  if (!carga || !firma || sobra !== undefined || !(await iguales(firma, await hmac(env.SAL, 'reto:' + carga)))) throw new Fallo(400, 'Reto no válido.');
  let d;
  try { d = JSON.parse(deB64(carga)); } catch { throw new Fallo(400, 'Reto no válido.'); }
  const ms = Date.now() - d.t;
  if (d.j !== juego) throw new Fallo(400, 'El reto es de otro juego.');
  if (!(ms >= 0) || ms > duracionMax) throw new Fallo(400, duracionMax === DURACION_MAX ? 'Este reto caducó (dura dos horas). Vuelve a empezar el de hoy.' : 'Esta partida empezó hace demasiado tiempo y ya no entra en el ranking.');
  return { fecha: d.f, ms };
}

// Número al azar reproducible: el mismo día y juego dan siempre el mismo orden, y sin SAL no se puede adivinar el de mañana.
export async function azar(env, semilla) {
  const h = await sha256(env.SAL + ':' + semilla);
  let a = parseInt(h.slice(0, 8), 16) >>> 0;
  return function () {                                     // mulberry32
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function baraja(lista, rnd) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------------------------------------------------------------- datos de los juegos

const cache = {};
export async function datos(contexto, juego) {
  if (!cache[juego]) {
    cache[juego] = (async () => {
      const url = new URL(JUEGOS[juego].datos, contexto.request.url);
      const r = await contexto.env.ASSETS.fetch(url);
      if (!r.ok) throw new Fallo(500, 'No se pudieron leer los datos del juego.');
      return r.json();
    })().catch((e) => { delete cache[juego]; throw e; });
  }
  return cache[juego];
}

// Reparte el banco de preguntas en ciclos: dentro de un ciclo nada se repite de un día a otro, y lo que salió
// en los dos últimos días de un ciclo va al final del siguiente (así nada sale dos días seguidos al cambiar de ciclo).
// Cada ciclo dura floor(banco / n) días y se baraja con su propia semilla. Se calcula día a día desde EPOCA y se
// recuerda en memoria. cabe(elegidos, x) pone condiciones (por ejemplo, como mucho 2 sitios de la misma isla);
// si un día no llega, se completa sin condiciones.
const MEMO = {};
async function seleccion(env, juego, fecha, lista, n, cabe) {
  const idx = diasEntre(EPOCA, fecha);
  if (idx < 0) return baraja(lista, await azar(env, juego + ':' + fecha)).slice(0, n);
  const L = Math.max(1, Math.floor(lista.length / n)), G = Math.min(2, L - 1);
  let m = MEMO[juego];
  if (!m || m.sal !== env.SAL || m.lista !== lista) m = MEMO[juego] = { sal: env.SAL, lista, dias: [], resto: [] };
  while (m.dias.length <= idx) {
    const d = m.dias.length;
    if (d % L === 0) {
      const pool = baraja(lista, await azar(env, juego + ':ciclo:' + d / L));
      const recientes = new Set(G > 0 ? m.dias.slice(-G).flat() : []);
      m.resto = pool.filter((x) => !recientes.has(x)).concat(pool.filter((x) => recientes.has(x)));
    }
    const hoy = [];
    for (const x of m.resto) if (hoy.length < n && cabe(hoy, x)) hoy.push(x);
    for (const x of m.resto) if (hoy.length < n && !hoy.includes(x)) hoy.push(x);
    m.resto = m.resto.filter((x) => !hoy.includes(x));
    m.dias.push(hoy);
  }
  return baraja(m.dias[idx], await azar(env, juego + ':' + fecha));
}

// Qué toca hoy en cada juego (lista de identificadores, en orden).
export async function retoDelDia(contexto, juego, fecha) {
  const d = await datos(contexto, juego), env = contexto.env;
  if (JUEGOS[juego].tipo === 'quiz') {
    const n = Math.min(d.partida || 10, d.preguntas.length);
    const tipos = new Set(d.preguntas.map((q) => q.tipo)).size;
    const max = Math.ceil(n / tipos) + 1;                  // tipos repartidos: no más de 4 del mismo en el test
    const tope = (t) => (t === 'masmenos' ? 1 : max);      // «¿más o menos?» ya es un juego: como mucho una al día en el test
    // En el test, pocas de la misma plantilla al día («¿Qué municipio de … tiene más habitantes?»…): 2 como mucho,
    // y 3 de «¿En qué isla está el municipio de…?», que son 15 y tienen que caber en cada ciclo de 5 días.
    // La plantilla sale del identificador.
    const plantilla = (q) => (q.id.startsWith('mi-') ? 'mi' : q.id.replace(/-[^-]+$/, ''));
    const variado = (el, q) => juego !== 'test' || el.filter((x) => plantilla(x) === plantilla(q)).length < (plantilla(q) === 'mi' ? 3 : 2);
    const hoy = await seleccion(env, juego, fecha, d.preguntas, n, (el, q) => el.filter((x) => x.tipo === q.tipo).length < tope(q.tipo) && variado(el, q));
    return hoy.map((q) => q.id);
  }
  if (juego === 'donde-esta') {
    const hoy = await seleccion(env, juego, fecha, d.sitios, 5, (el, s) => el.filter((x) => x.isla === s.isla).length < 2);
    return hoy.map((s) => s.id);
  }
  if (JUEGOS[juego].tipo === 'cifra') {
    const tema = (q) => q.id.split('-')[0];                  // turistas, cabras…: nunca dos del mismo tema el mismo día
    const hoy = await seleccion(env, juego, fecha, d.preguntas, d.partida || 5, (el, q) => !el.some((x) => tema(x) === tema(q)));
    return hoy.map((q) => q.id);
  }
  return baraja(d.municipios, await azar(env, juego + ':' + fecha)).map((m) => m.id);   // mas-o-menos: los 88 en un orden
}

// ---------------------------------------------------------------- puntuación (siempre en el servidor)

const R = 6371.0088, rad = Math.PI / 180;
export function km(a, b) {
  const dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const puntosDistancia = (d) => (d <= 0.5 ? 1000 : Math.round(1000 * Math.exp(-(d - 0.5) / 25)));

export function puntua(juego, d, ids, respuestas) {
  if (!respuestas || typeof respuestas !== 'object') respuestas = {};
  if (JUEGOS[juego].tipo === 'quiz') {
    const porId = Object.fromEntries(d.preguntas.map((q) => [q.id, q]));
    const aciertos = ids.map((id) => {
      const q = porId[id], r = Object.prototype.hasOwnProperty.call(respuestas, id) ? respuestas[id] : null;
      if (!q || r == null) return false;
      if (q.tipo === 'ordena') {
        if (!Array.isArray(r)) return false;
        const bien = q.elementos.slice().sort((a, b) => (q.orden === 'asc' ? a.valor - b.valor : b.valor - a.valor)).map((e) => e.nombre);
        return bien.length === r.length && bien.every((n, i) => n === r[i]);
      }
      return String(r) === String(q.correcta);
    });
    return { puntos: aciertos.filter(Boolean).length, detalle: aciertos.map((a) => (a ? 1 : 0)), max: ids.length };
  }
  if (juego === 'donde-esta') {
    const porId = Object.fromEntries(d.sitios.map((s) => [s.id, s]));
    const pts = ids.map((id) => {
      const s = porId[id], r = Object.prototype.hasOwnProperty.call(respuestas, id) ? respuestas[id] : null;
      if (!s || !r || typeof r !== 'object') return 0;
      const lat = Number(r.lat), lng = Number(r.lng);
      if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return 0;
      return puntosDistancia(km([lat, lng], [s.lat, s.lng]));
    });
    return { puntos: pts.reduce((a, b) => a + b, 0), detalle: pts, max: ids.length * 1000 };
  }
  if (JUEGOS[juego].tipo === 'cifra') {
    // Misma fórmula que assets/juegos/cuanto.js
    const porId = Object.fromEntries(d.preguntas.map((q) => [q.id, q]));
    const pts = ids.map((id) => {
      const q = porId[id], g = Number(Object.prototype.hasOwnProperty.call(respuestas, id) ? respuestas[id] : NaN);
      if (!q || !(g > 0) || !isFinite(g) || !(q.valor > 0)) return 0;
      const e = Math.abs(Math.log(g / q.valor));
      return e <= 0.01 ? 1000 : Math.round(1000 * Math.exp(-3 * e));
    });
    return { puntos: pts.reduce((a, b) => a + b, 0), detalle: pts, max: ids.length * 1000 };
  }
  // mas-o-menos: respuestas = ['mas'|'menos', …] desde el segundo municipio; cuenta hasta el primer fallo.
  const porId = Object.fromEntries(d.municipios.map((m) => [m.id, m]));
  const lista = Array.isArray(respuestas) ? respuestas.slice(0, ids.length - 1) : [];
  let racha = 0;
  for (let i = 0; i < lista.length; i++) {
    const a = porId[ids[i]].habitantes, b = porId[ids[i + 1]].habitantes;
    const ok = b === a || (lista[i] === 'mas' ? b > a : lista[i] === 'menos' ? b < a : false);
    if (!ok) break;
    racha++;
  }
  return { puntos: racha, detalle: null, max: ids.length - 1 };
}

// ---------------------------------------------------------------- jugadores

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  // 32 símbolos: 256 es múltiplo, así que no hay sesgo
export function nuevoCodigo() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  const s = [...b].map((x) => LETRAS[x % LETRAS.length]).join('');
  return s.match(/.{4}/g).join('-');
}
export const limpiaCodigo = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16).replace(/(.{4})(?=.)/g, '$1-');

export async function jugadorDe(contexto, db) {
  const c = limpiaCodigo(contexto.request.headers.get('x-codigo'));
  if (c.length !== 19) return null;
  return db.prepare('SELECT id, alias, oculto, racha, mejor, ultimo FROM jugadores WHERE codigo_hash = ?').bind(await sha256('codigo:' + c)).first();
}
// La racha que se enseña: si el último día jugado no es hoy ni ayer, ya se rompió.
export function rachaActual(j, hoy) {
  if (!j || !j.ultimo) return { racha: 0, mejor: j ? j.mejor || 0 : 0, hoy: false };
  const viva = j.ultimo === hoy || j.ultimo === sumaDias(hoy, -1);
  return { racha: viva ? j.racha : 0, mejor: j.mejor || 0, hoy: j.ultimo === hoy };
}

// ---------------------------------------------------------------- límites por IP (cifrada y distinta cada día)

export async function limite(contexto, db, tipo, max) {
  const { env, request } = contexto;
  const hoy = fechaCanaria();
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const k = tipo + ':' + (await hmac(env.SAL, 'ip:' + hoy + ':' + ip)).slice(0, 32);
  const fila = await db.prepare(
    'INSERT INTO limites (clave, fecha, n) VALUES (?, ?, 1) ON CONFLICT (clave, fecha) DO UPDATE SET n = n + 1 RETURNING n'
  ).bind(k, hoy).first();
  if (Math.random() < 0.02) contexto.waitUntil?.(db.prepare('DELETE FROM limites WHERE fecha < ?').bind(sumaDias(hoy, -2)).run().catch(() => {}));
  if (fila.n > max) throw new Fallo(429, 'Demasiados intentos desde esta conexión hoy. Prueba mañana.');
}

// ---------------------------------------------------------------- guardar una partida

// Todo en una transacción: la partida, los totales del día y de la semana, los contadores y la racha.
// Si el jugador ya jugó ese reto, la clave primaria de partidas hace fallar el lote entero y no se toca nada.
export async function guardaPartida(db, j, juego, fecha, puntos, ms, detalle) {
  const semana = semanaDe(fecha), ayer = sumaDias(fecha, -1), ahora = new Date().toISOString();
  const rachaNueva = `CASE WHEN ultimo = ? THEN racha + 1 ELSE 1 END`;
  try {
    const r = await db.batch([
      db.prepare('INSERT INTO partidas (jugador, juego, fecha, semana, puntos, ms, detalle, creado) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(j.id, juego, fecha, semana, puntos, ms, detalle ? JSON.stringify(detalle) : null, ahora),
      db.prepare(`INSERT INTO totales (juego, periodo, clave, jugador, alias, oculto, puntos, ms, dias) VALUES (?, 'dia', ?, ?, ?, ?, ?, ?, 1)`)
        .bind(juego, fecha, j.id, j.alias, j.oculto ? 1 : 0, puntos, ms),
      db.prepare(`INSERT INTO totales (juego, periodo, clave, jugador, alias, oculto, puntos, ms, dias) VALUES (?, 'semana', ?, ?, ?, ?, ?, ?, 1)
                  ON CONFLICT (juego, periodo, clave, jugador) DO UPDATE SET puntos = puntos + excluded.puntos, ms = ms + excluded.ms, dias = dias + 1`)
        .bind(juego, semana, j.id, j.alias, j.oculto ? 1 : 0, puntos, ms),
      db.prepare(`INSERT INTO conteos (juego, periodo, clave, n) VALUES (?, 'dia', ?, 1) ON CONFLICT (juego, periodo, clave) DO UPDATE SET n = n + 1`)
        .bind(juego, fecha),
      db.prepare(`INSERT INTO conteos (juego, periodo, clave, n) SELECT ?, 'semana', ?, 1
                  WHERE (SELECT dias FROM totales WHERE juego = ? AND periodo = 'semana' AND clave = ? AND jugador = ?) = 1
                  ON CONFLICT (juego, periodo, clave) DO UPDATE SET n = n + 1`)
        .bind(juego, semana, juego, semana, j.id),
      db.prepare(`UPDATE jugadores SET racha = ${rachaNueva}, mejor = MAX(mejor, ${rachaNueva}), ultimo = ?
                  WHERE id = ? AND (ultimo IS NULL OR ultimo < ?)`)
        .bind(ayer, ayer, fecha, j.id, fecha),
      db.prepare('SELECT racha, mejor, ultimo FROM jugadores WHERE id = ?').bind(j.id),
    ]);
    return r[6].results[0] || null;
  } catch (e) {
    if (/UNIQUE|PRIMARY KEY|constraint/i.test(String(e && e.message))) throw new Fallo(409, 'Ya jugaste este reto. Mañana hay otro.');
    throw e;
  }
}

// ---------------------------------------------------------------- ranking

// Parte pública (top 10 y total): igual para todo el mundo, así que se guarda en caché.
// Memoria del proceso 15 s y caché de Cloudflare 30 s. Leerla de D1 cuesta unas 11 filas.
const MEM = new Map();
const TTL_MEM = 15000, TTL_CACHE = 30;
const urlCache = (juego, periodo, claveP) => `https://cache.hbtdata.invalid/ranking/${VERSION}/${juego}/${periodo}/${claveP}`;

async function leePublica(db, juego, periodo, claveP) {
  const [top, cnt] = await db.batch([
    db.prepare(`SELECT jugador, alias, puntos, ms, dias FROM totales
                WHERE juego = ? AND periodo = ? AND clave = ? AND oculto = 0 ORDER BY puntos DESC, ms ASC LIMIT 10`).bind(juego, periodo, claveP),
    db.prepare('SELECT n FROM conteos WHERE juego = ? AND periodo = ? AND clave = ?').bind(juego, periodo, claveP),
  ]);
  return { top: top.results, total: cnt.results[0] ? cnt.results[0].n : 0 };
}
function cacheDefecto() { try { return typeof caches !== 'undefined' && caches.default ? caches.default : null; } catch { return null; } }

export async function publica(contexto, juego, periodo, claveP, { fresca = false } = {}) {
  const k = juego + '|' + periodo + '|' + claveP, ahora = Date.now(), cc = cacheDefecto();
  if (!fresca) {
    const m = MEM.get(k);
    if (m && m.hasta > ahora) return m.datos;
    if (cc) {
      try {
        const r = await cc.match(urlCache(juego, periodo, claveP));
        if (r) { const d = await r.json(); MEM.set(k, { hasta: ahora + TTL_MEM, datos: d }); return d; }
      } catch { /* sin caché */ }
    }
  }
  const d = await leePublica(await bd(contexto.env), juego, periodo, claveP);
  if (MEM.size > 300) MEM.clear();
  MEM.set(k, { hasta: ahora + TTL_MEM, datos: d });
  if (cc) {
    const guarda = cc.put(urlCache(juego, periodo, claveP), new Response(JSON.stringify(d), {
      headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + TTL_CACHE },
    })).catch(() => {});
    if (contexto.waitUntil) contexto.waitUntil(guarda); else await guarda;
  }
  return d;
}

// Puesto propio: dos recuentos sobre el índice, con tope para que nunca lean más de TOPE_PUESTO filas.
async function miPuesto(db, juego, periodo, claveP, jugadorId) {
  const mia = await db.prepare('SELECT alias, puntos, ms, dias FROM totales WHERE juego = ? AND periodo = ? AND clave = ? AND jugador = ?')
    .bind(juego, periodo, claveP, jugadorId).first();
  if (!mia) return null;
  const [a, b] = await db.batch([
    db.prepare(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM totales WHERE juego = ? AND periodo = ? AND clave = ? AND oculto = 0 AND puntos > ? LIMIT ${TOPE_PUESTO})`)
      .bind(juego, periodo, claveP, mia.puntos),
    db.prepare(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM totales WHERE juego = ? AND periodo = ? AND clave = ? AND oculto = 0 AND puntos = ? AND ms < ? AND jugador <> ? LIMIT ${TOPE_PUESTO})`)
      .bind(juego, periodo, claveP, mia.puntos, mia.ms, jugadorId),
  ]);
  const delante = a.results[0].n + b.results[0].n;
  return { puesto: delante + 1, tope: delante >= TOPE_PUESTO, alias: mia.alias, puntos: mia.puntos, ms: mia.ms, dias: mia.dias };
}

export async function ranking(contexto, juego, periodo, fecha, jugador, opciones = {}) {
  const semana = semanaDe(fecha), claveP = periodo === 'siempre' ? 'siempre' : periodo === 'semana' ? semana : fecha;
  const p = await publica(contexto, juego, periodo, claveP, opciones);
  let yo = null;
  if (jugador) yo = await miPuesto(await bd(contexto.env), juego, periodo, claveP, jugador.id);
  let total = p.total;
  if (yo && yo.puesto > total) total = yo.puesto;                     // la caché puede ir unos segundos por detrás
  const top = p.top.map((f, i) => ({ puesto: i + 1, alias: f.alias, puntos: f.puntos, ms: f.ms, dias: f.dias, yo: !!jugador && f.jugador === jugador.id }));
  return {
    juego, periodo, fecha, semana, numero: numeroReto(fecha), numeroSemana: numeroSemana(semana), total, top, yo,
  };
}
// Tras guardar una partida: el ranking de quien acaba de jugar, sin caché, y la caché renovada para los demás.
export async function rankingTrasPartida(contexto, juego, fecha, jugador) {
  const opciones = { fresca: true };
  const [dia, semana] = await Promise.all([
    ranking(contexto, juego, 'dia', fecha, jugador, opciones),
    ranking(contexto, juego, 'semana', fecha, jugador, opciones),
  ]);
  return { dia, semana };
}

// ---------------------------------------------------------------- récords (juegos sin reto diario)

// Pasajeros que pueden haber salido como mucho en una partida de ¿Y la guagua? de esos segundos de juego.
// Mismo ritmo que spawnPassenger() en juegos/red-guagua/index.html (DAY_SEC = 6): si cambia allí, cambiar aquí.
export function maxPasajeros(segundos) {
  let n = 30;                                        // margen: el primer pasajero de cada parada nueva
  for (let d = 0; d * 6 < segundos; d++) n += Math.min(6, segundos - d * 6) / Math.max(0.42, 2.5 * Math.pow(0.955, d + 1));
  return Math.ceil(n);
}
// En una contrarreloj los puntos salen del tiempo (menos tiempo, más puntos): así sirve la misma tabla y el mismo orden.
export const puntosTiempo = (segundos) => 600000 - Math.round(segundos * 1000);
export function compruebaTiempo(juego, segundos, ms) {
  if (typeof segundos !== 'number' || !isFinite(segundos) || segundos <= 0) throw new Fallo(400, 'Partida no válida.');
  const t = Math.round(segundos * 1000), r = RECORDS[juego];
  if (t < r.minMs || t > ms + 3000) throw new Fallo(400, 'Demasiado rápido para ser verdad.');
  if (t > r.maxMs) throw new Fallo(400, 'Con ese tiempo ya se había ido la guagua.');
}
export function compruebaRecord(juego, puntos, segundos, ms) {
  if (!Number.isInteger(puntos) || puntos < 1 || typeof segundos !== 'number' || !isFinite(segundos) || segundos <= 0) throw new Fallo(400, 'Partida no válida.');
  const r = RECORDS[juego];
  if (r.maxPuntos && r.segundos) {                                // partidas de duración fija, con su propio tope
    if (puntos > r.maxPuntos || puntos % r.paso || segundos !== r.segundos) throw new Fallo(400, 'Partida no válida.');
    if (r.segundos * 1000 > ms + 3000) throw new Fallo(400, 'Demasiado rápido para ser verdad.');
    return;
  }
  if (r.msPorPunto) {                               // cada punto cuesta un tiempo mínimo
    if (puntos > (r.maxPuntos ?? Infinity) || puntos % (r.paso ?? 1)) throw new Fallo(400, 'Partida no válida.');
    if (segundos * 1000 > ms + 3000 || puntos * r.msPorPunto > segundos * 1000) throw new Fallo(400, 'Demasiado rápido para ser verdad.');
    return;
  }
  // El tiempo de juego nunca corre más que el reloj (las pausas solo lo atrasan).
  if (segundos * 1000 > ms + 3000 || puntos > maxPasajeros(segundos)) throw new Fallo(400, 'Demasiado rápido para ser verdad.');
}
// Una fila por jugador en la semana y otra en «siempre», las dos con su mejor partida. «dias» cuenta aquí las partidas.
// Empates: gana quien lo hizo en menos tiempo de juego.
export async function guardaRecord(db, j, juego, fecha, puntos, ms) {
  const lote = [];
  for (const [periodo, claveP] of [['semana', semanaDe(fecha)], ['siempre', 'siempre']]) {
    lote.push(
      db.prepare(`INSERT INTO conteos (juego, periodo, clave, n) SELECT ?, ?, ?, 1
                  WHERE NOT EXISTS (SELECT 1 FROM totales WHERE juego = ? AND periodo = ? AND clave = ? AND jugador = ?)
                  ON CONFLICT (juego, periodo, clave) DO UPDATE SET n = n + 1`)
        .bind(juego, periodo, claveP, juego, periodo, claveP, j.id),
      db.prepare(`INSERT INTO totales (juego, periodo, clave, jugador, alias, oculto, puntos, ms, dias) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
                  ON CONFLICT (juego, periodo, clave, jugador) DO UPDATE SET
                    ms = CASE WHEN excluded.puntos > puntos THEN excluded.ms WHEN excluded.puntos = puntos THEN MIN(ms, excluded.ms) ELSE ms END,
                    puntos = MAX(puntos, excluded.puntos), dias = dias + 1`)
        .bind(juego, periodo, claveP, j.id, j.alias, j.oculto ? 1 : 0, puntos, ms),
    );
  }
  await db.batch(lote);
}
export async function rankingRecord(contexto, juego, fecha, jugador, opciones = {}) {
  const [semana, siempre] = await Promise.all(['semana', 'siempre'].map((p) => ranking(contexto, juego, p, fecha, jugador, opciones)));
  return { juego, semana, siempre };
}

// ---------------------------------------------------------------- clasificación general (los cinco juegos)

// Cada día, en cada juego, los 8 primeros suman puntos por puesto. Se suman puestos y no puntuaciones porque cada
// juego puntúa distinto (9/10, 3.760 puntos, racha de 12). Empates: más puntos, luego más primeros puestos, luego más
// juegos puntuados. Cuesta muy poco: el día sale de los top de cada juego (ya en caché) y la semana, de un lote con una
// consulta por día que lee como mucho 8 filas por juego (280 en una semana entera), también en caché.
export const PUNTOS_GENERAL = [10, 8, 6, 5, 4, 3, 2, 1];

function sumaGeneral(filasPorTabla) {             // [[{jugador, alias}, … ordenadas], …] una lista por juego y día
  const g = new Map();
  for (const filas of filasPorTabla) {
    filas.slice(0, PUNTOS_GENERAL.length).forEach((f, i) => {
      const x = g.get(f.jugador) || { jugador: f.jugador, alias: f.alias, puntos: 0, primeros: 0, retos: 0 };
      x.puntos += PUNTOS_GENERAL[i]; x.retos += 1; if (i === 0) x.primeros += 1;
      g.set(f.jugador, x);
    });
  }
  return [...g.values()].sort((a, b) => b.puntos - a.puntos || b.primeros - a.primeros || b.retos - a.retos || a.alias.localeCompare(b.alias, 'es'));
}

async function filasSemana(contexto, lunes, hasta) {
  const fechas = [];
  for (let i = 0; i < 7; i++) { const f = sumaDias(lunes, i); if (f <= hasta) fechas.push(f); }
  const k = 'general|semana|' + lunes + '|' + hasta, ahora = Date.now(), m = MEM.get(k);
  if (m && m.hasta > ahora) return m.datos;
  // D1 admite como mucho 5 SELECT unidos con UNION ALL: una consulta por día (los cinco juegos), todas en un lote.
  const db = await bd(contexto.env), juegos = Object.keys(JUEGOS);
  const consultas = fechas.map((f) => db.prepare(juegos.map(() =>
    `SELECT * FROM (SELECT juego, clave, jugador, alias FROM totales WHERE juego = ? AND periodo = 'dia' AND clave = ? AND oculto = 0 ORDER BY puntos DESC, ms ASC LIMIT ${PUNTOS_GENERAL.length})`
  ).join(' UNION ALL ')).bind(...juegos.flatMap((j) => [j, f])));
  const r = { results: (await db.batch(consultas)).flatMap((x) => x.results) };
  const grupos = new Map();
  for (const f of r.results) { const g = f.juego + '|' + f.clave; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(f); }
  const datos = [...grupos.values()];
  MEM.set(k, { hasta: ahora + TTL_MEM * 2, datos });
  return datos;
}

// periodo 'dia': a partir de los top de cada juego (publica, en caché). 'semana': lunes → fecha.
export async function general(contexto, periodo, fecha, jugador, opciones = {}) {
  const semana = semanaDe(fecha);
  let tablas;
  if (periodo === 'semana') tablas = await filasSemana(contexto, semana, fecha);
  else tablas = (await Promise.all(Object.keys(JUEGOS).map((j) => publica(contexto, j, 'dia', fecha, opciones.frescos && opciones.frescos[j] ? { fresca: true } : {})))).map((t) => t.top);
  const lista = sumaGeneral(tablas);
  const top = lista.slice(0, 10).map((x, i) => ({ puesto: i + 1, alias: x.alias, puntos: x.puntos, retos: x.retos, primeros: x.primeros, yo: !!jugador && x.jugador === jugador.id }));
  let yo = null;
  if (jugador) {
    const i = lista.findIndex((x) => x.jugador === jugador.id);
    yo = i >= 0 ? { puesto: i + 1, alias: lista[i].alias, puntos: lista[i].puntos, retos: lista[i].retos, primeros: lista[i].primeros } : { puesto: null, alias: jugador.alias, puntos: 0, retos: 0, primeros: 0 };
  }
  return { juego: 'general', periodo, fecha, semana, numero: numeroReto(fecha), numeroSemana: numeroSemana(semana), total: lista.length, top, yo };
}

// ---------------------------------------------------------------- utilidades varias

// Resumen del navegador para los avisos de fallos: tipo de aparato y navegador, nada más.
export function navegadorDe(ua) {
  ua = String(ua || '');
  const aparato = /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android móvil' : 'Android tableta')
    : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Otro';
  const nav = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /CriOS|Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Otro';
  const dentro = /Instagram/.test(ua) ? ' (dentro de Instagram)' : /FBAN|FBAV/.test(ua) ? ' (dentro de Facebook)' : /WhatsApp/.test(ua) ? ' (dentro de WhatsApp)' : /TikTok|musical_ly|BytedanceWebview/.test(ua) ? ' (dentro de TikTok)' : '';
  return aparato + ' · ' + nav + dentro;
}
export function texto(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}
// Acceso a la página de avisos: cabecera Authorization: Bearer <ADMIN>.
export async function compruebaAdmin(contexto) {
  const { env, request } = contexto;
  if (!env.ADMIN || String(env.ADMIN).length < 12) throw new Fallo(503, 'Falta configurar el secreto ADMIN en Cloudflare.');
  const dada = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!dada || !(await iguales(dada, String(env.ADMIN)))) {
    if (env.DB) await limite(contexto, await bd(env), 'admin-fallo', 20);   // probar contraseñas a ciegas: 20 intentos al día por conexión
    throw new Fallo(401, 'Contraseña incorrecta.');
  }
}
