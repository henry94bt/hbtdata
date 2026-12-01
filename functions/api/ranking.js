// /api/ranking?juego=…&periodo=dia|semana[&fecha=AAAA-MM-DD]   (X-Codigo opcional para saber tu puesto)
import { maneja, json, Fallo, JUEGOS, fechaCanaria, jugadorDe, ranking } from '../../servidor/juegos.js';

export const onRequestGet = (c) => maneja(c, async ({ env, request }) => {
  const q = new URL(request.url).searchParams;
  const juego = q.get('juego'), periodo = q.get('periodo') === 'semana' ? 'semana' : 'dia';
  if (!JUEGOS[juego]) throw new Fallo(400, 'Juego desconocido.');
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(q.get('fecha') || '') ? q.get('fecha') : fechaCanaria();
  return json(await ranking(env, juego, periodo, fecha, await jugadorDe(c)));
});
