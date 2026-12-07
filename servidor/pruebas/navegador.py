# Prueba de punta a punta en Chrome: móvil y escritorio, los cinco juegos, compartir, retar, avisos, BETA y fallos de la API.
import asyncio, json, os, sys, re
from playwright.async_api import async_playwright
BASE = os.environ.get("BASE", "http://localhost:8788").rstrip("/"); OUT = os.path.join(os.path.dirname(__file__), "capturas"); os.makedirs(OUT, exist_ok=True)
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
D = RAIZ + "/juegos/datos/"
PRE = {q["id"]: q for q in json.load(open(D + "preguntas-canarias.json"))["preguntas"]}
CAN = {q["id"]: q for q in json.load(open(D + "canarismos.json"))["preguntas"]}
MUN = {m["id"]: m for m in json.load(open(D + "municipios-canarias.json"))["municipios"]}
CIF = {q["id"]: q for q in json.load(open(D + "cifras-canarias.json"))["preguntas"]}
PERFILES = {
    "escritorio": dict(viewport={"width": 1366, "height": 900}),
    "movil": dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                  user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"),
}
INIT = "window.__compartido=[]; navigator.share=function(d){window.__compartido.push(d);return Promise.resolve();}; navigator.canShare=function(){return false;};"
fallos = []
def ok(c, m):
    print(("  ok: " if c else "  FALLO: ") + m)
    if not c: fallos.append(m)

async def alias(page, nombre):
    try: await page.wait_for_selector("dialog.dialogo-alias[open]", timeout=4000)
    except Exception: return            # ya tiene alias en este navegador
    await page.fill("dialog input[name=alias]", nombre)
    await page.click("dialog .paso-alias [type=submit]")
    await page.wait_for_selector("dialog .paso-codigo:not([hidden])")
    await page.click("dialog [data-sigue]")

async def tras_guardar(page, pref, juego, esperado):
    try: await page.wait_for_selector("[data-ranking] .tabla li", timeout=20000)
    except Exception:
        await page.screenshot(path=f"{OUT}/ERROR-{pref}-{juego}.png", full_page=True)
        print("    mensaje:", await page.text_content("[data-mensaje-ranking]"), "| dialogo abierto:", await page.locator("dialog[open]").count())
        raise
    await page.wait_for_timeout(900)
    msg = await page.text_content("[data-mensaje-ranking]")
    ok("Quedas" in msg and "general" in msg, f"{pref} {juego}: {msg}")
    await page.screenshot(path=f"{OUT}/{pref}-{juego}-final.png", full_page=True)
    if esperado is not None:
        fila = await page.text_content("[data-ranking] .tabla li.yo .valor")
        ok(esperado in fila, f"{pref} {juego}: puntuación en tabla «{fila}» = cliente «{esperado}»")
    await page.click("[data-accion=retar]")
    comp = await page.evaluate("window.__compartido.slice(-1)[0]")
    ok(comp and "Te reto" in comp["text"] and "utm_source=reto" in comp["text"], f"{pref} {juego}: retar → {comp and comp['text'][:110]!r}")
    await page.click("[data-accion=compartir]")
    comp = await page.evaluate("window.__compartido.slice(-1)[0]")
    ok(comp and "Puesto" in comp["text"] and "utm_source=compartir" in comp["text"], f"{pref} {juego}: compartir → {comp and comp['text']!r}")

