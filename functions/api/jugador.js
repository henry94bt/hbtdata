// /api/jugador
//   POST { alias }     → crea un jugador. Devuelve { alias, codigo }. El código solo lo guarda el navegador.
//   GET  (X-Codigo)    → { alias, racha, mejor } del jugador de ese código (sirve para recuperarlo en otro móvil).
import { maneja, json, cuerpo, Fallo, nuevoCodigo, sha256, jugadorDe, limite, bd, fechaCanaria, rachaActual } from '../../servidor/juegos.js';
import { compruebaAlias } from '../../servidor/alias.js';

export const onRequestGet = (c) => maneja(c, async ({ env }) => {
  const db = await bd(env);
  await limite(c, db, 'consulta', 300);        // probar códigos a ciegas no sirve (80 bits), pero así no gasta lecturas
  const j = await jugadorDe(c, db);
  if (!j) throw new Fallo(404, 'Ese código no existe. Revisa que esté bien copiado.');
  const r = rachaActual(j, fechaCanaria());
  return json({ alias: j.alias, racha: r.racha, mejor: r.mejor });
});

export const onRequestPost = (c) => maneja(c, async ({ env, request }) => {
  const { alias: entrada } = await cuerpo(request, 500);
  const r = compruebaAlias(entrada);
  if (r.error) throw new Fallo(400, r.error);
  const db = await bd(env);
  const ocupado = await db.prepare('SELECT 1 FROM jugadores WHERE alias_norm = ?').bind(r.norma).first();
  if (ocupado) throw new Fallo(409, 'Ese alias ya lo tiene otra persona. Prueba con otro.');
  await limite(c, db, 'alias', 20);              // alto a propósito: en datos móviles muchas personas comparten IP
  const codigo = nuevoCodigo();
  try {
    await db.prepare('INSERT INTO jugadores (id, alias, alias_norm, codigo_hash, creado) VALUES (?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), r.alias, r.norma, await sha256('codigo:' + codigo), new Date().toISOString()).run();
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw new Fallo(409, 'Ese alias ya lo tiene otra persona. Prueba con otro.');
    throw e;
  }
  return json({ alias: r.alias, codigo }, 201);
});
