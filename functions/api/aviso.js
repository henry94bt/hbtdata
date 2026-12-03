// /api/aviso  POST { tipo: 'manual'|'auto', juego, pagina, texto, contexto }
// Botón «Avisar de un fallo» de los juegos (manual) y errores de JavaScript de los juegos (auto).
// Guarda lo escrito, la página, el juego y un resumen del aparato (p. ej. «iPhone · Safari»). Nada más.
import { maneja, json, cuerpo, Fallo, JUEGOS, limite, bd, jugadorDe, navegadorDe, texto } from '../../servidor/juegos.js';

export const onRequestPost = (c) => maneja(c, async ({ env, request }) => {
  const d = await cuerpo(request, 6000);
  const tipo = d.tipo === 'auto' ? 'auto' : 'manual';
  const escrito = texto(d.texto, tipo === 'auto' ? 600 : 1500);
  if (tipo === 'manual' && escrito.length < 3) throw new Fallo(400, 'Cuéntanos un poco qué pasó.');
  if (!escrito) throw new Fallo(400, 'Aviso vacío.');
  const juego = Object.prototype.hasOwnProperty.call(JUEGOS, d.juego) ? d.juego : null;
  const pagina = texto(d.pagina, 120).replace(/[?#].*$/, '');
  const db = await bd(env);
  await limite(c, db, 'aviso-' + tipo, tipo === 'auto' ? 10 : 15);
  let alias = null;
  try { const j = await jugadorDe(c, db); alias = j ? j.alias : null; } catch { alias = null; }
  const r = await db.prepare('INSERT INTO avisos (creado, tipo, juego, pagina, texto, contexto, navegador, alias) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
    .bind(new Date().toISOString(), tipo, juego, pagina, escrito, texto(d.contexto, 600) || null,
      navegadorDe(request.headers.get('user-agent')) + (Number(d.ancho) > 0 ? ' · ' + Math.round(Number(d.ancho)) + ' px' : ''), alias).first();
  return json({ ok: true, id: r.id }, 201);
});
