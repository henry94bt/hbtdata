// /api/admin  (solo para Henry; cabecera Authorization: Bearer <ADMIN>)
//   GET  ?ver=avisos[&estado=nuevo|visto|arreglado|descartado|todos]   avisos de fallos
//   GET  ?ver=cifras[&detalle=1]                                        jugadores y partidas de hoy, ayer y la semana
//   POST { accion: 'aviso', id, estado, nota }                          cambia el estado de un aviso
//   POST { accion: 'ocultar' | 'mostrar', alias }                       saca o devuelve un alias del ranking
import { maneja, json, cuerpo, Fallo, bd, compruebaAdmin, fechaCanaria, sumaDias, semanaDe, texto, JUEGOS } from '../../servidor/juegos.js';
import { normaliza } from '../../servidor/alias.js';

const ESTADOS = ['nuevo', 'visto', 'arreglado', 'descartado'];

export const onRequestGet = (c) => maneja(c, async ({ env, request }) => {
  await compruebaAdmin(c);
  const db = await bd(env);
  const q = new URL(request.url).searchParams;
  if (q.get('ver') === 'cifras') {
    const hoy = fechaCanaria(), ayer = sumaDias(hoy, -1), semana = semanaDe(hoy);
    // Lo barato siempre (contadores); lo que recorre la tabla de partidas, solo si se pide (&detalle=1).
    const detalle = q.get('detalle') === '1';
    const [jug, porJuego, porDia, vuelven, avisos] = await db.batch([
      db.prepare('SELECT COUNT(*) AS total, SUM(creado >= ?) AS nuevos_hoy FROM jugadores').bind(new Date(Date.now() - 864e5).toISOString()),
      db.prepare(`SELECT juego, periodo, clave, n FROM conteos WHERE (periodo = 'dia' AND clave IN (?, ?)) OR (periodo = 'semana' AND clave = ?)`).bind(hoy, ayer, semana),
      detalle ? db.prepare(`SELECT fecha, COUNT(DISTINCT jugador) AS jugadores, COUNT(*) AS partidas FROM partidas WHERE fecha >= ? GROUP BY fecha ORDER BY fecha DESC`).bind(sumaDias(hoy, -13)) : db.prepare('SELECT 1 WHERE 0'),
      detalle ? db.prepare(`SELECT COUNT(DISTINCT a.jugador) AS ayer, COUNT(DISTINCT b.jugador) AS vuelven FROM partidas a
                  LEFT JOIN partidas b ON b.jugador = a.jugador AND b.fecha = ? WHERE a.fecha = ?`).bind(hoy, ayer) : db.prepare('SELECT 1 WHERE 0'),
      db.prepare(`SELECT estado, COUNT(*) AS n FROM avisos GROUP BY estado`),
    ]);
    return json({ hoy, ayer, semana, detalle, jugadores: jug.results[0], conteos: porJuego.results, dias: porDia.results, vuelta: vuelven.results[0] || null, avisos: avisos.results, juegos: Object.keys(JUEGOS) });
  }
  const estado = q.get('estado') || 'nuevo';
  const sql = estado === 'todos' ? 'SELECT * FROM avisos ORDER BY id DESC LIMIT 200' : 'SELECT * FROM avisos WHERE estado = ? ORDER BY id DESC LIMIT 200';
  const st = db.prepare(sql);
  const r = await (estado === 'todos' ? st : st.bind(estado)).all();
  return json({ avisos: r.results });
});

export const onRequestPost = (c) => maneja(c, async ({ env, request }) => {
  await compruebaAdmin(c);
  const db = await bd(env);
  const d = await cuerpo(request, 4000);
  if (d.accion === 'aviso') {
    if (!ESTADOS.includes(d.estado)) throw new Fallo(400, 'Estado desconocido.');
    await db.prepare('UPDATE avisos SET estado = ?, nota = ? WHERE id = ?').bind(d.estado, texto(d.nota, 500) || null, Number(d.id) | 0).run();
    return json({ ok: true });
  }
  if (d.accion === 'ocultar' || d.accion === 'mostrar') {
    const n = normaliza(String(d.alias || '')).replace(/[^a-z0-9ñ]/g, '');
    const j = await db.prepare('SELECT id, alias FROM jugadores WHERE alias_norm = ?').bind(n).first();
    if (!j) throw new Fallo(404, 'No hay ningún jugador con ese alias.');
    const v = d.accion === 'ocultar' ? 1 : 0;
    await db.batch([
      db.prepare('UPDATE jugadores SET oculto = ? WHERE id = ?').bind(v, j.id),
      db.prepare('UPDATE totales SET oculto = ? WHERE jugador = ?').bind(v, j.id),
    ]);
    return json({ ok: true, alias: j.alias, oculto: !!v, nota: 'El ranking en caché tarda hasta 30 segundos en cambiar.' });
  }
  throw new Fallo(400, 'Acción desconocida.');
});
