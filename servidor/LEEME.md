# Servidor de los juegos (ranking, avisos y administración)

La web sigue siendo estática. Solo `/api/*` se ejecuta en servidor, con Cloudflare Pages Functions y una base de datos D1, en el plan gratis.

| Ruta | Qué hace |
| --- | --- |
| `GET /api/reto?juego=…` | Reto de hoy: los mismos identificadores para todo el mundo, una firma con la hora de inicio y el número de reto. **No necesita la base de datos**: si D1 falla, el reto se juega igual (`ranking: false`). |
| `POST /api/partida` | Corrige en el servidor y guarda en una sola transacción la partida, los totales del día y de la semana y la racha. Devuelve el puesto del día y de la semana y la racha. |
| `GET /api/ranking?juego=…&periodo=dia\|semana` | Top 10 (en caché 30 s) y tu puesto si mandas `X-Codigo`. Con `juego=general`, la clasificación general (cada día, en cada juego, los 8 primeros suman 10, 8, 6, 5, 4, 3, 2 y 1 puntos). Con `juego=todos`, los cinco juegos y la general en una petición (portada). |
| `GET/POST /api/record?juego=red-guagua` | Ranking de «¿Y la guagua?», que no tiene reto diario: cuenta la mejor partida, en la semana y en una tabla de siempre que no se borra. `&empieza=1` da la firma de inicio. No suma en la clasificación general. Con `juego=carrera-canteras`, la carrera de `/lascanteras`: gana el menor tiempo (`ms`). Con `palas-canteras` y `toques-canteras`, gana quien da más golpes; se mandan `puntos` y `segundos` y cada golpe tiene un tiempo mínimo (`msPorPunto`). Con `parapente-canteras`, gana quien más puntos junta en un vuelo: de 5 en 5 y hasta 1.000. |
| `POST /api/jugador` / `GET /api/jugador` | Crea un alias (devuelve el código) / recupera el alias y la racha con el código. |
| `POST /api/aviso` | Botón «Avisar de un fallo» y errores de JavaScript de los juegos (automáticos, como mucho 2 por página). |
| `GET/POST /api/admin` | Solo para administración, con el secreto `ADMIN`: avisos, cifras y moderación. Lo usa la página `/juegos/avisos/`. |

Juegos: `test`, `canarismos` (los dos usan el motor de test), `donde-esta`, `mas-o-menos` y `cuanto-crees`. El día cambia a medianoche, hora de Canarias. La semana va de lunes a domingo.

- **Rutas:** `functions/api/*.js`
- **Lógica:** `servidor/juegos.js`
- **Filtro de alias:** `servidor/alias.js`
- **Tablas:** se crean solas la primera vez (ver `ESQUEMA` en `servidor/juegos.js`). Hay una versión en la tabla `meta`; si una base viene de la versión anterior, se migra sola.

## Puesta en marcha en Cloudflare (una vez)

1. **Base de datos.** En el panel, ve a *Storage & Databases → D1 → Create database* y crea `hbtdata-juegos` con la ubicación *Western Europe*. Para las vistas previas de las ramas, crea también `hbtdata-juegos-pruebas`.
2. **Enlace.** En *Workers & Pages → hbtdata → Settings → Bindings → Add → D1 database*:
   - Nombre de variable: `DB`.
   - Producción: `hbtdata-juegos`.
   - Vista previa (Preview): `hbtdata-juegos-pruebas`.
3. **Secreto `SAL`.** En *Settings → Variables and Secrets → Add*, elige el tipo **Secret** y ponle el nombre `SAL`. Como valor, un texto largo al azar: por ejemplo, el resultado de `py -c "import secrets; print(secrets.token_hex(32))"`. Hazlo en Producción y también en Preview, con valores distintos. **No lo cambies después**: invalidaría los retos empezados y cambiaría las preguntas de cada día.
4. **Secreto `ADMIN`.** Igual que `SAL`, con el nombre `ADMIN` y otro texto al azar (mínimo 12 caracteres). Es la contraseña de `/juegos/avisos/`. Guárdala en tu gestor de contraseñas.
5. **Redesplegar.** Los enlaces y secretos se aplican en el siguiente despliegue: haz un push o pulsa *Retry deployment*.
6. **Comprobar.** Abre `https://<rama>.hbtdata.pages.dev/api/reto?juego=test` (o la de producción): tiene que salir un JSON con `"ranking": true`. Si sale `"ranking": false`, falta el enlace `DB`; si sale un error 503, falta `SAL`.

