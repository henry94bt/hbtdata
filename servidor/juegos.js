// Lógica del servidor de los juegos de hbtdata.es (Cloudflare Pages Functions + D1).
// La usan los archivos de functions/api/. No se ejecuta en el navegador.
//
// Necesita en Cloudflare (Pages → hbtdata → Configuración):
//   · Enlace D1 con el nombre de variable DB.
//   · Secreto SAL: texto largo al azar. Firma los retos, cifra las IP y decide el orden de cada día.
// Las tablas se crean solas la primera vez (ver ESQUEMA).

export const JUEGOS = {
  'test': { nombre: 'Test de Canarias', datos: '/juegos/datos/preguntas-canarias.json', minMs: 8000, tipo: 'quiz' },
  'canarismos': { nombre: 'Canarismos', datos: '/juegos/datos/canarismos.json', minMs: 8000, tipo: 'quiz' },
  'donde-esta': { nombre: '¿Dónde está?', datos: '/juegos/datos/sitios-canarias.json', minMs: 5000 },
  'mas-o-menos': { nombre: '¿Más o menos?', datos: '/juegos/datos/municipios-canarias.json', minMs: 0 },
  'cuanto-crees': { nombre: '¿Cuánto crees?', datos: '/juegos/datos/cifras-canarias.json', minMs: 5000, tipo: 'cifra' },
};
const ZONA = 'Atlantic/Canary';
const DURACION_MAX = 2 * 60 * 60 * 1000;     // un reto empezado vale durante 2 horas

