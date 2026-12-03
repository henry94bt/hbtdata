#!/usr/bin/env python3
"""Genera canarismos.json para el juego «Canarismos» (hbtdata.es/juegos/canarismos/).

    python3 juegos/datos/canarismos.py

Cada palabra se comprueba contra el Diccionario básico de canarismos de la Academia Canaria de la
Lengua (ACL). Si la palabra no aparece, no entra. Los significados están escritos con palabras propias
(no se copian las definiciones de la Academia) y cada pregunta enlaza a su entrada para leerla completa.

Las opciones falsas de cada pregunta son significados de OTROS canarismos de la lista, de otro «grupo»,
para que nunca haya dos respuestas buenas. Así no se inventa ningún significado.
Solo usa la biblioteca estándar.
"""
import datetime
import hashlib
import html
import json
import os
import random
import re
import time
import unicodedata
import urllib.parse
import urllib.request

AQUI = os.path.dirname(os.path.abspath(__file__))
HOY = datetime.date.today()
BUSCAR = "https://www.academiacanarialengua.org/diccionario/buscar/?"

# palabra, cómo se busca en el diccionario (si cambia), significado corto (opción), explicación, grupo[, grupos que evitar]
# El grupo junta palabras con significados parecidos: nunca se usan como opción falsa unas de otras.
# «Grupos que evitar»: por si la palabra tiene otros usos (aunque no estén en el diccionario) que podrían
# hacer buena una opción falsa. Regla: en caso de duda, esa opción no se pone (y si la duda es la palabra, fuera).
PALABRAS = [
    ("guagua", None, "Autobús", "Es el vehículo de transporte colectivo de viajeros, urbano o interurbano.", "transporte"),
    ("fisco", None, "Una pizca, un poquito de algo", "Se dice de una cantidad muy pequeña: un fisco de pan, un fisco de queso.", "cantidad"),
    ("millo", None, "Maíz", "La planta y su grano. Con millo tostado se hace el gofio más común.", "planta-comida"),
    ("baifo", None, "Cría de la cabra", "El cabrito. En algunas islas se precisa la edad: hasta que deja de mamar o hasta que le salen los cuernos.", "animal", {"persona"}),
    ("machango", None, "Persona ridícula y de poco seso", "También se dice despectivamente de un niño, y de un muñeco hecho sin esmero.", "persona-tonta"),
    ("cotufa", None, "Palomita de maíz", "El grano de millo que se abre al tostarlo. Se usa sobre todo en las islas occidentales.", "comida"),
    ("queque", None, "Bizcocho", "Dulce de harina, huevo y azúcar, cocido al horno; en algunas recetas lleva pasas y almendras.", "dulce"),
    ("arrorró", None, "Canción de cuna", "Canto tradicional y lento con el que se duerme a los niños.", "musica"),
    ("totorota", None, "Persona atontada", "También se dice, en broma, de la cabeza: «usa esa totorota».", "persona-tonta"),
    ("tolete", None, "Persona tonta o simple", "Además puede ser alguien vanidoso y ridículo, o un palo corto y grueso.", "persona-tonta"),
    ("guanajo", None, "Persona simple y necia", "Se usa como sustantivo y como adjetivo.", "persona-tonta", {"pajaro", "animal"}),
    ("jeito", None, "Torcedura por un mal movimiento", "También es la maña o habilidad para hacer algo: tener jeito para el timple.", "cuerpo"),
    ("magua", None, "Pena por lo que no se pudo hacer", "Lástima o añoranza por algo que se perdió o que no se hizo.", "sentimiento"),
    ("naife", None, "Cuchillo grande", "Cuchillo o navaja grande, sobre todo en Gran Canaria y Tenerife.", "objeto-corte"),
    ("chola", None, "Chancla", "Calzado ligero para estar en casa o ir a la playa. Antes también era el de lona con suela de esparto.", "ropa", {"objeto", "persona"}),
    ("perenquén", "perinquén", "Salamanquesa", "Reptil pequeño, más que el lagarto, que se pega a paredes y techos de las casas.", "animal"),
    ("cambullón", None, "Venta de mercancías en los barcos del puerto", "Comercio, a veces casi ilegal, con los tripulantes de barcos extranjeros atracados o fondeados.", "comercio"),
    ("bochinche", None, "Bar o casa de comidas popular", "Sitio sencillo donde se sirven comidas típicas y vino del país.", "lugar"),
    ("timple", None, "Guitarra pequeña de sonido agudo", "Instrumento típico de cuatro o cinco cuerdas que acompaña a la guitarra en el folclore canario.", "musica"),
    ("fleje", None, "Un montón, gran cantidad", "Un fleje de gente, un fleje de cosas. También es un haz o fajo.", "cantidad"),
    ("tenderete", None, "Fiesta con comida, bebida y cantos", "Ir de tenderete es irse de juerga.", "musica-fiesta"),
    ("jilorio", None, "Hambre", "El malestar en el estómago que dan las ganas de comer.", "cuerpo"),
    ("enchumbar", None, "Empapar de agua", "Llegar enchumbado es llegar calado hasta los huesos.", "accion-agua"),
    ("jable", None, "Arena", "Según la isla, arena blanca de playa, arena volcánica o terreno de cultivo cubierto de arena.", "terreno"),
    ("bubango", None, "Calabacín", "Calabacita cilíndrica, verde por fuera y blanca por dentro, parecida al calabacín.", "planta-comida"),
    ("cambado", None, "De piernas torcidas", "También se dice de quien está encorvado o jorobado.", "cuerpo-forma"),
    ("arretranco", None, "Trasto viejo que estorba", "También, de forma despectiva, una persona despreciable.", "objeto"),
    ("gofio", None, "Harina de grano tostado", "Harina de millo, trigo, cebada u otros granos tostados.", "comida"),
    ("enyesque", None, "Tapa o aperitivo", "Lo que se pone para acompañar la bebida: queso, aceitunas, almendras…", "comida", {"cantidad"}),
    ("rebenque", None, "Látigo", "También es un juego infantil, en Lanzarote y Tenerife, en el que se busca un látigo escondido.", "objeto-golpe"),
    ("malpaís", None, "Terreno cubierto de lava", "Terreno de lava o materiales volcánicos, como los de Lanzarote.", "terreno"),
    ("tafeña", None, "Millo o trigo tostado para picar", "Grano tostado que se aparta para comerlo como golosina.", "comida"),
    ("mago", None, "Persona del campo", "Quien vive y trabaja en el campo. Desde la capital, también cualquiera de un pueblo de la isla.", "persona"),
    ("alongarse", "alongar", "Asomarse echando el cuerpo hacia delante", "Inclinar el tronco y la cabeza hacia delante, a veces desde un borde alto y con riesgo de caerse.", "accion-cuerpo"),
    ("empatar", None, "Empalmar cuerdas o cables", "Unir dos cabos, cuerdas o alambres. También atar el anzuelo al sedal.", "accion-unir"),
    ("fajarse", None, "Liarse a golpes", "Irse a las manos. En la lucha canaria, agarrarse los dos luchadores.", "pelea"),
    ("bemba", None, "Labio", "Sobre todo el labio grueso. Se usa mucho en plural: las bembas.", "cuerpo-parte"),
    ("boliche", None, "Canica", "Bolita de barro, vidrio u otro material duro, y el juego de lanzarlas.", "juego"),
    ("piña", None, "Puñetazo", "También es la mazorca del millo y el racimo de plátanos.", "pelea"),
    ("solajero", None, "Sol fuerte del mediodía", "El sol que pega a mediodía y da insolaciones.", "tiempo"),
    ("chinijo", None, "Niño pequeño", "Palabra de Lanzarote; también se dice de las cosas pequeñas, como el Archipiélago Chinijo.", "persona-nino"),
    ("golisnear", None, "Curiosear, fisgonear", "Se suele pronunciar «golisniar».", "accion-mirar"),
    ("fotingo", None, "Coche viejo y destartalado", "Familiarmente, cualquier coche.", "transporte"),
    ("pírgano", None, "Nervio de la hoja de palmera", "Se usaba para palos de escoba y en cestería. También se dice de una persona alta y flaca.", "planta", {"persona"}),
    ("bernegal", None, "Vasija que recoge el agua de la destiladera", "Recipiente de barro que recibe el agua filtrada por la piedra de destilar.", "vasija"),
    ("lebrillo", None, "Barreño de barro para amasar", "Vasija más ancha por arriba que por abajo, para amasar el gofio o fregar la loza.", "vasija"),
    ("gánigo", None, "Vasija de barro de origen aborigen", "Recipiente de barro cocido de tradición prehispánica, a menudo de forma semiesférica.", "vasija"),
    ("chafalmeja", None, "Persona informal e irresponsable", "Alguien en quien no se puede confiar mucho.", "persona"),
    ("guanil", None, "Ganado suelto y sin marcar", "Dicho del ganado que se cría suelto, sin marca del dueño.", "animal-ganado"),
    ("escaldón", None, "Gofio con caldo caliente", "En algunas islas, también un guiso de papas o de pescado.", "comida"),
    ("burgado", None, "Caracol de mar pequeño", "Caracol marino comestible, de concha oscura jaspeada de blanco.", "animal-mar"),
    ("cherne", None, "Pescado de roca de gran tamaño", "Pez pardo de los fondos rocosos profundos.", "animal-mar"),
    ("guirre", None, "Alimoche, ave rapaz", "Ave carroñera de pecho blanco, la subespecie canaria del alimoche.", "pajaro"),
    ("alpispa", None, "Pájaro de pecho amarillo y cola larga", "Pájaro de lugares húmedos que mueve la cola sin parar.", "pajaro", {"persona"}),
    ("capirote", None, "Pájaro de cabeza negra", "Pájaro cantor de la laurisilva, los cultivos y los jardines.", "pajaro"),
    ("magarza", None, "Margarita silvestre", "Varias especies endémicas de margaritas, muy usadas como plantas ornamentales.", "planta"),
    ("tabaiba", None, "Arbusto de terrenos secos y volcánicos", "Varias especies de euforbias ramificadas de las zonas bajas de las islas.", "planta"),
    ("bienmesabe", None, "Postre de almendra, huevo y miel", "Postre de yemas, almendras molidas y miel; famoso el de Tejeda.", "dulce"),
    ("rapadura", None, "Dulce de miel en forma de cono", "Dulce típico de La Palma, a base de miel, que puede llevar gofio.", "dulce"),
    ("sancocho", None, "Pescado con papas y batatas", "Pescado guisado con papas o batatas, acompañado de mojo.", "comida"),
    ("habichuela", None, "Judía verde", "La planta y su vaina tierna, muy usada en la cocina canaria.", "planta-comida"),
    ("guineo", None, "Ruido o cantinela molesta", "Un ruido continuo y desagradable, o algo que se repite hasta cansar.", "ruido"),
    ("chacho", None, "Forma de llamar a alguien o de mostrar sorpresa", "Se usa entre iguales: «Chacho, devuélveme el libro».", "expresion"),
    ("atorrarse", "atorrar", "Agacharse o esconderse detrás de algo", "Encogerse para ocultarse. También quedarse al margen para pasar desapercibido.", "accion-cuerpo"),
]