async def quiz(page, pref, juego, banco):
    await page.goto(f"{BASE}/juegos/{juego}/", wait_until="networkidle"); await page.wait_for_timeout(400)
    boton = await page.text_content("[data-accion=reto]")
    ok("Reto de hoy" in boton, f"{pref} {juego}: botón «{boton}»")
    ok(await page.locator(".franja-beta").count() == 1 and await page.locator(".etiqueta-beta").count() == 1, f"{pref} {juego}: franja y etiqueta BETA")
    await page.screenshot(path=f"{OUT}/{pref}-{juego}-inicio.png", full_page=True)
    await page.click("[data-accion=reto]")
    await page.wait_for_selector("[data-pantalla=pregunta]:not([hidden])")
    ok("Reto del" in await page.text_content("[data-modo]"), f"{pref} {juego}: modo «{await page.text_content('[data-modo]')}»")
    aciertos = 0
    for i in range(10):
        await page.wait_for_selector("[data-pantalla=pregunta]:not([hidden])"); await page.wait_for_timeout(650)
        enun = await page.text_content("[data-enunciado]")
        q = next(q for q in banco.values() if q["enunciado"] == enun)
        if q["tipo"] == "ordena":
            orden = [e["nombre"] for e in sorted(q["elementos"], key=lambda e: e["valor"], reverse=q["orden"] != "asc")]
            if i % 3 == 2: orden = orden[::-1]
            for n in orden: await page.click(f".ordena .opcion[data-valor=\"{n}\"]")
            await page.click("[data-accion=comprobar]")
            aciertos += i % 3 != 2
        else:
            val = q["correcta"] if i % 3 != 2 else next(o for o in (q.get("opciones") or ["mas", "menos"]) if o != q["correcta"])
            await page.click(f"[data-zona] .opcion[data-valor=\"{val}\"]")
            aciertos += i % 3 != 2
        if i == 1: await page.screenshot(path=f"{OUT}/{pref}-{juego}-pregunta.png", full_page=True)
        await page.wait_for_timeout(250)
        await page.click("[data-accion=siguiente]")
    await alias(page, f"{juego[:6]} {pref[:3]}")
    await tras_guardar(page, pref, juego, f"{aciertos}/10")
    # volver: el botón dice «hecho» sin llamar a la API
    llamadas = []
    oye = lambda r: llamadas.append(r.url) if "/api/" in r.url else None
    page.on("request", oye)
    await page.goto(f"{BASE}/juegos/{juego}/", wait_until="networkidle"); await page.wait_for_timeout(300)
    b = await page.text_content("[data-accion=reto]")
    ok("hecho" in b and not [u for u in llamadas if "ranking" not in u], f"{pref} {juego}: al volver «{b}», llamadas a la API al cargar: {len(llamadas)}")
    await page.click("[data-accion=reto]"); await page.wait_for_selector("[data-ranking] .tabla li"); await page.wait_for_timeout(400)
    ok(await page.locator(".compartir-guardado [data-c=reto]").count() == 1, f"{pref} {juego}: al volver se puede retar con el resultado guardado")
    page.remove_listener("request", oye)

async def donde(page, pref, movil):
    await page.goto(BASE + "/juegos/donde-esta/", wait_until="networkidle"); await page.wait_for_timeout(700)
    await page.screenshot(path=f"{OUT}/{pref}-donde-inicio.png")
    await page.click("[data-accion=reto]")
    for i in range(5):
        await page.wait_for_timeout(700)
        box = await page.locator("#mapa").bounding_box()
        await page.mouse.click(box["x"] + box["width"] * (0.62 if not movil else 0.5), box["y"] + box["height"] * (0.45 if not movil else 0.25))
        await page.wait_for_timeout(200)
        await page.click("[data-accion=confirmar]"); await page.wait_for_timeout(700)
        if i == 0: await page.screenshot(path=f"{OUT}/{pref}-donde-juego.png")
        await page.click("[data-accion=siguiente]")
    total = (await page.text_content("[data-total]")).split("/")[0].strip()
    await tras_guardar(page, pref, "donde-esta", total + " pts")

