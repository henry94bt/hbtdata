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
      es: 'Sí. Este chat lo ha montado Henry y puede hacer uno igual para la web de tu negocio: responde solo con tu información (servicios, carta, horarios, preguntas frecuentes), no guarda las conversaciones y manda a tu formulario de contacto a quien quiere contratar. El precio y el plazo te los da por escrito antes de empezar. Cuéntale tu negocio en el formulario y te contesta con una propuesta sin compromiso.',
      en: 'Yes. Henry built this chat and can build one like it for your business website: it only answers with your own information (services, menu, opening hours, FAQ), it does not store conversations and it points people to you when they want to hire. Price and timing are given in writing before starting. Tell him about your business through the contact form and he will reply with a no-obligation proposal.',
    },
    fuente: { url: '/webs/#procesos', titulo: 'Procesos con IA' },
  },
  {
    id: 'empleo',
    es: /\b(oferta de (trabajo|empleo)|contratarte como|puesto de|vacante|curr[ií]culum|\bcv\b|experiencia (laboral|profesional)|d[oó]nde (has trabajado|trabajas ahora|trabaja)|est[aá]s? (disponible|buscando trabajo)|perfil profesional|recruit)/i,
    en: /\b(job offer|job opening|position|vacancy|resume|\bcv\b|work experience|where (do|did) you work|available for (work|hire)|recruit)/i,
    textos: {
      es: 'Henry es analista de datos (ADE en la ULPGC y Máster en Big Data & Analytics en INESDI). Trabaja con Python, SQL y Power BI en análisis, automatización de informes y dashboards; ha pasado por Salescaling y The Wise Dreams y hoy trabaja en una agencia de comunicación de Gran Canaria. Para una oferta de trabajo, escríbele a hbtdataanalyst@gmail.com o por LinkedIn. El CV completo está en LinkedIn.',
      en: 'Henry is a data analyst (Business degree from ULPGC and a Master’s in Big Data & Analytics from INESDI). He works with Python, SQL and Power BI on analysis, report automation and dashboards; he has worked at Salescaling and The Wise Dreams and is currently at a communications agency in Gran Canaria. For a job offer, email hbtdataanalyst@gmail.com or message him on LinkedIn, where his full CV is.',
    },
    fuente: { url: '/#sobre-mi', titulo: 'Sobre Henry' },
    contacto: false,
  },
  {
    id: 'rediseno',
    es: /\b(ya tengo (una )?(web|p[aá]gina)|redise[nñ]|renovar (mi|la) web|mi web (es )?(vieja|antigua|lenta|de hace)|mejorar mi web|arreglar mi web)/i,
    en: /\b(already have a (web)?site|redesign|revamp|my (web)?site is (old|slow|outdated)|improve my (web)?site)/i,
    textos: {
      es: 'Sí. Henry puede renovar la web que ya tienes: más rápida, más clara y bien hecha para el móvil. Mantienes tu dominio, los textos se revisan contigo y no pierdes lo que ya tienes ganado en Google. Pásale el enlace de tu web en el formulario y te dice qué cambiaría.',
      en: 'Yes. Henry can renew the site you already have: faster, clearer and properly built for mobile. You keep your domain, the texts are reviewed with you and you do not lose what you already rank for on Google. Send him your site’s link through the contact form and he will tell you what he would change.',
    },
    fuente: { url: '/webs/#servicios', titulo: 'Servicios' },
  },
  {
    id: 'landing',
    es: /\b(landing|p[aá]gina (para|de) (una )?(campa[nñ]a|oferta|evento|curso|lanzamiento)|una sola p[aá]gina|p[aá]gina para anuncios)/i,
    en: /\b(landing page|campaign page|event page|one-page|single page)/i,
    textos: {
      es: 'Sí: una página para una campaña es una sola página con un objetivo (una oferta, un evento, un curso o un lanzamiento), con un mensaje y un botón claros, lista para anuncios y redes, y midiendo cuánta gente la abre.',
      en: 'Yes: a campaign page is a single page with one goal (an offer, an event, a course or a launch), with a clear message and button, ready for ads and social media, and measuring how many people open it.',
    },
    fuente: { url: '/webs/#servicios', titulo: 'Servicios' },
  },
  {
    id: 'dashboards',
    es: /\b(dashboard|panel (de|con) (datos|ventas|n[uú]meros)|power ?bi|informe (del|de cada|mensual)|mis n[uú]meros|kpis?|excel)/i,
    en: /\b(dashboard|power ?bi|monthly report|my numbers|kpis?|excel|spreadsheet)/i,
    textos: {
      es: 'Es lo que Henry hace a diario como analista de datos. Pone tus ventas, reservas o pedidos en un panel que se actualiza solo y se entiende a la primera, a partir de tu Excel, Google Sheets o tu programa, en Power BI o en una web privada. Se acabó copiar y pegar cada mes.',
      en: 'It is what Henry does every day as a data analyst: your sales, bookings or orders in a dashboard that updates itself and is clear at a glance, built from your Excel, Google Sheets or software, in Power BI or a private web page. No more copy-pasting every month.',
    },
    fuente: { url: '/webs/#servicios', titulo: 'Servicios' },
  },
  {
    id: 'textos-fotos',
    es: /\b(no tengo (textos|fotos|im[aá]genes|logo)|(textos|fotos) (para la web|de la web)|qui[eé]n (escribe|pone) los textos|necesito fotos)/i,
    en: /\b(no (texts?|copy|photos|pictures|logo)|who writes the (text|copy)|need photos)/i,
    textos: {
      es: 'No es un problema. Henry te ayuda a escribir los textos a partir de lo que le cuentes, y miran juntos qué fotos hacen falta.',
      en: 'Not a problem. Henry helps you write the texts from what you tell him, and you decide together which photos are needed.',
    },
    fuente: { url: '/webs/#dudas', titulo: 'Dudas frecuentes' },
  },
  {
    id: 'datos-cliente',
    es: /\b((mis|los) datos (de (mis )?clientes|personales|est[aá]n seguros)|privacidad|rgpd|protecci[oó]n de datos|qui[eé]n ve mis datos|d[oó]nde se guardan)/i,
    en: /\b(my (customers'? )?data|privacy|gdpr|data protection|who can see my data|where is (my )?data stored)/i,
    textos: {
      es: 'Se usan solo los datos que hagan falta. Antes de empezar, Henry te explica dónde se guardan, qué herramienta los procesa y quién puede verlos. Y lo que sale a tus clientes o toca tu dinero siempre pasa antes por ti.',
      en: 'Only the data that is needed is used. Before starting, Henry explains where it is stored, which tool processes it and who can see it. Anything that goes to your customers or touches your money always goes through you first.',
    },
    fuente: { url: '/webs/#dudas', titulo: 'Dudas frecuentes' },
  },
  {
    id: 'ia-y-henry',
    es: /\b(qu[eé] hace la ia|la ia (lo hace|hace) todo|me (va a )?quitar el trabajo|la ia se equivoca|es fiable la ia|qui[eé]n revisa)/i,
    en: /\b(what does the ai do|does the ai do everything|can the ai make mistakes|is (the )?ai reliable|who checks)/i,
    textos: {
      es: 'La IA se encarga de lo repetitivo: leer, ordenar, copiar y preparar borradores. Lo que sale a tus clientes o toca tu dinero pasa antes por ti, y siempre sabes qué se hace solo y qué no.',
      en: 'The AI handles the repetitive part: reading, sorting, copying and preparing drafts. Anything that goes to your customers or touches your money goes through you first, and you always know what runs on its own.',
    },
    fuente: { url: '/webs/#dudas', titulo: 'Dudas frecuentes' },
  },
  {
    id: 'procesos-ia',
    es: /\b(qu[eé] (tareas|procesos|cosas) .*\b(ia|inteligencia artificial)|procesos con ia|automatiz|tareas repetitivas|(ia|inteligencia artificial) (para|en) mi negocio|ahorrar tiempo)/i,
    en: /\b(what (tasks|processes) .*\bai\b|ai processes|automat|repetitive tasks|ai for my business|save time)/i,
    textos: {
      es: 'Lo que repites cada semana: leer y ordenar correos y pedidos, preparar borradores de respuesta que tú apruebas y pasar datos de un sitio a otro sin tocarlos. Por ejemplo, presupuestos (talleres, reformas), el informe del mes, citas y reservas (clínicas, peluquerías) o facturas y gastos (autónomos, pymes). Antes de automatizar nada, Henry mira contigo cómo trabajas.',
      en: 'The things you repeat every week: reading and sorting emails and orders, preparing reply drafts you approve and moving data from one place to another untouched. For example quotes, the monthly report, appointments and bookings, or invoices and expenses. Before automating anything, Henry looks at how you work.',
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
    id: 'sectores',
    es: /\b(trabajas con|haces webs? (para|de)|sirve para|vale para)\b.*\b(cafeter|taller|peluquer|cl[ií]nica|fisio|academia|restaurante|bar\b|apartamento|alquiler vacacional|tienda|asesor|gestor|creador|inmobiliaria|hotel|gimnasio|dentista)/i,
    en: /\b(do you work with|websites? for)\b.*\b(caf[eé]|garage|salon|clinic|physio|academy|restaurant|bar\b|holiday|rental|shop|store|advis|creator|hotel|gym|dentist)/i,
    textos: {
      es: 'Sí. Henry hace webs y procesos con IA para negocios de Canarias de todo tipo: cafeterías, talleres, peluquerías, clínicas, fisios, academias, restaurantes, apartamentos vacacionales, tiendas de barrio, asesorías y creadores de contenido. Cuéntale tu caso y te dice qué te encaja.',
      en: 'Yes. Henry builds websites and AI processes for all kinds of businesses in the Canary Islands: cafés, garages, hair salons, clinics, physios, academies, restaurants, holiday rentals, local shops, advisory firms and content creators. Tell him about your case and he will suggest what fits.',
    },
    fuente: { url: '/webs/', titulo: 'Webs para negocios' },
  },
  {
    id: 'webs-hechas',
    es: /\b((qu[eé]|alguna|tienes|ens[eé][nñ]ame) (webs?|ejemplos|trabajos) (has hecho|hechas|de webs|anteriores)|ejemplos de (tus )?(webs|trabajos)|portfolio de webs|para qui[eé]n has trabajado|clientes (que )?(tienes|has tenido))/i,
    en: /\b((what|which|any) (websites|sites|examples|work) (have you (built|made|done))|examples of your work|portfolio|clients)/i,
    textos: {
      es: 'Todas están en línea y se pueden abrir: Abre tu sobre (un test de humor con su propia identidad, abretusobre.es), el mapa de Historia para Gandules (los vídeos de la cuenta de Luis Cabrera, cada uno en su sitio), Canarias Gas Tracker (la gasolina más barata de las islas, que se actualiza sola cada día) y esta misma web, hecha a mano en español y en inglés.',
      en: 'They are all online: Abre tu sobre (a humour quiz with its own identity, abretusobre.es), the Historia para Gandules map (Luis Cabrera’s videos, each pinned to its place), Canarias Gas Tracker (the cheapest fuel on the islands, updated daily on its own) and this very site, handmade in Spanish and English.',
    },
    fuente: { url: '/webs/#webs', titulo: 'Webs hechas' },
  },
  {
    id: 'por-que',
    es: /\b(por qu[eé] (contigo|t[uú]|elegirte|deber[ií]a)|qu[eé] te diferencia|qu[eé] tienes de (diferente|especial)|ventajas)/i,
    en: /\b(why (you|choose you|should i)|what makes you different)/i,
    textos: {
      es: 'Hablas directamente con quien lo hace, sin intermediarios. Henry es analista de datos, así que lo que hace se mide: cuánta gente entra y cuánto tiempo te ahorras. Es de aquí y bilingüe, el dominio y las cuentas quedan a tu nombre, la IA se usa donde ahorra tiempo y lo importante lo revisas tú. Todo hecho a medida, sin plantillas pesadas.',
      en: 'You talk directly to the person who does the work. Henry is a data analyst, so everything is measured: how many people visit and how much time you save. He is local and bilingual, the domain and accounts stay in your name, AI is used where it saves time and you review what matters. All custom-made, no heavy templates.',
    },
    fuente: { url: '/webs/#por-que', titulo: 'Por qué conmigo' },
  },
  {
    id: 'servicios',
    es: /\b(qu[eé] (haces|hace henry|ofreces|servicios)|a qu[eé] te dedicas|en qu[eé] (me )?(puedes ayudar|trabajas)|servicios|haces (webs|p[aá]ginas))\b/i,
    en: /\b(what do you (do|offer)|what services|services|how can you help|do you (build|make) (web)?sites)\b/i,
    textos: {
      es: 'Para negocios, Henry hace webs (pensadas para el móvil, con WhatsApp, mapa y horario a la vista, y en inglés si tienes clientes de fuera), páginas para campañas, rediseños, procesos con IA para quitarte tareas repetitivas, dashboards con tus números y Google y medición. Además tiene proyectos con datos públicos de Canarias. ¿Qué te interesa más?',
      en: 'For businesses, Henry builds websites (mobile-first, with WhatsApp, map and opening hours in sight, and in English if you have visitors from abroad), campaign pages, redesigns, AI processes that take repetitive tasks off your plate, dashboards with your numbers, and Google and analytics. He also builds projects with public data from the Canary Islands. What interests you most?',
    },
    fuente: { url: '/webs/#servicios', titulo: 'Servicios' },
  },
  {
    id: 'quien',
    es: /\b(qui[eé]n (es henry|eres|est[aá] detr[aá]s|hace esta web)|qu[eé] es hbtdata|h?bt ?data qu[eé] es|sobre (ti|henry))\b/i,
    en: /\b(who (is henry|are you|is behind)|what is hbtdata|about (you|henry))\b/i,
    textos: {
      es: 'hbtdata es Henry Barrios Thornhill, analista de datos de Las Palmas de Gran Canaria que programa con IA y autor de Abre tu sobre. Estudió ADE y un máster en Big Data, hace webs y procesos con IA para negocios de Canarias y proyectos con datos públicos de las islas. Habla español e inglés como nativo.',
      en: 'hbtdata is Henry Barrios Thornhill, a data analyst from Las Palmas de Gran Canaria who codes with AI and created Abre tu sobre. He studied Business and a Master’s in Big Data, builds websites and AI processes for local businesses and projects with public data from the islands. He is a native speaker of Spanish and English.',
    },
    fuente: { url: '/#sobre-mi', titulo: 'Sobre Henry' },
    contacto: false,
  },
  {
    id: 'proyectos',
    libre: true,
    es: /\b(qu[eé] proyectos|proyectos (de datos|ha hecho|has hecho|tienes)|en qu[eé] has trabajado|qu[eé] has (hecho|construido))/i,
    en: /\b(what projects|projects (has|have) .* (built|made)|data projects|what have you built)/i,
    textos: {
      es: 'Proyectos reales con datos públicos, todos se pueden abrir: Canarias Gas Tracker (la gasolina más barata de cada isla, actualizada sola cada día), Moleiro frente al resto del Mundial (Python y Power BI), el mapa de Historia para Gandules, la Quiniela entre amigos y la fábrica de contenido de @hbtdata. Además, los juegos de /juegos/ y los datos de /datos/.',
      en: 'Real projects with public data, all open to try: Canarias Gas Tracker (the cheapest fuel on each island, updated daily), Moleiro vs the rest at the World Cup (Python and Power BI), the Historia para Gandules map, a friends’ football pool dashboard and the @hbtdata content factory. Plus the games at /juegos/ and the data at /datos/.',
    },
    fuente: { url: '/#proyectos', titulo: 'Proyectos' },
    contacto: false,
  },
  {
    id: 'juegos',
    libre: true,
    es: /\b(qu[eé] (son|hay en) (los )?juegos|los juegos|juegos de (la web|canarias)|reto del d[ií]a|c[oó]mo se juega|ranking)\b/i,
    en: /\b(the games|daily challenge|how do i play|leaderboard)\b/i,
    textos: {
      es: 'En /juegos/ hay juegos con cosas de aquí: cada día, retos cortos iguales para todo el mundo y con un solo intento (el Test de Canarias, Canarismos, ¿Dónde está?, ¿Más o menos? y ¿Cuánto crees?), además de ¿Y la guagua?, para trazar líneas de guagua por Las Palmas. Con datos oficiales, sin registro, sin cookies y con ranking opcional.',
      en: 'At /juegos/ there are games about the Canary Islands: short daily challenges, the same for everyone with a single try, plus «¿Y la guagua?», where you draw bus lines across Las Palmas. Official data, no sign-up, no cookies and an optional leaderboard. They are in Spanish.',
    },
    fuente: { url: '/juegos/', titulo: 'Juegos' },
    contacto: false,
  },
  {
    id: 'recursos',
    libre: true,
    es: /\b(recursos|prompts?|skills?|plugins?|conectores|gu[ií]as? en pdf|c[oó]mo usas claude)\b/i,
    en: /\b(resources|prompts?|skills?|plugins?|connectors|how do you use claude)\b/i,
    textos: {
      es: 'En /recursos/ Henry comparte los prompts, skills, conectores y guías en PDF que usa de verdad con Claude para analizar datos, hacer informes y quitarse tareas de encima. Son gratis, sin registro y probados antes de subirlos. Si te falta alguno, pídeselo en Instagram, TikTok o LinkedIn.',
      en: 'At /recursos/ Henry shares the prompts, skills, connectors and PDF guides he actually uses with Claude to analyse data, build reports and save time. Free, no sign-up and tested before publishing (in Spanish).',
    },
    fuente: { url: '/recursos/', titulo: 'Recursos' },
    contacto: false,
  },
  {
    id: 'contacto',
    es: /\b(contactar|contacto|hablar con henry|whatsapp|tel[eé]fono|tu (correo|email)|c[oó]mo te (escribo|contacto|localizo)|reuni[oó]n|llamada)\b/i,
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
// Las marcadas con `libre` (proyectos, juegos, recursos) sí se usan aunque la pregunta hable de esos temas.
export function preparada(pregunta, idioma) {
  const otroTema = OTRO_TEMA.test(pregunta);
  for (const r of RESPUESTAS) {
    if (otroTema && !r.libre) continue;
    if (r[idioma] && r[idioma].test(pregunta)) return r;
  }
  return null;
}
