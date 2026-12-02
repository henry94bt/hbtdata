# Servidor de los juegos (ranking)

La web sigue siendo estática. Solo `/api/*` se ejecuta en servidor, con Cloudflare Pages Functions y una base de datos D1, en el plan gratis.

| Ruta | Qué hace |
| --- | --- |
| `GET /api/reto?juego=…` | Reto de hoy: los mismos identificadores (preguntas, sitios o municipios) para todo el mundo, más una firma con la hora de inicio |
| `POST /api/partida` | Corrige en el servidor, guarda una partida por jugador, juego y día, y devuelve el puesto del día y de la semana |
| `GET /api/ranking?juego=…&periodo=dia\|semana` | Top 10 y tu puesto si mandas `X-Codigo` |
| `POST /api/jugador` / `GET /api/jugador` | Crea un alias (devuelve el código una sola vez) / recupera el alias con el código |

Juegos: `test`, `canarismos` (los dos usan el motor de test), `donde-esta`, `mas-o-menos` y `cuanto-crees`. El día cambia a medianoche, hora de Canarias. La semana va de lunes a domingo.

- **Rutas:** `functions/api/*.js`
- **Lógica:** `servidor/juegos.js`
- **Filtro de alias:** `servidor/alias.js`
- **Tablas:** se crean solas la primera vez (ver `ESQUEMA` en `servidor/juegos.js`).

## Puesta en marcha en Cloudflare (una vez)

1. **Base de datos.** En el panel, ve a *Storage & Databases → D1 → Create database* y crea `hbtdata-juegos` con la ubicación *Western Europe*. Para las vistas previas de las ramas, crea también `hbtdata-juegos-pruebas`.
2. **Enlace.** En *Workers & Pages → hbtdata → Settings → Bindings → Add → D1 database*:
   - Nombre de variable: `DB`.
   - Producción: `hbtdata-juegos`.
   - Vista previa (Preview): `hbtdata-juegos-pruebas`.
3. **Secreto.** En *Settings → Variables and Secrets → Add*, elige el tipo **Secret** y ponle el nombre `SAL`. Como valor, un texto largo al azar: por ejemplo, el resultado de `py -c "import secrets; print(secrets.token_hex(32))"`. Hazlo en Producción y también en Preview, con valores distintos. **No lo cambies después**: invalidaría los retos empezados y cambiaría el orden del reto de ese día.
4. **Redesplegar.** Los enlaces se aplican en el siguiente despliegue: haz un push o pulsa *Retry deployment*.

Si falta `DB` o `SAL`, la API responde 503 y los juegos siguen funcionando en partida libre. El botón «Reto de hoy» sale apagado.

## Moderación

Desde *D1 → hbtdata-juegos → Console*:

```sql
-- Ocultar un alias del ranking
UPDATE jugadores SET oculto = 1 WHERE alias = 'Ejemplo';
-- Borrar a alguien que lo pide (alias y partidas)
DELETE FROM partidas WHERE jugador = (SELECT id FROM jugadores WHERE alias = 'Ejemplo');
DELETE FROM jugadores WHERE alias = 'Ejemplo';
```

## Probar en local

```
npm install -g wrangler
echo SAL=cualquier-cosa-larga > .dev.vars
wrangler pages dev . --d1 DB=00000000-0000-0000-0000-000000000000
```

Después abre `http://localhost:8788/juegos/`. `.dev.vars` y `.wrangler/` están en `.gitignore`.

## Trampas: qué se evita y qué no

- **Lo que se evita:**
  - Mandar una puntuación inventada: la corrige el servidor.
  - Repetir el reto con el mismo alias.
  - Firmar retos falsos.
  - Partidas imposiblemente rápidas.
  - Crear alias o mandar partidas en masa desde una conexión: hay límites por IP, cifrada con una clave diaria y borrada a los dos días.
- **Lo que no se evita:** que alguien busque las respuestas mientras juega, porque los datos son públicos. Para el desempate cuenta el tiempo.
