// /api/record  ·  juegos sin reto diario, en los que cuenta tu mejor partida (¿Y la guagua?)
//   GET  ?juego=red-guagua              las dos tablas: la semana y la de siempre (X-Codigo opcional para saber tu puesto)
//   GET  ?juego=red-guagua&empieza=1    firma con la hora de inicio. No necesita la base de datos
//   POST { juego, token, puntos, segundos }  con X-Codigo: guarda la partida si mejora tu récord
//   En las contrarreloj (carrera-canteras) no hay puntos: se manda { juego, token, segundos } y gana el menor tiempo (ms)
// Aquí la puntuación la dice el navegador (la partida ocurre entera en él): el servidor solo comprueba que sea posible.
import { maneja, json, cuerpo, Fallo, RECORDS, firmaReto, compruebaReto, compruebaRecord, compruebaTiempo, puntosTiempo, guardaRecord, rankingRecord, jugadorDe, limite, bd, fechaCanaria } from '../../servidor/juegos.js';

const conocido = (juego) => { if (!Object.prototype.hasOwnProperty.call(RECORDS, juego)) throw new Fallo(400, 'Juego desconocido.'); };

export const onRequestGet = (c) => maneja(c, async ({ env, request }) => {
  const q = new URL(request.url).searchParams, juego = q.get('juego');
  conocido(juego);
  if (q.get('empieza') === '1') return json({ juego, token: await firmaReto(env, juego, fechaCanaria()) });
  return json(await rankingRecord(c, juego, fechaCanaria(), await jugadorDe(c, await bd(env))));
});

export const onRequestPost = (c) => maneja(c, async ({ env, request }) => {
  const { juego, token, puntos: dichos, segundos } = await cuerpo(request, 2000);
  conocido(juego);
  const { ms } = await compruebaReto(env, token, juego, RECORDS[juego].duracionMax);
  const reloj = RECORDS[juego].tiempo;
  if (reloj) compruebaTiempo(juego, segundos, ms); else compruebaRecord(juego, dichos, segundos, ms);
  const puntos = reloj ? puntosTiempo(segundos) : dichos;
  const db = await bd(env);
  const j = await jugadorDe(c, db);
  if (!j) throw new Fallo(401, 'Necesitas un alias para entrar en el ranking.');
  await limite(c, db, 'record-' + juego, 200);
  const fecha = fechaCanaria();                    // cuenta para la semana en que termina la partida
  await guardaRecord(db, j, juego, fecha, puntos, Math.round(segundos * 1000));
  return json(await rankingRecord(c, juego, fecha, j, { fresca: true }), 201);
});
