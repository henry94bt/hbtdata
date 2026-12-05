"""Pone ?v=<huella> a los CSS, JS y datos que cargan las páginas de /juegos/.

Cloudflare deja que los navegadores guarden CSS y JS 4 horas. Sin este sello, quien ya entró
seguiría viendo el estilo y el código viejos (o preguntas que ya no existen) tras publicar un cambio.
La huella sale del contenido del archivo: solo cambia si el archivo cambia.

Ejecutar antes de subir cualquier cambio en assets/juegos/, assets/medicion.js o juegos/datos/:
    python3 juegos/sellar.py
"""
import hashlib, os, re, sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATRON = re.compile(r'((?:\.\./)+(?:assets/[\w./-]+\.(?:css|js)|datos/[\w.-]+\.(?:json|geojson)))(\?v=[0-9a-f]+)?(")')


def huella(ruta):
    with open(ruta, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()[:10]


def sella(html):
    carpeta = os.path.dirname(html)
    texto = open(html, encoding="utf-8").read()

    def cambia(m):
        destino = os.path.normpath(os.path.join(carpeta, m.group(1)))
        if not os.path.exists(destino):
            return m.group(0)
        return f"{m.group(1)}?v={huella(destino)}{m.group(3)}"

    nuevo = PATRON.sub(cambia, texto)
    if nuevo != texto:
        open(html, "w", encoding="utf-8").write(nuevo)
        return True
    return False


if __name__ == "__main__":
    cambiados = []
    for base, _, archivos in os.walk(os.path.join(RAIZ, "juegos")):
        for a in archivos:
            if a == "index.html" and sella(os.path.join(base, a)):
                cambiados.append(os.path.relpath(os.path.join(base, a), RAIZ))
    print("sellados:", ", ".join(cambiados) or "nada que cambiar")
    sys.exit(0)
