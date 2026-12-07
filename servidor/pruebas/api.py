# Pruebas de la API contra wrangler local (localhost:8788).
import json, time, urllib.request, sys, os
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
B = os.environ.get("BASE", "http://localhost:8788").rstrip("/") + "/api/"
ADMIN = os.environ.get("ADMIN", "clave-de-pruebas-larga-123")
fallos = 0
def ok(c, m):
    global fallos
    print(("  ok: " if c else "  FALLO: ") + m)
    if not c: fallos += 1
def pide(ruta, metodo="GET", cuerpo=None, codigo=None, cab=None, crudo=None):
    h = {"content-type": "application/json"} if cuerpo is not None or crudo is not None else {}
    h["user-agent"] = "Mozilla/5.0 (pruebas hbtdata)"   # Cloudflare bloquea el de Python por defecto
    if codigo: h["x-codigo"] = codigo
    h.update(cab or {})
    data = crudo if crudo is not None else (json.dumps(cuerpo).encode() if cuerpo is not None else None)
    req = urllib.request.Request(B + ruta, method=metodo, headers=h, data=data)
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        try: return e.code, json.load(e)
        except Exception: return e.code, {}

pre = {q["id"]: q for q in json.load(open(RAIZ + "/juegos/datos/preguntas-canarias.json"))["preguntas"]}
can = {q["id"]: q for q in json.load(open(RAIZ + "/juegos/datos/canarismos.json"))["preguntas"]}
sit = {s["id"]: s for s in json.load(open(RAIZ + "/juegos/datos/sitios-canarias.json"))["sitios"]}
mun = {m["id"]: m for m in json.load(open(RAIZ + "/juegos/datos/municipios-canarias.json"))["municipios"]}
cif = {q["id"]: q for q in json.load(open(RAIZ + "/juegos/datos/cifras-canarias.json"))["preguntas"]}
def perfecto(juego, ids):
    if juego in ("test", "canarismos"):
        banco = pre if juego == "test" else can; out = {}
        for i in ids:
            q = banco[i]
            out[i] = [e["nombre"] for e in sorted(q["elementos"], key=lambda e: e["valor"], reverse=q["orden"] != "asc")] if q["tipo"] == "ordena" else q["correcta"]
        return out
    if juego == "donde-esta": return {i: {"lat": sit[i]["lat"], "lng": sit[i]["lng"]} for i in ids}
    if juego == "cuanto-crees": return {i: cif[i]["valor"] for i in ids}
    return ["mas" if mun[ids[k + 1]]["habitantes"] >= mun[ids[k]]["habitantes"] else "menos" for k in range(len(ids) - 1)]

print("# Alias")
for a, esperado in [("ab", 400), ("VOX canario", 400), ("Неnry", 400), ("computadora", 201), ("Guanche_92", 201), ("guanche 92", 409)]:
    s, j = pide("jugador", "POST", {"alias": a}); ok(s == esperado, f"alias {a!r} -> {s} {j.get('error','')}")
s, j = pide("jugador", "POST", crudo=b'alias=Hola', cab={"content-type": "application/x-www-form-urlencoded"}); ok(s == 415, f"formulario de otra web -> {s}")
s, j = pide("jugador", "POST", {"alias": "Intruso"}, cab={"origin": "https://malo.example"}); ok(s == 403, f"origen ajeno -> {s}")
s, j = pide("jugador", "POST", crudo=b'[1,2]'); ok(s == 400, f"cuerpo no objeto -> {s}")
s, j = pide("jugador", "POST", {"alias": "Tester Uno"}); c1 = j["codigo"]; ok(s == 201 and len(c1) == 19, "crea alias con código")
s, j = pide("jugador", codigo=c1.lower().replace("-", " ")); ok(s == 200 and j["alias"] == "Tester Uno" and j["racha"] == 0, "recupera con código en minúsculas y espacios")
s, j = pide("jugador", codigo="AAAA-BBBB-CCCC-DDDD"); ok(s == 404, "código inexistente -> 404")

