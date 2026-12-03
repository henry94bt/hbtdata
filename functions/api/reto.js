// /api/reto?juego=…
// El reto de hoy: los mismos identificadores para todo el mundo, en el mismo orden, y una firma con la hora de inicio.
// No necesita la base de datos: si D1 falla, el reto se juega igual (ranking: false) y se guarda más tarde.
// Con X-Codigo dice además si ese jugador ya lo jugó hoy y cuál es su racha.
import { maneja, json, Fallo, JUEGOS, fechaCanaria, retoDelDia, firmaReto, jugadorDe, bd, numeroReto, rachaActual } from '../../servidor/juegos.js';

export const onRequestGet = (c) => maneja(c, async ({ env, request }) => {
  const juego = new URL(request.url).searchParams.get('juego');
  if (!Object.prototype.hasOwnProperty.call(JUEGOS, juego)) throw new Fallo(400, 'Juego desconocido.');
  const fecha = fechaCanaria();
  const respuesta = { juego, fecha, numero: numeroReto(fecha), ids: await retoDelDia(c, juego, fecha), token: await firmaReto(env, juego, fecha), jugado: null, alias: null, racha: 0, ranking: true };
  try {
    const db = await bd(env);
    const j = await jugadorDe(c, db);
    if (j) {
      const p = await db.prepare('SELECT puntos, ms, detalle FROM partidas WHERE jugador = ? AND juego = ? AND fecha = ?').bind(j.id, juego, fecha).first();
      if (p) respuesta.jugado = { puntos: p.puntos, ms: p.ms, detalle: p.detalle ? JSON.parse(p.detalle) : null };
      respuesta.alias = j.alias;
      Object.assign(respuesta, rachaActual(j, fecha));
    }
  } catch (e) {
    if (!(e instanceof Fallo)) console.error(e && e.stack ? e.stack : e);
    respuesta.ranking = false;
  }
  return json(respuesta);
});
