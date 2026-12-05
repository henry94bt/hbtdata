import fs from 'node:fs';
import { d1 } from './d1falso.mjs';
const S = await import('../juegos.js');
import { fileURLToPath } from 'node:url';
const RAIZ = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '');
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('  FALLO:', m); } else console.log('  ok:', m); };
const env = { SAL: 'sal-de-pruebas', DB: d1(), ASSETS: { fetch: async (u) => new Response(fs.readFileSync(RAIZ + new URL(u).pathname)) } };
const ctx = { env, request: new Request('http://localhost/api/x'), waitUntil: (p) => p };

console.log('# Ciclos sin repetir');
for (const juego of Object.keys(S.JUEGOS)) {
  const vistos = new Map(); let repes = 0, dias = 0, peor = 99;
  const ultimos = {};
  for (let i = 0; i < 60; i++) {
    const f = S.sumaDias('2026-11-30', i);
    const ids = await S.retoDelDia(ctx, juego, f);
    if (juego === 'mas-o-menos') { ok(ids.length === 88 || i, 'mas-o-menos 88'); break; }
    for (const id of ids) { if (ultimos[id] != null) peor = Math.min(peor, i - ultimos[id]); ultimos[id] = i; }
    ok(new Set(ids).size === ids.length, `${juego} ${f} sin duplicados (${ids.length})`.slice(0, 0) || `${juego} ${f} sin duplicados`);
    dias++;
  }
  if (juego !== 'mas-o-menos') console.log(`  ${juego}: separación mínima entre repeticiones = ${peor} días`);
}
// determinista
ok(JSON.stringify(await S.retoDelDia(ctx, 'test', '2026-12-09')) === JSON.stringify(await S.retoDelDia(ctx, 'test', '2026-12-09')), 'mismo día, mismo reto');
const dEsta = JSON.parse(fs.readFileSync(RAIZ + '/juegos/datos/sitios-canarias.json'));
let max2 = true;
for (let i = 0; i < 40; i++) { const ids = await S.retoDelDia(ctx, 'donde-esta', S.sumaDias('2026-11-30', i)); const c = {}; ids.forEach((id) => { const s = dEsta.sitios.find((x) => x.id === id); c[s.isla] = (c[s.isla] || 0) + 1; }); if (Object.values(c).some((n) => n > 2)) max2 = false; }
ok(max2, 'donde-esta: como mucho 2 por isla en 40 días');
const plantilla = (id) => (id.startsWith('mi-') ? 'mi' : id.replace(/-[^-]+$/, ''));
let peorPlantilla = 0, conMasmenos = 0;
for (let i = 0; i < 60; i++) {
  const ids = await S.retoDelDia(ctx, 'test', S.sumaDias('2026-11-30', i)); const c = {};
  ids.forEach((id) => { c[plantilla(id)] = (c[plantilla(id)] || 0) + 1; if (id.startsWith('mm-')) conMasmenos++; });
  peorPlantilla = Math.max(peorPlantilla, ...Object.entries(c).map(([k, v]) => (k === 'mi' ? v - 1 : v)));
}
ok(peorPlantilla <= 2, `test: como mucho 2 de la misma plantilla al día (3 de «¿En qué isla está el municipio…?») en 60 días`);
ok(conMasmenos === 0, 'test: ninguna pregunta de «¿más o menos?»');

console.log('# Números de reto y semana');
const L = S.LANZAMIENTO;
ok(S.numeroReto(S.sumaDias(L, -1)) === null && S.numeroReto(L) === 1 && S.numeroReto(S.sumaDias(L, 6)) === 7, 'reto #1 = día del lanzamiento (' + L + ')');
ok(S.numeroSemana(S.sumaDias(L, -7)) === null && S.numeroSemana(L) === 1 && S.numeroSemana(S.sumaDias(L, 7)) === 2, 'semana 1 = semana del lanzamiento');

