/* Reto del día y ranking de los juegos de hbtdata.es. Expone window.Ranking.
   Habla con /api/ (Cloudflare Pages Functions + D1). Si el servidor no responde, los juegos siguen
   funcionando: la partida libre nunca necesita el servidor, y si falla guardar un reto se puede reintentar
   durante dos horas sin perder el resultado.

   Jugadores sin cuentas: alias + código de recuperación. El código se guarda en este navegador
   (localStorage, no cookies) y sirve para recuperar el alias en otro móvil.

   Para gastar pocas peticiones (el plan gratuito da 100.000 al día): la página no llama a la API al cargar.
   Si este navegador ya hizo el reto de hoy lo sabe por su memoria; si no, el reto se pide al pulsar el botón. */
(function () {
  'use strict';

  var CLAVE = 'hbt-juegos-jugador';
  var J = window.Juegos;

  // ---------- memoria del navegador (puede fallar en modo privado: se juega igual) ----------
  function lee(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function guarda(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* nada */ } }
  function jugador() { var j = lee(CLAVE); return j && j.codigo ? j : null; }
  function claveReto(juego, fecha) { return 'hbt-reto-' + juego + '-' + fecha; }
  function retoGuardado(juego, fecha) { return lee(claveReto(juego, fecha || J.hoy())); }

  // Errores: e.temporal = true si es la red o el servidor (se puede reintentar), false si es definitivo (409, 400…).
  function api(ruta, opciones) {
    opciones = opciones || {};
    var cab = { 'accept': 'application/json' };
    var j = jugador();
    if (j && j.codigo && !opciones.anonimo) cab['x-codigo'] = j.codigo;
    if (opciones.cuerpo) cab['content-type'] = 'application/json';
    var ctl = window.AbortController ? new AbortController() : null;
    var reloj = ctl ? setTimeout(function () { ctl.abort(); }, opciones.espera || 12000) : null;
    return fetch('/api/' + ruta, { method: opciones.metodo || 'GET', headers: cab, body: opciones.cuerpo ? JSON.stringify(opciones.cuerpo) : undefined, signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        if (reloj) clearTimeout(reloj);
        return r.json().catch(function () { return null; }).then(function (d) {
          if (!r.ok || !d) {
            var e = new Error((d && d.error) || 'El ranking no está disponible ahora mismo. El juego funciona igual.');
            e.estado = r.status; e.temporal = !d || r.status >= 500; throw e;
          }
          return d;
        });
      }, function () {
        if (reloj) clearTimeout(reloj);
        var e = new Error('Sin conexión con el ranking ahora mismo. El juego funciona igual.'); e.estado = 0; e.temporal = true; throw e;
      });
  }

  // ---------- formato de las puntuaciones ----------
  function tiempo(ms) { var s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function valor(juego, puntos, dias) {
    if (juego === 'general') return puntos + (puntos === 1 ? ' pt' : ' pts');
    var semana = dias != null && dias > 1;
    if (juego === 'test' || juego === 'canarismos') return semana ? puntos + ' aciertos' : puntos + '/10';
    if (juego === 'donde-esta' || juego === 'cuanto-crees') return J.miles(puntos) + ' pts';
    return (semana ? 'Suma ' : 'Racha ') + puntos;
  }
  function fechaCorta(f) { var p = f.split('-'); return +p[2] + '/' + +p[1]; }
  function nombreReto(fecha) { var n = J.numeroReto(fecha); return n ? 'Reto #' + n : 'Reto del ' + fechaCorta(fecha); }
  function puesto(yo) { return yo.tope ? 'más allá del ' + J.miles(yo.puesto - 1) : yo.puesto + 'º'; }
  function porcentaje(yo, total) {                 // «mejor que el 80 %»: solo si hay gente suficiente para que diga algo
    if (!yo || total < 5 || yo.tope) return '';
    var p = Math.floor((total - yo.puesto) / total * 100);
    return p >= 10 ? ' (mejor que el ' + p + '\u00a0%)' : '';
  }
  function rachaTexto(n) { return n > 1 ? n + ' días seguidos' : n === 1 ? 'primer día' : ''; }

  // ---------- reto ----------
  function reto(juego) {
    return api('reto?juego=' + encodeURIComponent(juego)).then(function (r) {
      r.recibido = Date.now();
      if (r.jugado) guarda(claveReto(juego, r.fecha), Object.assign({}, retoGuardado(juego, r.fecha) || {}, { puntos: r.jugado.puntos, ms: r.jugado.ms }));
      if (r.alias && r.racha != null) guarda('hbt-racha', { racha: r.racha, fecha: r.fecha });
      var j = jugador();                                   // si el alias cambió en el servidor (moderación), se actualiza aquí
      if (j && r.alias && j.alias !== r.alias) guarda(CLAVE, { alias: r.alias, codigo: j.codigo });
      return r;
    });
  }

  function enviar(juego, token, respuestas) {
    return asegura().then(function () {
      return api('partida', { metodo: 'POST', cuerpo: { juego: juego, token: token, respuestas: respuestas }, espera: 20000 });
    }).then(function (r) {
      guarda(claveReto(juego, r.fecha), { puntos: r.puntos, max: r.max, ms: r.ms, puesto: r.dia.yo && r.dia.yo.puesto, total: r.dia.total, racha: r.racha });
      guarda('hbt-racha', { racha: r.racha, fecha: r.fecha });
      return r;
    });
  }

  // ---------- diálogo del alias ----------
  var dlg = null;
  function dialogo() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.className = 'dialogo-alias';
    dlg.innerHTML =
      '<form method="dialog" class="paso paso-alias">' +
        '<p class="mono"><b>//ranking</b> &nbsp;Tu alias</p>' +
        '<h2>¿Con qué nombre sales en el ranking?</h2>' +
        '<p class="nota-dlg">Sin cuentas ni correo. Entre 3 y 20 caracteres. Nada de insultos ni de política.</p>' +
        '<label class="campo"><span class="solo-lector">Alias</span><input name="alias" maxlength="20" autocomplete="nickname" placeholder="Por ejemplo, Guanche_92" required></label>' +
        '<p class="error-dlg" role="alert"></p>' +
        '<div class="botones-dlg"><button class="pildora llena" value="crear" type="submit">Guardar alias</button><button class="pildora" value="cancelar" type="button" data-cancela>Ahora no</button></div>' +
        '<button class="enlace" type="button" data-ir="recuperar">Ya tengo un código</button>' +
      '</form>' +
      '<form method="dialog" class="paso paso-recuperar" hidden>' +
        '<p class="mono"><b>//ranking</b> &nbsp;Recuperar</p>' +
        '<h2>Escribe tu código</h2>' +
        '<p class="nota-dlg">Es el que te dimos al crear el alias, del tipo ABCD-EFGH-JKLM-NPQR.</p>' +
        '<label class="campo"><span class="solo-lector">Código</span><input name="codigo" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-EFGH-JKLM-NPQR" required></label>' +
        '<p class="error-dlg" role="alert"></p>' +
        '<div class="botones-dlg"><button class="pildora llena" type="submit">Recuperar</button><button class="pildora" type="button" data-ir="alias">Volver</button></div>' +
      '</form>' +
      '<div class="paso paso-codigo" hidden>' +
        '<p class="mono"><b>//ranking</b> &nbsp;Guarda esto</p>' +
        '<h2>Listo, <span data-alias></span></h2>' +
        '<p class="nota-dlg">Este es tu código. Con él recuperas tu alias (y tu racha) en otro móvil o si borras los datos del navegador. Guárdalo en tus notas o hazle una captura.</p>' +
        '<p class="codigo" data-codigo></p>' +
        '<div class="botones-dlg"><button class="pildora" type="button" data-copia>Copiar código</button><button class="pildora llena" type="button" data-sigue>Seguir</button></div>' +
        '<p class="aviso-copia" role="status"></p>' +
      '</div>';
    document.body.appendChild(dlg);
    return dlg;
  }
  function paso(nombre) {
    [].forEach.call(dlg.querySelectorAll('.paso'), function (p) { p.hidden = !p.classList.contains('paso-' + nombre); });
    var i = dlg.querySelector('.paso-' + nombre + ' input'); if (i) setTimeout(function () { i.focus(); }, 30);
  }
  function copiaTexto(texto, aviso) {
    function bien() { aviso.textContent = 'Copiado. Guárdalo en tus notas.'; }
    function mano() { aviso.textContent = 'Cópialo a mano: ' + texto; }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(texto).then(bien, mano); else mano();
  }
  function limpiaCodigo(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16).replace(/(.{4})(?=.)/g, '$1-'); }

  // Abre el diálogo si no hay jugador. Se resuelve con el jugador; se rechaza si la persona dice «Ahora no».
  // inicio: 'alias' (por defecto) o 'recuperar'.
  function asegura(inicio) {
    var j = jugador();
    if (j && !inicio) return Promise.resolve(j);
    var d = dialogo();
    return new Promise(function (ok, ko) {
      var fAlias = d.querySelector('.paso-alias'), fRec = d.querySelector('.paso-recuperar'), vCod = d.querySelector('.paso-codigo');
      function error(f, t) { f.querySelector('.error-dlg').textContent = t || ''; }
      function cierra(resultado, fallo) { limpia(); d.close(); if (fallo) ko(fallo); else ok(resultado); }
      function limpia() { fAlias.onsubmit = fRec.onsubmit = null; d.oncancel = null; }
      fAlias.onsubmit = function (e) {
        e.preventDefault(); error(fAlias);
        var b = fAlias.querySelector('[type=submit]'); b.disabled = true;
        api('jugador', { metodo: 'POST', cuerpo: { alias: fAlias.alias.value }, anonimo: true }).then(function (r) {
          guarda(CLAVE, { alias: r.alias, codigo: r.codigo });
          vCod.querySelector('[data-alias]').textContent = r.alias;
          vCod.querySelector('[data-codigo]').textContent = r.codigo;
          vCod.querySelector('[data-copia]').onclick = function () { copiaTexto(r.codigo, vCod.querySelector('.aviso-copia')); };
          vCod.querySelector('[data-sigue]').onclick = function () { cierra(jugador()); };
          paso('codigo');
        }).catch(function (e2) { error(fAlias, e2.message); }).then(function () { b.disabled = false; });
      };
      fRec.onsubmit = function (e) {
        e.preventDefault(); error(fRec);
        var codigo = limpiaCodigo(fRec.codigo.value);
        if (codigo.length !== 19) return error(fRec, 'El código tiene 16 letras y números, en cuatro grupos de cuatro.');
        var b = fRec.querySelector('[type=submit]'); b.disabled = true;
        fetch('/api/jugador', { headers: { accept: 'application/json', 'x-codigo': codigo } })
          .then(function (r) { return r.json().catch(function () { return null; }).then(function (x) { if (!r.ok || !x) throw new Error((x && x.error) || 'No se pudo comprobar ahora. Prueba dentro de un rato.'); return x; }); })
          .then(function (r) {
            guarda(CLAVE, { alias: r.alias, codigo: codigo });     // solo se cambia el jugador si el código es bueno
            if (r.racha != null) guarda('hbt-racha', { racha: r.racha, fecha: J.hoy() });
            cierra(jugador());
          }).catch(function (e2) { error(fRec, e2.message === 'Failed to fetch' ? 'Sin conexión. Prueba dentro de un rato.' : e2.message); })
          .then(function () { b.disabled = false; });
      };
      d.querySelector('[data-cancela]').onclick = function () { cierra(null, new Error('cancelado')); };
      [].forEach.call(d.querySelectorAll('[data-ir]'), function (b) { b.onclick = function () { paso(b.dataset.ir); }; });
      d.oncancel = function (e) { e.preventDefault(); cierra(null, new Error('cancelado')); };
      fAlias.reset(); fRec.reset(); error(fAlias); error(fRec);
      paso(inicio || 'alias');
      if (!d.open) d.showModal();
    });
  }

  // «Juegas como Ana · Ver mi código»: para guardar el código más tarde o cambiar de alias en este móvil.
  var dlgYo = null;
  function miAlias() {
    var j = jugador(); if (!j) return asegura().catch(function () {});
    if (!dlgYo) {
      dlgYo = document.createElement('dialog');
      dlgYo.className = 'dialogo-alias';
      dlgYo.innerHTML = '<div class="paso"><p class="mono"><b>//ranking</b> &nbsp;Tu alias</p><h2 data-alias></h2>' +
        '<p class="nota-dlg">Tu código de recuperación. Con él vuelves a ser tú en otro móvil o si borras los datos del navegador.</p>' +
        '<p class="codigo" data-codigo></p>' +
        '<div class="botones-dlg"><button class="pildora" type="button" data-copia>Copiar código</button><button class="pildora llena" type="button" data-cierra>Cerrar</button></div>' +
        '<p class="aviso-copia" role="status"></p>' +
        '<button class="enlace" type="button" data-otro>Usar otro código en este móvil</button></div>';
      document.body.appendChild(dlgYo);
      dlgYo.querySelector('[data-cierra]').onclick = function () { dlgYo.close(); };
    }
    dlgYo.querySelector('[data-alias]').textContent = j.alias || 'Tu alias';
    dlgYo.querySelector('[data-codigo]').textContent = j.codigo;
    dlgYo.querySelector('.aviso-copia').textContent = '';
    dlgYo.querySelector('[data-copia]').onclick = function () { copiaTexto(j.codigo, dlgYo.querySelector('.aviso-copia')); };
    dlgYo.querySelector('[data-otro]').onclick = function () {
      dlgYo.close();
      asegura('recuperar').then(function () { location.reload(); }, function () {});
    };
    dlgYo.showModal();
  }
  function lineaJugador(sinRacha) {
    var p = document.createElement('p'); p.className = 'linea-jugador';
    var j = jugador();
    if (!j) return p;
    p.appendChild(document.createTextNode('Juegas como '));
    var b = document.createElement('b'); b.textContent = j.alias || '—'; p.appendChild(b);
    var r = lee('hbt-racha');
    if (!sinRacha && r && r.racha > 0 && (r.fecha === J.hoy() || r.fecha === J.sumaDias(J.hoy(), -1))) p.appendChild(document.createTextNode(' · racha: ' + rachaTexto(r.racha)));
    p.appendChild(document.createTextNode(' · '));
    var e = document.createElement('button'); e.type = 'button'; e.className = 'enlace'; e.textContent = 'Ver mi código'; e.onclick = miAlias;
    p.appendChild(e);
    return p;
  }

  // ---------- tabla del ranking ----------
  // nodo: contenedor vacío. opciones: { juego, inicial: { dia, semana } (lo que devuelve /api/partida) }
  function pinta(nodo, opciones) {
    var juego = opciones.juego, cache = opciones.inicial || {}, actual = 'dia';
    nodo.classList.add('ranking');
    nodo.innerHTML =
      '<div class="cabeza-ranking"><p class="mono"><b>//ranking</b> &nbsp;<span data-titulo></span></p>' +
      '<div class="pestanas" role="tablist"><button type="button" role="tab" data-periodo="dia">Hoy</button><button type="button" role="tab" data-periodo="semana">Esta semana</button></div></div>' +
      '<ol class="tabla" aria-live="polite"></ol><p class="resumen"></p>';
    if (!opciones.sinJugador) nodo.appendChild(lineaJugador());
    var tabla = nodo.querySelector('.tabla'), resumen = nodo.querySelector('.resumen'), titulo = nodo.querySelector('[data-titulo]');
    [].forEach.call(nodo.querySelectorAll('[data-periodo]'), function (b) { b.onclick = function () { muestra(b.dataset.periodo); }; });

    function muestra(periodo) {
      actual = periodo;
      [].forEach.call(nodo.querySelectorAll('[data-periodo]'), function (b) { b.setAttribute('aria-selected', b.dataset.periodo === periodo ? 'true' : 'false'); });
      if (cache[periodo]) return dibuja(cache[periodo]);
      tabla.innerHTML = '<li class="vacio">Cargando…</li>'; resumen.textContent = '';
      api('ranking?juego=' + juego + '&periodo=' + periodo).then(function (r) { cache[periodo] = r; if (actual === periodo) dibuja(r); })
        .catch(function (e) { if (actual !== periodo) return; tabla.innerHTML = ''; resumen.textContent = e.message; });
    }
    function fila(f) {
      var li = document.createElement('li');
      if (f.yo) li.className = 'yo';
      li.innerHTML = '<span class="puesto"></span><span class="alias"></span><span class="valor"></span><span class="tiempo"></span>';
      li.children[0].textContent = f.tope ? '…' : f.puesto;
      li.children[1].textContent = f.alias + (f.yo ? ' (tú)' : '');
      li.children[2].textContent = valor(juego, f.puntos, actual === 'semana' ? f.dias : null);
      li.children[3].textContent = juego === 'general' ? f.retos + (f.retos === 1 ? ' reto' : ' retos') : actual === 'semana' ? f.dias + (f.dias === 1 ? ' día' : ' días') : tiempo(f.ms);
      return li;
    }
    function dibuja(r) {
      titulo.textContent = actual === 'semana'
        ? (r.numeroSemana ? 'Semana ' + r.numeroSemana + ' · desde el ' + fechaCorta(r.semana) : 'Semana de pruebas · desde el ' + fechaCorta(r.semana))
        : (r.numero ? 'Reto #' + r.numero + ' · ' + fechaCorta(r.fecha) : 'Hoy, ' + fechaCorta(r.fecha));
      if (juego === 'general') titulo.textContent = (actual === 'semana' ? (r.numeroSemana ? 'General · Semana ' + r.numeroSemana : 'General · semana de pruebas') : 'General · ' + (r.numero ? 'Reto #' + r.numero : 'hoy, ' + fechaCorta(r.fecha)));
      tabla.innerHTML = '';
      if (!r.top.length) tabla.innerHTML = '<li class="vacio">Todavía no ha jugado nadie. Estrena tú la tabla.</li>';
      r.top.forEach(function (f) { tabla.appendChild(fila(f)); });
      if (r.yo && r.yo.puesto > 10 && !r.top.some(function (f) { return f.yo; })) {
        var sep = document.createElement('li'); sep.className = 'separa'; sep.textContent = '…'; tabla.appendChild(sep);
        tabla.appendChild(fila({ puesto: r.yo.puesto, tope: r.yo.tope, alias: r.yo.alias, puntos: r.yo.puntos, ms: r.yo.ms, dias: r.yo.dias, retos: r.yo.retos, yo: true }));
      }
      var cuando = actual === 'semana' ? ' esta semana.' : ' hoy.';
      if (juego === 'general') {
        resumen.textContent = r.yo ? (r.yo.puesto ? 'Vas ' + r.yo.puesto + 'º de ' + J.miles(r.total) + cuando : 'Todavía no sumas puntos: entra entre los 8 primeros de algún juego.') : '';
        if (actual === 'semana') resumen.textContent += (resumen.textContent ? ' ' : '') + 'Cierra el domingo a medianoche.';
        return;
      }
      resumen.textContent = r.yo ? 'Vas ' + puesto(r.yo) + ' de ' + J.miles(r.total) + cuando : (r.total ? J.miles(r.total) + (r.total === 1 ? ' persona jugó' : ' personas jugaron') + cuando : '');
      if (actual === 'dia') resumen.textContent += ' Empates: gana quien tardó menos.';
      else resumen.textContent += ' Se suma cada reto de lunes a domingo; cierra el domingo a medianoche.';
    }
    muestra('dia');
  }

  // Botón «Reto de hoy». Sin llamada al cargar: si este navegador ya lo hizo hoy, lo dice su memoria.
  function preparaBoton(boton, juego, alJugar, alVer) {
    if (!boton) return Promise.resolve(null);
    var base = boton.dataset.etiqueta || boton.textContent.replace(/ · Reto #\d+$/, '');
    boton.dataset.etiqueta = base;
    var hoy = J.hoy(), hecho = retoGuardado(juego, hoy), n = J.numeroReto(hoy);
    boton.disabled = false;
    if (hecho) {
      boton.textContent = 'Reto de hoy hecho: ' + valor(juego, hecho.puntos) + '. Ver ranking';
      boton.onclick = function () { alVer({ fecha: hoy, numero: n, jugado: hecho }); };
      return Promise.resolve(null);
    }
    boton.textContent = base + (n ? ' · Reto #' + n : '');
    boton.onclick = function () {                    // se pide al pulsar: el tiempo cuenta desde aquí
      boton.disabled = true;
      var antes = boton.textContent;
      boton.textContent = 'Cargando el reto…';
      reto(juego).then(function (r) {
        boton.disabled = false;
        if (r.jugado) { preparaBoton(boton, juego, alJugar, alVer); alVer(r); }
        else { boton.textContent = antes; alJugar(r); }
      }).catch(function (e) {
        boton.disabled = false;
        boton.textContent = antes;
        avisoBoton(boton, e.estado === 0 ? 'Sin conexión: el reto necesita internet. La partida libre funciona igual.' : 'El reto de hoy no está disponible ahora mismo. Prueba en un rato o juega una partida libre.');
      });
    };
    return Promise.resolve(null);
  }
  function avisoBoton(boton, texto) {
    var p = boton.parentNode.querySelector('.aviso-reto');
    if (!p) { p = document.createElement('p'); p.className = 'aviso-reto'; p.setAttribute('role', 'status'); boton.parentNode.appendChild(p); }
    p.textContent = texto;
  }

  // ---------- guardar el resultado de un reto (lo usan los cinco juegos) ----------
  // o = { juego, reto, respuestas, el: { bloqueRanking, mensajeRanking, guardar, ranking, reto }, alJugar, alVer, alGuardar(r) }
  function guardaReto(o) {
    var el = o.el, intentos = 0;
    el.bloqueRanking.hidden = false; el.guardar.hidden = true; el.ranking.innerHTML = '';
    function intenta() {
      intentos++;
      el.guardar.hidden = true;
      el.mensajeRanking.textContent = 'Guardando tu resultado…';
      enviar(o.juego, o.reto.token, o.respuestas).then(function (r) {
        var m = 'Quedas ' + puesto(r.dia.yo) + ' de ' + J.miles(r.dia.total) + ' hoy' + porcentaje(r.dia.yo, r.dia.total) + ' y ' + puesto(r.semana.yo) + ' esta semana.';
        if (r.general && r.general.puesto) m += ' En la general de hoy vas ' + r.general.puesto + 'º (' + valor('general', r.general.puntos) + ').';
        if (r.racha > 1) m += ' Racha: ' + r.racha + ' días seguidos.';
        el.mensajeRanking.textContent = m;
        pinta(el.ranking, { juego: o.juego, inicial: { dia: r.dia, semana: r.semana } });
        preparaBoton(el.reto, o.juego, o.alJugar, o.alVer);
        if (o.alGuardar) o.alGuardar(r);
        quedan(el.bloqueRanking, o.juego);
      }).catch(function (e) {
        if (e.message === 'cancelado') {
          el.mensajeRanking.textContent = 'Sin alias no sales en el ranking. Puedes guardarlo ahora (el reto vale durante dos horas).';
          el.guardar.textContent = 'Guardar en el ranking';
          el.guardar.hidden = false;
        } else if (e.temporal && Date.now() - o.reto.recibido < 2 * 3600 * 1000 - 60000) {
          if (intentos === 1) { el.mensajeRanking.textContent = 'El ranking tarda en responder. Reintentando…'; return setTimeout(intenta, 2500); }
          el.mensajeRanking.textContent = 'No se pudo guardar ahora mismo. Tu resultado no se pierde: puedes reintentarlo durante dos horas.';
          el.guardar.textContent = 'Reintentar';
          el.guardar.hidden = false;
        } else el.mensajeRanking.textContent = e.message;
      });
    }
    el.guardar.onclick = intenta;
    intenta();
  }

  // Para quien vuelve a la página con el reto ya hecho: botones para compartir su resultado o retar.
  function compartirGuardado(nodo, juego, fecha) {
    quedan(nodo, juego);
    var g = retoGuardado(juego, fecha);
    var viejo = nodo.querySelector('.compartir-guardado'); if (viejo) viejo.remove();
    if (!g || !g.texto || !navigator) return;
    var caja = document.createElement('div'); caja.className = 'compartir-guardado botones';
    caja.innerHTML = '<button class="pildora llena" type="button" data-c="resultado">Compartir mi resultado</button><button class="pildora" type="button" data-c="reto">Retar a alguien</button><p class="aviso-copia" role="status"></p>';
    nodo.insertBefore(caja, nodo.firstChild);
    [].forEach.call(caja.querySelectorAll('[data-c]'), function (b) {
      b.onclick = function () { J.compartirTexto(b.dataset.c === 'reto' ? g.reto : g.texto, g.url, b.dataset.c === 'reto' ? 'reto' : 'compartir', juego, caja.querySelector('.aviso-copia')); };
    });
  }
  function apuntaTexto(juego, fecha, texto, reto, url) {
    var g = retoGuardado(juego, fecha) || {};
    g.texto = texto; g.reto = reto; g.url = url;
    guarda(claveReto(juego, fecha), g);
  }


  // «Te quedan 3 retos hoy»: al terminar un reto, enlaces a los juegos que faltan (sin llamar al servidor).
  var NOMBRES = [['test', 'Test de Canarias'], ['donde-esta', '¿Dónde está?'], ['mas-o-menos', '¿Más o menos?'], ['canarismos', 'Canarismos'], ['cuanto-crees', '¿Cuánto crees?']];
  function quedan(nodo, juego) {
    if (!nodo || !nodo.parentNode) return;
    var pantalla = nodo.closest('[data-pantalla]') || nodo.parentNode;
    [].forEach.call(pantalla.querySelectorAll('.retos-quedan, .siguiente-fija'), function (x) { x.remove(); });
    var hoy = J.hoy();
    var faltan = NOMBRES.filter(function (x) { return x[0] !== juego && !retoGuardado(x[0], hoy); });
    var caja = document.createElement('div'); caja.className = 'retos-quedan';
    var t = document.createElement('p'); t.className = 'mono';
    if (!faltan.length) {
      t.innerHTML = '<b>//hoy</b> &nbsp;Los cinco retos hechos';
      caja.appendChild(t);
      var p = document.createElement('p'); p.className = 'retos-nota'; p.textContent = 'Mañana, a medianoche, salen los nuevos. Mientras, puedes retar a alguien con tu resultado.'; caja.appendChild(p);
      nodo.parentNode.insertBefore(caja, nodo);
      return;
    }
    t.innerHTML = '<b>//hoy</b> &nbsp;';
    t.appendChild(document.createTextNode(faltan.length === 1 ? 'Te queda 1 reto hoy' : 'Te quedan ' + faltan.length + ' retos hoy'));
    caja.appendChild(t);
    var sig = document.createElement('a'); sig.className = 'pildora llena siguiente'; sig.href = '../' + faltan[0][0] + '/';
    sig.textContent = 'Siguiente reto: ' + faltan[0][1] + '\u00a0→';
    caja.appendChild(sig);
    if (faltan.length > 1) {
      var l = document.createElement('div'); l.className = 'botones';
      faltan.slice(1).forEach(function (x) {
        var a = document.createElement('a'); a.className = 'pildora'; a.href = '../' + x[0] + '/'; a.textContent = x[1];
        l.appendChild(a);
      });
      caja.appendChild(l);
    }
    nodo.parentNode.insertBefore(caja, nodo);           // justo encima del ranking, a la vista
    // En el móvil, además, una barra fija abajo con el siguiente reto (se oculta con la pantalla final).
    var barra = document.createElement('a'); barra.className = 'siguiente-fija'; barra.href = sig.href;
    barra.innerHTML = '<span class="mono"></span><b></b>';
    barra.firstChild.textContent = faltan.length === 1 ? 'Te queda 1 reto' : 'Te quedan ' + faltan.length + ' retos';
    barra.lastChild.textContent = faltan[0][1] + '\u00a0→';
    pantalla.appendChild(barra);
  }

  window.Ranking = {
    jugador: jugador, reto: reto, enviar: enviar, asegura: asegura, pinta: pinta, preparaBoton: preparaBoton, valor: valor,
    fechaCorta: fechaCorta, nombreReto: nombreReto, tiempo: tiempo, guardaReto: guardaReto, retoGuardado: retoGuardado,
    compartirGuardado: compartirGuardado, apuntaTexto: apuntaTexto, miAlias: miAlias, lineaJugador: lineaJugador, quedan: quedan, api: api, lee: lee, guarda: guarda
  };
})();
