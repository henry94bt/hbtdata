// Pruebas del chat (/api/chat) sin Cloudflare: Workers AI simulado y D1 sobre node:sqlite.
// Uso: node servidor/pruebas/chat.mjs   (Node 22 o más)
// El «modelo» simulado no redacta de verdad: sirve para probar el flujo, los filtros y los límites.
// La calidad de las respuestas y el umbral se comprueban en la vista previa de Cloudflare (ver LEEME-chat.md).
import assert from 'node:assert/strict';
import { d1 } from './d1falso.mjs';
import { onRequestPost, onRequestGet } from '../../functions/api/chat.js';
import { AJUSTES } from '../chat.js';

// Embeddings de juguete: bolsa de palabras en 1024 casillas. Basta para que «web» se parezca a las páginas de webs.
function vector(texto) {
  const v = new Array(1024).fill(0);
  for (const p of texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{3,}/g) || []) {
    let h = 0;
    for (const c of p) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    v[h % 1024] += 1;
  }
  return v;
}

function aiFalso({ respuesta = 'Henry hace webs para negocios de Canarias. Cuéntale tu caso en el formulario de contacto.', fallaPrincipal = false, cupo = false } = {}) {
  const ai = { llamadas: { emb: 0, textos: 0, modelo: [] } };
  ai.run = async (modelo, entrada) => {
    if (cupo) throw new Error('4006: you have used up your daily free allocation of 10,000 neurons');
    if (modelo === AJUSTES.embeddings) {
      ai.llamadas.emb++;
      ai.llamadas.textos += entrada.text.length;
      return { data: entrada.text.map(vector) };
    }
    ai.llamadas.modelo.push(modelo);
    assert.match(entrada.messages[0].content, /CONTEXTO:/);
    if (fallaPrincipal && modelo === AJUSTES.modelo) return { choices: [{ message: { content: '<think>pensando…</think>' } }] };
    return modelo === AJUSTES.modelo ? { choices: [{ message: { content: respuesta } }] } : { response: 'Respuesta de reserva sobre webs.' };
  };
  return ai;
}

let ip = 1;
async function pregunta(env, texto, extra = {}) {
  const request = new Request('https://hbtdata.es/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://hbtdata.es', 'cf-connecting-ip': extra.ip || `10.0.0.${ip++}` },
    body: JSON.stringify({ pregunta: texto, historial: extra.historial || [], idioma: extra.idioma || 'es' }),
  });
  const r = await onRequestPost({ env, request, waitUntil: () => {} });
  return { estado: r.status, ...(await r.json()) };
}

AJUSTES.umbral = 0.15; // los vectores de juguete se parecen menos que los de bge-m3
const db = d1();
const base = { DB: db, SAL: 'sal-de-pruebas', ADMIN: 'clave-de-pruebas-larga-123' };

// 1. Sin enlace AI: avisa de que no está activado, sin romper. Las preparadas funcionan igual.
let r = await pregunta({ ...base }, '¿De dónde salen los datos del Gas Tracker?');
assert.equal(r.tipo, 'apagado');
r = await pregunta({ ...base }, '¿Cuánto cuesta una web?');
assert.equal(r.tipo, 'preparada');

// 1b. Respuestas preparadas: sin IA, con botón de contacto, y no se confunden con otros temas.
const casos = [
  ['¿Cuánto cuesta una web?', 'es', 'precio'], ['¿Cuánto tardas en hacerla?', 'es', 'plazo'],
  ['¿Puedes montar un chat así en mi web?', 'es', 'chat'], ['¿Trabajas con negocios de Tenerife?', 'es', 'zona'],
  ['¿Y en inglés?', 'es', 'ingles'], ['¿Saldré en Google?', 'es', 'google'], ['How much does a website cost?', 'en', 'precio'],
];
for (const [q, idioma, id] of casos) {
  const ai = aiFalso();
  const x = await pregunta({ ...base, AI: ai }, q, { idioma });
  assert.equal(x.tipo, 'preparada', q);
  assert.equal(x.contacto, true);
  assert.equal(ai.llamadas.emb + ai.llamadas.modelo.length, 0, q);
  const { RESPUESTAS } = await import('../chat-respuestas.js');
  assert.equal(x.respuesta, RESPUESTAS.find((r) => r.id === id).textos[idioma], q);
}
for (const [q, id] of [['Tengo una oferta de trabajo para ti', 'empleo'], ['¿Haces webs para peluquerías?', 'sectores'], ['¿Qué proyectos ha hecho Henry?', 'proyectos'], ['¿Qué son los juegos?', 'juegos']]) {
  const x = await pregunta({ ...base, AI: aiFalso() }, q);
  assert.equal(x.tipo, 'preparada', q);
  const { RESPUESTAS } = await import('../chat-respuestas.js');
  assert.equal(x.respuesta, RESPUESTAS.find((r) => r.id === id).textos.es, q);
  assert.equal(x.contacto, !['empleo', 'proyectos', 'juegos'].includes(id), q);
}
r = await pregunta({ ...base, AI: aiFalso() }, 'Hazme un script en Python que ordene una lista');
assert.equal(r.tipo, 'codigo');
r = await pregunta({ ...base, AI: aiFalso() }, '¿Cuánto cuesta la gasolina en Tenerife?');
assert.notEqual(r.tipo, 'preparada');
console.log('✔ respuestas preparadas');