Si falta `DB` o `SAL`, los juegos siguen funcionando en partida libre y el reto avisa de que no está disponible.

## Presupuesto del plan gratuito

| Límite diario | Plan gratuito | Gasto aproximado |
| --- | --- | --- |
| Peticiones a `/api/` (Pages Functions) | 100.000 | Unas 2 por reto jugado (pedir el reto y guardarlo) + 1 por visita a la portada. Las páginas, imágenes y datos no cuentan. |
| Filas leídas en D1 | 5 millones | ~11 por ranking en caché; al guardar, el puesto propio lee las filas que van por delante (tope 2.000). |
| Filas escritas en D1 | 100.000 | ~9 por partida guardada. |

Con estas cuentas caben de sobra **hasta unos 1.000 jugadores al día** (unas 3.000 partidas). Si se supera un límite, Cloudflare corta la API hasta la medianoche UTC (medianoche en Canarias en invierno, la 01:00 en verano): los juegos siguen funcionando, guardar falla con un mensaje y se puede reintentar. Si pasa, el plan **Workers Paid (5 $/mes)** quita los dos límites. El consumo se ve en *Workers & Pages → Overview* (peticiones) y en *D1 → hbtdata-juegos → Metrics* (filas).

En *Settings → Functions → Usage model / Fail open*, deja **Fail open** (es el valor por defecto): si se acaban las peticiones, la web sigue cargando.

## Fase de pruebas (BETA) y lanzamiento

La fecha del lanzamiento está en **dos sitios** que tienen que coincidir:

- `servidor/juegos.js` → `LANZAMIENTO` (número de reto y de semana).
- `assets/juegos/comun.js` → `LANZAMIENTO` (etiqueta BETA, franja de pruebas y número de reto en los textos).

Mientras la fecha de Canarias sea anterior a `LANZAMIENTO`, los juegos enseñan la etiqueta BETA y la franja «En pruebas». Ese día desaparecen solas, sin desplegar nada, y empiezan el Reto #1 y la Semana 1. **No hace falta borrar las partidas de prueba**: el ranking del día y el de la semana van por fecha, así que la Semana 1 empieza vacía. Los alias y las rachas de quien probó se conservan.

**Si el lanzamiento se retrasa una semana**, cambia `'2026-12-07'` por `'2026-12-14'` en los dos archivos y despliega antes del lunes 7.

Si aun así quieres empezar con la base limpia (por ejemplo, para quitar partidas de prueba del panel de cifras), en *D1 → hbtdata-juegos → Console*:

```sql
DELETE FROM partidas WHERE fecha < '2026-12-07';
DELETE FROM totales WHERE clave < '2026-12-07';
DELETE FROM conteos WHERE clave < '2026-12-07';
```

## Avisos de fallos, cifras y moderación: `/juegos/avisos/`

Página sin enlace desde la web (y con `noindex`). Se entra con el secreto `ADMIN`.

- **Cifras:** jugadores por juego hoy, ayer y esta semana (barato). El botón de detalle añade jugadores distintos por día y cuántos de ayer volvieron hoy (recorre la tabla de partidas: no lo recargues sin parar).
- **Avisos:** cada aviso trae el texto, lo que había en pantalla (si la persona lo dejó marcado), el juego, el aparato (p. ej. «iPhone · Safari · 390 px») y el alias si tenía. Se marcan como visto, arreglado o descartado. Los «errores automáticos» son fallos de JavaScript de los juegos.
- **Moderar un alias:** «Sacar del ranking» lo oculta de todas las tablas al momento (la caché tarda hasta 30 s).