def busca(palabra):
    url = BUSCAR + urllib.parse.urlencode({"q": palabra})
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (hbtdata.es; juego Canarismos)"})
    for k in range(5):
        try:
            texto = urllib.request.urlopen(req, timeout=40).read().decode("utf-8", "ignore")
            break
        except Exception:
            if k == 4:
                raise
            time.sleep(3 + 3 * k)
    cuerpo = re.sub(r"<script.*?</script>|<style.*?</style>", "", texto, flags=re.S)
    plano = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", cuerpo)))
    m = re.search(r"Resultado de la búsqueda en el DBC (.*?) Conoce el léxico", plano)
    encontrada = bool(m) and "No se ha encontrado la palabra" not in m.group(1)
    return url, encontrada, (m.group(1) if encontrada else "")


VACIAS = set("para como cosa algo algun alguna persona personas que con del los las una uno unos sobre muy mas por "
             "entre otro otra cuando desde hasta tiene hace pequeno pequena grande gran forma hacia".split())


def sin_tildes(t):
    return "".join(c for c in unicodedata.normalize("NFD", t.lower()) if unicodedata.category(c) != "Mn")


def choca(opcion, definicion):
    """¿Alguna palabra con contenido de la opción aparece en la entrada completa del diccionario?"""
    texto = sin_tildes(definicion)
    return any(w[:5] in texto for w in re.findall(r"[a-zñ]+", sin_tildes(opcion)) if len(w) >= 4 and w not in VACIAS)