async def masmenos(page, pref):
    await page.goto(BASE + "/juegos/mas-o-menos/", wait_until="networkidle"); await page.wait_for_timeout(400)
    await page.click("[data-accion=reto]")
    await page.wait_for_selector("[data-pantalla=juego]:not([hidden])")
    ids = await page.evaluate("fetch('/api/reto?juego=mas-o-menos').then(r=>r.json()).then(d=>d.ids)")
    for i in range(6):
        a, b = MUN[ids[i]]["habitantes"], MUN[ids[i + 1]]["habitantes"]
        bien = "mas" if b > a else "menos"
        r = bien if i < 5 else ("menos" if bien == "mas" else "mas")
        await page.click(f"[data-accion={r}]"); await page.wait_for_timeout(1500 if i < 5 else 2300)
    await tras_guardar(page, pref, "mas-o-menos", "Racha 5")

async def cuanto(page, pref):
    await page.goto(BASE + "/juegos/cuanto-crees/", wait_until="networkidle"); await page.wait_for_timeout(400)
    await page.click("[data-accion=reto]")
    ids = await page.evaluate("fetch('/api/reto?juego=cuanto-crees').then(r=>r.json()).then(d=>d.ids)")
    for i in range(5):
        await page.wait_for_selector("[data-pantalla=pregunta]:not([hidden])"); await page.wait_for_timeout(450)
        q = CIF[ids[i]]
        await page.fill("[data-cifra]", str(round(q["valor"] * (1 if i == 0 else 0.8))))
        await page.wait_for_timeout(200); await page.click("[data-accion=responder]"); await page.wait_for_timeout(450)
        await page.click("[data-accion=siguiente]")
    total = (await page.text_content("[data-marcador]")).split("/")[0].strip()
    await tras_guardar(page, pref, "cuanto-crees", total + " pts")

async def portada(page, pref):
    await page.goto(BASE + "/juegos/", wait_until="networkidle"); await page.wait_for_timeout(2000)
    t = await page.text_content("[data-retos-titulo]")
    ok("5 de 5" in t, f"{pref} portada: «{t}» · «{await page.text_content('[data-retos-nota]')}»")
    ok(await page.locator("[data-ranking-juego] .tabla li").count() >= 5, f"{pref} portada: rankings pintados")
    gen = await page.text_content(".ranking-general .tabla")
    ok(await page.locator(".ranking-general .tabla li").count() >= 1 and "pts" in gen, f"{pref} portada: clasificación general «{gen[:60]}»")
    await page.screenshot(path=f"{OUT}/{pref}-portada.png", full_page=True)

async def aviso(page, pref):
    await page.goto(BASE + "/juegos/canarismos/", wait_until="networkidle")
    await page.click("[data-accion=empezar]"); await page.wait_for_selector("[data-pantalla=pregunta]:not([hidden])")
    await page.click("[data-pantalla=pregunta] .avisar")
    await page.wait_for_selector("dialog.dialogo-aviso[open]")
    await page.fill("dialog.dialogo-aviso textarea", f"Prueba de aviso desde {pref}")
    await page.screenshot(path=f"{OUT}/{pref}-aviso.png")
    await page.click("dialog.dialogo-aviso [type=submit]")
    await page.wait_for_selector("dialog.dialogo-aviso .paso-gracias:not([hidden])")
    ok(True, f"{pref} aviso enviado")
    await page.click("dialog.dialogo-aviso .paso-gracias [data-cierra]")

