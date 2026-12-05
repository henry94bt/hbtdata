// /api/ranking?juego=…&periodo=dia|semana[&fecha=AAAA-MM-DD]   (X-Codigo opcional para saber tu puesto)
// /api/ranking?juego=todos[&periodo=…]   los cinco juegos y la general de una vez, sin puesto propio (portada de /juegos/)
// /api/ranking?juego=general&periodo=dia|semana   clasificación general (puntos por puesto en cada juego)
import { maneja, json, Fallo, JUEGOS, fechaCanaria, esFecha, jugadorDe, ranking, bd, semanaDe, numeroReto, numeroSemana, publica, general } from '../../servidor/juegos.js';

export const onRequestGet = (c) => maneja(c, async ({ env, request }) => {
  const q = new URL(request.url).searchParams;
  const juego = q.get('juego'), periodo = q.get('periodo') === 'semana' ? 'semana' : 'dia';
  const fecha = esFecha(q.get('fecha')) ? q.get('fecha') : fechaCanaria();
  if (juego === 'todos') {
    const semana = semanaDe(fecha), clave = periodo === 'semana' ? semana : fecha;
    const nombres = Object.keys(JUEGOS);
    const tablas = await Promise.all(nombres.map((n) => publica(c, n, periodo, clave)));
    const juegos = {};
    nombres.forEach((n, i) => { juegos[n] = { total: tablas[i].total, top: tablas[i].top.map((f, k) => ({ puesto: k + 1, alias: f.alias, puntos: f.puntos, ms: f.ms, dias: f.dias })) }; });
    const g = await general(c, periodo, fecha, null);
    juegos.general = { total: g.total, top: g.top };
    return json({ periodo, fecha, semana, numero: numeroReto(fecha), numeroSemana: numeroSemana(semana), juegos }, 200, { 'cache-control': 'public, max-age=20' });
  }
  if (juego === 'general') {
    const jugador = q.get('yo') === '0' ? null : await jugadorDe(c, await bd(env));
    return json(await general(c, periodo, fecha, jugador));
  }
  if (!Object.prototype.hasOwnProperty.call(JUEGOS, juego)) throw new Fallo(400, 'Juego desconocido.');
  const jugador = q.get('yo') === '0' ? null : await jugadorDe(c, await bd(env));
  return json(await ranking(c, juego, periodo, fecha, jugador));
});