def slug(texto):
    t = unicodedata.normalize("NFD", texto.lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn" and c.isalnum())


def main():
    consulta = "consultado el " + HOY.strftime("%d/%m/%Y")
    validas = []
    for palabra, termino, corto, largo, grupo, *resto in PALABRAS:
        url, ok, definicion = busca(termino or palabra)
        if not ok:
            print("FUERA (no está en el diccionario):", palabra)
            continue
        validas.append(dict(palabra=palabra, url=url, corto=corto, largo=largo, grupo=grupo,
                            evitar=resto[0] if resto else set(), definicion=definicion))
        time.sleep(0.8)
    assert len({v["corto"] for v in validas}) == len(validas), "dos palabras con el mismo significado corto"

    preguntas = []
    for v in validas:
        rnd = random.Random(hashlib.sha256(v["palabra"].encode()).hexdigest())   # mismas opciones en cada generación
        base = v["grupo"].split("-")[0]
        prohibidos = {base} | set(v["evitar"])
        otras = [o["corto"] for o in validas
                 if o["grupo"].split("-")[0] not in prohibidos and not choca(o["corto"], v["definicion"])]
        opciones = rnd.sample(otras, 3) + [v["corto"]]
        rnd.shuffle(opciones)
        preguntas.append({
            "id": slug(v["palabra"]),
            "tipo": "opciones",
            "etiqueta": "//canarismo",
            "enunciado": f"¿Qué significa «{v['palabra']}»?",
            "opciones": opciones,
            "correcta": v["corto"],
            "dato": f"«{v['palabra'][0].upper() + v['palabra'][1:]}»: {v['corto'][0].lower() + v['corto'][1:]}. {v['largo']}",
            "fuente": {"nombre": "Academia Canaria de la Lengua · Diccionario básico de canarismos", "url": v["url"], "fecha": consulta},
        })

    salida = {
        "titulo": "Canarismos",
        "url": "https://hbtdata.es/juegos/canarismos/",
        "partida": 10,
        "actualizado": HOY.isoformat(),
        "niveles": [
            {"desde": 0, "titulo": "Recién llegado", "texto": "Pregúntale a tu abuela y vuelve mañana."},
            {"desde": 4, "titulo": "Se te entiende", "texto": "Tienes el oído hecho, pero alguna palabra se te escapa."},
            {"desde": 7, "titulo": "Hablas canario", "texto": "Ni el diccionario de la Academia te pilla."},
            {"desde": 10, "titulo": "Académico de la lengua", "texto": "Ni un fallo. Esto merece un enyesque."},
        ],
        "preguntas": preguntas,
    }
    with open(os.path.join(AQUI, "canarismos.json"), "w", encoding="utf-8") as f:
        json.dump(salida, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("ok canarismos.json:", len(preguntas), "palabras")


if __name__ == "__main__":
    main()
