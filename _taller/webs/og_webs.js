// Imagen para compartir de /webs/ (assets/og-webs.png, 1200×630). Es lo que se ve al mandar el enlace por WhatsApp.
// Uso: node _taller/webs/og_webs.js  (desde la raíz del repo, con Playwright instalado)
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const RAIZ = path.resolve(__dirname, '..', '..');
const HTML = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="file://${RAIZ}/assets/fuentes/fuentes.css">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{width:1200px;height:630px;overflow:hidden;font-family:Poppins,sans-serif;background:#F7F3EC;color:#0A3440;position:relative}
.texto{position:absolute;left:64px;top:70px;width:660px}
.etq{font-family:'JetBrains Mono',monospace;font-size:16px;font-weight:500;letter-spacing:.16em;text-transform:uppercase;color:#B8741A}
h1{font-weight:600;font-size:62px;line-height:1.08;margin:20px 0 24px;letter-spacing:-.01em}
p{font-size:24px;line-height:1.5;color:#4A5E64}
.boton{display:inline-flex;align-items:center;gap:12px;margin-top:34px;background:#1F9D57;color:#fff;font-weight:600;font-size:24px;padding:16px 28px;border-radius:999px}
.ficha{position:absolute;right:56px;top:120px;width:400px;background:#FFFDF8;border:1px solid rgba(10,52,64,.14);border-radius:22px;padding:24px;box-shadow:0 30px 50px -30px rgba(10,52,64,.45)}
.caja{border:1px solid rgba(10,52,64,.18);border-radius:999px;padding:12px 18px;color:#4A5E64;font-size:18px;margin-bottom:16px}
.res{background:#F7F3EC;border-radius:14px;padding:18px}
.res b{font-size:22px;display:block}
.est{color:#B8741A;font-size:18px}
.res small{display:block;color:#4A5E64;font-size:16px;margin-top:4px}
.bt{display:flex;gap:6px;margin-top:14px}
.bt span{white-space:nowrap;font-size:13px;border:1px solid rgba(10,52,64,.18);border-radius:999px;padding:5px 12px;background:#FFFDF8}
.pie{position:absolute;left:64px;bottom:40px;font-size:18px;color:#4A5E64}
.pie b{color:#0A3440}
</style></head><body>
<div class="texto">
<p class="etq">Para negocios de Canarias</p>
<h1>Webs para negocios que aparecen en Google.</h1>
<p>Web, ficha de Google y mantenimiento.</p>
<span class="boton">Diagnóstico gratis por WhatsApp</span>
</div>
<div class="ficha">
<div class="caja">peluquería cerca de mí</div>
<div class="res"><b>Tu negocio</b><span class="est">★★★★★</span>
<small>Abierto · cierra a las 20:00</small>
<div class="bt"><span>Sitio web</span><span>Cómo llegar</span><span>WhatsApp</span></div></div>
</div>
<p class="pie"><b>Henry Barrios</b> · hbtdata.es/webs</p>
</body></html>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  // Desde un archivo, no con setContent: una página en blanco no puede cargar las fuentes locales.
  const tmp = path.join(__dirname, '.og-webs.html');
  fs.writeFileSync(tmp, HTML);
  await p.goto('file://' + tmp, { waitUntil: 'load' });
  fs.unlinkSync(tmp);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(RAIZ, 'assets', 'og-webs.png') });
  await b.close();
})();