const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS jugadores (
     id TEXT PRIMARY KEY, alias TEXT NOT NULL, alias_norm TEXT NOT NULL UNIQUE,
     codigo_hash TEXT NOT NULL UNIQUE, creado TEXT NOT NULL, oculto INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS partidas (
     jugador TEXT NOT NULL, juego TEXT NOT NULL, fecha TEXT NOT NULL, semana TEXT NOT NULL,
     puntos INTEGER NOT NULL, ms INTEGER NOT NULL, detalle TEXT, creado TEXT NOT NULL,
     PRIMARY KEY (jugador, juego, fecha))`,
  `CREATE INDEX IF NOT EXISTS partidas_dia ON partidas (juego, fecha, puntos DESC, ms)`,
  `CREATE INDEX IF NOT EXISTS partidas_semana ON partidas (juego, semana)`,
  `CREATE TABLE IF NOT EXISTS limites (clave TEXT NOT NULL, fecha TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (clave, fecha))`,
];
let esquemaListo = false;

// ---------------------------------------------------------------- respuestas

export function json(datos, estado = 200) {
  return new Response(JSON.stringify(datos), {
    status: estado,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}
export class Fallo extends Error {
  constructor(estado, mensaje) { super(mensaje); this.estado = estado; }
}
export async function maneja(contexto, fn) {
  try {
    const { env } = contexto;
    if (!env.DB || !env.SAL) throw new Fallo(503, 'El ranking no está configurado todavía.');
    if (!esquemaListo) { await env.DB.batch(ESQUEMA.map((s) => env.DB.prepare(s))); esquemaListo = true; }
    return await fn(contexto);
  } catch (e) {
    if (e instanceof Fallo) return json({ error: e.message }, e.estado);
    console.error(e);
    return json({ error: 'Algo falló en el servidor.' }, 500);
  }
}
export async function cuerpo(request, max = 20000) {
  const texto = await request.text();
  if (texto.length > max) throw new Fallo(413, 'Demasiados datos.');
  try { return JSON.parse(texto || '{}'); } catch { throw new Fallo(400, 'Datos mal formados.'); }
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
function sumaDias(fecha, n) {
  const d = new Date(fecha + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- cifrado

const cod = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function sha256(texto) { return hex(await crypto.subtle.digest('SHA-256', cod.encode(texto))); }
async function clave(sal) { return crypto.subtle.importKey('raw', cod.encode(sal), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); }
async function hmac(sal, texto) { return hex(await crypto.subtle.sign('HMAC', await clave(sal), cod.encode(texto))); }

const b64 = (s) => btoa(String.fromCharCode(...cod.encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

export async function firmaReto(env, juego, fecha) {
  const carga = b64(JSON.stringify({ j: juego, f: fecha, t: Date.now() }));
  return carga + '.' + (await hmac(env.SAL, 'reto:' + carga));
}
export async function compruebaReto(env, token, juego) {
  const [carga, firma] = String(token || '').split('.');
  if (!carga || !firma || firma !== (await hmac(env.SAL, 'reto:' + carga))) throw new Fallo(400, 'Reto no válido.');
  const d = JSON.parse(deB64(carga));
  const ms = Date.now() - d.t;
  if (d.j !== juego) throw new Fallo(400, 'El reto es de otro juego.');
  if (ms > DURACION_MAX) throw new Fallo(400, 'Este reto caducó. Vuelve a empezar el de hoy.');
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
    const url = new URL(JUEGOS[juego].datos, contexto.request.url);
    const r = await contexto.env.ASSETS.fetch(url);
    if (!r.ok) throw new Fallo(500, 'No se pudieron leer los datos del juego.');
    cache[juego] = await r.json();
  }
  return cache[juego];
}

// Qué toca hoy en cada juego (lista de identificadores, en orden).
export async function retoDelDia(contexto, juego, fecha) {
  const d = await datos(contexto, juego);
  const rnd = await azar(contexto.env, juego + ':' + fecha);
  if (JUEGOS[juego].tipo === 'quiz') {
    // Igual que la partida libre: se reparten los tipos y se baraja.
    const porTipo = {};
    d.preguntas.forEach((q) => (porTipo[q.tipo] = porTipo[q.tipo] || []).push(q));
    const montones = baraja(Object.keys(porTipo).sort(), rnd).map((t) => baraja(porTipo[t], rnd));
    const n = Math.min(d.partida || 10, d.preguntas.length), out = [];
    while (out.length < n) montones.forEach((m) => { if (out.length < n && m.length) out.push(m.pop()); });
    return baraja(out, rnd).map((q) => q.id);
  }
  if (juego === 'donde-esta') {
    // 5 sitios, como mucho 2 de la misma isla.
    const out = [], porIsla = {};
    for (const s of baraja(d.sitios, rnd)) {
      if ((porIsla[s.isla] || 0) >= 2) continue;
      porIsla[s.isla] = (porIsla[s.isla] || 0) + 1;
      out.push(s.id);
      if (out.length === 5) break;
    }
    return out;
  }
  if (JUEGOS[juego].tipo === 'cifra') {
    // 5 cifras sin repetir tema (el tema es lo que va antes del primer guion: turistas, cabras…)
    const out = [], vistos = new Set();
    for (const q of baraja(d.preguntas, rnd)) {
      const tema = q.id.split('-')[0];
      if (vistos.has(tema)) continue;
      vistos.add(tema); out.push(q.id);
      if (out.length === (d.partida || 5)) break;
    }
    return out;
  }
  return baraja(d.municipios, rnd).map((m) => m.id);       // mas-o-menos: los 88 en un orden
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
  if (JUEGOS[juego].tipo === 'quiz') {
    const porId = Object.fromEntries(d.preguntas.map((q) => [q.id, q]));
    const aciertos = ids.map((id) => {
      const q = porId[id], r = respuestas[id];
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
      const s = porId[id], r = respuestas[id];
      if (!s || !r || !isFinite(r.lat) || !isFinite(r.lng)) return 0;
      return puntosDistancia(km([+r.lat, +r.lng], [s.lat, s.lng]));
    });
    return { puntos: pts.reduce((a, b) => a + b, 0), detalle: pts, max: ids.length * 1000 };
  }
  if (JUEGOS[juego].tipo === 'cifra') {
    // Misma fórmula que assets/juegos/cuanto.js
    const porId = Object.fromEntries(d.preguntas.map((q) => [q.id, q]));
    const pts = ids.map((id) => {
      const q = porId[id], g = Number(respuestas[id]);
      if (!q || !(g > 0) || !(q.valor > 0)) return 0;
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

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function nuevoCodigo() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  const s = [...b].map((x) => LETRAS[x % LETRAS.length]).join('');
  return s.match(/.{4}/g).join('-');
}
export const limpiaCodigo = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-');

export async function jugadorDe(contexto) {
  const c = limpiaCodigo(contexto.request.headers.get('x-codigo'));
  if (c.length !== 19) return null;
  return contexto.env.DB.prepare('SELECT id, alias, oculto FROM jugadores WHERE codigo_hash = ?').bind(await sha256('codigo:' + c)).first();
}

// ---------------------------------------------------------------- límites por IP (cifrada y distinta cada día)

export async function limite(contexto, tipo, max) {
  const { env, request } = contexto;
  const hoy = fechaCanaria();
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const k = tipo + ':' + (await hmac(env.SAL, 'ip:' + hoy + ':' + ip)).slice(0, 32);
  const fila = await env.DB.prepare(
    'INSERT INTO limites (clave, fecha, n) VALUES (?, ?, 1) ON CONFLICT (clave, fecha) DO UPDATE SET n = n + 1 RETURNING n'
  ).bind(k, hoy).first();
  if (Math.random() < 0.05) await env.DB.prepare('DELETE FROM limites WHERE fecha < ?').bind(sumaDias(hoy, -2)).run();
  if (fila.n > max) throw new Fallo(429, 'Demasiados intentos desde esta conexión hoy. Prueba mañana.');
}

// ---------------------------------------------------------------- ranking

export async function ranking(env, juego, periodo, fecha, jugador) {
  const semana = semanaDe(fecha);
  const filtro = periodo === 'semana' ? 'p.semana = ?' : 'p.fecha = ?';
  const valor = periodo === 'semana' ? semana : fecha;
  const base = `SELECT p.jugador, j.alias, SUM(p.puntos) AS puntos, SUM(p.ms) AS ms, COUNT(*) AS dias
                FROM partidas p JOIN jugadores j ON j.id = p.jugador
                WHERE p.juego = ? AND ${filtro} AND j.oculto = 0 GROUP BY p.jugador`;
  const top = await env.DB.prepare(`${base} ORDER BY puntos DESC, ms ASC LIMIT 10`).bind(juego, valor).all();
  const total = await env.DB.prepare(`SELECT COUNT(*) AS n FROM (${base})`).bind(juego, valor).first();
  let yo = null;
  if (jugador) {
    const mia = await env.DB.prepare(`SELECT * FROM (${base}) WHERE jugador = ?`).bind(juego, valor, jugador.id).first();
    if (mia) {
      const antes = await env.DB.prepare(`SELECT COUNT(*) AS n FROM (${base}) WHERE puntos > ? OR (puntos = ? AND ms < ?)`)
        .bind(juego, valor, mia.puntos, mia.puntos, mia.ms).first();
      yo = { puesto: antes.n + 1, alias: mia.alias, puntos: mia.puntos, ms: mia.ms, dias: mia.dias };
    }
  }
  return {
    juego, periodo, fecha, semana, total: total.n,
    top: top.results.map((f, i) => ({ puesto: i + 1, alias: f.alias, puntos: f.puntos, ms: f.ms, dias: f.dias, yo: !!jugador && f.jugador === jugador.id })),
    yo,
  };
}
