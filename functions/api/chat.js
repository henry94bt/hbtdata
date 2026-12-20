// /api/chat  POST { pregunta, historial, idioma } → { respuesta, fuentes, tipo, contacto }
// Chat de la web: responde solo con lo que pone en hbtdata.es. Ver servidor/chat.js y servidor/LEEME-chat.md.
// GET /api/chat?probar=… (con Authorization: Bearer <ADMIN>) enseña el parecido de cada trozo, para calibrar el umbral.
import { responde, prueba } from '../../servidor/chat.js';
import { json, Fallo } from '../../servidor/juegos.js';

async function seguro(c, fn) {
  try {
    return await fn(c);
  } catch (e) {
    if (e instanceof Fallo) return json({ error: e.message }, e.estado);
    console.error(e && e.stack ? e.stack : e);
    return json({ error: 'El chat no está disponible ahora mismo.' }, 503);
  }
}

export const onRequestPost = (c) => seguro(c, responde);
export const onRequestGet = (c) => seguro(c, prueba);