print("# Reto")
s, r = pide("reto?juego=test", codigo=c1); ok(s == 200 and len(r["ids"]) == 10 and r["ranking"] and r["alias"] == "Tester Uno", "reto con alias")
s, r0 = pide("reto?juego=test"); ok(r0["ids"] == r["ids"], "mismo reto para todos")
s, x = pide("reto?juego=__proto__"); ok(s == 400, "juego __proto__ -> 400")
s, x = pide("reto?juego=constructor"); ok(s == 400, "juego constructor -> 400")

print("# Partida")
resp = perfecto("test", r["ids"])
s, p = pide("partida", "POST", {"juego": "test", "token": r["token"], "respuestas": resp}, c1); ok(s == 400 and "rápido" in p["error"], "demasiado rápido")
s, p = pide("partida", "POST", {"juego": "test", "token": r["token"], "respuestas": resp}); ok(s == 401, "sin alias -> 401")
s, p = pide("partida", "POST", {"juego": "test", "token": r["token"][:-2] + "00", "respuestas": resp}, c1); ok(s == 400, "token manipulado -> 400")
s, p = pide("partida", "POST", {"juego": "test", "token": r["token"] + ".x", "respuestas": resp}, c1); ok(s == 400, "token con trozo extra -> 400")
s, p = pide("partida", "POST", {"juego": "canarismos", "token": r["token"], "respuestas": resp}, c1); ok(s == 400, "token de otro juego -> 400")
time.sleep(8.3)
resp[r["ids"][0]] = "nada"
s, p = pide("partida", "POST", {"juego": "test", "token": r["token"], "respuestas": resp}, c1)
ok(s == 201 and p["puntos"] == 9 and p["dia"]["yo"]["puesto"] == 1 and p["racha"] == 1 and p["dia"]["total"] == 1, f"partida guardada: {p.get('puntos')} pts, puesto {p.get('dia',{}).get('yo')}, racha {p.get('racha')}")
s, p2 = pide("partida", "POST", {"juego": "test", "token": r["token"], "respuestas": resp}, c1); ok(s == 409, "repetir -> 409")
s, r2 = pide("reto?juego=test", codigo=c1); ok(r2["jugado"]["puntos"] == 9 and r2["racha"] == 1 and r2.get("hoy") is True, "reto dice jugado y racha")

print("# Varios jugadores y ranking")
codigos = []
for k in range(6):
    s, j = pide("jugador", "POST", {"alias": f"Jugador {k}"}); codigos.append(j["codigo"])
retos = {c: pide("reto?juego=test", codigo=c)[1] for c in codigos}
time.sleep(8.3)
for k, c in enumerate(codigos):
    rr = retos[c]; rs = perfecto("test", rr["ids"])
    for i in rr["ids"][:k]: rs[i] = "mal"
    s, p = pide("partida", "POST", {"juego": "test", "token": rr["token"], "respuestas": rs}, c)
    ok(s == 201, f"Jugador {k}: {p.get('puntos')} pts, puesto {p.get('dia',{}).get('yo',{}).get('puesto')} de {p.get('dia',{}).get('total')}")
s, rk = pide("ranking?juego=test&periodo=dia", codigo=codigos[5]); ok(rk["total"] == 7 and rk["top"][0]["alias"] == "Jugador 0" and rk["yo"]["puesto"] == 7, f"ranking día: total {rk['total']}, primero {rk['top'][0]['alias']}, yo {rk['yo']}")
s, rk = pide("ranking?juego=test&periodo=semana"); ok(rk["total"] == 7 and rk["yo"] is None, "ranking semana anónimo")
s, t = pide("ranking?juego=todos"); ok(s == 200 and set(t["juegos"]) == {"test", "canarismos", "donde-esta", "mas-o-menos", "cuanto-crees", "general"} and t["juegos"]["test"]["total"] == 7, "ranking de todos (y la general) en una petición")
ok(t["juegos"]["general"]["top"][0]["alias"] == "Jugador 0" and t["juegos"]["general"]["top"][0]["puntos"] == 10, f"general de hoy: {[(f['alias'], f['puntos']) for f in t['juegos']['general']['top'][:3]]}")
s, g = pide("ranking?juego=general&periodo=semana", codigo=codigos[1]); ok(s == 200 and g["yo"]["puesto"] == 2 and g["yo"]["puntos"] == 8, f"general de la semana con mi puesto: {g.get('yo')}")
s, rk = pide("ranking?juego=test&fecha=2026-13-45"); ok(s == 200 and rk["fecha"] != "2026-13-45", "fecha inválida -> hoy")

