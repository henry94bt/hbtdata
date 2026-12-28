// Respuestas preparadas del chat: lo que más pregunta un cliente se contesta siempre igual,
// con el texto de la web y sin llamar a la IA (no gasta cupo y no improvisa).
// Se mira en orden: gana la primera que encaje. Si ninguna encaja, responde la IA con el contexto de la web.
// Para cambiar una respuesta, edita el texto aquí. No pongas precios ni plazos que Henry no haya decidido.

export const RESPUESTAS = [
  {
    id: 'chat',
    es: /\b(chat(bot)?|asistente)\b.*\b(mi|tu|una|para)\b.*\b(web|p[aá]gina|negocio|empresa|tienda|restaurante)|\b(montar|hacer|poner|tener)\b.*\b(un )?(chat|chatbot|asistente)\b|\bun (chat|chatbot|asistente) (as[ií]|como este|igual)\b/i,
    en: /\b(chat(bot)?|assistant)\b.*\b(my|your|a)\b.*\b(site|website|page|business)|\b(build|make|add|get)\b.*\b(a )?(chat|chatbot|assistant)\b/i,
    textos: {
      es: 'Sí. Este chat lo ha montado Henry y puede hacer uno igual para la web de tu negocio: responde solo con tu información (servicios, carta, horarios, preguntas frecuentes), no guarda las conversaciones y te avisa cuando alguien quiere contratar. El precio y el plazo te los da por escrito antes de empezar. Cuéntale tu negocio en el formulario y te contesta con una propuesta sin compromiso.',
      en: 'Yes. Henry built this chat and can build one like it for your business website: it only answers with your own information (services, menu, opening hours, FAQ), it does not store conversations and it points people to you when they want to hire. Price and timing are given in writing before starting. Tell him about your business through the contact form and he will reply with a no-obligation proposal.',
    },
    fuente: { url: '/webs/#procesos', titulo: 'Procesos con IA' },
  },
  {
    id: 'precio',
    es: /\b(cu[aá]nto (me )?(cuesta|cuestan|vale|valen|cobras|cobra|sale|saldr[ií]a|costar[ií]a)|precios?|presupuestos?|tarifas?|coste|caro|barato)\b/i,
    en: /\b(how much|price|prices|pricing|cost|costs|quote|rates?|expensive|cheap)\b/i,
    textos: {
      es: 'Depende de cuántas páginas o procesos sean y de lo que tengan que hacer, así que no hay una tarifa fija. Henry te da el precio por escrito antes de empezar y sin compromiso. Cuéntale qué necesitas en el formulario de contacto (con lo básico le vale) y te contesta con una propuesta.',
      en: 'It depends on how many pages or processes are involved and what they need to do, so there is no fixed rate. Henry gives you the price in writing before starting, with no obligation. Tell him what you need through the contact form and he will reply with a proposal.',
    },
    fuente: { url: '/webs/#dudas', titulo: 'Dudas frecuentes' },
  },
  {
    id: 'plazo',
    es: /\b(cu[aá]nto (tiempo )?(se )?(tarda|tardas|tardar[ií]as?|lleva)|plazos?|cu[aá]ndo (estar[ií]a|estar[aá]|la tendr[ií]a)|en cu[aá]nto tiempo|fecha de entrega)\b/i,
    en: /\b(how long|timeline|turnaround|deadline|when (would|will) it be ready)\b/i,
    textos: {
      es: 'Depende del tamaño y de lo rápido que estén los textos, las fotos o los datos. En la propuesta que te manda Henry va una fecha de entrega por escrito, para que no haya sorpresas.',
      en: 'It depends on the size and on how quickly the texts, photos or data are ready. The proposal Henry sends you includes a delivery date in writing.',
    },
    fuente: { url: '/webs/#dudas', titulo: 'Dudas frecuentes' },
  },
  {
    id: 'zona',
    es: /\b(otras? islas?|tenerife|lanzarote|fuerteventura|la palma|la gomera|el hierro|solo en gran canaria|en remoto|a distancia|pen[ií]nsula|d[oó]nde trabajas|de d[oó]nde eres)\b/i,
    en: /\b(other islands?|tenerife|lanzarote|fuerteventura|remote(ly)?|where are you based|outside gran canaria)\b/i,
    textos: {
      es: 'Henry es de Las Palmas de Gran Canaria, pero trabaja con negocios de cualquier isla y en remoto. Si estás cerca, también se pueden ver en persona.',
      en: 'Henry is based in Las Palmas de Gran Canaria, but he works with businesses on any island and remotely. If you are nearby, you can also meet in person.',
    },
    fuente: { url: '/webs/#dudas', titulo: 'Dudas frecuentes' },
  },
  {
    id: 'ingles',
    es: /\bingl[eé]s\b/i,
    en: /\b(spanish|bilingual|in english)\b/i,
    textos: {
      es: 'Sí. Henry habla inglés como nativo, así que la versión inglesa la escribe él, no una traducción automática. Va muy bien para apartamentos vacacionales, restaurantes o cualquier negocio con clientes de fuera.',
      en: 'Yes. Henry is a native speaker of both English and Spanish, so he writes both versions himself, no machine translation. It works especially well for holiday rentals, restaurants or any business with visitors from abroad.',
    },
    fuente: { url: '/webs/#dudas', titulo: 'Dudas frecuentes' },
  },
  {
    id: 'google',
    es: /\b(google|seo|posicionamiento|salir (el )?primero|buscadores)\b/i,
    en: /\b(google|seo|search engines?|rank(ing)?)\b/i,
    textos: {
      es: 'La web sale preparada para que Google la entienda y Henry la deja dada de alta en sus herramientas. Nadie puede prometer el primer puesto, pero sí medir cómo vas y mejorar mes a mes.',
      en: 'The site is built so Google understands it, and Henry registers it in Google’s tools. Nobody can promise the top spot, but progress can be measured and improved month by month.',
    },
    fuente: { url: '/webs/#dudas', titulo: 'Dudas frecuentes' },
  },
  {
    id: 'dominio',
    es: /\b(dominio|hosting|alojamiento|servidor)\b/i,
    en: /\b(domain|hosting)\b/i,
    textos: {
      es: 'Sí, Henry te ayuda a contratar el dominio y el alojamiento a tu nombre, para que sean tuyos aunque algún día dejen de trabajar juntos.',
      en: 'Yes, Henry helps you register the domain and hosting in your own name, so they stay yours even if you stop working together one day.',
    },
    fuente: { url: '/webs/#dudas', titulo: 'Dudas frecuentes' },
  },
  {
    id: 'mantenimiento',
    es: /\b(mantenimiento|mantener la web|cambios (despu[eé]s|m[aá]s adelante)|actualizar la web|cambiar (el horario|la carta))\b/i,
    en: /\b(maintenance|updates? after|keep (it|the site) updated)\b/i,
    textos: {
      es: 'Después de publicar, hay dos formas: puntual (le pides un cambio y te dice lo que cuesta antes de hacerlo) o mensual (Henry se ocupa de los cambios del mes, las copias de seguridad y un informe de visitas).',
      en: 'After launch there are two options: one-off (you ask for a change and he tells you the cost first) or monthly (Henry handles the month’s changes, backups and a visits report).',
    },
    fuente: { url: '/webs/#mantenimiento', titulo: 'Mantenimiento' },
  },
  {
    id: 'proceso',
    es: /\b(c[oó]mo (trabajas|se trabaja|funciona (esto|el proceso)|es el proceso|empezamos)|qu[eé] pasos|por d[oó]nde empiezo)\b/i,
    en: /\b(how do you work|what('s| is) the process|how does it work|how do we start)\b/i,
    textos: {
      es: 'Es sencillo: le cuentas qué necesitas (por correo, Instagram o el formulario), Henry mira cómo trabajas antes de proponer nada, te manda un plan por escrito con lo que incluye, el precio y la fecha, lo construye y lo prueban juntos, y al ponerlo en marcha se mide si te ahorra tiempo o te trae clientes.',
      en: 'It is simple: you tell Henry what you need (email, Instagram or the form), he looks at how you work before proposing anything, sends a written plan with scope, price and date, builds it and tests it with you, and once it is live you measure whether it saves time or brings customers.',
    },
    fuente: { url: '/webs/#como-trabajo', titulo: 'Cómo trabajo' },
  },
  {
    id: 'contacto',
    es: /\b(contactar|contacto|hablar con henry|tu (correo|email|tel[eé]fono|whatsapp)|c[oó]mo te (escribo|contacto|localizo)|reuni[oó]n|llamada)\b/i,
    en: /\b(contact|get in touch|email you|phone|call|meeting)\b/i,
    textos: {
      es: 'Lo más rápido es el formulario de contacto de /webs/: eliges qué necesitas y se abre tu correo con el mensaje ya escrito. También puedes escribirle a hbtdataanalyst@gmail.com o por Instagram (@hbtdata).',
      en: 'The quickest way is the contact form on /webs/: pick what you need and your email app opens with the message ready. You can also email hbtdataanalyst@gmail.com or message @hbtdata on Instagram.',
    },
    fuente: { url: '/webs/#contacto', titulo: 'Contacto' },
  },
];

// Si la pregunta va de otra cosa de la web (gasolina, vivienda, juegos…), no se usa ninguna preparada:
// «¿cuánto cuesta la gasolina en Tenerife?» no es una pregunta de precio de una web.
const OTRO_TEMA = /gasolin|di[eé]sel|carburante|vivienda|alquiler|juego|reto del d[ií]a|\btest\b|guagua|canarismo|ranking|petrol|fuel|housing|rental|game/i;

// Devuelve la respuesta preparada que encaja con la pregunta, o null.
export function preparada(pregunta, idioma) {
  if (OTRO_TEMA.test(pregunta)) return null;
  for (const r of RESPUESTAS) {
    if (r[idioma] && r[idioma].test(pregunta)) return r;
  }
  return null;
}
