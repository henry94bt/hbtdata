#!/usr/bin/env python3
"""hbtdata.es/datos/vivienda-vacacional/ a partir de los datos del observatorio.

    python3 _taller/datos/vivienda.py --desde RUTA/exportado   # copia los datos nuevos y rehace la página
    python3 _taller/datos/vivienda.py                          # solo rehace la página

Los datos (CSV y JSON) los calcula el proyecto observatorio-vv-canarias desde la API del ISTAC. Aquí no se
calcula nada: se leen de datos/vivienda-vacacional/ y se escriben en el HTML. generar.py también llama a
genera(), así la portada de /datos/, el sitemap y llms.txt incluyen esta página cada mañana.
"""
import json
import shutil
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import MESES, fecha_larga, slug  # noqa: E402
from plantilla import (DOMINIO, PERSONA, PERSONA_COMPLETA, RAIZ, barra, cabeza, e, iconos, migas,  # noqa: E402
                       pie, scripts)

RUTA = "datos/vivienda-vacacional/"
CARPETA = RAIZ / RUTA
ARCHIVOS = ("h1_evolucion", "h2_donde_crece", "h3_precio_o_noches", "cifras_clave", "municipios")
ISTAC = ("https://www3.gobiernodecanarias.org/istac/statistical-visualizer/visualizer/collection.html"
         "?resourceType=collection&amp;agencyId=ISTAC&amp;resourceId=C00065A_000003")
PREGUNTA = "¿Dónde crece la vivienda vacacional en Canarias?"
POR_DEFECTO = "35016"  # Las Palmas de Gran Canaria


def lee(nombre):
    return json.loads((CARPETA / f"{nombre}.json").read_text(encoding="utf-8"))


def revisa(origen):
    """Se publica sin nadie delante: si algo no cuadra, se para antes de copiar nada."""
    docs = {a: json.loads((origen / f"{a}.json").read_text(encoding="utf-8")) for a in (*ARCHIVOS, "fuente")}
    nueva = docs["fuente"]
    fallos = []
    if (CARPETA / "fuente.json").exists() and nueva["datos_hasta"] < lee("fuente")["datos_hasta"]:
        fallos.append(f'los datos nuevos ({nueva["datos_hasta"]}) son más viejos que los publicados')
    for a in ("h1_evolucion", "h2_donde_crece", "h3_precio_o_noches", "cifras_clave"):
        if docs[a]["periodo"]["hasta"] != nueva["datos_hasta"]:
            fallos.append(f"{a} no es del mismo mes que fuente.json")
    comparables = {m["municipio_id"] for m in docs["municipios"]["datos"] if m["comparable"]}
    if len(docs["municipios"]["datos"]) != 88:
        fallos.append("no están los 88 municipios")
    if len(comparables) < 40 or comparables != {r["municipio_id"] for r in docs["h2_donde_crece"]["datos"]}:
        fallos.append("los municipios comparables no coinciden con h2_donde_crece")
    if fallos:
        sys.exit("No se copia nada: " + "; ".join(fallos))
    return nueva


