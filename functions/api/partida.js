// /api/partida  POST { juego, token, respuestas }  con X-Codigo
// Corrige en el servidor (el navegador nunca dice su puntuación), guarda una partida por jugador, juego y día,
// y devuelve el resultado con el puesto de hoy y de la semana y la racha.
import { maneja, json, cuerpo, Fallo, JUEGOS, compruebaReto, retoDelDia, datos, puntua, jugadorDe, limite, bd, guardaPartida, rankingTrasPartida, numeroReto, general } from '../../servidor/juegos.js';

export const onRequestPost = (c) => maneja(c, async ({ env, request }) => {
  const { juego, token, respuestas } = await cuerpo(request);
  if (!Object.prototype.hasOwnProperty.call(JUEGOS, juego)) throw new Fallo(400, 'Juego desconocido.');
  const { fecha, ms } = await compruebaReto(env, token, juego);
  const db = await bd(env);
  const j = await jugadorDe(c, db);
  if (!j) throw new Fallo(401, 'Necesitas un alias para entrar en el ranking.');
  const ids = await retoDelDia(c, juego, fecha);
  const r = puntua(juego, await datos(c, juego), ids, respuestas);
  if (ms < JUEGOS[juego].minMs || (juego === 'mas-o-menos' && ms < r.puntos * 500)) throw new Fallo(400, 'Demasiado rápido para ser verdad.');
  await limite(c, db, 'partida-' + juego, 40);
  const racha = await guardaPartida(db, j, juego, fecha, r.puntos, ms, r.detalle);
  const { dia, semana } = await rankingTrasPartida(c, juego, fecha, j);
  let gen = null;
  try { gen = (await general(c, 'dia', fecha, j)).yo; } catch { gen = null; }     // si falla, no estropea el guardado
  return json({ juego, fecha, numero: numeroReto(fecha), puntos: r.puntos, max: r.max, detalle: r.detalle, ms, dia, semana,
    racha: racha ? racha.racha : 1, mejor: racha ? racha.mejor : 1, general: gen }, 201);
});
