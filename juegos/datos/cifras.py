#!/usr/bin/env python3
"""Genera cifras-canarias.json para el juego «¿Cuánto crees?» (hbtdata.es/juegos/cuanto-crees/).

    python3 juegos/datos/cifras.py

Cada pregunta es una cifra oficial que se adivina con un deslizador. Las cifras salen de las APIs del
ISTAC (indicadores) y del INE (Padrón), con su año. Solo se usan indicadores cuya unidad está clara
(personas, cabezas, euros, años, hectáreas) y años completos. Si un dato no llega, la pregunta no entra.
Solo usa la biblioteca estándar.
"""
import datetime
import hashlib
import json
import math
import os
import random
import sys
import time
import urllib.request

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import construir  # noqa: E402  (padrón del INE y superficie del ISTAC)

HOY = datetime.date.today()
ISTAC = "https://datos.canarias.es/api/estadisticas/indicators/v1.0/indicators/"
GEO = {"ES70": "Canarias", "ES708": "Lanzarote", "ES704": "Fuerteventura", "ES705": "Gran Canaria",
       "ES709": "Tenerife", "ES707": "La Palma", "ES706": "La Gomera", "ES703": "El Hierro"}
ULTIMO_AÑO_COMPLETO = HOY.year - 1


def pide(url):
    for k in range(6):
        try:
            req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "hbtdata-juegos"})
            return json.load(urllib.request.urlopen(req, timeout=120))
        except Exception:
            if k == 5:
                raise
            time.sleep(3 + 4 * k)


_cache = {}


def istac(indicador, lugar="Canarias"):
    """Último año completo con dato de un indicador anual del ISTAC: (año, valor)."""
    if indicador not in _cache:
        d = pide(ISTAC + indicador + "/data?granularity=TIME[YEARLY]")
        dim = d["dimension"]
        gi, ti, mi = (dim[x]["representation"]["index"] for x in ("GEOGRAPHICAL", "TIME", "MEASURE"))
        T, M = dim["TIME"]["representation"]["size"], dim["MEASURE"]["representation"]["size"]
        valores = {}
        for g, gidx in gi.items():
            if g not in GEO:
                continue
            for t in sorted(ti, reverse=True):
                if int(t) > ULTIMO_AÑO_COMPLETO:
                    continue                                   # años sin terminar, fuera
                v = d["observation"][(gidx * T + ti[t]) * M + mi["ABSOLUTE"]]
                if v not in ("", None, "."):
                    valores[GEO[g]] = (int(t), float(v))
                    break
        _cache[indicador] = valores
        time.sleep(0.5)
    return _cache[indicador][lugar]


def fuente_istac(indicador, año, nombre):
    return {"nombre": f"ISTAC · {nombre}", "url": ISTAC + indicador, "fecha": str(año)}


def num(x, dec=0):
    s = f"{x:,.{dec}f}"
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


def pregunta(id_, enunciado, valor, unidad, fuente, dato, dec=0, escala="log", rango=None):
    """El rango del deslizador se fija con una semilla para que la respuesta no caiga siempre en el centro."""
    rnd = random.Random(hashlib.sha256(id_.encode()).hexdigest())
    if rango is None:
        abajo, arriba = rnd.uniform(0.7, 1.3), rnd.uniform(0.7, 1.3)          # órdenes de magnitud
        lo, hi = valor / 10 ** abajo, valor * 10 ** arriba
        paso = 10 ** max(0, math.floor(math.log10(lo)) - 1)
        lo, hi = max(paso, math.floor(lo / paso) * paso), math.ceil(hi / paso) * paso
        rango = [lo, hi]
    assert rango[0] < valor < rango[1], (id_, valor, rango)
    return {"id": id_, "enunciado": enunciado, "valor": round(valor, dec), "unidad": unidad, "decimales": dec,
            "escala": escala, "min": rango[0], "max": rango[1], "dato": dato, "fuente": fuente}


