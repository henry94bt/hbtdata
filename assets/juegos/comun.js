/* Utilidades comunes de los juegos de hbtdata.es: formato, azar, tarjeta de resultado y compartir.
   Sin librerías ni servidor. Expone window.Juegos. */
(function () {
  'use strict';

  var C = { fondo: '#04161C', petroleo: '#0A3440', claro: '#F7F3EC', tenue: 'rgba(247,243,236,.62)', linea: 'rgba(247,243,236,.16)', ocre: '#F0A840', suave: '#96D6D6' };

  // Día del Reto #1 y de la Semana 1. Antes de esta fecha la web está en fase de pruebas (etiqueta BETA).
  // Si se retrasa el lanzamiento, cambiar aquí y en servidor/juegos.js (LANZAMIENTO).
  var LANZAMIENTO = '2026-12-14';

  function hoy() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Atlantic/Canary', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch (e) { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  }
  function sumaDias(f, n) { var d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function diasEntre(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
  function numeroReto(f) { var n = diasEntre(LANZAMIENTO, f) + 1; return n >= 1 ? n : null; }
  function beta() { return hoy() < LANZAMIENTO; }

  function miles(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }   // 1.078, como en los textos de los datos (toLocaleString no agrupa 4 cifras)
  function decimal(n, d) { return n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }); }

  function baraja(lista) {
    var a = lista.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // Distancia en km entre dos puntos [lat, lng] (fórmula del haversine, radio medio de la Tierra).
  function km(a, b) {
    var R = 6371.0088, r = Math.PI / 180;
    var dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // La fuente de un dato puede ser un objeto o una lista de objetos {nombre, url, fecha}.
  function pintaFuente(nodo, fuente) {
    nodo.textContent = '';
    var lista = Array.isArray(fuente) ? fuente : (fuente ? [fuente] : []);
    lista.forEach(function (f, k) {
      var p = document.createElement('span');
      p.appendChild(document.createTextNode(k ? '' : 'Fuente: '));
      var a = document.createElement(f.url ? 'a' : 'span');
      if (f.url) { a.href = f.url; a.target = '_blank'; a.rel = 'noopener'; }
      a.textContent = f.nombre;
      p.appendChild(a);
      if (f.fecha) p.appendChild(document.createTextNode(' (' + f.fecha + ')'));
      nodo.appendChild(p);
    });
  }

  // La cabecera gana fondo al bajar.
  function cabecera() {
    var barra = document.querySelector('.barra');
    if (!barra || barra.classList.contains('fija')) return;
    function f() { barra.classList.toggle('con-fondo', window.scrollY > 30); }
    window.addEventListener('scroll', f, { passive: true }); f();
  }

  // ---------- tarjeta de resultado (PNG 1080×1350, 4:5) ----------

  function volcan(ctx, x, y, alto, color) {         // el logo de 5 barras
    var barras = [[0, 68, 32], [21, 38, 62], [42, 0, 100], [63, 20, 80], [84, 54, 46]], k = alto / 100;
    barras.forEach(function (b, i) {
      ctx.fillStyle = i === 2 ? C.ocre : color;
      redondo(ctx, x + b[0] * k, y + b[1] * k, 16 * k, b[2] * k, 4.5 * k); ctx.fill();
    });
  }
  function redondo(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function ajusta(ctx, texto, max, tam, peso) {
    var t = tam;
    do { ctx.font = peso + ' ' + t + 'px Poppins, system-ui, sans-serif'; t -= 4; } while (ctx.measureText(texto).width > max && t > 20);
  }

  // o = { juego, marcador, de, nivel, frase, casillas: [true/false…] | barras: [0..1…], url, dibujo: fn(ctx, caja) }
  function tarjeta(o) {
    var W = 1080, H = 1350, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = C.fondo; ctx.fillRect(0, 0, W, H);
    var g = ctx.createRadialGradient(W * 0.78, H * 0.3, 10, W * 0.78, H * 0.3, W * 0.7);
    g.addColorStop(0, 'rgba(240,168,64,.20)'); g.addColorStop(1, 'rgba(240,168,64,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var g2 = ctx.createRadialGradient(W * 0.5, H * 1.15, 10, W * 0.5, H * 1.15, W * 0.9);
    g2.addColorStop(0, 'rgba(10,52,64,.95)'); g2.addColorStop(1, 'rgba(10,52,64,0)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);

    var M = 90;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.tenue; ctx.font = '500 26px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('//JUEGOS · HBTDATA.ES', M, 140);

    ctx.fillStyle = C.claro; ajusta(ctx, o.juego.toUpperCase(), W - 2 * M, 92, '200');
    ctx.fillText(o.juego.toUpperCase(), M, 260);

    if (o.dibujo) o.dibujo(ctx, { x: M, y: 320, w: W - 2 * M, h: 360 });

    ctx.fillStyle = C.ocre; ajusta(ctx, o.marcador, W - 2 * M - 260, 230, '300');
    ctx.fillText(o.marcador, M, 900);
    var ancho = ctx.measureText(o.marcador).width;
    if (o.de) { ctx.fillStyle = C.tenue; ctx.font = '300 54px Poppins, system-ui, sans-serif'; ctx.fillText(o.de, M + ancho + 18, 900); }

    if (o.nivel) { ctx.fillStyle = C.claro; ajusta(ctx, o.nivel, W - 2 * M, 60, '400'); ctx.fillText(o.nivel, M, 990); }

    var y = 1050;
    if (o.casillas) {
      var n = o.casillas.length, gap = 14, lado = Math.min(64, (W - 2 * M - gap * (n - 1)) / n);
      o.casillas.forEach(function (ok, i) {
        var x = M + i * (lado + gap);
        redondo(ctx, x, y, lado, lado, 12);
        if (ok) { ctx.fillStyle = C.ocre; ctx.fill(); }
        else { ctx.strokeStyle = 'rgba(247,243,236,.45)'; ctx.lineWidth = 3; ctx.stroke(); }
      });
    }
    if (o.barras) {
      var nb = o.barras.length, gb = 10, wb = (W - 2 * M - gb * (nb - 1)) / nb, hb = 90;
      o.barras.forEach(function (v, i) {
        var x = M + i * (wb + gb);
        ctx.fillStyle = 'rgba(247,243,236,.12)'; redondo(ctx, x, y, wb, hb, 8); ctx.fill();
        var h = Math.max(4, hb * v);
        ctx.fillStyle = C.ocre; redondo(ctx, x, y + hb - h, wb, h, 8); ctx.fill();
      });
    }

    ctx.strokeStyle = C.linea; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M, H - 150); ctx.lineTo(W - M, H - 150); ctx.stroke();
    ctx.fillStyle = C.claro; ctx.font = '400 38px Poppins, system-ui, sans-serif';
    ctx.fillText(o.frase || '¿Y tú cuánto sabes?', M, H - 82);
    ctx.fillStyle = C.ocre; ctx.font = '500 26px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(o.url.replace(/^https?:\/\//, ''), M, H - 40);
    volcan(ctx, W - M - 74, H - 118, 74, C.claro);
    return cv;
  }

  function aBlob(cv) {
    return new Promise(function (ok) { cv.toBlob(function (b) { ok(b); }, 'image/png'); });
  }

  function conUtm(url, fuente) { return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'utm_source=' + fuente; }
  function mide(juego, canal) { if (window.hbtMedir) window.hbtMedir('juego_comparte', { juego: juego || 'juegos', canal: canal }); }
  function avisa(aviso, t) { if (!aviso) return; aviso.textContent = t; setTimeout(function () { if (aviso.textContent === t) aviso.textContent = ''; }, 4000); }
  function copia(mensaje, aviso) {
    var hecho = function () { avisa(aviso, 'Copiado. Pégalo en WhatsApp o donde quieras.'); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(mensaje).then(hecho, function () { manual(); });
    else manual();
    function manual() {
      var t = document.createElement('textarea'); t.value = mensaje; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); hecho(); } catch (e) { avisa(aviso, 'No se pudo copiar.'); }
      t.remove();
    }
  }
  // Comparte solo texto (con el menú del móvil o copiándolo). fuente: 'compartir' | 'reto' (va en utm_source).
  function compartirTexto(texto, url, fuente, juego, aviso) {
    var enlace = conUtm(url, fuente);
    mide(juego, fuente === 'reto' ? 'retar' : 'texto');
    if (navigator.share) return navigator.share({ text: texto + '\n' + enlace }).catch(function () {});
    copia(texto + '\n' + enlace, aviso);
  }

  // Monta los botones de compartir. o = { lienzo, texto, reto, url, archivo, nodo, juego }
  // texto y reto pueden ser funciones: se leen al pulsar, así el texto incluye el puesto cuando ya se sabe.
  function compartir(o) {
    var nodo = o.nodo, img = nodo.querySelector('img'), aviso = nodo.querySelector('.aviso-copia');
    var b = { comparte: nodo.querySelector('[data-accion=compartir]'), baja: nodo.querySelector('[data-accion=descargar]'), copia: nodo.querySelector('[data-accion=copiar]'), reta: nodo.querySelector('[data-accion=retar]') };
    if (!b.reta && o.reto && b.comparte) {
      b.reta = document.createElement('button'); b.reta.type = 'button'; b.reta.className = 'pildora'; b.reta.dataset.accion = 'retar';
      b.reta.innerHTML = '<svg class="ico trazo" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 3.5 20 9l-9 9-5.5-5.5zM4 20l3.5-3.5M13 6l5 5"/></svg>Retar a alguien';
      b.comparte.parentNode.insertBefore(b.reta, b.comparte.nextSibling);
    }
    var lee = function (v) { return typeof v === 'function' ? v() : v; };
    // «Retar por WhatsApp» va primero y destacado: casi todo el que llega a /juegos/ viene de WhatsApp.
    var wa = nodo.querySelector('[data-accion=whatsapp]');
    if (!wa && b.comparte) {
      wa = document.createElement('a'); wa.className = 'pildora llena'; wa.dataset.accion = 'whatsapp';
      wa.target = '_blank'; wa.rel = 'noopener'; wa.href = 'https://wa.me/';
      wa.innerHTML = '<svg class="ico trazo" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.1A8 8 0 1 1 20 11.5z"/></svg>Retar por WhatsApp';
      b.comparte.parentNode.insertBefore(wa, b.comparte);
      b.comparte.classList.remove('llena');
    }
    if (wa) wa.onclick = function () {
      mide(o.juego, 'whatsapp');
      wa.href = 'https://wa.me/?text=' + encodeURIComponent(lee(o.reto || o.texto) + '\n' + conUtm(o.url, 'whatsapp'));
    };
    var blobP = aBlob(o.lienzo), url = null;
    blobP.then(function (blob) { if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob); img.src = url; });
    function mensaje() { return lee(o.texto) + '\n' + conUtm(o.url, 'compartir'); }

    b.comparte.onclick = function () {
      blobP.then(function (blob) {
        var file = null;
        try { file = new File([blob], o.archivo, { type: 'image/png' }); } catch (e) { file = null; }
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          mide(o.juego, 'imagen');
          return navigator.share({ files: [file], text: mensaje() }).catch(function () {});
        }
        if (navigator.share) { mide(o.juego, 'texto'); return navigator.share({ text: mensaje() }).catch(function () {}); }
        b.copia.onclick();
      });
    };
    b.baja.onclick = function () {
      mide(o.juego, 'descarga');
      blobP.then(function () {
        var a = document.createElement('a'); a.href = url; a.download = o.archivo; document.body.appendChild(a); a.click(); a.remove();
      });
    };
    b.copia.onclick = function () { mide(o.juego, 'copia'); copia(mensaje(), aviso); };
    if (b.reta) b.reta.onclick = function () { compartirTexto(lee(o.reto), o.url, 'reto', o.juego, aviso); };
  }

  // Texto del resultado, igual en los cinco juegos. r = { titulo, fecha (si es reto), linea, cuadricula, puesto, total, racha, cierre }
  function textoResultado(r) {
    var n = r.fecha ? numeroReto(r.fecha) : null;
    var cab = r.titulo + (r.fecha ? (n ? ' · Reto #' + n : ' · reto del ' + +r.fecha.slice(8) + '/' + +r.fecha.slice(5, 7)) : '');
    var l = [cab];
    if (r.cuadricula) l.push(r.cuadricula);
    l.push(r.linea);
    var extra = [];
    if (r.puesto) extra.push('Puesto ' + r.puesto + ' de ' + miles(r.total) + ' hoy');
    if (r.racha > 1) extra.push('🔥 ' + r.racha + ' días seguidos');
    if (extra.length) l.push(extra.join(' · '));
    l.push(r.cierre || (r.fecha ? 'Es el mismo reto para todo el mundo. ¿Me ganas?' : '¿Y tú cuánto sabes?'));
    return l.join('\n');
  }
  function textoReto(r) {
    var n = r.fecha ? numeroReto(r.fecha) : null;
    if (!r.fecha) return 'Te reto: ' + r.titulo + ', ' + r.linea + '. ¿Me ganas?';
    return 'Te reto al ' + r.titulo + ' de hoy' + (n ? ' (Reto #' + n + ')' : '') + ': saqué ' + r.linea + '. Es el mismo para todo el mundo y solo hay un intento. ¿Me ganas?';
  }

  // Espera a que Poppins y JetBrains Mono estén listas antes de dibujar en el lienzo.
  function fuentesListas() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load('200 92px Poppins'), document.fonts.load('300 92px Poppins'), document.fonts.load('400 40px Poppins'),
      document.fonts.load('500 26px "JetBrains Mono"')
    ]).catch(function () {});
  }

  // ---------- «Avisar de un fallo», etiqueta BETA y errores automáticos ----------
  var JUEGOS_ID = ['test', 'canarismos', 'donde-esta', 'mas-o-menos', 'cuanto-crees'];
  function juegoActual() { var p = location.pathname.split('/').filter(Boolean); var j = p[p.length - 1]; return JUEGOS_ID.indexOf(j) >= 0 ? j : null; }
  function pantallaVisible() {
    var v = document.querySelector('[data-pantalla]:not([hidden])');
    if (!v) return '';
    var t = v.innerText || v.textContent || '';
    [].forEach.call(v.querySelectorAll('.pie-aviso, .franja-beta'), function (x) { t = t.split(x.innerText || x.textContent || '').join(' '); });
    return t.replace(/\s+/g, ' ').trim().slice(0, 400);
  }
  function codigoJugador() { try { var j = JSON.parse(localStorage.getItem('hbt-juegos-jugador') || 'null'); return j && j.codigo; } catch (e) { return null; } }
  function mandaAviso(datos) {
    var cab = { 'content-type': 'application/json', accept: 'application/json' }, c = codigoJugador();
    if (c) cab['x-codigo'] = c;
    datos.juego = juegoActual(); datos.pagina = location.pathname; datos.ancho = window.innerWidth;
    return fetch('/api/aviso', { method: 'POST', headers: cab, body: JSON.stringify(datos) }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (d) { if (!r.ok || !d) throw new Error((d && d.error) || 'No se pudo enviar ahora mismo. Prueba dentro de un rato.'); return d; });
    });
  }
  var dlgAviso = null;
  function avisar() {
    var contexto = pantallaVisible();
    if (!dlgAviso) {
      dlgAviso = document.createElement('dialog');
      dlgAviso.className = 'dialogo-alias dialogo-aviso';
      dlgAviso.innerHTML = '<form method="dialog" class="paso">' +
        '<p class="mono"><b>//avisos</b> &nbsp;Avisar de un fallo</p>' +
        '<h2>¿Qué pasó?</h2>' +
        '<p class="nota-dlg">Un botón que no va, una puntuación rara, un dato que crees que está mal… Cuéntalo con tus palabras. No hace falta dejar ningún dato tuyo.</p>' +
        '<label class="campo"><span class="solo-lector">Qué pasó</span><textarea name="texto" rows="4" maxlength="1500" required placeholder="Por ejemplo: en la pregunta de Tejeda la respuesta buena no coincide con el dato"></textarea></label>' +
        '<label class="marca-contexto"><input type="checkbox" name="con" checked> Enviar también lo que tengo en pantalla<span data-contexto></span></label>' +
        '<p class="error-dlg" role="alert"></p>' +
        '<div class="botones-dlg"><button class="pildora llena" type="submit">Enviar aviso</button><button class="pildora" type="button" data-cierra>Cancelar</button></div>' +
        '</form>' +
        '<div class="paso paso-gracias" hidden><p class="mono"><b>//avisos</b> &nbsp;Recibido</p><h2>Gracias</h2><p class="nota-dlg">Lo revisamos. Si es un dato mal puesto, se quita del juego hasta comprobarlo.</p><div class="botones-dlg"><button class="pildora llena" type="button" data-cierra>Seguir jugando</button></div></div>';
      document.body.appendChild(dlgAviso);
      [].forEach.call(dlgAviso.querySelectorAll('[data-cierra]'), function (b) { b.onclick = function () { dlgAviso.close(); }; });
    }
    var f = dlgAviso.querySelector('form'), gracias = dlgAviso.querySelector('.paso-gracias'), err = f.querySelector('.error-dlg');
    f.hidden = false; gracias.hidden = true; err.textContent = ''; f.reset();
    var cx = f.querySelector('[data-contexto]'); cx.textContent = contexto ? ' («' + contexto.slice(0, 90) + (contexto.length > 90 ? '…' : '') + '»)' : '';
    f.querySelector('.marca-contexto').hidden = !contexto;
    f.onsubmit = function (e) {
      e.preventDefault(); err.textContent = '';
      var b = f.querySelector('[type=submit]'); b.disabled = true;
      mandaAviso({ tipo: 'manual', texto: f.texto.value, contexto: f.con.checked ? contexto : '' })
        .then(function () { f.hidden = true; gracias.hidden = false; gracias.querySelector('button').focus(); })
        .catch(function (e2) { err.textContent = e2.message === 'Failed to fetch' ? 'Sin conexión. Prueba dentro de un rato.' : e2.message; })
        .then(function () { b.disabled = false; });
    };
    dlgAviso.showModal();
    setTimeout(function () { f.texto.focus(); }, 30);
  }
  function botonAviso(texto, clase) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'enlace avisar' + (clase ? ' ' + clase : ''); b.textContent = texto;
    b.addEventListener('click', avisar);
    return b;
  }
  function montaAvisos() {
    var pie = document.querySelector('footer .envuelve > span:last-child');
    if (pie && !pie.querySelector('.avisar')) { pie.appendChild(document.createTextNode(' / ')); pie.appendChild(botonAviso('Avisar de un fallo')); }
    if (!juegoActual()) return;
    [].forEach.call(document.querySelectorAll('[data-pantalla=pregunta], [data-pantalla=juego], [data-pantalla=final]'), function (p) {
      if (p.querySelector('.avisar')) return;
      var c = document.createElement('p'); c.className = 'pie-aviso';
      c.appendChild(botonAviso(p.dataset.pantalla === 'final' ? '¿Algo no cuadra? Avisar de un fallo' : '¿Algo raro en esta pregunta? Avisar'));
      p.appendChild(c);
    });
  }
  function montaBeta() {
    if (!beta()) return;
    var marca = document.querySelector('.barra .firma .mono');
    if (marca && !document.querySelector('.etiqueta-beta')) {
      var e = document.createElement('span'); e.className = 'etiqueta-beta mono'; e.textContent = 'Beta';
      e.title = 'En pruebas hasta el lanzamiento';
      marca.parentNode.appendChild(e);
    }
    // La franja va al principio de la pantalla de inicio de cada juego (o de la portada de /juegos/).
    var sitio = document.querySelector('[data-pantalla=inicio]') || document.querySelector('.portada .envuelve > div');
    if (sitio && !document.querySelector('.franja-beta')) {
      var d = new Date(LANZAMIENTO + 'T12:00:00Z');
      var dia = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][d.getUTCDay()] + ' ' + d.getUTCDate();
      var f = document.createElement('p'); f.className = 'franja-beta'; f.setAttribute('role', 'note');
      f.innerHTML = '<b class="mono">Beta</b><span></span>';
      f.querySelector('span').textContent = 'En pruebas hasta el ' + dia + ': las puntuaciones de estos días no cuentan para la Semana 1. ';
      f.appendChild(botonAviso('¿Ves algo raro? Avísanos'));
      sitio.insertBefore(f, sitio.firstChild);
    }
  }
  var errores = 0, vistos = {};
  window.addEventListener('error', function (ev) {
    try {
      if (!ev || !ev.filename || !/\/assets\/juegos\//.test(ev.filename) || errores >= 2) return;
      var t = String(ev.message || 'error') + ' @ ' + ev.filename.replace(/^.*\/assets\//, '') + ':' + ev.lineno + ':' + ev.colno;
      if (vistos[t]) return; vistos[t] = 1; errores++;
      mandaAviso({ tipo: 'auto', texto: t, contexto: ((ev.error && ev.error.stack) || '').slice(0, 500) }).catch(function () {});
    } catch (e) { /* nada */ }
  });
  function alCargar(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  alCargar(function () { montaBeta(); montaAvisos(); });

  window.Juegos = { C: C, LANZAMIENTO: LANZAMIENTO, hoy: hoy, sumaDias: sumaDias, numeroReto: numeroReto, beta: beta, textoResultado: textoResultado, textoReto: textoReto, compartirTexto: compartirTexto, avisar: avisar, miles: miles, decimal: decimal, baraja: baraja, km: km, pintaFuente: pintaFuente, cabecera: cabecera, tarjeta: tarjeta, compartir: compartir, fuentesListas: fuentesListas, redondo: redondo };
})();
