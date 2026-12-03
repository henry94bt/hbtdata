# Pruebas de los juegos

| Archivo | Qué prueba | Cómo |
| --- | --- | --- |
| `unidad.mjs` | Ciclos sin repetir, números de reto, racha, totales, desempates, puntuación con entradas raras (sin Cloudflare: usa `node:sqlite`) | `node servidor/pruebas/unidad.mjs` (Node 22 o más) |
| `api.py` | La API entera contra `wrangler pages dev`: alias, retos, partidas, trampas, ranking, avisos y administración | Arranca wrangler en local con la base vacía y ejecuta `python3 servidor/pruebas/api.py` |
| `navegador.py` | Los cinco juegos en Chrome, en móvil y escritorio: reto, alias, ranking, compartir, retar, avisos, BETA, portada, API caída y reintento, página de avisos | `pip install playwright && playwright install chromium`, wrangler en local con la base vacía y `python3 servidor/pruebas/navegador.py`. Guarda capturas en `servidor/pruebas/capturas/` |

Para probar la vista previa de Cloudflare en vez de local: `BASE=https://ranking.hbtdata.pages.dev ADMIN=<secreto ADMIN de Preview> python3 servidor/pruebas/api.py`.

`.dev.vars` tiene que tener `SAL` y `ADMIN` (la contraseña que usa `api.py` y `navegador.py` es `clave-de-pruebas-larga-123`, o la de la variable de entorno `ADMIN`).
