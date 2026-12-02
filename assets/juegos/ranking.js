/* Reto del día y ranking de los juegos de hbtdata.es. Expone window.Ranking.
   Habla con /api/ (Cloudflare Pages Functions + D1). Si el servidor no responde, los juegos siguen
   funcionando en partida libre y el botón del reto se apaga.

   Jugadores sin cuentas: alias + código de recuperación. El código se guarda en este navegador
   (localStorage, no cookies) y sirve para recuperar el alias en otro móvil. */
(function () {
  'use strict';

  var CLAVE = 'hbt-juegos-jugador';
  var J = window.Juegos;

  // ---------- memoria del navegador (puede fallar en modo privado: se juega igual) ----------
  function lee(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function guarda(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* nada */ } }
  function jugador() { return lee(CLAVE); }

  function api(ruta, opciones) {
    opciones = opciones || {};
    var cab = { 'accept': 'application/json' };
    var j = jugador();
    if (j && j.codigo) cab['x-codigo'] = j.codigo;
    if (opciones.cuerpo) cab['content-type'] = 'application/json';
    return fetch('/api/' + ruta, { method: opciones.metodo || 'GET', headers: cab, body: opciones.cuerpo ? JSON.stringify(opciones.cuerpo) : undefined })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) { var e = new Error(d.error || 'El ranking no está disponible ahora mismo.'); e.estado = r.status; throw e; }
          return d;
        });
      });
  }

  // ---------- formato de las puntuaciones ----------
  function tiempo(ms) { var s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function valor(juego, puntos, dias) {
    var semana = dias != null && dias > 1;
    if (juego === 'test' || juego === 'canarismos') return semana ? puntos + ' aciertos' : puntos + '/10';
    if (juego === 'donde-esta' || juego === 'cuanto-crees') return J.miles(puntos) + ' pts';
    return (semana ? 'Suma ' : 'Racha ') + puntos;
  }
  function fechaCorta(f) { var p = f.split('-'); return +p[2] + '/' + +p[1]; }

  // ---------- reto ----------
  function reto(juego) { return api('reto?juego=' + encodeURIComponent(juego)); }

  function enviar(juego, token, respuestas) {
    return asegura().then(function () {
      return api('partida', { metodo: 'POST', cuerpo: { juego: juego, token: token, respuestas: respuestas } });
    }).then(function (r) {
      guarda('hbt-reto-' + juego + '-' + r.fecha, { puntos: r.puntos, ms: r.ms });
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
        '<p class="nota-dlg">Este es tu código. Con él recuperas tu alias en otro móvil o si borras los datos del navegador. No lo volveremos a enseñar.</p>' +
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

  // Abre el diálogo si no hay jugador. Se resuelve con el jugador; se rechaza si la persona dice «Ahora no».
  function asegura() {
    var j = jugador();
    if (j && j.codigo) return Promise.resolve(j);
    var d = dialogo();
    return new Promise(function (ok, ko) {
      var fAlias = d.querySelector('.paso-alias'), fRec = d.querySelector('.paso-recuperar'), vCod = d.querySelector('.paso-codigo');
      function error(f, t) { f.querySelector('.error-dlg').textContent = t || ''; }
      function cierra(resultado, fallo) { limpia(); d.close(); if (fallo) ko(fallo); else ok(resultado); }
      function limpia() { fAlias.onsubmit = fRec.onsubmit = null; d.oncancel = null; }
      fAlias.onsubmit = function (e) {
        e.preventDefault(); error(fAlias);
        var b = fAlias.querySelector('[type=submit]'); b.disabled = true;
        api('jugador', { metodo: 'POST', cuerpo: { alias: fAlias.alias.value } }).then(function (r) {
          guarda(CLAVE, { alias: r.alias, codigo: r.codigo });
          vCod.querySelector('[data-alias]').textContent = r.alias;
          vCod.querySelector('[data-codigo]').textContent = r.codigo;
          vCod.querySelector('[data-copia]').onclick = function () {
            var aviso = vCod.querySelector('.aviso-copia');
            (navigator.clipboard ? navigator.clipboard.writeText(r.codigo) : Promise.reject()).then(function () { aviso.textContent = 'Copiado. Guárdalo en tus notas.'; }, function () { aviso.textContent = 'Cópialo a mano: ' + r.codigo; });
          };
          vCod.querySelector('[data-sigue]').onclick = function () { cierra(jugador()); };
          paso('codigo');
        }).catch(function (e2) { error(fAlias, e2.message); }).then(function () { b.disabled = false; });
      };
      fRec.onsubmit = function (e) {
        e.preventDefault(); error(fRec);
        var codigo = fRec.codigo.value.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-');
        guarda(CLAVE, { codigo: codigo });
        api('jugador').then(function (r) {
          guarda(CLAVE, { alias: r.alias, codigo: codigo });
          cierra(jugador());
        }).catch(function (e2) { guarda(CLAVE, null); error(fRec, e2.message); });
      };
      d.querySelector('[data-cancela]').onclick = function () { cierra(null, new Error('cancelado')); };
      [].forEach.call(d.querySelectorAll('[data-ir]'), function (b) { b.onclick = function () { paso(b.dataset.ir); }; });
      d.oncancel = function (e) { e.preventDefault(); cierra(null, new Error('cancelado')); };
      fAlias.reset(); fRec.reset(); error(fAlias); error(fRec);
      paso('alias');
      d.showModal();
    });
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
    var tabla = nodo.querySelector('.tabla'), resumen = nodo.querySelector('.resumen'), titulo = nodo.querySelector('[data-titulo]');
    [].forEach.call(nodo.querySelectorAll('[data-periodo]'), function (b) { b.onclick = function () { muestra(b.dataset.periodo); }; });

    function muestra(periodo) {
      actual = periodo;
      [].forEach.call(nodo.querySelectorAll('[data-periodo]'), function (b) { b.setAttribute('aria-selected', b.dataset.periodo === periodo ? 'true' : 'false'); });
      if (cache[periodo]) return dibuja(cache[periodo]);
      tabla.innerHTML = '<li class="vacio">Cargando…</li>';
      api('ranking?juego=' + juego + '&periodo=' + periodo).then(function (r) { cache[periodo] = r; if (actual === periodo) dibuja(r); })
        .catch(function (e) { tabla.innerHTML = ''; resumen.textContent = e.message; });
    }
    function fila(f) {
      var li = document.createElement('li');
      if (f.yo) li.className = 'yo';
      li.innerHTML = '<span class="puesto"></span><span class="alias"></span><span class="valor"></span><span class="tiempo"></span>';
      li.children[0].textContent = f.puesto;
      li.children[1].textContent = f.alias + (f.yo ? ' (tú)' : '');
      li.children[2].textContent = valor(juego, f.puntos, actual === 'semana' ? f.dias : null);
      li.children[3].textContent = actual === 'semana' ? f.dias + (f.dias === 1 ? ' día' : ' días') : tiempo(f.ms);
      return li;
    }
    function dibuja(r) {
      titulo.textContent = actual === 'semana' ? 'Semana del ' + fechaCorta(r.semana) : 'Hoy, ' + fechaCorta(r.fecha);
      tabla.innerHTML = '';
      if (!r.top.length) tabla.innerHTML = '<li class="vacio">Todavía no ha jugado nadie. Estrena tú la tabla.</li>';
      r.top.forEach(function (f) { tabla.appendChild(fila(f)); });
      if (r.yo && r.yo.puesto > 10) { var sep = document.createElement('li'); sep.className = 'separa'; sep.textContent = '…'; tabla.appendChild(sep); tabla.appendChild(fila({ puesto: r.yo.puesto, alias: r.yo.alias, puntos: r.yo.puntos, ms: r.yo.ms, dias: r.yo.dias, yo: true })); }
      resumen.textContent = r.yo ? 'Vas ' + r.yo.puesto + 'º de ' + r.total + (actual === 'semana' ? ' esta semana.' : ' hoy.') : (r.total ? r.total + (r.total === 1 ? ' persona jugó' : ' personas jugaron') + (actual === 'semana' ? ' esta semana.' : ' hoy.') : '');
      if (actual === 'dia') resumen.textContent += ' Empates: gana quien tardó menos.';
    }
    muestra('dia');
  }

  // Botón «Reto de hoy»: comprueba si el servidor responde y si ya se jugó hoy.
  function preparaBoton(boton, juego, alJugar, alVer) {
    boton.disabled = true;
    var etiqueta = boton.textContent;
    boton.textContent = 'Cargando el reto…';
    return reto(juego).then(function (r) {
      boton.disabled = false;
      if (r.jugado) {
        boton.textContent = 'Reto de hoy hecho: ' + valor(juego, r.jugado.puntos) + '. Ver ranking';
        boton.onclick = function () { alVer(r); };
      } else {
        boton.textContent = etiqueta;
        boton.onclick = function () {               // se pide otra vez para que el tiempo cuente desde aquí
          boton.disabled = true;
          reto(juego).then(function (nuevo) { boton.disabled = false; alJugar(nuevo); })
            .catch(function (e) { boton.disabled = false; boton.textContent = e.message; });
        };
      }
      return r;
    }).catch(function () {
      boton.textContent = 'Reto del día: no disponible ahora';
      boton.disabled = true;
      return null;
    });
  }

  window.Ranking = { jugador: jugador, reto: reto, enviar: enviar, asegura: asegura, pinta: pinta, preparaBoton: preparaBoton, valor: valor, fechaCorta: fechaCorta, tiempo: tiempo };
})();