def preguntas():
    q = []
    F_TUR = "Turistas recibidos por vía aérea, sin residentes en Canarias"

    def turistas(lugar, id_):
        a, v = istac("TURISTAS", lugar)
        donde = "a Canarias" if lugar == "Canarias" else f"a {lugar}"
        return pregunta(id_, f"¿Cuántos turistas llegaron en avión {donde} en {a}?", v, "turistas",
                        fuente_istac("TURISTAS", a, F_TUR),
                        f"{num(v)} turistas en {a}, sin contar a los residentes en Canarias.")
    q += [turistas("Canarias", "turistas-canarias"), turistas("Tenerife", "turistas-tenerife"), turistas("Lanzarote", "turistas-lanzarote")]

    a, v = istac("GASTO_TURISTICO_TURISTA")
    q.append(pregunta("gasto-turista", f"¿Cuánto gastó de media cada turista en su viaje a Canarias en {a}?", v, "€",
                      fuente_istac("GASTO_TURISTICO_TURISTA", a, "Gasto medio por turista"),
                      f"{num(v, 2)} € por turista y viaje, contando lo pagado antes y durante el viaje (turistas de 16 años o más).",
                      dec=2, rango=[300, 4000], escala="lineal"))

    for lugar, id_ in (("Canarias", "cabras-canarias"), ("Fuerteventura", "cabras-fuerteventura")):
        a, v = istac("GANADO_CAPRINO", lugar)
        q.append(pregunta(id_, f"¿Cuántas cabras había en {lugar} en {a}?", v, "cabras",
                          fuente_istac("GANADO_CAPRINO", a, "Censo ganadero, ganado caprino"),
                          f"{num(v)} cabras según el censo ganadero de {a}."))
    a, v = istac("GANADO_OVINO")
    q.append(pregunta("ovejas-canarias", f"¿Cuántas ovejas había en Canarias en {a}?", v, "ovejas",
                      fuente_istac("GANADO_OVINO", a, "Censo ganadero, ganado ovino"), f"{num(v)} ovejas según el censo ganadero de {a}."))
    a, v = istac("GANADO_BOVINO", "Gran Canaria")
    q.append(pregunta("vacas-gran-canaria", f"¿Cuántas vacas había en Gran Canaria en {a}?", v, "vacas",
                      fuente_istac("GANADO_BOVINO", a, "Censo ganadero, ganado bovino"), f"{num(v)} cabezas de ganado bovino según el censo de {a}."))

    for lugar, id_ in (("Canarias", "coches-canarias"), ("El Hierro", "coches-el-hierro")):
        a, v = istac("PARQUE_VEHICULOS_TURISMOS", lugar)
        q.append(pregunta(id_, f"¿Cuántos coches (turismos) había en {lugar} a 31 de diciembre de {a}?", v, "coches",
                          fuente_istac("PARQUE_VEHICULOS_TURISMOS", a, "Parque de vehículos, turismos"), f"{num(v)} turismos en circulación."))

    for lugar, id_, txt in (("Canarias", "aviones-canarias", "los aeropuertos de Canarias"), ("La Gomera", "aviones-la-gomera", "el aeropuerto de La Gomera")):
        a, v = istac("TRAFICO_AEREO_PASAJEROS", lugar)
        q.append(pregunta(id_, f"¿Cuántos pasajeros pasaron por {txt} en {a}, sumando llegadas y salidas?", v, "pasajeros",
                          fuente_istac("TRAFICO_AEREO_PASAJEROS", a, "Tráfico aéreo comercial, pasajeros"),
                          f"{num(v)} pasajeros. Cada llegada y cada salida cuentan por separado."))

    for lugar, id_ in (("Canarias", "nacimientos-canarias"), ("El Hierro", "nacimientos-el-hierro")):
        a, v = istac("NACIMIENTOS", lugar)
        q.append(pregunta(id_, f"¿Cuántos bebés nacieron en {lugar} en {a}?", v, "nacimientos",
                          fuente_istac("NACIMIENTOS", a, "Nacimientos de madres residentes"),
                          f"{num(v)} nacimientos de madres residentes en {lugar}."))

    edades = {l: istac("POBLACION_EDAD_MEDIA", l) for l in GEO.values() if l != "Canarias"}
    mayor = max(edades, key=lambda l: edades[l][1])
    a, media = istac("POBLACION_EDAD_MEDIA", "Canarias")
    assert mayor == "La Gomera"
    for lugar, id_ in (("Canarias", "edad-canarias"), ("La Gomera", "edad-la-gomera")):
        a, v = istac("POBLACION_EDAD_MEDIA", lugar)
        extra = (f"La isla con la población de más edad es {mayor} ({num(edades[mayor][1], 1)} años)." if lugar == "Canarias"
                 else f"Es la isla con la población de más edad; la media de Canarias es de {num(media, 1)} años.")
        q.append(pregunta(id_, f"¿Cuál era la edad media de la gente de {lugar} a 1 de enero de {a}?", v, "años",
                          fuente_istac("POBLACION_EDAD_MEDIA", a, "Edad media de la población"),
                          f"{num(v, 1)} años. {extra}", dec=1, escala="lineal", rango=[25, 65]))

    a, v = istac("DEPORTE_FED_LICENCIAS")
    q.append(pregunta("licencias-deporte", f"¿Cuántas licencias había en las federaciones deportivas de Canarias en {a}?", v, "licencias",
                      fuente_istac("DEPORTE_FED_LICENCIAS", a, "Licencias en federaciones deportivas"), f"{num(v)} licencias federativas."))

    a, v = istac("TRAFICO_MARITIMO_PASAJEROS_E")
    q.append(pregunta("barcos-pasajeros", f"¿Cuántos pasajeros pasaron por los puertos del Estado en Canarias en {a}?", v, "pasajeros",
                      fuente_istac("TRAFICO_MARITIMO_PASAJEROS_E", a, "Tráfico marítimo, pasajeros en Puertos del Estado"), f"{num(v)} pasajeros."))

    for lugar, id_ in (("Canarias", "hotel-canarias"), ("La Palma", "hotel-la-palma")):
        a, v = istac("ALOJATUR_TARIFA_ADR", lugar)
        q.append(pregunta(id_, f"¿Cuánto cobraban de media por noche los hoteles y apartamentos de {lugar} en {a}?", v, "€",
                          fuente_istac("ALOJATUR_TARIFA_ADR", a, "Tarifa media diaria (ADR) por habitación ocupada"),
                          f"{num(v, 2)} € por habitación ocupada y noche, solo alojamiento.", dec=2, escala="lineal", rango=[20, 400]))

    a, v = istac("PIB_PM_PER_CAPITA_ISLAS")
    q.append(pregunta("pib-habitante", f"¿Cuál fue el PIB por habitante de Canarias en {a}?", v, "€",
                      fuente_istac("PIB_PM_PER_CAPITA_ISLAS", a, "PIB a precios de mercado por habitante"),
                      f"{num(v)} € por habitante.", escala="lineal", rango=[5000, 60000]))

    a, ha = istac("ENP_SUPERFICIE")
    _, islas_s, anyo_s = construir.superficie()
    total_km2 = sum(islas_s.values())
    pc = ha / 100 / total_km2 * 100
    q.append(pregunta("protegido", "¿Qué porcentaje del territorio de Canarias es espacio natural protegido?", pc, "%",
                      [fuente_istac("ENP_SUPERFICIE", a, "Superficie de espacios naturales protegidos"),
                       {"nombre": "ISTAC · Superficie", "url": ISTAC + "SUPERFICIE", "fecha": str(anyo_s)}],
                      f"El {num(pc, 1)} %: {num(ha)} hectáreas protegidas ({a}) de {num(total_km2 * 100)} hectáreas en total.",
                      dec=1, escala="lineal", rango=[0, 100]))

    muni, islas_p, anyo_p = construir.poblacion()
    F_INE = {"nombre": "INE · Cifras oficiales del Padrón municipal", "url": "https://www.ine.es/dynt3/inebase/index.htm?padre=517",
             "fecha": f"1 de enero de {anyo_p}"}
    total = sum(muni.values())
    q.append(pregunta("habitantes-canarias", f"¿Cuántas personas vivían en Canarias a 1 de enero de {anyo_p}?", total, "habitantes",
                      F_INE, f"{num(total)} habitantes."))
    q.append(pregunta("habitantes-betancuria", f"¿Cuántas personas vivían en Betancuria, el municipio menos poblado, a 1 de enero de {anyo_p}?",
                      muni["Betancuria"], "habitantes", F_INE, f"{num(muni['Betancuria'])} habitantes."))
    q.append(pregunta("teide", "¿Cuántos metros mide el Teide?", 3715, "m",
                      {"nombre": "IGN y Grafcan · altitud oficial del Teide",
                       "url": "https://pre-web.grafcan.es/files/2019/11/20191022_Medicion_Teide_ElDia.pdf",
                       "fecha": "medición del IGN (1983), confirmada por Grafcan (2011)"},
                      "3.715 metros, el pico más alto de España.", escala="lineal", rango=[1500, 6000]))
    return q


if __name__ == "__main__":
    salida = {
        "titulo": "¿Cuánto crees?",
        "url": "https://hbtdata.es/juegos/cuanto-crees/",
        "partida": 5,
        "actualizado": HOY.isoformat(),
        "preguntas": preguntas(),
    }
    assert len({p["id"] for p in salida["preguntas"]}) == len(salida["preguntas"])
    with open(os.path.join(AQUI, "cifras-canarias.json"), "w", encoding="utf-8") as f:
        json.dump(salida, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("ok cifras-canarias.json:", len(salida["preguntas"]), "preguntas")
