/* «¿Cuánto crees?» (hbtdata.es/juegos/cuanto-crees/): adivinar cifras oficiales con un deslizador.
   Lee data-datos (JSON con "preguntas": {id, enunciado, valor, unidad, decimales, escala, min, max, dato, fuente}).
   Puntos por pregunta: 1000 si te quedas a menos de un 1 %; después bajan con el error relativo
   (1000 · e^(−3·|ln(tu cifra / la real)|)): un 10 % de error da unos 750; el doble o la mitad, unos 125.
   El servidor calcula lo mismo para el ranking (servidor/juegos.js). */
(function () {
  'use strict';
  var J = window.Juegos, R = window.Ranking;
  var raiz = document.getElementById('cuanto');
  if (!raiz || !J) return;

  var $ = function (s, n) { return (n || raiz).querySelector(s); };
  var P = { inicio: $('[data-pantalla=inicio]'), pregunta: $('[data-pantalla=pregunta]'), final: $('[data-pantalla=final]') };
  var el = {
    reto: $('[data-accion=reto]'), empezar: $('[data-accion=empezar]'), otra: $('[data-accion=otra]'),
    contador: $('[data-contador]'), modo: $('[data-modo]'), progreso: $('.progreso'), enunciado: $('[data-enunciado]'),
    deslizador: $('[data-deslizador]'), cifra: $('[data-cifra]'), unidad: $('[data-unidad]'), min: $('[data-min]'), max: $('[data-max]'),
    responder: $('[data-accion=responder]'), siguiente: $('[data-accion=siguiente]'), respuesta: $('.respuesta'),
    titRes: $('.respuesta h3'), real: $('[data-real]'), tuya: $('[data-tuya]'), barras: $('[data-barras]'), dato: $('.respuesta p.dato-res'),
    fuente: $('.respuesta .fuente'), puntosVivos: $('[data-puntos-vivos]'),
    marcador: $('[data-marcador]'), nivel: $('[data-nivel]'), lista: $('[data-lista]'), compartir: $('.compartir'),
    bloqueRanking: $('[data-bloque-ranking]'), mensajeRanking: $('[data-mensaje-ranking]'), ranking: $('[data-ranking]'), guardar: $('[data-accion=guardar]')
  };
  var reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var datos = null, partida = [], k = 0, jugadas = [], respuestas = {}, modo = 'libre', retoHoy = null, respondida = false;

  fetch(raiz.dataset.datos).then(function (r) { return r.json(); }).then(function (d) {
    datos = d; el.empezar.disabled = false;
    if (R && el.reto) R.preparaBoton(el.reto, 'cuanto-crees', function (r) { empieza('reto', r); }, verRanking);
    else if (el.reto) el.reto.hidden = true;
  }).catch(function () { el.empezar.textContent = 'No se pudieron cargar los datos'; });

  // ---------- números ----------
  function texto(v, q) {
    return q.decimales ? J.decimal(v, q.decimales) : J.miles(v);
  }
  function conUnidad(v, q) { return texto(v, q) + (q.unidad === '%' ? ' %' : q.unidad === '€' ? ' €' : ' ' + q.unidad); }
  function redondea(v, q) {                           // cifras «bonitas» al mover el deslizador
    if (q.escala === 'log' && v >= 100) { var p = Math.pow(10, Math.floor(Math.log10(v)) - 2); return Math.round(v / p) * p; }
    var f = Math.pow(10, q.decimales || 0); return Math.round(v * f) / f;
  }
  function deDeslizador(pos, q) {
    var t = pos / 1000;
    return redondea(q.escala === 'log' ? q.min * Math.pow(q.max / q.min, t) : q.min + (q.max - q.min) * t, q);
  }
  function aDeslizador(v, q) {
    v = Math.min(q.max, Math.max(q.min, v));
    return Math.round(1000 * (q.escala === 'log' ? Math.log(v / q.min) / Math.log(q.max / q.min) : (v - q.min) / (q.max - q.min)));
  }
  function lee(textoEscrito, q) {                     // «1.250.000», «1250000», «44,3», «127.5»
    var s = String(textoEscrito).replace(/[^\d.,]/g, '');
    if (!s) return NaN;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    else if ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s) && !q.decimales) s = s.replace(/\./g, '');
    return parseFloat(s);
  }
  function puntos(g, v) {
    if (!(g > 0) || !(v > 0)) return 0;
    var e = Math.abs(Math.log(g / v));
    return e <= 0.01 ? 1000 : Math.round(1000 * Math.exp(-3 * e));
  }

  // ---------- partida ----------
  function muestra(n) { Object.keys(P).forEach(function (p) { P[p].hidden = p !== n; }); window.scrollTo({ top: 0, behavior: reducido ? 'auto' : 'smooth' }); }

  function familia(id) { return id.split('-')[0]; }
  function eligePartida() {                           // 5 cifras, sin repetir tema (turistas, cabras, coches…)
    var out = [], vistas = {};
    J.baraja(datos.preguntas).forEach(function (q) { if (out.length < (datos.partida || 5) && !vistas[familia(q.id)]) { vistas[familia(q.id)] = 1; out.push(q); } });
    return out;
  }

  function empieza(m, r) {
    modo = m === 'reto' ? 'reto' : 'libre'; retoHoy = modo === 'reto' ? r : null;
    if (modo === 'reto') {
      var porId = {}; datos.preguntas.forEach(function (q) { porId[q.id] = q; });
      partida = r.ids.map(function (id) { return porId[id]; }).filter(Boolean);
    } else partida = eligePartida();
    k = 0; jugadas = []; respuestas = {};
    el.modo.textContent = modo === 'reto' ? 'Reto del ' + R.fechaCorta(r.fecha) : 'Partida libre';
    el.progreso.innerHTML = partida.map(function () { return '<i></i>'; }).join('');
    muestra('pregunta');
    pregunta();
  }

  function pregunta() {
    var q = partida[k];
    respondida = false;
    [].forEach.call(el.progreso.children, function (i, n) { i.className = n < k ? (jugadas[n].puntos >= 500 ? 'bien' : 'mal') : (n === k ? 'ahora' : ''); });
    el.contador.textContent = (k + 1) + ' de ' + partida.length;
    el.enunciado.textContent = q.enunciado;
    el.unidad.textContent = q.unidad;
    el.min.textContent = conUnidad(q.min, q); el.max.textContent = conUnidad(q.max, q);
    el.deslizador.value = 500; el.deslizador.disabled = false; el.cifra.disabled = false;
    el.deslizador.setAttribute('aria-valuetext', conUnidad(deDeslizador(500, q), q));
    el.cifra.value = texto(deDeslizador(500, q), q);
    el.respuesta.hidden = true; el.siguiente.hidden = true; el.responder.hidden = false;
    el.puntosVivos.textContent = J.miles(jugadas.reduce(function (a, j) { return a + j.puntos; }, 0)) + ' puntos';
    el.enunciado.focus({ preventScroll: true });
  }

  el.deslizador.addEventListener('input', function () {
    var q = partida[k], v = deDeslizador(+el.deslizador.value, q);
    el.cifra.value = texto(v, q);
    el.deslizador.setAttribute('aria-valuetext', conUnidad(v, q));
  });
  el.cifra.addEventListener('change', function () {
    var q = partida[k], v = lee(el.cifra.value, q);
    if (isFinite(v) && v > 0) { el.deslizador.value = aDeslizador(v, q); el.cifra.value = texto(v, q); }
  });
  el.cifra.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); el.cifra.dispatchEvent(new Event('change')); el.responder.click(); } });

  el.responder.addEventListener('click', function () {
    if (respondida) return;
    var q = partida[k], g = lee(el.cifra.value, q);
    if (!(g > 0)) { el.cifra.focus(); return; }
    respondida = true;
    var pts = puntos(g, q.valor);
    jugadas[k] = { q: q, g: g, puntos: pts };
    respuestas[q.id] = g;
    el.deslizador.disabled = true; el.cifra.disabled = true;
    var dif = (g / q.valor - 1) * 100;
    el.titRes.textContent = pts >= 900 ? '¡Clavado!' : pts >= 600 ? 'Muy cerca.' : pts >= 300 ? 'Te acercaste.' : 'Lejos, lejos.';
    el.real.textContent = conUnidad(q.valor, q);
    el.tuya.textContent = conUnidad(g, q) + ' · ' + (Math.abs(dif) < 0.5 ? 'casi exacto' : (dif > 0 ? 'un ' + J.decimal(Math.abs(dif), Math.abs(dif) < 10 ? 1 : 0) + ' % más' : 'un ' + J.decimal(Math.abs(dif), Math.abs(dif) < 10 ? 1 : 0) + ' % menos')) + ' · ' + J.miles(pts) + ' puntos';
    pintaBarras(g, q);
    el.dato.textContent = q.dato;
    el.dato.hidden = q.dato.length < 40 && q.dato.indexOf(texto(q.valor, q)) === 0;   // si solo repite la cifra, sobra
    J.pintaFuente(el.fuente, q.fuente);
    el.respuesta.classList.toggle('bien', pts >= 500);
    el.respuesta.hidden = false; el.responder.hidden = true; el.siguiente.hidden = false;
    el.siguiente.textContent = k === partida.length - 1 ? 'Ver resultado' : 'Siguiente';
    el.progreso.children[k].className = pts >= 500 ? 'bien' : 'mal';
    el.puntosVivos.textContent = J.miles(jugadas.reduce(function (a, j) { return a + j.puntos; }, 0)) + ' puntos';
    el.siguiente.focus({ preventScroll: true });
  });

  function pintaBarras(g, q) {                       // barras desde cero, como manda la casa
    var max = Math.max(g, q.valor);
    el.barras.innerHTML = '';
    [['Real', q.valor, 'real'], ['Tú', g, 'tuya']].forEach(function (f) {
      var fila = document.createElement('div'); fila.className = 'fila ' + f[2];
      fila.innerHTML = '<span class="nombre"></span><span class="pista"><i></i></span><span class="valor"></span>';
      fila.children[0].textContent = f[0]; fila.children[2].textContent = texto(f[1], q);
      fila.querySelector('i').style.width = (f[1] / max * 100).toFixed(1) + '%';
      el.barras.appendChild(fila);
    });
  }

  el.siguiente.addEventListener('click', function () { k++; if (k < partida.length) pregunta(); else final(); });

  // ---------- resultado ----------
  function nivelDe(pc) { return pc >= 0.8 ? 'Calculadora isleña' : pc >= 0.55 ? 'Buen ojo para los datos' : pc >= 0.3 ? 'Vas por buen camino' : 'Los datos tienen sus sorpresas'; }

  function final() {
    var total = jugadas.reduce(function (a, j) { return a + j.puntos; }, 0), max = jugadas.length * 1000, nivel = nivelDe(total / max);
    muestra('final');
    if (window.hbtMedir) window.hbtMedir('juego_fin', { juego: 'cuanto-crees', resultado: Math.round(total / max * 100) + '%' });
    el.marcador.innerHTML = '<b></b><span></span>';
    el.marcador.firstChild.textContent = J.miles(total); el.marcador.lastChild.textContent = ' / ' + J.miles(max);
    el.nivel.textContent = nivel;
    el.lista.innerHTML = '';
    jugadas.forEach(function (j) {
      var li = document.createElement('li');
      li.innerHTML = '<span class="n"></span><span class="v"></span><span class="pts"></span>';
      li.children[0].textContent = j.q.enunciado;
      li.children[1].textContent = 'Real: ' + conUnidad(j.q.valor, j.q) + ' · Tú: ' + conUnidad(j.g, j.q);
      li.children[2].textContent = J.miles(j.puntos);
      el.lista.appendChild(li);
    });
    el.compartir.hidden = false;
    var titulo = modo === 'reto' ? datos.titulo + ' · ' + R.fechaCorta(retoHoy.fecha) : datos.titulo;
    var txt = titulo + ': ' + J.miles(total) + ' de ' + J.miles(max) + ' puntos · ' + nivel + '\n' +
      jugadas.map(function (j) { return j.puntos >= 800 ? '🟧' : j.puntos >= 400 ? '🟫' : '⬛'; }).join('') + '\n¿Tú lo calculas mejor?';
    J.fuentesListas().then(function () {
      var cv = J.tarjeta({ juego: titulo, marcador: J.miles(total), de: 'puntos', nivel: nivel, barras: jugadas.map(function (j) { return j.puntos / 1000; }),
        url: datos.url, frase: '¿Tú lo calculas mejor?' });
      J.compartir({ lienzo: cv, texto: txt, url: datos.url, archivo: 'cuanto-crees-' + total + '-puntos.png', nodo: el.compartir });
    });
    el.marcador.focus({ preventScroll: true });
    if (modo === 'reto') envia(); else el.bloqueRanking.hidden = true;
  }

  // ---------- ranking ----------
  function envia() {
    el.bloqueRanking.hidden = false; el.guardar.hidden = true; el.ranking.innerHTML = '';
    el.mensajeRanking.textContent = 'Guardando tu resultado…';
    R.enviar('cuanto-crees', retoHoy.token, respuestas).then(function (r) {
      el.mensajeRanking.textContent = 'Quedas ' + r.dia.yo.puesto + 'º de ' + r.dia.total + ' hoy y ' + r.semana.yo.puesto + 'º esta semana.';
      R.pinta(el.ranking, { juego: 'cuanto-crees', inicial: { dia: r.dia, semana: r.semana } });
      R.preparaBoton(el.reto, 'cuanto-crees', function (x) { empieza('reto', x); }, verRanking);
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
    el.marcador.firstChild.textContent = J.miles(r.jugado.puntos); el.marcador.lastChild.textContent = ' / 5.000';
    el.nivel.textContent = 'Reto del ' + R.fechaCorta(r.fecha) + ' hecho. Mañana hay otras cifras.';
    el.lista.innerHTML = ''; el.compartir.hidden = true;
    el.bloqueRanking.hidden = false; el.guardar.hidden = true; el.mensajeRanking.textContent = '';
    R.pinta(el.ranking, { juego: 'cuanto-crees' });
  }
  if (el.guardar) el.guardar.addEventListener('click', envia);

  el.empezar.addEventListener('click', function () { empieza('libre'); });
  el.otra.addEventListener('click', function () { empieza('libre'); });
  J.cabecera();
})();