def copia(origen):
    origen = Path(origen)
    fuente = revisa(origen)
    CARPETA.mkdir(parents=True, exist_ok=True)
    for n in [f"{a}.{x}" for a in ARCHIVOS for x in ("csv", "json")]:
        shutil.copyfile(origen / n, CARPETA / n)
    # el observatorio exporta más cosas: aquí solo se listan las que se publican
    fuente["archivos"] = [a for a in fuente["archivos"] if a["id"] in ARCHIVOS]
    (CARPETA / "fuente.json").write_text(json.dumps(fuente, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


# ---------- formatos ----------

def num(v, dec=0):
    v = round(v + (1e-9 if v >= 0 else -1e-9), dec)
    return f"{v:,.{dec}f}".replace(",", "·").replace(".", ",").replace("·", ".").replace("-", "−")


def pct(v, signo=True):
    t = num(v, 1).removesuffix(",0")
    return f"{'+' if signo and v > 0 else ''}{t}\u00a0%"


def signo(v):
    # los medios, siempre hacia fuera: −227,5 es −228, como en el resto de tablas
    n = int(abs(v) + 0.5)
    return "0" if n == 0 else f"{'+' if v > 0 else '−'}{num(n)}"


def meses_texto(periodo):
    a, b = periodo["desde"], periodo["hasta"]
    ma, mb = MESES[int(a[5:]) - 1], MESES[int(b[5:]) - 1]
    return f"{ma} y {mb} de {b[:4]}" if a[:4] == b[:4] else f"{ma} de {a[:4]} y {mb} de {b[:4]}"


# ---------- textos que dependen del dato ----------

def respuesta(c, salto=None):
    """La frase que responde. Cambia sola si cambian los datos.

    salto: si la comparación pasa por el salto de agosto de 2026, una subida del total no se da por buena.
    """
    v, i = c["var_viviendas"], c["var_ingreso_por_vivienda"]
    if salto is None:
        salto = any(a.startswith("Agosto de 2026") for a in lee("h2_donde_crece")["avisos"])
    if v >= 1 and salto:
        cola = "casi lo mismo" if abs(i) < 1 else "más" if i > 0 else "menos"
        return ("En los datos salen más viviendas vacacionales que hace un año, pero puede deberse a cómo se recogen. "
                f"Cada una ingresa {cola}")
    oferta = ("En Canarias hay casi las mismas viviendas vacacionales que hace un año" if abs(v) < 1 else
              f"En Canarias hay {'más' if v > 0 else 'menos'} viviendas vacacionales que hace un año")
    ingreso = (" y cada una ingresa casi lo mismo" if abs(i) < 1 else
               f"{' y' if (v >= 1 and i > 0) or (v <= -1 and i < 0) else ', pero'} cada una ingresa {'más' if i > 0 else 'menos'}")
    return oferta + ingreso


def causa(x, z):
    g = x["var_ingreso_vivienda_pct"]
    frases = []
    if abs(g) >= 1:
        s = 1 if g > 0 else -1
        p, n = s * z["aporte_precio_pp"], s * z["aporte_noches_pp"]
        mas = "más" if g > 0 else "menos"
        if p > 0 > n:
            frases.append(f"Se ingresa {mas} por el precio, aunque se reservan {'menos' if g > 0 else 'más'} noches.")
        elif n > 0 > p:
            frases.append(f"Se ingresa {mas} porque se reservan {mas} noches, aunque el precio {'baja' if g > 0 else 'sube'}.")
        elif p > 2 * n:
            frases.append("La diferencia de ingresos viene sobre todo del precio por noche.")
        elif n > 2 * p:
            frases.append("La diferencia de ingresos viene sobre todo de las noches reservadas.")
        else:
            frases.append("La diferencia de ingresos viene tanto del precio como de las noches reservadas.")
    if not x["tendencia_firme"]:
        frases.append("El cambio en el número de viviendas es pequeño y no se mantiene si se mira solo el último mes.")
    return " ".join(frases)


def ficha(m, x, z):
    nombre = e(m["municipio"])
    if not x:
        return (f'<p class="frase">{nombre} no llega a 100 viviendas vacacionales en alguno de los años que se comparan.</p>'
                '<p class="nota">Con tan pocas, unas casas de más o de menos cambian mucho el porcentaje y el dato engaña.</p>')
    s, g = x["saldo_viviendas"], x["var_ingreso_vivienda_pct"]
    n = int(abs(s) + 0.5)
    cambio = f"{num(n)} {'más' if s > 0 else 'menos'} que hace un año" if n else "las mismas que hace un año"
    ingreso = "casi lo mismo que entonces" if abs(g) < 1 else f"un {pct(abs(g), False)} {'más' if g > 0 else 'menos'}"
    return (f'<p class="frase">En {nombre} hay <strong>{num(x["viviendas"])} viviendas vacacionales</strong>, {cambio}. '
            f'Cada una ingresa de media <strong>{num(x["ingreso_vivienda_mes_eur"])}\u00a0€ al mes</strong>, {ingreso}.</p>'
            f'<p class="nota">{causa(x, z)}</p>')


# ---------- gráficos en HTML, sin JavaScript ----------

def barras_municipios(filas):
    """Barras a los dos lados del cero: a la derecha quien gana viviendas, a la izquierda quien pierde."""
    lo = min(0, *(f["saldo_viviendas"] for f in filas))
    hi = max(0, *(f["saldo_viviendas"] for f in filas))
    cero = 100 * -lo / (hi - lo)
    html, previo = "", None
    for f in filas:
        v = f["saldo_viviendas"]
        ancho = 100 * abs(v) / (hi - lo)
        lado = "sube" if v > 0 else "baja"
        pos = f"left:{cero:.2f}%" if v > 0 else f"left:{cero - ancho:.2f}%"
        etq = f"left:{cero + ancho:.2f}%" if v > 0 else f"right:{100 - cero + ancho:.2f}%"
        corte = " corte" if previo and previo != lado else ""
        titulo = f'{f["municipio"]}: {signo(v)} viviendas ({pct(f["var_viviendas_pct"])})'
        html += (f'<li class="{lado}{corte}" title="{e(titulo)}"><span class="etq">{e(f["municipio"])}</span>'
                 f'<span class="via"><i style="{pos};width:{ancho:.2f}%"></i>'
                 f'<span class="val" style="{etq}">{signo(v)}<small> ({pct(f["var_viviendas_pct"])})</small></span></span></li>')
        previo = lado
    return f'<ol class="barras-dobles" style="--cero:{cero:.2f}%">{html}</ol>'


def barras_agosto(serie):
    v = {r["mes"][:7]: r["viviendas"] for r in serie}
    datos = [(a, 100 * (v[f"{a}-08"] / v[f"{a}-07"] - 1)) for a in range(2019, 2027)]
    tope = max(x for _, x in datos)
    return '<ol class="barras-simples">' + "".join(
        f'<li class="{"resalta" if a == 2026 else ""}" title="Agosto de {a}: {pct(x)} respecto a julio">'
        f'<span class="etq">{a}</span><span class="via"><i style="width:{100 * x / tope:.2f}%"></i>'
        f'<span class="val" style="left:{100 * x / tope:.2f}%">{pct(x)}</span></span></li>' for a, x in datos) + "</ol>"


def linea(serie):
    paso, tope = 20000, 60000
    while max(r["viviendas"] for r in serie) > tope:
        tope += paso
    n, W, H = len(serie) - 1, 1000, 280
    pts = [(W * i / n, H - H * r["viviendas"] / tope) for i, r in enumerate(serie)]
    rej = "".join(f'<line x1="0" x2="{W}" y1="{H - H * t / tope:.1f}" y2="{H - H * t / tope:.1f}"/>' for t in range(0, tope + 1, paso))
    bandas = "".join(
        f'<rect x="{x - W / n / 2:.1f}" y="0" width="{W / n:.1f}" height="{H}"><title>{MESES[int(r["mes"][5:7]) - 1]} de {r["mes"][:4]}: '
        f'{num(r["viviendas"])} viviendas</title></rect>' for (x, _), r in zip(pts, serie))
    ejey = "".join(f'<span style="top:{100 - 100 * t / tope:.2f}%">{num(t)}</span>' for t in range(0, tope + 1, paso))
    ejex = "".join(f'<span style="left:{100 * i / n:.2f}%">{r["mes"][:4]}</span>'
                   for i, r in enumerate(serie) if r["mes"][5:7] == "01")
    d = "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    a, b = serie[0], serie[-1]
    return (f'<div class="lienzo-lineas" role="img" aria-label="Viviendas vacacionales disponibles en Canarias por mes: '
            f'{num(a["viviendas"])} al empezar la serie y {num(b["viviendas"])} en el último mes">'
            f'<div class="eje-y" aria-hidden="true">{ejey}</div><div class="area"><svg viewBox="0 0 {W} {H}" preserveAspectRatio="none">'
            f'<g class="rejilla">{rej}</g><path class="acento" d="{d}"/><g class="bandas">{bandas}</g></svg></div>'
            f'<div class="eje-x" aria-hidden="true">{ejex}</div></div>')


# ---------- página ----------

ESTILO = """<style>
.buscador{display:grid;gap:22px;max-width:46rem}
.buscador select{font:inherit;font-size:1.1rem;color:var(--claro);background:var(--fondo);border:1px solid rgba(247,243,236,.32);border-radius:12px;padding:12px 14px;width:100%;max-width:26rem}
.sin-js .buscador select{display:none}
.frase{font-size:clamp(1.3rem,2.7vw,1.8rem);line-height:1.4}
.frase strong{font-weight:400;color:var(--ocre)}
.barras-dobles,.barras-simples{list-style:none;font-size:.9rem}
.barras-dobles li,.barras-simples li{display:grid;grid-template-columns:15rem 1fr;align-items:center;min-height:30px}
.barras-simples{max-width:46rem;margin:26px 0}.barras-simples li{grid-template-columns:3.4rem 1fr}
.barras-dobles .etq{line-height:1.2;padding-right:12px}
.barras-dobles .via{position:relative;height:30px;margin:0 7.5rem}
.barras-dobles .via::before{content:"";position:absolute;left:var(--cero);top:0;bottom:0;width:1px;background:var(--tenue)}
.barras-simples .via{position:relative;height:30px;margin-right:4.5rem}
.via i{position:absolute;top:7px;height:16px;min-width:2px;background:var(--suave)}
.sube .via i,.resalta .via i{background:var(--ocre)}
.sube .via i,.barras-simples .via i{border-radius:0 4px 4px 0}.baja .via i{border-radius:4px 0 0 4px}
.via .val{position:absolute;top:50%;transform:translateY(-50%);padding:0 7px;white-space:nowrap;font-variant-numeric:tabular-nums}
.via small{color:var(--tenue)}.corte{margin-top:16px}
.leyenda .cuadro{width:12px;height:12px;border-radius:3px}
@media(max-width:620px){.barras-dobles{font-size:.82rem}.barras-dobles li{grid-template-columns:8.6rem 1fr}.barras-dobles .via{margin:0 2.7rem}.barras-dobles small{display:none}.eje-x span:nth-child(even){display:none}}
</style>
"""

GUION = """<script type="application/json" id="fichas">%s</script>
<script>
(function(){'use strict';
 var f=JSON.parse(document.getElementById('fichas').textContent),s=document.getElementById('muni'),z=document.getElementById('ficha');
 function pon(id){z.innerHTML=f[id].h;s.value=id}
 function deUrl(){var h=location.hash.slice(1);for(var id in f)if(f[id].s===h){pon(id);return true}return false}
 s.addEventListener('change',function(){pon(s.value);history.replaceState(null,'','#'+f[s.value].s)});
 window.addEventListener('hashchange',deUrl);
 if(deUrl())document.getElementById('municipio').scrollIntoView();
})();
</script>
"""


def pagina():
    h1, h2, h3, cif, mun = (lee(a) for a in ARCHIVOS)
    fuente = lee("fuente")
    c = {r["cifra"]: r["valor"] for r in cif["datos"]}
    x = {r["municipio_id"]: r for r in h2["datos"]}
    z = {r["territorio_id"]: r for r in h3["datos"]}
    raiz, url = "../../", f"{DOMINIO}/{RUTA}"
    actualizado = date.fromisoformat(fuente["actualizado_por_istac"])
    meses = meses_texto(h2["periodo"])
    pie_fuente = (f'<p class="fuente">Fuente: <a href="{ISTAC}">ISTAC, Estadística Experimental de Vivienda '
                  f'Vacacional</a>. Datos hasta {MESES[int(fuente["datos_hasta"][5:]) - 1]} de {fuente["datos_hasta"][:4]}, '
                  f'actualizados el {fecha_larga(actualizado)}. Elaboración propia.</p>')
    canarias = [r for r in h1["datos"] if r["nivel"] == "canarias"]
    suben = [r for r in h2["datos"] if r["saldo_viviendas"] > 0][:10]
    bajan = [r for r in h2["datos"] if r["saldo_viviendas"] < 0][-10:]
    resp = respuesta(c)

    fichas = {m["municipio_id"]: {"s": slug(m["municipio"]), "h": ficha(m, x.get(m["municipio_id"]), z.get(m["municipio_id"]))}
              for m in mun["datos"]}
    assert len({f["s"] for f in fichas.values()}) == len(fichas) == 88
    grupos = {}
    for m in mun["datos"]:
        grupos.setdefault(m["isla"], []).append(m)
    opciones = "".join(
        f'<optgroup label="{e(isla)}">' + "".join(
            f'<option value="{m["municipio_id"]}"{" selected" if m["municipio_id"] == POR_DEFECTO else ""}>{e(m["municipio"])}</option>'
            for m in ms) + "</optgroup>" for isla, ms in grupos.items())

    filas_islas = "".join(
        f'<tr><th scope="row">{e(r["territorio"])}</th><td class="num">{num(r["ingreso_vivienda_mes_eur"])}\u00a0€</td>'
        f'<td class="num"><strong>{pct(r["var_ingreso_vivienda_pct"])}</strong></td><td class="num">{pct(r["var_precio_noche_pct"])}</td>'
        f'<td class="num">{pct(r["var_noches_vivienda_pct"])}</td></tr>' for r in h3["datos"] if r["nivel"] != "municipio")
    filas_mun = "".join(
        f'<tr><th scope="row">{e(r["municipio"])}<small> {e(r["isla"])}</small></th><td class="num">{num(r["viviendas"])}</td>'
        f'<td class="num">{signo(r["saldo_viviendas"])}</td><td class="num">{pct(r["var_viviendas_pct"])}</td>'
        f'<td class="num">{num(r["ingreso_vivienda_mes_eur"])}\u00a0€</td><td class="num">{pct(r["var_ingreso_vivienda_pct"])}</td></tr>'
        for r in sorted(h2["datos"], key=lambda r: (-r["viviendas"], r["municipio"])))

    preguntas = [
        ("¿Qué cuenta como vivienda vacacional disponible?",
         "La que se alquila entera en plataformas digitales y se reservó al menos una vez ese mes o el anterior. No son todas las "
         "anunciadas ni las inscritas en el registro. Si baja la demanda, también baja esta cifra."),
        ("¿Los ingresos son lo que gana el propietario?",
         "No. Es lo que se paga por el alojamiento, sin descontar comisiones, limpieza, impuestos ni otros gastos. Tampoco se descuenta la inflación."),
        ("¿Por qué no salen todos los municipios?",
         "Solo se comparan los que tienen 100 viviendas o más de media en los tres años que se miran. Con menos, unas pocas casas cambian "
         f"mucho el porcentaje. Entran {num(c['municipios_analizados'])} de los 88."),
        ("¿Por qué se comparan dos meses y no el año entero?",
         "Porque en octubre de 2025 la estancia media y el precio por noche cambian de golpe en casi todos los municipios, y puede "
         "deberse a cómo se recogen los datos. Los dos periodos que se comparan son posteriores a ese salto."),
    ]
    titulo = "¿Dónde crece la vivienda vacacional en Canarias? Por municipios · hbtdata"
    descripcion = (f"{resp}. Busca tu municipio: cuántas viviendas vacacionales hay, cuánto ingresa cada una y qué cambió en un año. "
                   "Datos del ISTAC.")
    jsonld = {"@context": "https://schema.org", "@graph": [
        {"@type": "WebPage", "@id": f"{url}#pagina", "url": url, "name": titulo, "description": descripcion, "inLanguage": "es",
         "isPartOf": {"@id": f"{DOMINIO}/#web"}, "author": PERSONA, "dateModified": actualizado.isoformat(),
         "image": f"{DOMINIO}/assets/og-vivienda-vacacional.png", "mainEntity": {"@id": f"{url}#datos"}},
        {"@type": "Dataset", "@id": f"{url}#datos", "name": "Vivienda vacacional en Canarias por municipios",
         "description": "Viviendas vacacionales disponibles, ingresos por vivienda y su variación interanual en islas y municipios de "
                        "Canarias, calculados a partir de la Estadística Experimental de Vivienda Vacacional del ISTAC.",
         "url": url, "inLanguage": "es", "creator": PERSONA, "isAccessibleForFree": True, "creditText": fuente["cita"],
         "isBasedOn": [{"@type": "CreativeWork", "name": f'ISTAC, {d["id"]} (v{d["version"]})', "url": d["url"]} for d in fuente["datasets"]],
         "spatialCoverage": {"@type": "Place", "name": "Canarias, España"},
         "temporalCoverage": f'{h1["periodo"]["desde"]}/{h1["periodo"]["hasta"]}', "dateModified": actualizado.isoformat(),
         "variableMeasured": ["Viviendas vacacionales disponibles", "Ingreso por vivienda y mes (euros)"],
         "distribution": [{"@type": "DataDownload", "encodingFormat": "text/csv", "contentUrl": f"{url}{a}.csv", "name": n}
                          for a, n in (("h1_evolucion", "Serie mensual de Canarias e islas"), ("h2_donde_crece", "Comparación por municipios"),
                                       ("h3_precio_o_noches", "Precio y noches por territorio"))]},
        migas([("hbtdata", f"{DOMINIO}/"), ("Datos", f"{DOMINIO}/datos/"), ("Vivienda vacacional", url)]),
        {"@type": "FAQPage", "@id": f"{url}#preguntas", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in preguntas]},
        PERSONA_COMPLETA,
    ]}
    faq = "".join(f"<details><summary>{e(q)}</summary><p>{e(a)}</p></details>" for q, a in preguntas)
    datos_js = json.dumps(fichas, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    return (cabeza(titulo, descripcion, url, jsonld, raiz, f"{DOMINIO}/assets/og-vivienda-vacacional.png").replace("</head>", ESTILO + "</head>")
            + "<body>\n" + iconos() + "\n" + barra(raiz, "datos/") + f"""
<main id="contenido">
  <section class="cabecera">
    <div class="envuelve">
      <p class="miga mono"><b>//</b><a href="{raiz}datos/">datos</a> / vivienda vacacional</p>
      <h1 class="titular">{PREGUNTA}</h1>
      <p class="entrada"><strong>{resp}.</strong> Suben {num(c['municipios_que_crecen'])} de los {num(c['municipios_analizados'])} municipios analizados. Se comparan {meses} con los mismos meses del año anterior.</p>
      <div class="cifras">
        <div class="cifra"><span class="mono">Viviendas</span><span class="valor">{num(c['viviendas'])}</span><p>de media al mes, <strong>{pct(c['var_viviendas'])}</strong> en un año</p></div>
        <div class="cifra destaca"><span class="mono">Ingreso por vivienda</span><span class="valor">{num(c['ingreso_por_vivienda_mes'])}<small>€ al mes</small></span><p><strong>{pct(c['var_ingreso_por_vivienda'])}</strong> en un año, sin descontar la inflación</p></div>
        <div class="cifra"><span class="mono">Ingresos totales</span><span class="valor">{num(c['ingresos'] / 1e6)}<small>millones de €</small></span><p>en los dos meses, <strong>{pct(c['var_ingresos'])}</strong> en un año</p></div>
      </div>
      {pie_fuente}
    </div>
  </section>

  <section id="municipio">
    <div class="envuelve">
      <div class="cabeza-seccion"><p class="mono"><b>//</b> Tu municipio</p><h2><label for="muni">¿Qué pasa en tu municipio?</label></h2></div>
      <div class="buscador"><select id="muni" autocomplete="off">{opciones}</select><div id="ficha" aria-live="polite">{fichas[POR_DEFECTO]['h']}</div></div>
      {pie_fuente}
    </div>
  </section>

  <section class="panel">
    <div class="envuelve">
      <div class="cabeza-seccion"><p class="mono"><b>//</b> Municipios</p><h2>Dónde crece y dónde baja</h2><p>Los que más viviendas ganan y los que más pierden en un año.</p></div>
      <ul class="leyenda"><li><i class="cuadro" style="background:var(--ocre)"></i>Gana viviendas</li><li><i class="cuadro" style="background:var(--suave)"></i>Pierde viviendas</li></ul>
      {barras_municipios(suben + bajan)}
      {pie_fuente}
      <details class="datos-tabla"><summary>Ver los {num(c['municipios_analizados'])} municipios</summary><div class="tabla-envuelve" tabindex="0"><table><thead><tr><th scope="col">Municipio</th><th scope="col" class="num">Viviendas</th><th scope="col" class="num">Saldo</th><th scope="col" class="num">Cambio</th><th scope="col" class="num">€ por vivienda y mes</th><th scope="col" class="num">Cambio</th></tr></thead><tbody>{filas_mun}</tbody></table></div></details>
    </div>
  </section>

  <section>
    <div class="envuelve">
      <div class="cabeza-seccion"><p class="mono"><b>//</b> Precio o noches</p><h2>Por qué cambia lo que ingresa cada vivienda</h2><p>El ingreso depende de dos cosas: a cuánto se alquila la noche y cuántas noches se reservan.</p></div>
      <div class="tabla-envuelve" tabindex="0"><table><thead><tr><th scope="col">Territorio</th><th scope="col" class="num">Ingreso al mes</th><th scope="col" class="num">Cambio</th><th scope="col" class="num">Precio por noche</th><th scope="col" class="num">Noches por vivienda</th></tr></thead><tbody>{filas_islas}</tbody></table></div>
      {pie_fuente}
    </div>
  </section>

  <section class="panel">
    <div class="envuelve">
      <div class="cabeza-seccion"><p class="mono"><b>//</b> Control de calidad</p><h2>El dato que no me creí</h2></div>
      <div class="texto"><p>En agosto de 2026 las viviendas disponibles subieron de golpe, y en casi todos los municipios a la vez. Contado tal cual, parecía el regreso del crecimiento.</p><p>Lo comparé con otros años. Entre 2022 y 2025 el cambio de julio a agosto rondaba el 1&nbsp;%. Entre 2019 y 2021 hubo subidas parecidas, aunque menores.</p></div>
      {barras_agosto(canarias)}
      <div class="texto"><p>Puede ser real o puede que cambiara la forma de recoger los datos. No está confirmado, así que aquí no se afirma que el total vuelva a crecer. Qué municipios suben más que otros es más fiable: un cambio en la recogida afectaría a todos de forma parecida.</p></div>
      {pie_fuente}
    </div>
  </section>

  <section>
    <div class="envuelve">
      <div class="cabeza-seccion"><p class="mono"><b>//</b> Desde 2019</p><h2>Viviendas disponibles en Canarias, mes a mes</h2></div>
      {linea(canarias)}
      {pie_fuente}
    </div>
  </section>

  <section class="panel">
    <div class="envuelve">
      <div class="cabeza-seccion"><p class="mono"><b>//</b> Preguntas</p><h2>Para leer bien estas cifras</h2></div>
      <div class="preguntas">{faq}</div>
    </div>
  </section>

  <section>
    <div class="envuelve">
      <div class="texto">
        <p class="mono"><b>//</b> Cómo está hecho</p>
        <p>Los datos se descargan de la API del ISTAC con Python y se calculan con SQL en DuckDB. Antes de publicar pasan varias comprobaciones: que no falten municipios, que las sumas cuadren, que no cambien las unidades o que no haya saltos raros sin revisar. La página se rehace sola cuando el ISTAC publica un mes nuevo. El código está en <a href="https://github.com/henry94bt/observatorio-vv-canarias">GitHub</a>.</p>
        <p>Los datos, para que los uses (CSV): <a href="h1_evolucion.csv">serie mensual</a>, <a href="h2_donde_crece.csv">municipios</a> y <a href="h3_precio_o_noches.csv">precio y noches</a>. Si los publicas, cita al ISTAC y la fecha, que están en <a href="fuente.json">fuente.json</a>. El ISTAC no participa en este análisis ni lo avala.</p>
      </div>
    </div>
  </section>
</main>

""" + pie(raiz) + GUION % datos_js + scripts(raiz))


# ---------- piezas para la portada, el sitemap y llms.txt ----------

def tarjeta(raiz):
    c = {r["cifra"]: r["valor"] for r in lee("cifras_clave")["datos"]}
    return (f'<li class="tarjeta grande"><span class="mono"><b>//</b> Vivienda vacacional · Canarias · por municipios</span>'
            f'<h3><a href="{raiz}{RUTA}">{PREGUNTA}</a></h3><p><strong>{respuesta(c)}.</strong> Busca tu municipio y mira qué cambió en un año.</p>'
            f'<div class="pie"><span class="mono">Ver tu municipio</span><svg class="ico trazo"><use href="#i-flecha"/></svg></div></li>')


def actualizado():
    return lee("fuente")["actualizado_por_istac"]


def linea_llms():
    return (f"- **{PREGUNTA}** {DOMINIO}/{RUTA} (viviendas e ingreso por vivienda en islas y municipios, con datos del ISTAC; "
            f"CSV: {DOMINIO}/{RUTA}h2_donde_crece.csv)\n")


def genera():
    (CARPETA / "index.html").write_text(pagina(), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    if "--desde" in sys.argv:
        copia(sys.argv[sys.argv.index("--desde") + 1])
    genera()
    print(f"{RUTA}index.html · datos hasta {lee('fuente')['datos_hasta']}")
