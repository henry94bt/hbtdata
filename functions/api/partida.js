// /api/partida  POST { juego, token, respuestas }  con X-Codigo
// Corrige en el servidor (el navegador nunca dice su puntuación), guarda una partida por jugador, juego y día,
// y devuelve el resultado con el puesto de hoy y de la semana.
import { maneja, json, cuerpo, Fallo, JUEGOS, compruebaReto, retoDelDia, datos, puntua, semanaDe, jugadorDe, limite, ranking } from '../../servidor/juegos.js';

export const onRequestPost = (c) => maneja(c, async ({ env, request }) => {
  const { juego, token, respuestas } = await cuerpo(request);
  if (!JUEGOS[juego]) throw new Fallo(400, 'Juego desconocido.');
  const j = await jugadorDe(c);
  if (!j) throw new Fallo(401, 'Necesitas un alias para entrar en el ranking.');
  const { fecha, ms } = await compruebaReto(env, token, juego);
  const ids = await retoDelDia(c, juego, fecha);
  const r = puntua(juego, await datos(c, juego), ids, respuestas || {});
  if (ms < JUEGOS[juego].minMs || (juego === 'mas-o-menos' && ms < r.puntos * 500)) throw new Fallo(400, 'Demasiado rápido para ser verdad.');
  const ya = await env.DB.prepare('SELECT 1 FROM partidas WHERE jugador = ? AND juego = ? AND fecha = ?').bind(j.id, juego, fecha).first();
  if (ya) throw new Fallo(409, 'Ya jugaste el reto de hoy. Mañana hay otro.');
  await limite(c, 'partida-' + juego, 40);
  await env.DB.prepare('INSERT INTO partidas (jugador, juego, fecha, semana, puntos, ms, detalle, creado) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(j.id, juego, fecha, semanaDe(fecha), r.puntos, ms, r.detalle ? JSON.stringify(r.detalle) : null, new Date().toISOString()).run();
  const [dia, semana] = await Promise.all([ranking(env, juego, 'dia', fecha, j), ranking(env, juego, 'semana', fecha, j)]);
  return json({ juego, fecha, puntos: r.puntos, max: r.max, detalle: r.detalle, ms, dia, semana }, 201);
});
