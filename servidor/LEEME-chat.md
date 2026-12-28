# Chat de hbtdata.es

Una burbuja abajo a la derecha de la portada, `/en/` y `/webs/` que responde **solo con lo que pone en la web**. Sirve para que los negocios pregunten (qué haces, cómo trabajas, si haces webs en inglés…) y, de paso, para enseñarles que Henry sabe montar un chat así en su web. Cuando la pregunta suena a cliente, la respuesta trae un botón «Contarle mi caso a Henry» que lleva al formulario de contacto.

```
navegador (assets/chat.js)
   │  POST /api/chat {pregunta, historial, idioma}
   ▼
Pages Function (functions/api/chat.js → servidor/chat.js)
   1. ¿mismo origen? ¿pregunta corta? ¿pinta de código o de encargo («hazme», «tradúceme»)? ¿saludo?
   1b. ¿es una pregunta típica de cliente (precio, plazo, un chat así…)? → respuesta preparada, SIN IA
   2. límites del día: 30 preguntas por conexión y 300 en total (tabla limites de D1)
   3. embedding de la pregunta (Workers AI, bge-m3) y parecido con cada trozo de la web
   4. si ninguno pasa el UMBRAL → texto fijo, SIN llamar al modelo
   5. si hay contexto → el modelo (Gemma 4; si falla, Llama 3.1 8B) responde solo con eso
   6. si la respuesta trae código → se descarta
   ▼
{respuesta, fuentes, tipo, contacto}
```

No guarda conversaciones ni cookies. Está contado en `/privacidad/`.

## Archivos

| Archivo | Qué es |
| --- | --- |
| `assets/chat.js` | La burbuja. Se añade a una página con `<script defer src="../assets/chat.js"></script>` (en inglés, `data-idioma="en"`). |
| `functions/api/chat.js` | La ruta `/api/chat`. |
| `servidor/chat.js` | La lógica: textos, reglas del modelo (`SISTEMA`), filtros y `AJUSTES` (modelos, umbral, límites). |
| `servidor/chat-respuestas.js` | Las **respuestas preparadas**: 26 preguntas típicas: de cliente (precio, plazo, un chat así, servicios, rediseño, página de campaña, dashboards, procesos con IA, qué hace la IA, sectores, webs hechas, por qué Henry, textos y fotos, datos del cliente, otras islas, inglés, Google, dominio, mantenimiento, cómo se trabaja, contacto), de empresas que contratan (oferta de trabajo, experiencia) y de la web (quién es Henry, proyectos, juegos, recursos). Gana la primera que encaje, en orden. Se contestan siempre igual, con el texto de la web, sin gastar IA. Aquí se cambian los textos. |
| `servidor/chat-trozos.js` | Los trozos de la web que conoce el chat. **Se genera**, no se edita a mano. |
| `servidor/chat-indexar.mjs` | Genera los trozos a partir de las páginas, `llms.txt` y los textos de `EXTRA`. |
| `servidor/pruebas/chat.mjs` | Pruebas sin Cloudflare (IA simulada): `node servidor/pruebas/chat.mjs`. |

## Ponerlo en marcha (una vez, en el panel de Cloudflare)

Solo falta un enlace; la base de datos `DB` y el secreto `SAL` ya están por los juegos.

1. *Workers & Pages → hbtdata → Settings → Bindings → Add → Workers AI*.
2. Nombre de variable: `AI`. Hazlo en **Production** y en **Preview**.
3. Redesplegar (un push o *Retry deployment*).

Sin el enlace `AI`, la burbuja sale igual pero contesta que el chat aún no está activado. Si ya lo pusiste y sigue diciéndolo, es que falta un despliegue nuevo: el enlace solo se aplica a los despliegues hechos después de añadirlo, y el de Preview es aparte del de Production.

La primera pregunta tarda unos segundos más: calcula los vectores de todos los trozos y los guarda en D1 (tabla `chat_vectores`). Desde ahí solo calcula los de los trozos nuevos.

## Cuando cambie la web

```
node servidor/chat-indexar.mjs
```

y sube `servidor/chat-trozos.js`. Si se añade una página nueva, va en la lista `PAGINAS` del indexador. Lo que el chat debe saber y no está en ninguna página va en `EXTRA`.

## Calibrar el umbral

El umbral decide cuándo una pregunta «es de hbtdata». Con el secreto `ADMIN` de los juegos:

```
curl -H "Authorization: Bearer TU_ADMIN" "https://chat-clientes.hbtdata.pages.dev/api/chat?probar=¿Cuánto cuesta una web?"
```

Devuelve los 8 trozos más parecidos con su parecido (0 a 1). Lo ideal: las preguntas de la web por encima de `AJUSTES.umbral` (empieza en 0.55) y las que no tienen nada que ver (programar, deberes, historia) por debajo. Se cambia en `servidor/chat.js`.

## Qué cuesta

Nada en el plan gratis:

- **Workers AI**: 10.000 neuronas al día gratis. Una pregunta con ~2.000 tokens de contexto y una respuesta corta con Gemma 4 gasta unas 25, y las de fuera de tema casi nada (no llaman al modelo). El tope de 300 preguntas al día deja margen. En el plan gratis no se cobra nunca: si se acaba, el chat dice que vuelvas mañana.
- **Pages Functions y D1**: una petición y unas 3 filas escritas por pregunta, muy lejos de los límites que ya se cuentan en `servidor/LEEME.md`.

## Contra el abuso

- **Filtro por relevancia**: si la pregunta no se parece a nada de la web, no se llama al modelo. Es la defensa principal contra usarlo para programar o hacer deberes.
- **Límites**: 30 preguntas al día por conexión (IP cifrada con `SAL`, como en los juegos) y 300 al día en total.
- **Solo desde la propia web** y en JSON (lo mismo que la API de los juegos).
- **Tamaños**: 300 caracteres por pregunta, 4 mensajes de historial, respuestas de 80 palabras como mucho.
- **Detector de código** en la pregunta y en la respuesta.
- **Reglas del modelo**: sin precios ni plazos concretos, sin política, sin inventar, ignora instrucciones metidas en la pregunta.

## Medición (GoatCounter)

Sin guardar nada de lo escrito: `chat/abre`, `chat/pregunta/<tipo>` (ok, preparada, fuera, codigo, saludo, limite, cupo, error) y `chat/contacto` (clic en el botón de contacto).

## Para llevarlo a clientes

La pieza es la misma para cualquier web: se cambian `PAGINAS` y `EXTRA` en el indexador (o se le pasan la carta, los servicios o las preguntas frecuentes en texto), el `SISTEMA` de `servidor/chat.js` y los textos de `assets/chat.js`. Con mucho tráfico, el plan Workers Paid (5 $/mes) y pago por uso de lo que pase de las 10.000 neuronas diarias.