async def sin_api(nav, pref, perfil):
    ctx = await nav.new_context(**perfil, locale="es-ES"); await ctx.add_init_script(INIT); page = await ctx.new_page()
    errores = []; page.on("pageerror", lambda e: errores.append(str(e)))
    await page.route("**/api/**", lambda r: r.abort())
    await page.goto(BASE + "/juegos/test/", wait_until="networkidle")
    await page.click("[data-accion=reto]"); await page.wait_for_timeout(800)
    av = await page.text_content(".aviso-reto")
    ok("partida libre" in av, f"{pref} sin API: aviso «{av}»")
    await page.click("[data-accion=empezar]")
    for i in range(10):
        await page.wait_for_selector("[data-pantalla=pregunta]:not([hidden])"); await page.wait_for_timeout(150)
        if await page.locator(".ordena").count():
            for b in await page.query_selector_all(".ordena .opcion"): await b.click()
            await page.click("[data-accion=comprobar]")
        else: await page.click("[data-zona] .opcion >> nth=0")
        await page.click("[data-accion=siguiente]")
    ok(await page.locator("[data-pantalla=final]:not([hidden])").count() == 1, f"{pref} sin API: la partida libre se juega entera")
    # API que cae a mitad: el reto se carga, guardar falla y se puede reintentar
    await page.unroute("**/api/**")
    await page.goto(BASE + "/juegos/canarismos/", wait_until="networkidle")
    await page.click("[data-accion=reto]")
    await page.wait_for_selector("[data-pantalla=pregunta]:not([hidden])")
    await page.route("**/api/partida", lambda r: r.fulfill(status=503, content_type="application/json", body='{"error":"x"}'))
    for i in range(10):
        await page.wait_for_selector("[data-pantalla=pregunta]:not([hidden])"); await page.wait_for_timeout(700)
        await page.click("[data-zona] .opcion >> nth=0"); await page.click("[data-accion=siguiente]")
    await alias(page, "Reintento " + pref[:3])
    await page.wait_for_selector("[data-accion=guardar]:not([hidden])", timeout=15000)
    m = await page.text_content("[data-mensaje-ranking]")
    ok("no se pierde" in m and await page.text_content("[data-accion=guardar]") == "Reintentar", f"{pref} API caída al guardar: «{m}»")
    await page.unroute("**/api/partida")
    await page.click("[data-accion=guardar]")
    await page.wait_for_selector("[data-ranking] .tabla li", timeout=15000)
    ok("Quedas" in await page.text_content("[data-mensaje-ranking]"), f"{pref} reintento guardado")
    ok(not errores, f"{pref} sin API: sin errores de JavaScript {errores}")
    await ctx.close()

async def admin(nav):
    ctx = await nav.new_context(viewport={"width": 1100, "height": 900}); page = await ctx.new_page()
    await page.goto(BASE + "/juegos/avisos/", wait_until="networkidle")
    await page.fill("#clave", "clave-de-pruebas-larga-123"); await page.click("[data-clave] [type=submit]")
    await page.wait_for_selector("[data-panel]:not([hidden])")
    n = await page.locator(".aviso").count()
    ok(n >= 2, f"admin: {n} avisos nuevos")
    await page.click("[data-detalle]"); await page.wait_for_timeout(800)
    await page.screenshot(path=f"{OUT}/admin.png", full_page=True)
    await page.click(".aviso >> nth=0 >> text=Arreglado"); await page.wait_for_timeout(500)
    ok(await page.locator(".aviso").count() == n - 1, "admin: marcar aviso como arreglado")
    await ctx.close()

async def main():
    async with async_playwright() as p:
        nav = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        for pref, perfil in PERFILES.items():
            ctx = await nav.new_context(**perfil, locale="es-ES"); await ctx.add_init_script(INIT)
            page = await ctx.new_page(); errores = []
            page.on("console", lambda m: errores.append(m.text) if m.type == "error" and "favicon" not in m.text else None)
            page.on("pageerror", lambda e: errores.append("PAGEERROR " + str(e)))
            print("##", pref)
            await quiz(page, pref, "test", PRE)
            await quiz(page, pref, "canarismos", CAN)
            await donde(page, pref, pref == "movil")
            await masmenos(page, pref)
            await cuanto(page, pref)
            await portada(page, pref)
            await aviso(page, pref)
            ok(not errores, f"{pref}: errores de consola {errores}")
            await ctx.close()
            await sin_api(nav, pref, perfil)
        await admin(nav)
        await nav.close()
    print("\n" + (f"{len(fallos)} FALLOS" if fallos else "TODO BIEN"))
    sys.exit(1 if fallos else 0)
asyncio.run(main())
