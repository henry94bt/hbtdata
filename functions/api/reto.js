// /api/reto?juego=test|donde-esta|mas-o-menos
// El reto de hoy: los mismos identificadores para todo el mundo, en el mismo orden, y una firma con la hora de inicio.
// Con X-Codigo dice además si ese jugador ya lo jugó hoy.
import { maneja, json, Fallo, JUEGOS, fechaCanaria, retoDelDia, firmaReto, jugadorDe } from '../../servidor/juegos.js';

export const onRequestGet = (c) => maneja(c, async ({ env, request }) => {
  const juego = new URL(request.url).searchParams.get('juego');
  if (!JUEGOS[juego]) throw new Fallo(400, 'Juego desconocido.');
  const fecha = fechaCanaria();
  const j = await jugadorDe(c);
  let jugado = null;
  if (j) {
    jugado = await env.DB.prepare('SELECT puntos, ms, detalle FROM partidas WHERE jugador = ? AND juego = ? AND fecha = ?').bind(j.id, juego, fecha).first();
    if (jugado) jugado.detalle = jugado.detalle ? JSON.parse(jugado.detalle) : null;
  }
  return json({ juego, fecha, ids: await retoDelDia(c, juego, fecha), token: await firmaReto(env, juego, fecha), jugado, alias: j ? j.alias : null });
});