Borrar a alguien que lo pide, desde la consola de D1:

```sql
DELETE FROM partidas WHERE jugador = (SELECT id FROM jugadores WHERE alias = 'Ejemplo');
DELETE FROM totales  WHERE jugador = (SELECT id FROM jugadores WHERE alias = 'Ejemplo');
DELETE FROM jugadores WHERE alias = 'Ejemplo';
```

## Preguntas de cada día

Cada juego reparte su banco en ciclos: dentro de un ciclo nada se repite, y lo que salió en los dos últimos días de un ciclo pasa al final del siguiente. Con los bancos actuales:

| Juego | Banco | Por día | Ciclo | Repetición |
| --- | --- | --- | --- | --- |
| Test de Canarias | 55 preguntas (6 de «¿más o menos?», como mucho 1 al día) | 10 | 5 días | |
| Canarismos | 64 palabras | 10 | 6 días | |
| ¿Dónde está? | 34 sitios | 5 | 6 días | |
| ¿Cuánto crees? | 25 cifras | 5 | 5 días | |
| ¿Más o menos? | 88 municipios | todos, en otro orden | 1 día | |

Al cambiar de ciclo, una pregunta puede volver a salir a los 3 días como pronto; lo normal es que tarde un ciclo entero. Ampliar un banco (más preguntas en el JSON) alarga el ciclo sin tocar código. Cambiar un banco cambia también el reto del día en que se despliega (quien ya lo jugó conserva su puntuación, pero los demás verían otras preguntas): mejor desplegarlo de madrugada.

## Probar en local

```
npm install -g wrangler
printf 'SAL=cualquier-cosa-larga\nADMIN=otra-cosa-larga-123\n' > .dev.vars
wrangler pages dev . --d1 DB=00000000-0000-0000-0000-000000000000
```

Después abre `http://localhost:8788/juegos/`. `.dev.vars` y `.wrangler/` están en `.gitignore`. Mientras sea antes de `LANZAMIENTO` verás la etiqueta BETA.

## Trampas: qué se evita y qué no

- **Lo que se evita:**
  - Mandar una puntuación inventada: la corrige el servidor (salvo en «¿Y la guagua?», ver abajo).
  - Repetir el reto con el mismo alias (la base de datos lo impide aunque lleguen dos envíos a la vez).
  - Firmar retos falsos o usar el de otro juego.
  - Partidas imposiblemente rápidas.
  - Crear alias, mandar partidas o avisos en masa desde una conexión: hay límites por IP, cifrada con una clave diaria y borrada a los dos días.
  - Que otra web cree alias o mande partidas desde el navegador de alguien: la API solo acepta JSON del mismo origen.
- **«¿Y la guagua?»:** la partida ocurre entera en el navegador, así que el servidor no puede corregirla. Comprueba que la partida empezó de verdad, que no se jugó más tiempo del que pasó y que los pasajeros caben en ese tiempo (`maxPasajeros` en `servidor/juegos.js`: si cambias el ritmo del juego, cámbialo también ahí). Quien sepa programar puede inventarse una puntuación creíble; se saca del ranking desde `/juegos/avisos/`.
- **Lo que no se evita:** que alguien busque las respuestas mientras juega, porque los datos son públicos, o que cree un segundo alias para ver el reto antes. Para el desempate cuenta el tiempo, y desde `/juegos/avisos/` se puede sacar un alias del ranking.

## Caché del navegador (importante al publicar cambios)

Cloudflare deja que los navegadores guarden los CSS y JS 4 horas. Por eso las páginas de `/juegos/` cargan cada archivo con un sello `?v=<huella>` que cambia cuando cambia el archivo. **Después de tocar algo en `assets/juegos/`, `assets/medicion.js` o `juegos/datos/`, ejecuta `python3 juegos/sellar.py` antes de subir**, o quien ya entró seguirá viendo la versión vieja (y, si cambiaron las preguntas, el reto podría no cargar).