// 2. Pregunta de la web: responde, con fuentes y botón de contacto. Primera vez: calcula los vectores de todos los trozos.
let ai = aiFalso();
r = await pregunta({ ...base, AI: ai }, '¿Con qué herramientas está hecho el Gas Tracker?');
assert.equal(r.tipo, 'ok', JSON.stringify(r));
assert.ok(r.fuentes.length >= 1 && r.fuentes.every((f) => f.url.startsWith('/')), JSON.stringify(r.fuentes));
const guardados = (await db.prepare('SELECT COUNT(*) n FROM chat_vectores').first()).n;
assert.ok(guardados > 50, `vectores guardados: ${guardados}`);
console.log(`✔ responde con contexto (${guardados} trozos indexados en D1, fuentes: ${r.fuentes.map((f) => f.url).join(', ')})`);

// 3. Segunda pregunta: ya no recalcula los trozos (solo el embedding de la pregunta).
ai = aiFalso();
await pregunta({ ...base, AI: ai }, '¿Qué es Historia para Gandules?');
assert.equal(ai.llamadas.textos, 1);
console.log('✔ reutiliza los vectores guardados');

// 4. Fuera de tema: texto fijo SIN llamar al modelo.
ai = aiFalso();
r = await pregunta({ ...base, AI: ai }, 'xyzzy plugh frobozz');
assert.equal(r.tipo, 'fuera');
assert.equal(ai.llamadas.modelo.length, 0);
console.log('✔ fuera de tema no gasta modelo');

// 5. Código en la pregunta o en la respuesta.
r = await pregunta({ ...base, AI: aiFalso() }, 'def ordena(lista): return sorted(lista)');
assert.equal(r.tipo, 'codigo');
r = await pregunta({ ...base, AI: aiFalso({ respuesta: '```python\nprint("hola")\n```' }) }, '¿Cómo se actualiza el Gas Tracker?');
assert.equal(r.tipo, 'codigo');
console.log('✔ filtra código');

// 6. Saludo sin modelo.
ai = aiFalso();
r = await pregunta({ ...base, AI: ai }, 'Hola!');
assert.equal(r.tipo, 'saludo');
assert.equal(ai.llamadas.emb, 0);

// 7. Modelo principal vacío → reserva.
ai = aiFalso({ fallaPrincipal: true });
r = await pregunta({ ...base, AI: ai }, '¿Con qué herramientas está hecho el Gas Tracker?');
assert.equal(r.tipo, 'ok');
assert.deepEqual(ai.llamadas.modelo, [AJUSTES.modelo, AJUSTES.modeloReserva]);
console.log('✔ modelo de reserva');

// 8. Cupo de Workers AI agotado.
r = await pregunta({ ...base, AI: aiFalso({ cupo: true }) }, '¿De dónde salen los datos del Gas Tracker?');
assert.equal(r.tipo, 'cupo');
assert.equal(r.estado, 503);

// 9. Límite por conexión.
const env = { ...base, AI: aiFalso() };
for (let i = 0; i < AJUSTES.porConexion; i++) await pregunta(env, '¿Qué es Abre tu sobre?', { ip: '9.9.9.9' });
r = await pregunta(env, '¿Qué es Abre tu sobre?', { ip: '9.9.9.9' });
assert.equal(r.tipo, 'limite');
assert.equal(r.estado, 429);
console.log('✔ límite por conexión');

// 10. Límite total del día.
await db.prepare("UPDATE limites SET n = ? WHERE clave = 'chat-total'").bind(AJUSTES.alDia).run();
r = await pregunta(env, '¿Qué es Abre tu sobre?');
assert.equal(r.tipo, 'cupo');
console.log('✔ límite total del día');

// 11. Otro origen y formato no JSON.
let req = new Request('https://hbtdata.es/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://otra.web' }, body: '{"pregunta":"hola"}' });
assert.equal((await onRequestPost({ env, request: req })).status, 403);
req = new Request('https://hbtdata.es/api/chat', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'hola' });
assert.equal((await onRequestPost({ env, request: req })).status, 415);
console.log('✔ solo desde la propia web y en JSON');

// 12. ?probar= solo con ADMIN.
req = new Request('https://hbtdata.es/api/chat?probar=precio%20web');
assert.equal((await onRequestGet({ env, request: req })).status, 401);
req = new Request('https://hbtdata.es/api/chat?probar=precio%20web', { headers: { authorization: 'Bearer clave-de-pruebas-larga-123' } });
const p = await (await onRequestGet({ env, request: req })).json();
assert.equal(p.resultados.length, 8);
console.log('✔ ?probar= con ADMIN');

console.log('\nTodo bien.');