console.log('# Base de datos, racha y totales');
const db = await S.bd(env);
const crea = async (alias) => { const id = crypto.randomUUID(); await db.prepare('INSERT INTO jugadores (id, alias, alias_norm, codigo_hash, creado) VALUES (?, ?, ?, ?, ?)').bind(id, alias, alias.toLowerCase(), 'h' + id, 'x').run(); return { id, alias, oculto: 0 }; };
const ana = await crea('Ana'), ben = await crea('Ben'), cai = await crea('Cai');
let r = await S.guardaPartida(db, ana, 'test', '2026-12-07', 7, 30000, null); ok(r.racha === 1, 'racha 1 el primer día');
r = await S.guardaPartida(db, ana, 'canarismos', '2026-12-07', 9, 30000, null); ok(r.racha === 1, 'segundo juego el mismo día no sube la racha');
r = await S.guardaPartida(db, ana, 'test', '2026-12-08', 8, 30000, null); ok(r.racha === 2 && r.mejor === 2, 'racha 2 al día siguiente');
let dup = null; try { await S.guardaPartida(db, ana, 'test', '2026-12-08', 10, 1, null); } catch (e) { dup = e; }
ok(dup && dup.estado === 409, 'repetir reto da 409');
const t = db._db.prepare(`SELECT puntos, dias FROM totales WHERE jugador = ? AND periodo = 'semana' AND juego = 'test'`).get(ana.id);
ok(t.puntos === 15 && t.dias === 2, 'repetición no toca totales (rollback)');
r = await S.guardaPartida(db, ana, 'test', '2026-12-10', 5, 30000, null); ok(r.racha === 1 && r.mejor === 2, 'saltarse un día reinicia la racha, guarda la mejor');
r = await S.guardaPartida(db, ana, 'test', '2026-12-09', 5, 30000, null); ok(r.racha === 1 && r.ultimo === '2026-12-10', 'reto atrasado no estropea la racha');
ok(S.rachaActual({ racha: 3, mejor: 3, ultimo: '2026-12-10' }, '2026-12-12').racha === 0, 'racha caducada se enseña como 0');
await S.guardaPartida(db, ben, 'test', '2026-12-07', 7, 25000, null);
await S.guardaPartida(db, cai, 'test', '2026-12-07', 9, 60000, null);
await S.guardaPartida(db, ben, 'test', '2026-12-08', 3, 25000, null);
const cnt = Object.fromEntries(db._db.prepare(`SELECT periodo || ':' || clave AS k, n FROM conteos WHERE juego = 'test'`).all().map((x) => [x.k, x.n]));
ok(cnt['dia:2026-12-07'] === 3 && cnt['semana:2026-12-07'] === 3, 'conteos: 3 personas el día 7 y 3 en la semana (no cuenta repetidos)');
let rk = await S.ranking(ctx, 'test', 'dia', '2026-12-07', ben, { fresca: true });
ok(rk.top.map((f) => f.alias).join() === 'Cai,Ben,Ana' && rk.yo.puesto === 2 && rk.total === 3, 'ranking del día: desempate por tiempo (Ben 25 s antes que Ana 30 s)');
rk = await S.ranking(ctx, 'test', 'semana', '2026-12-07', ana, { fresca: true });
ok(rk.top[0].alias === 'Ana' && rk.top[0].puntos === 25 && rk.top[0].dias === 4 && rk.yo.puesto === 1 && rk.numeroSemana === S.numeroSemana('2026-12-07'), 'ranking semanal suma días');
db._db.prepare('UPDATE totales SET oculto = 1 WHERE jugador = ?').run(cai.id);
rk = await S.ranking(ctx, 'test', 'dia', '2026-12-07', null, { fresca: true });
ok(!rk.top.some((f) => f.alias === 'Cai'), 'alias oculto no sale en el top');

