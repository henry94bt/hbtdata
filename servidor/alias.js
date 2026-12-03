// Comprobación de alias del ranking de los juegos.
// Regla de hbtdata: nada de insultos ni de política. Si algo se cuela, se oculta a mano en D1:
//   UPDATE jugadores SET oculto = 1 WHERE alias = '…';

// Trozos que no pueden aparecer en ninguna parte del alias (ya normalizado: sin tildes, sin espacios, sin números-letra).
const PROHIBIDO_DENTRO = [
  'puta', 'puto', 'putit', 'putero', 'putera', 'hijoput', 'hdp', 'mierd', 'gilipoll', 'cabron', 'maricon', 'mariquit', 'polla', 'zorra', 'follar',
  'follame', 'subnormal', 'retrasad', 'mongol', 'malparid', 'cagon', 'pendej', 'verga', 'chocho', 'pajer', 'cipote', 'jodet',
  'nazi', 'hitler', 'negrata', 'sudaca', 'panchit', 'franquis', 'facha', 'rojer', 'perroflaut', 'abascal', 'feijoo', 'ayuso',
  'puigdemont', 'pedrosanchez', 'perrosanchez', 'rajoy', 'zapatero', 'yolandadiaz', 'pabloiglesias', 'psoe', 'podemos',
  'ciudadanos', 'coalicioncanaria', 'nuevacanarias', 'elecciones', 'admin', 'hbtdata', 'moderador',
];
// Palabras sueltas prohibidas (solo si son una palabra entera del alias).
const PROHIBIDO_PALABRA = ['pp', 'vox', 'sumar', 'cc', 'nc', 'ccpnc', 'cs', 'coño', 'cono', 'culo', 'moro', 'marica', 'bollera', 'puta'];

// Palabras inocentes que contienen un trozo prohibido (computadora, disputa…): se quitan antes de comprobar.
const INOCENTES = ['computa', 'disputa', 'reputa', 'imputa', 'cumputa'];

const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };

export function normaliza(alias) {
  return String(alias).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[013457@$]/g, (c) => LEET[c]);
}

// Devuelve { alias, norma } o lanza un mensaje para el jugador.
export function compruebaAlias(entrada) {
  const alias = String(entrada || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (alias.length < 3 || alias.length > 20) return { error: 'El alias tiene que tener entre 3 y 20 caracteres.' };
  if (!/^[\p{Script=Latin}\p{M}\p{N} _.\-]+$/u.test(alias)) return { error: 'Usa solo letras (también con tilde o ñ), números, espacios, puntos, guiones o guiones bajos.' };
  if (!/\p{L}/u.test(alias)) return { error: 'El alias tiene que llevar alguna letra.' };
  const n = normaliza(alias);
  if (n.replace(/[^a-z0-9ñ]/g, '').length < 3) return { error: 'El alias tiene que tener al menos 3 letras o números.' };
  const pegado = INOCENTES.reduce((t, w) => t.split(w).join('·'), n.replace(/[^a-zñ]/g, ''));
  const palabras = n.split(/[^a-zñ0-9]+/).filter(Boolean);
  if (PROHIBIDO_DENTRO.some((p) => pegado.includes(p)) || palabras.some((p) => PROHIBIDO_PALABRA.includes(p))) {
    return { error: 'Ese alias no vale. Nada de insultos ni de política: elige otro.' };
  }
  return { alias, norma: n.replace(/[^a-z0-9ñ]/g, '') };
}