print("# Los otros cuatro juegos, perfectos")
for juego in ["canarismos", "donde-esta", "cuanto-crees", "mas-o-menos"]:
    s, rr = pide(f"reto?juego={juego}", codigo=c1)
    espera = {"canarismos": 8.3, "donde-esta": 5.3, "cuanto-crees": 5.3, "mas-o-menos": 44}[juego]
    time.sleep(espera)
    s, p = pide("partida", "POST", {"juego": juego, "token": rr["token"], "respuestas": perfecto(juego, rr["ids"])}, c1)
    ok(s == 201 and p["puntos"] == p["max"], f"{juego}: {p.get('puntos')} de {p.get('max')} (racha {p.get('racha')})")

print("# Avisos")
s, a = pide("aviso", "POST", {"tipo": "manual", "juego": "test", "pagina": "/juegos/test/?x=1", "texto": "La pregunta de Tejeda está mal", "contexto": "¿Tejeda tiene más…", "ancho": 390},
            codigo=c1, cab={"user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile Safari/604.1"})
ok(s == 201 and a["id"] >= 1, "aviso manual")
s, a = pide("aviso", "POST", {"tipo": "manual", "texto": "a"}); ok(s == 400, "aviso vacío -> 400")
s, a = pide("aviso", "POST", {"tipo": "auto", "texto": "TypeError x @ juegos/test.js:1:2", "juego": "zzz"}); ok(s == 201, "aviso automático")
s, l = pide("admin?ver=avisos"); ok(s == 401, "admin sin contraseña -> 401")
s, l = pide("admin?ver=avisos", cab={"authorization": "Bearer mala"}); ok(s == 401, "admin contraseña mala -> 401")
s, l = pide("admin?ver=avisos", cab={"authorization": "Bearer " + ADMIN})
ok(s == 200 and len(l["avisos"]) == 2 and l["avisos"][1]["navegador"] == "iPhone · Safari · 390 px" and l["avisos"][1]["pagina"] == "/juegos/test/" and l["avisos"][1]["alias"] == "Tester Uno" and l["avisos"][0]["juego"] is None, f"lista de avisos {l.get('avisos', [{}])[-1] if s == 200 else l}")
s, x = pide("admin", "POST", {"accion": "aviso", "id": l["avisos"][1]["id"], "estado": "arreglado", "nota": "Corregido"}, cab={"authorization": "Bearer " + ADMIN}); ok(s == 200, "marcar aviso arreglado")
s, l = pide("admin?ver=avisos&estado=nuevo", cab={"authorization": "Bearer " + ADMIN}); ok(len(l["avisos"]) == 1, "filtro por estado")
s, x = pide("admin", "POST", {"accion": "ocultar", "alias": "jugador 0"}, cab={"authorization": "Bearer " + ADMIN}); ok(s == 200 and x["oculto"], "ocultar alias")
s, c = pide("admin?ver=cifras", cab={"authorization": "Bearer " + ADMIN}); ok(s == 200 and c["jugadores"]["total"] >= 8, f"cifras: {c.get('jugadores')} {c.get('dias')}")

print("\n" + (f"{fallos} FALLOS" if fallos else "TODO BIEN"))
sys.exit(1 if fallos else 0)