console.log('# Clasificación general');
// día 7: test → Cai(oculta), Ben, Ana; canarismos → solo Ana. Cai está oculta: no puntúa.
await S.guardaPartida(db, ana, 'canarismos', '2026-12-08', 9, 20000, null);
await S.guardaPartida(db, ben, 'canarismos', '2026-12-08', 9, 30000, null);
let g = await S.general(ctx, 'dia', '2026-12-07', ana, { frescos: { test: true, canarismos: true } });
ok(g.top[0].alias === 'Ana' && g.top[0].puntos === 18 && g.top[1].alias === 'Ben' && g.top[1].puntos === 10 && !g.top.some((f) => f.alias === 'Cai'), 'general del día: Ana 8+10 (2ª en test, 1ª en canarismos), Ben 10, oculta fuera: ' + JSON.stringify(g.top.map((f) => [f.alias, f.puntos])));
ok(g.yo.puesto === 1 && g.yo.retos === 2 && g.yo.primeros === 1, 'mi puesto en la general');
g = await S.general(ctx, 'semana', '2026-12-13', ben);
ok(g.top.length >= 2 && g.yo && g.yo.puntos > 0 && g.numeroSemana === S.numeroSemana(S.semanaDe('2026-12-13')), 'general de la semana (una consulta): ' + JSON.stringify(g.top.map((f) => [f.alias, f.puntos, f.retos])));
const sin = await crea('Dani');
g = await S.general(ctx, 'dia', '2026-12-07', sin);
ok(g.yo && g.yo.puesto === null && g.yo.puntos === 0, 'sin puntos en la general: puesto null');

console.log('# Puntuación');
const pre = JSON.parse(fs.readFileSync(RAIZ + '/juegos/datos/preguntas-canarias.json'));
const ids = await S.retoDelDia(ctx, 'test', '2026-12-07');
const bien = {}; ids.forEach((id) => { const q = pre.preguntas.find((x) => x.id === id); bien[id] = q.tipo === 'ordena' ? q.elementos.slice().sort((a, b) => q.orden === 'asc' ? a.valor - b.valor : b.valor - a.valor).map((e) => e.nombre) : q.correcta; });
ok(S.puntua('test', pre, ids, bien).puntos === 10, 'test perfecto = 10');
ok(S.puntua('test', pre, ids, { __proto__: null }).puntos === 0, 'respuestas vacías = 0');
ok(S.puntua('test', pre, ids, 'basura').puntos === 0, 'respuestas basura = 0');
ok(S.puntua('test', pre, ids, { toString: 'x', constructor: 'y' }).puntos === 0, 'claves raras = 0');
const sit = JSON.parse(fs.readFileSync(RAIZ + '/juegos/datos/sitios-canarias.json'));
const ids2 = await S.retoDelDia(ctx, 'donde-esta', '2026-12-07');
const exacto = {}; ids2.forEach((id) => { const s = sit.sitios.find((x) => x.id === id); exacto[id] = { lat: s.lat, lng: s.lng }; });
ok(S.puntua('donde-esta', sit, ids2, exacto).puntos === 5000, 'donde-esta exacto = 5000');
ok(S.puntua('donde-esta', sit, ids2, { [ids2[0]]: { lat: 'NaN', lng: 1e9 } }).puntos === 0, 'coordenadas absurdas = 0');
const cif = JSON.parse(fs.readFileSync(RAIZ + '/juegos/datos/cifras-canarias.json'));
const ids3 = await S.retoDelDia(ctx, 'cuanto-crees', '2026-12-07');
ok(S.puntua('cuanto-crees', cif, ids3, Object.fromEntries(ids3.map((id) => [id, cif.preguntas.find((q) => q.id === id).valor]))).puntos === 5000, 'cifras exactas = 5000');
ok(S.puntua('cuanto-crees', cif, ids3, Object.fromEntries(ids3.map((id) => [id, 'Infinity']))).puntos === 0, 'Infinity = 0');

console.log('# Navegador');
ok(S.navegadorDe('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605 Version/17.0 Mobile/15E148 Safari/604.1') === 'iPhone · Safari', 'iPhone Safari');
ok(S.navegadorDe('Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 Instagram 300') === 'Android móvil · Chrome (dentro de Instagram)', 'Android Instagram');

console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
