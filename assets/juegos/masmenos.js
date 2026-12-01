/* «¿Más o menos?» infinito (hbtdata.es/juegos/mas-o-menos/).
   Dos elementos: ¿el segundo tiene más o menos que el primero? Si aciertas, el segundo pasa a ser el primero
   y sale otro. Hasta el primer fallo. Lee data-datos (JSON con "municipios", "medida" y "fuente"),
   así que vale para otras barajas (otros datos, otros temas) cambiando solo el JSON.
   Reto del día: el orden lo da el servidor (igual para todos) y la racha la cuenta el servidor. */
(function () {
  'use strict';
  var J = window.Juegos, R = window.Ranking;
  var raiz = document.getElementById('masmenos');
  if (!raiz || !J) return;

  var $ = function (s, n) { return (n || raiz).querySelector(s); };
  var P = { inicio: $('[data-pantalla=inicio]'), juego: $('[data-pantalla=juego]'), final: $('[data-pantalla=final]') };
  var el = {
    reto: $('[data-accion=reto]'), empezar: $('[data-accion=empezar]'), otra: $('[data-accion=otra]'), mas: $('[data-accion=mas]'), menos: $('[data-accion=menos]'),
    racha: $('[data-racha]'), modo: $('[data-modo]'), a: $('[data-carta=a]'), b: $('[data-carta=b]'), fuente: $('[data-fuente]'),
    marcador: $('[data-marcador]'), nivel: $('[data-nivel]'), fallo: $('[data-fallo]'), compartir: $('.compartir'),
    bloqueRanking: $('[data-bloque-ranking]'), mensajeRanking: $('[data-mensaje-ranking]'), ranking: $('[data-ranking]'), guardar: $('[data-accion=guardar]')
  };
  var NIVELES = [[0, 'Arrancando'], [3, 'Bien encaminado'], [7, 'Te conoces el padrón'], [13, 'Nivel ISTAC'], [21, 'Enciclopedia isleña']];
  var reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var datos = null, islas = null, orden = [], k = 0, racha = 0, respuestas = [], modo = 'libre', retoHoy = null, ocupado = false, inicio = 0;

  Promise.all([
    fetch(raiz.dataset.datos).then(function (r) { return r.json(); }),
    fetch(raiz.dataset.islas).then(function (r) { return r.json(); }).catch(function () { return null; })
  ]).then(function (res) {
    datos = res[0]; islas = res[1];
    el.empezar.disabled = false;
    J.pintaFuente(el.fuente, datos.fuente);
    if (R && el.reto) R.preparaBoton(el.reto, 'mas-o-menos', function (r) { empieza('reto', r); }, verRanking);
    else if (el.reto) el.reto.hidden = true;
  }).catch(function () { el.empezar.textContent = 'No se pudieron cargar los datos'; });

  function muestra(n) { Object.keys(P).forEach(function (p) { P[p].hidden = p !== n; }); window.scrollTo({ top: 0, behavior: reducido ? 'auto' : 'smooth' }); }
  function unidad(v) { return J.miles(v) + ' ' + (datos.medida || ''); }

  function empieza(m, r) {
    modo = m === 'reto' ? 'reto' : 'libre'; retoHoy = modo === 'reto' ? r : null;
    if (modo === 'reto') {
      var porId = {}; datos.municipios.forEach(function (x) { porId[x.id] = x; });
      orden = r.ids.map(function (id) { return porId[id]; }).filter(Boolean);
    } else orden = J.baraja(datos.municipios);
    k = 1; racha = 0; respuestas = []; ocupado = false; inicio = Date.now();
    el.modo.textContent = modo === 'reto' ? 'Reto del ' + R.fechaCorta(r.fecha) : 'Partida libre';
    el.racha.textContent = '0';
    muestra('juego');
    pintaCarta(el.a, orden[0], true);
    pintaCarta(el.b, orden[1], false);
    el.mas.focus({ preventScroll: true });
  }

  function pintaCarta(nodo, x, conValor) {
    nodo.classList.remove('bien', 'mal', 'entra');
    $('[data-isla]', nodo).textContent = x.isla;
    $('[data-nombre]', nodo).textContent = x.nombre;
    $('[data-valor]', nodo).textContent = conValor ? unidad(x.habitantes) : '¿Más o menos?';
    nodo.classList.toggle('oculta', !conValor);
    if (!reducido) { void nodo.offsetWidth; nodo.classList.add('entra'); }
  }

  function cuenta(nodo, hasta, fin) {                  // el número sube hasta el valor real
    if (reducido) { nodo.textContent = unidad(hasta); return fin(); }
    var t0 = performance.now(), dur = 650;
    (function paso(t) {
      var p = Math.min(1, (t - t0) / dur), v = hasta * (1 - Math.pow(1 - p, 3));
      nodo.textContent = unidad(v);
      if (p < 1) requestAnimationFrame(paso); else fin();
    })(t0);
  }

  function responde(r) {
    if (ocupado || P.juego.hidden) return;
    ocupado = true;
    var a = orden[k - 1], b = orden[k];
    var ok = b.habitantes === a.habitantes || (r === 'mas' ? b.habitantes > a.habitantes : b.habitantes < a.habitantes);
    respuestas.push(r);
    el.mas.disabled = el.menos.disabled = true;
    el.b.classList.remove('oculta');
    cuenta($('[data-valor]', el.b), b.habitantes, function () {
      el.b.classList.add(ok ? 'bien' : 'mal');
      if (ok) { racha++; el.racha.textContent = racha; }
      setTimeout(function () {
        el.mas.disabled = el.menos.disabled = false;
        ocupado = false;
        if (!ok) return final(a, b);
        k++;
        if (k >= orden.length) return final(null, null);
        pintaCarta(el.a, b, true);
        pintaCarta(el.b, orden[k], false);
      }, ok ? 650 : 1100);
    });
  }
  el.mas.addEventListener('click', function () { responde('mas'); });
  el.menos.addEventListener('click', function () { responde('menos'); });
  document.addEventListener('keydown', function (e) {
    if (P.juego.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowUp') { e.preventDefault(); responde('mas'); }
    if (e.key === 'ArrowDown') { e.preventDefault(); responde('menos'); }
  });

  function nivelDe(n) { return NIVELES.filter(function (x) { return n >= x[0]; }).pop()[1]; }

  function final(a, b) {
    muestra('final');
    if (window.hbtMedir) window.hbtMedir('juego_fin', { juego: 'mas-o-menos', resultado: racha });
    el.marcador.innerHTML = '<b></b><span></span>';
    el.marcador.firstChild.textContent = racha; el.marcador.lastChild.textContent = racha === 1 ? ' acierto seguido' : ' aciertos seguidos';
    el.nivel.textContent = a ? nivelDe(racha) : '¡Completaste todos!';
    el.fallo.textContent = a ? 'Fallaste con ' + b.nombre + ' (' + b.isla + '): tiene ' + unidad(b.habitantes) + ', y ' + a.nombre + ' tiene ' + unidad(a.habitantes) + '.' : 'Recorriste los ' + orden.length + ' municipios sin fallar.';
    el.compartir.hidden = false;
    var titulo = modo === 'reto' ? datos.titulo + ' · ' + R.fechaCorta(retoHoy.fecha) : datos.titulo;
    var texto = datos.titulo + (modo === 'reto' ? ' · reto del ' + R.fechaCorta(retoHoy.fecha) : '') + ': racha de ' + racha + ' · ' + el.nivel.textContent + '\n¿Llegas a más?';
    J.fuentesListas().then(function () {
      var cv = J.tarjeta({ juego: titulo, marcador: String(racha), de: racha === 1 ? 'acierto seguido' : 'aciertos seguidos', nivel: el.nivel.textContent,
        url: datos.url, frase: '¿Llegas a más?', dibujo: islas ? dibujaIslas : null });
      J.compartir({ lienzo: cv, texto: texto, url: datos.url, archivo: 'mas-o-menos-racha-' + racha + '.png', nodo: el.compartir });
    });
    el.marcador.focus({ preventScroll: true });
    if (modo === 'reto') envia(); else el.bloqueRanking.hidden = true;
  }

  function dibujaIslas(ctx, caja) {
    var cos = Math.cos(28.3 * Math.PI / 180), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    islas.features.forEach(function (f) { f.geometry.coordinates.forEach(function (pol) { pol[0].forEach(function (c) { x0 = Math.min(x0, c[0] * cos); x1 = Math.max(x1, c[0] * cos); y0 = Math.min(y0, -c[1]); y1 = Math.max(y1, -c[1]); }); }); });
    var esc = Math.min(caja.w / (x1 - x0), caja.h / (y1 - y0)), ox = caja.x, oy = caja.y + (caja.h - (y1 - y0) * esc) / 2;
    ctx.fillStyle = 'rgba(150,214,214,.22)'; ctx.strokeStyle = 'rgba(150,214,214,.7)'; ctx.lineWidth = 2;
    islas.features.forEach(function (f) {
      ctx.beginPath();
      f.geometry.coordinates.forEach(function (pol) { pol.forEach(function (an) { an.forEach(function (c, i) { var x = ox + (c[0] * cos - x0) * esc, y = oy + (-c[1] - y0) * esc; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); }); });
      ctx.fill('evenodd'); ctx.stroke();
    });
  }

  // ---------- ranking ----------
  function envia() {
    el.bloqueRanking.hidden = false; el.guardar.hidden = true; el.ranking.innerHTML = '';
    el.mensajeRanking.textContent = 'Guardando tu racha…';
    R.enviar('mas-o-menos', retoHoy.token, respuestas).then(function (r) {
      el.mensajeRanking.textContent = 'Quedas ' + r.dia.yo.puesto + 'º de ' + r.dia.total + ' hoy y ' + r.semana.yo.puesto + 'º esta semana.';
      R.pinta(el.ranking, { juego: 'mas-o-menos', inicial: { dia: r.dia, semana: r.semana } });
      R.preparaBoton(el.reto, 'mas-o-menos', function (x) { empieza('reto', x); }, verRanking);
    }).catch(function (e) {
      if (e.message === 'cancelado') {
        el.mensajeRanking.textContent = 'Sin alias no sales en el ranking. Puedes guardarlo ahora (el reto vale durante dos horas).';
        el.guardar.hidden = false;
      } else el.mensajeRanking.textContent = e.message;
    });
  }
  function verRanking(r) {
    muestra('final');
    el.marcador.innerHTML = '<b></b><span></span>';
    el.marcador.firstChild.textContent = r.jugado.puntos; el.marcador.lastChild.textContent = ' aciertos seguidos';
    el.nivel.textContent = 'Reto del ' + R.fechaCorta(r.fecha) + ' hecho';
    el.fallo.textContent = 'Mañana hay otro orden. Mientras, puedes jugar partidas libres.';
    el.compartir.hidden = true;
    el.bloqueRanking.hidden = false; el.guardar.hidden = true; el.mensajeRanking.textContent = '';
    R.pinta(el.ranking, { juego: 'mas-o-menos' });
  }
  if (el.guardar) el.guardar.addEventListener('click', envia);

  el.empezar.addEventListener('click', function () { empieza('libre'); });
  el.otra.addEventListener('click', function () { empieza('libre'); });
  J.cabecera();
})();
