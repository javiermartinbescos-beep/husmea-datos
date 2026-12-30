// Aula de estudio de Husmea Plus: el temario oficial de una oposición, tema a tema, con el tema desarrollado,
// esquema, claves, artículos de la ley, test, simulacro y PDF. Dirección: /estudio/#<carpeta-de-la-ficha>[/<tema>]
// Los temas los redacta avisos.husmea.app la primera vez que alguien los abre y quedan guardados para todos.
(function () {
  'use strict';
  var API = 'https://avisos.husmea.app/plus';
  var P = window.HusmeaPlus, esc = P.esc;
  var aula = document.getElementById('aula');
  var est = null, temas = [], carpeta = '', yo = { conectado: false, plus: false };
  var listos = {}, cache = {}, sigue = false, actual = -1, pestana = 'temario';

  // ───────── utilidades ─────────
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function sesion() { try { return (JSON.parse(localStorage.getItem('husmea:sesion') || 'null') || {}).sesion; } catch (e) { return null; } }
  function cabeceras() { var h = { 'Content-Type': 'application/json' }, s = sesion(); if (s) h.Authorization = 'Bearer ' + s; return h; }
  function llamar(ruta, cuerpo) {
    return fetch(API + ruta, { method: cuerpo ? 'POST' : 'GET', headers: cabeceras(), body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  }
  function leerLS(k, def) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? def : v; } catch (e) { return def; } }
  function guardarLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin espacio */ } }
  function progreso() { return leerLS('husmea:progreso:' + est.pid, []); }
  function notaDe(i) { return leerLS('husmea:test:' + est.pid + ':' + i, null); }
  function corta(t, n) { t = String(t || ''); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; }
  function fechaLarga(s) {
    if (!s) return '';
    var m = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    var d = new Date(s + 'T12:00:00'); return isNaN(d) ? s : d.getDate() + ' de ' + m[d.getMonth()] + ' de ' + d.getFullYear();
  }

  // ───────── Markdown sencillo (títulos, listas anidadas, negritas) ─────────
  function enLinea(t) {
    return esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>').replace(/`([^`]+)`/g, '<code>$1</code>');
  }
  function md2html(md) {
    var lineas = String(md || '').replace(/\r/g, '').split('\n'), out = [], pila = [], parrafo = [];
    function cerrarParrafo() { if (parrafo.length) { out.push('<p>' + enLinea(parrafo.join(' ')) + '</p>'); parrafo = []; } }
    function cerrarListas(hasta) { while (pila.length > hasta) { out.push('</li></' + pila.pop().tipo + '>'); } }
    lineas.forEach(function (l) {
      var m;
      if (!l.trim()) { cerrarParrafo(); return; }
      if ((m = l.match(/^(#{2,4})\s+(.*)$/))) { cerrarParrafo(); cerrarListas(0); var n = Math.min(m[1].length + 1, 5); out.push('<h' + n + '>' + enLinea(m[2]) + '</h' + n + '>'); return; }
      if ((m = l.match(/^(\s*)([-*•]|\d+[.)])\s+(.*)$/))) {
        cerrarParrafo();
        var nivel = Math.floor(m[1].replace(/\t/g, '    ').length / 2), tipo = /\d/.test(m[2]) ? 'ol' : 'ul';
        if (!pila.length || nivel > pila[pila.length - 1].nivel) { out.push('<' + tipo + '><li>'); pila.push({ nivel: nivel, tipo: tipo }); }
        else {
          while (pila.length > 1 && nivel < pila[pila.length - 1].nivel) out.push('</li></' + pila.pop().tipo + '>');
          out.push('</li><li>');
        }
        out.push(enLinea(m[3])); return;
      }
      if (pila.length && /^\s{2,}\S/.test(l)) { out.push(' ' + enLinea(l.trim())); return; }
      cerrarListas(0); parrafo.push(l.trim());
    });
    cerrarParrafo(); cerrarListas(0);
    return out.join('');
  }
  function secciones(md) {
    var s = {}, partes = String(md || '').split(/^##\s+/m);
    partes.slice(1).forEach(function (p) {
      var i = p.indexOf('\n'), t = (i > -1 ? p.slice(0, i) : p).trim().toLowerCase(), cuerpo = i > -1 ? p.slice(i + 1) : '';
      if (t.indexOf('esquema') === 0) s.esquema = cuerpo;
      else if (t.indexOf('desarrollo') === 0) s.desarrollo = cuerpo;
      else if (t.indexOf('claves') === 0) s.claves = cuerpo;
      else if (t.indexOf('test') === 0) s.test = cuerpo;
    });
    return s;
  }
  function preguntas(md) {
    var t = secciones(md).test || '', m = t.match(/```(?:json)?\s*([\s\S]*?)```/), crudo = m ? m[1] : t.slice(t.indexOf('['), t.lastIndexOf(']') + 1);
    var lista;
    try { lista = JSON.parse(crudo); } catch (e) {
      // por si el test llegó cortado: se aprovechan las preguntas completas
      var k = crudo.lastIndexOf('},');
      try { lista = k > -1 ? JSON.parse(crudo.slice(0, k + 1) + ']') : []; } catch (e2) { lista = []; }
    }
    try {
      return lista.filter(function (q) { return q && q.p && q.o && q.o.length >= 2 && typeof q.c === 'number' && q.c < q.o.length; });
    } catch (e) { return []; }
  }

  // ───────── carga ─────────
  function arrancar() {
    var h = decodeURIComponent(location.hash.slice(1)).split('/');
    carpeta = h[0];
    if (!/^[a-z0-9-]{3,120}$/.test(carpeta)) return vacio('No sabemos qué oposición quieres estudiar.', 'Entra desde la ficha de una oposición con temario oficial y pulsa «Abrir el aula de estudio».');
    Promise.all([
      fetch('/oposiciones/' + carpeta + '/estudio.json').then(function (r) { if (!r.ok) throw new Error('404'); return r.json(); }),
      P.estado(),
    ]).then(function (r) {
      est = r[0]; yo = r[1];
      temas = [];
      est.bloques.forEach(function (b, bi) { b.temas.forEach(function (t) { t.bloque = b.titulo; t.bi = bi; temas.push(t); }); });
      document.title = 'Estudiar: ' + corta(est.titulo, 70) + ' | Husmea Plus';
      pintarBase();
      llamar('/listos', { o: carpeta }).then(function (r) { return r.json(); }).then(function (d) {
        (d.listos || []).forEach(function (i) { listos[i] = true; });
        pintarIndice(); pintarResumen();
      }).catch(function () { /* sin red */ });
      if (yo.plus) llamar('/siguiendo').then(function (r) { return r.json(); }).then(function (d) { sigue = (d.sigue || []).indexOf(carpeta) > -1; pintarSeguir(); }).catch(function () {});
      ruta();
    }).catch(function () {
      vacio('Esta oposición no tiene aula de estudio.', 'Puede que ya no esté en Husmea o que su temario oficial no esté publicado. <a href="/oposiciones/">Ver oposiciones con temario</a>.');
    });
  }
  window.addEventListener('hashchange', function () {
    var c = decodeURIComponent(location.hash.slice(1)).split('/')[0];
    if (est && c === carpeta) ruta(); else location.reload();
  });
  function ruta() {
    var p = decodeURIComponent(location.hash.slice(1)).split('/')[1];
    if (p === 'simulacro') return simulacro();
    if (p === 'pdf') return pdfTemario();
    var i = parseInt(p, 10);
    abrirTema(isNaN(i) || i < 0 || i >= temas.length ? null : i);
  }
  function ir(sufijo) { var h = '#' + carpeta + (sufijo === '' || sufijo == null ? '' : '/' + sufijo); if (location.hash !== h) location.hash = h; else ruta(); }

  function vacio(titulo, texto) {
    aula.innerHTML = '<section class="hub"><p class="chips"><span class="chip chip-tipo">Aula de estudio</span></p><h1>' + esc(titulo) + '</h1><p class="entr">' + texto + '</p></section>';
  }

  // ───────── estructura de la página ─────────
  function pintarBase() {
    var plazo = est.plazo_fin ? 'Plazo de inscripción hasta el ' + fechaLarga(est.plazo_fin) : '';
    aula.innerHTML =
      '<nav class="migas"><a href="/">Inicio</a><span>›</span><a href="/oposiciones/">Oposiciones</a><span>›</span><a href="' + esc(est.ruta) + '">' + esc(corta(est.titulo, 60)) + '</a><span>›</span><b>Aula de estudio</b></nav>' +
      '<section class="aula-cab">' +
      '<p class="chips"><span class="chip chip-tipo">Aula Husmea Plus</span>' + (est.grupo ? '<span class="chip">Grupo ' + esc(est.grupo) + '</span>' : '') + '<span class="chip">' + temas.length + ' temas</span></p>' +
      '<h1>' + esc(est.titulo) + '</h1>' +
      '<p class="aula-meta">' + esc([est.org, est.zona, plazo].filter(Boolean).join(' · ')) + '</p>' +
      '<div id="aula-resumen" class="aula-resumen"></div>' +
      '<div class="aula-acc">' +
      '<button class="btn btn-coral" id="b-seguir" type="button"></button>' +
      '<a class="btn btn-borde" href="#' + carpeta + '/simulacro">Simulacro de examen</a>' +
      '<a class="btn btn-borde" href="#' + carpeta + '/pdf">Temario completo en PDF</a>' +
      '<a class="btn btn-borde" href="' + esc(est.ruta) + '">Ficha y requisitos</a>' +
      '</div></section>' +
      (yo.plus ? '' : '<div class="aula-plus">' + (yo.conectado ? '' : '') +
        '<b>Estás viendo el aula en modo prueba.</b> El tema 1 es gratis para que veas cómo es. Con Husmea Plus tienes todos los temas desarrollados, esquemas, artículos de la ley, tests, simulacros, PDF y avisos de esta oposición. ' +
        '<a class="btn btn-coral btn-peq" href="/plus/?desde=' + encodeURIComponent(location.pathname + location.hash) + '">Hazte Plus · desde 1,67 €/mes</a>' +
        (yo.conectado ? '' : ' <a class="plus-entrar" href="/plus/?desde=' + encodeURIComponent(location.pathname + location.hash) + '#entrar">Ya soy Plus: entrar</a>') + '</div>') +
      '<div class="aula-rejilla"><aside class="aula-indice" id="aula-indice"></aside><section class="aula-panel" id="aula-panel"></section></div>';
    $('#b-seguir').addEventListener('click', alternarSeguir);
    pintarSeguir(); pintarResumen(); pintarIndice();
  }
  function pintarResumen() {
    var caja = $('#aula-resumen'); if (!caja) return;
    var hechos = progreso().filter(function (i) { return i < temas.length; }).length, pct = temas.length ? Math.round(hechos * 100 / temas.length) : 0;
    var notas = temas.map(function (t, i) { return notaDe(i); }).filter(Boolean), media = notas.length ? Math.round(notas.reduce(function (a, n) { return a + n.mejor; }, 0) / notas.length * 10) / 10 : null;
    var nListos = Object.keys(listos).length;
    caja.innerHTML = '<div class="aula-cifras"><div><b>' + hechos + '/' + temas.length + '</b><span>temas estudiados</span></div>' +
      '<div><b>' + (media == null ? '—' : String(media).replace('.', ',')) + '</b><span>nota media en tests</span></div>' +
      '<div><b>' + nListos + '</b><span>temas ya preparados</span></div>' +
      (est.fecha_examen ? '<div><b>' + esc(est.fecha_examen) + '</b><span>examen</span></div>' : '') + '</div>' +
      '<div class="plus-barra"><i style="width:' + pct + '%"></i></div>';
  }
  function pintarSeguir() {
    var b = $('#b-seguir'); if (!b) return;
    b.textContent = sigue ? '✓ Sigues esta oposición' : '🔔 Avísame de listas, examen y notas';
    b.classList.toggle('btn-hecho', sigue);
  }
  function alternarSeguir() {
    if (!yo.plus) { location.href = '/plus/?desde=' + encodeURIComponent(location.pathname + location.hash); return; }
    var b = $('#b-seguir'); b.disabled = true;
    llamar('/seguir', { o: carpeta, seguir: !sigue }).then(function (r) { return r.json(); }).then(function (d) {
      b.disabled = false;
      if (!d.ok) { aviso(d.error || 'No se ha podido guardar.'); return; }
      sigue = (d.sigue || []).indexOf(carpeta) > -1; pintarSeguir();
      aviso(sigue ? 'Hecho: te escribiremos a ' + (yo.correo || 'tu correo') + ' en cuanto salga una lista, fecha de examen o nota de esta oposición.' : 'Ya no recibirás avisos de esta oposición.');
    }).catch(function () { b.disabled = false; aviso('Sin conexión. Inténtalo de nuevo.'); });
  }
  function aviso(t) {
    var a = $('#aula-aviso');
    if (!a) { a = document.createElement('div'); a.id = 'aula-aviso'; a.className = 'aula-aviso'; document.body.appendChild(a); }
    a.textContent = t; a.classList.add('ver'); clearTimeout(a._t); a._t = setTimeout(function () { a.classList.remove('ver'); }, 5000);
  }

  function pintarIndice() {
    var caja = $('#aula-indice'); if (!caja) return;
    var hechos = progreso(), html = '';
    est.bloques.forEach(function (b, bi) {
      html += '<div class="ind-bloque">' + (b.titulo ? '<h3>' + esc(b.titulo) + '</h3>' : '') + '<ol>';
      temas.forEach(function (t, i) {
        if (t.bi !== bi) return;
        var nota = notaDe(i), bloqueado = !yo.plus && i > 0;
        html += '<li><a href="#' + carpeta + '/' + i + '" data-i="' + i + '" class="' + (i === actual ? 'activo ' : '') + (hechos.indexOf(i) > -1 ? 'hecho ' : '') + '">' +
          '<span class="ind-n">' + esc(t.n || i + 1) + '</span><span class="ind-t">' + esc(corta(t.texto, 90)) + '</span>' +
          '<span class="ind-e">' + (hechos.indexOf(i) > -1 ? '<i class="e-ok" title="Estudiado">✓</i>' : '') + (nota ? '<i class="e-nota" title="Mejor nota en el test">' + String(nota.mejor).replace('.', ',') + '</i>' : '') +
          (bloqueado ? '<i class="e-candado" title="Husmea Plus">🔒</i>' : listos[i] ? '<i class="e-listo" title="Preparado">●</i>' : '') + '</span></a></li>';
      });
      html += '</ol></div>';
    });
    caja.innerHTML = '<div class="ind-cab"><b>Temario oficial</b><span>' + temas.length + ' temas</span></div>' + html;
  }

  // ───────── un tema ─────────
  function abrirTema(i) {
    var panel = $('#aula-panel'); if (!panel) return;
    if (i == null) { actual = -1; pintarIndice(); return portada(panel); }
    actual = i; pintarIndice();
    var a = $('.aula-indice a.activo'); if (a && a.scrollIntoView && window.innerWidth > 860) a.scrollIntoView({ block: 'nearest' });
    var t = temas[i];
    panel.innerHTML = '<div class="tema-cab"><p class="tema-sup">' + esc(t.bloque ? corta(t.bloque, 80) + ' · ' : '') + 'Tema ' + esc(t.n || i + 1) + ' de ' + temas.length + '</p>' +
      '<h2>' + esc(t.texto) + '</h2>' +
      (t.normas.length ? '<p class="chips">' + t.normas.map(function (n) { return '<a class="chip" target="_blank" rel="noopener" href="https://www.boe.es/buscar/act.php?id=' + esc(n.b) + '">' + esc(n.c) + '</a>'; }).join('') + '</p>' : '') +
      '</div><div id="tema-cuerpo"></div>';
    if (!yo.plus && i > 0) return bloqueo($('#tema-cuerpo'));
    if (cache[i]) return mostrar(i);
    preparar(i);
    if (window.innerWidth <= 860) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function portada(panel) {
    var hechos = progreso(), sig = temas.findIndex(function (t, i) { return hechos.indexOf(i) === -1; });
    panel.innerHTML = '<div class="tema-portada"><h2>Cómo funciona tu aula</h2><ol class="pasos">' +
      '<li><b>Elige un tema</b> del temario oficial. Lo tienes desarrollado y explicado, con su esquema y lo que más cae en el examen.</li>' +
      '<li><b>Lee la ley de verdad:</b> en «Ley» tienes los artículos vigentes del BOE que corresponden a ese tema.</li>' +
      '<li><b>Ponte a prueba</b> con el test del tema y, cuando lleves varios, con un simulacro de examen.</li>' +
      '<li><b>Márcalo como estudiado</b> y sigue tu avance. Descarga cualquier tema, o el temario entero, en PDF.</li></ol>' +
      '<a class="btn btn-coral btn-grande" href="#' + carpeta + '/' + (sig > -1 ? sig : 0) + '">' + (hechos.length ? 'Seguir por el tema ' + esc(temas[sig > -1 ? sig : 0].n || (sig + 1)) : 'Empezar por el tema 1') + '</a>' +
      (est.pruebas && est.pruebas.length ? '<h3 class="tema-sub">Cómo es el examen</h3><ul class="pruebas">' + est.pruebas.map(function (p) {
        var d = [p.preguntas ? p.preguntas + ' preguntas' : '', p.opciones ? p.opciones + ' opciones' : '', p.minutos ? p.minutos + ' minutos' : '', p.penalizacion ? 'penaliza: ' + p.penalizacion : ''].filter(Boolean).join(' · ');
        return '<li><b>' + esc(p.nombre) + '</b>' + (d ? ' <span class="nota">' + esc(d) + '</span>' : '') + (p.descripcion ? '<br>' + esc(corta(p.descripcion, 260)) : '') + '</li>';
      }).join('') + '</ul>' : '') +
      (est.novedades && est.novedades.length ? '<h3 class="tema-sub">Últimas novedades del proceso</h3><ul class="nov">' + est.novedades.slice().reverse().slice(0, 5).map(function (n) {
        return '<li><time>' + esc(fechaLarga(n.fecha)) + '</time> ' + esc(n.texto) + (n.url ? ' <a href="' + esc(n.url) + '" target="_blank" rel="noopener">Ver</a>' : '') + '</li>';
      }).join('') + '</ul>' : '') + '</div>';
  }
  function bloqueo(caja) {
    caja.innerHTML = '<div class="tema-bloqueo"><span class="chip chip-tipo">Husmea Plus</span><h3>Este tema es parte de Husmea Plus</h3>' +
      '<p>Tema desarrollado a partir de la ley vigente, esquema, claves del examen, los artículos del BOE, test con explicaciones y PDF. Para todos los temas de esta oposición y de cualquier otra.</p>' +
      '<div class="plus-acc"><a class="btn btn-coral" href="/plus/?desde=' + encodeURIComponent(location.pathname + location.hash) + '">Hazte Plus · desde 1,67 €/mes</a>' +
      '<a href="#' + carpeta + '/0">Ver el tema 1 gratis</a>' + (yo.conectado ? '' : '<a class="plus-entrar" href="/plus/?desde=' + encodeURIComponent(location.pathname + location.hash) + '#entrar">Ya soy Plus: entrar</a>') + '</div></div>';
  }

  // Pide el tema: si está guardado llega entero; si no, se redacta en directo.
  function pedirTema(i, alAvanzar) {
    return fetch(API + '/tema', { method: 'POST', headers: cabeceras(), body: JSON.stringify({ o: carpeta, i: i }) }).then(function (r) {
      if ((r.headers.get('Content-Type') || '').indexOf('application/json') > -1) return r.json().then(function (d) { d._estado = r.status; return d; });
      var lector = r.body.getReader(), dec = new TextDecoder(), md = '';
      function leer() {
        return lector.read().then(function (p) {
          if (p.done) {
            if (md.indexOf('[[ERROR]]') > -1 || md.indexOf('## Desarrollo') === -1) return { ok: false, error: 'El tema se ha cortado mientras se preparaba. Vuelve a intentarlo.' };
            return { ok: true, listo: true, md: md, nuevo: true };
          }
          md += dec.decode(p.value, { stream: true });
          if (alAvanzar) alAvanzar(md);
          return leer();
        });
      }
      return leer();
    });
  }
  function preparar(i, intentos) {
    var caja = $('#tema-cuerpo'); if (!caja || actual !== i) return;
    caja.innerHTML = '<div class="tema-espera"><span class="giro"></span><div><b>Abriendo el tema…</b></div></div>';
    var pintado = 0, empezado = false;
    pedirTema(i, function (md) {
      if (actual !== i) return;
      if (!empezado) {
        empezado = true;
        caja.innerHTML = '<div class="tema-redactando"><span class="giro"></span><div><b>Preparando este tema por primera vez</b><span>Lo estamos redactando a partir de los artículos vigentes del BOE. Tarda alrededor de un minuto y luego queda guardado: la próxima vez se abre al instante.</span></div></div><article class="tema-texto vivo" id="vivo"></article>';
      }
      if (Date.now() - pintado > 350) { pintado = Date.now(); var v = $('#vivo'); if (v) v.innerHTML = md2html(md.replace(/## Test[\s\S]*$/, '')); }
    }).then(function (d) {
      if (d.ok && d.listo) { cache[i] = d.md; listos[i] = true; pintarIndice(); pintarResumen(); if (actual === i) mostrar(i); return; }
      if (d.ok && d.preparando) {
        if ((intentos || 0) > 40) { caja.innerHTML = '<div class="tema-error">Está tardando más de lo normal. <button class="btn btn-borde btn-peq" type="button" id="b-reint">Reintentar</button></div>'; $('#b-reint').onclick = function () { preparar(i, 0); }; return; }
        caja.innerHTML = '<div class="tema-redactando"><span class="giro"></span><div><b>Otra persona está abriendo este tema ahora mismo</b><span>En unos segundos estará listo para ti también.</span></div></div>';
        return setTimeout(function () { preparar(i, (intentos || 0) + 1); }, 6000);
      }
      if (d.acceso === 'plus' || d.acceso === 'entrar') return bloqueo(caja);
      caja.innerHTML = '<div class="tema-error"><b>' + esc(d.error || 'No se ha podido abrir el tema.') + '</b>' + (d.tope ? '' : ' <button class="btn btn-borde btn-peq" type="button" id="b-reint">Reintentar</button>') + '</div>';
      var b = $('#b-reint'); if (b) b.onclick = function () { preparar(i, 0); };
    }).catch(function () {
      caja.innerHTML = '<div class="tema-error"><b>Sin conexión o el tema se ha cortado.</b> <button class="btn btn-borde btn-peq" type="button" id="b-reint">Reintentar</button></div>';
      $('#b-reint').onclick = function () { preparar(i, 0); };
    });
  }

  var PESTANAS = [['temario', 'Tema desarrollado'], ['esquema', 'Esquema'], ['claves', 'Claves del examen'], ['ley', 'Ley'], ['test', 'Test']];
  function mostrar(i) {
    var caja = $('#tema-cuerpo'); if (!caja) return;
    var hechos = progreso(), hecho = hechos.indexOf(i) > -1;
    caja.innerHTML = '<div class="pestanas" role="tablist">' + PESTANAS.map(function (p) {
      return '<button role="tab" type="button" data-p="' + p[0] + '" aria-selected="' + (p[0] === pestana) + '">' + p[1] + (p[0] === 'test' && notaDe(i) ? ' · ' + String(notaDe(i).mejor).replace('.', ',') : '') + '</button>';
    }).join('') + '</div><div id="pest-cuerpo" class="pest-cuerpo"></div>' +
      '<div class="tema-pie"><button type="button" class="btn ' + (hecho ? 'btn-hecho' : 'btn-coral') + '" id="b-hecho">' + (hecho ? '✓ Estudiado' : 'Marcar como estudiado') + '</button>' +
      '<button type="button" class="btn btn-borde" id="b-pdf">PDF de este tema</button>' +
      '<span class="tema-nav">' + (i > 0 ? '<a href="#' + carpeta + '/' + (i - 1) + '">← Anterior</a>' : '') + (i < temas.length - 1 ? '<a href="#' + carpeta + '/' + (i + 1) + '">Siguiente →</a>' : '') + '</span></div>' +
      '<p class="tema-aviso">Redactado automáticamente con IA a partir del texto consolidado del BOE. Contrasta los datos concretos con la ley vigente y con las bases de tu convocatoria.</p>';
    $$('.pestanas button', caja).forEach(function (b) { b.onclick = function () { pestana = b.dataset.p; $$('.pestanas button', caja).forEach(function (x) { x.setAttribute('aria-selected', x === b); }); pintarPestana(i); }; });
    $('#b-hecho').onclick = function () {
      var h = progreso(), k = h.indexOf(i);
      if (k > -1) h.splice(k, 1); else h.push(i);
      guardarLS('husmea:progreso:' + est.pid, h); pintarIndice(); pintarResumen(); mostrar(i);
    };
    $('#b-pdf').onclick = function () { imprimir([i]); };
    pintarPestana(i);
  }
  function pintarPestana(i) {
    var c = $('#pest-cuerpo'), s = secciones(cache[i]);
    if (pestana === 'temario') c.innerHTML = '<article class="tema-texto">' + md2html(s.desarrollo || cache[i]) + '</article>';
    else if (pestana === 'esquema') c.innerHTML = '<article class="tema-texto esquema">' + md2html(s.esquema || '') + '</article>';
    else if (pestana === 'claves') c.innerHTML = '<article class="tema-texto claves">' + md2html(s.claves || '') + '</article>';
    else if (pestana === 'ley') ley(i, c);
    else test(i, c);
  }

  // Artículos del BOE del tema (trozos /leyes/<BOE>/<k>.json que publica el motor)
  var trozos = {};
  function trozo(b, k) {
    var c = b + '/' + k;
    if (!trozos[c]) trozos[c] = fetch('/leyes/' + b + '/' + k + '.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
    return trozos[c];
  }
  function articulosHTML(t) {
    var pedidos = [];
    (t.arts || []).forEach(function (g) {
      var b = g[0], cita = (t.normas.filter(function (n) { return n.b === b; })[0] || {}).c || b;
      pedidos.push(Promise.all(g[1].map(function (a) { return trozo(b, a[1]).then(function (tr) { return [a[0], tr[a[0]]]; }); })).then(function (arts) {
        return '<section class="ley-norma"><h3>' + esc(cita) + ' <a target="_blank" rel="noopener" href="https://www.boe.es/buscar/act.php?id=' + esc(b) + '">Texto completo en el BOE</a></h3>' +
          arts.filter(function (x) { return x[1]; }).map(function (x) {
            return '<details class="art"><summary>' + esc(x[1][0]) + '</summary><div>' + x[1][1].split('\n').map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') +
              '<a class="art-boe" target="_blank" rel="noopener" href="https://www.boe.es/buscar/act.php?id=' + esc(b) + '#' + esc(x[0]) + '">Ver en el BOE</a></div></details>';
          }).join('') + '</section>';
      }));
    });
    return Promise.all(pedidos).then(function (h) { return h.join(''); });
  }
  function ley(i, c) {
    var t = temas[i];
    if (!t.arts || !t.arts.length) {
      c.innerHTML = '<div class="tema-texto"><p>Este tema no cita una ley concreta del BOE' + (t.normas.length ? ' que podamos descargar' : '') + '. El tema desarrollado se basa en la normativa general de la materia.</p>' +
        (t.normas.length ? '<p class="chips">' + t.normas.map(function (n) { return '<a class="chip" target="_blank" rel="noopener" href="https://www.boe.es/buscar/act.php?id=' + esc(n.b) + '">' + esc(n.c) + '</a>'; }).join('') + '</p>' : '') + '</div>';
      return;
    }
    c.innerHTML = '<div class="tema-espera"><span class="giro"></span> Cargando los artículos…</div>';
    articulosHTML(t).then(function (h) {
      c.innerHTML = '<p class="ley-intro">Artículos vigentes que corresponden a este tema (texto consolidado del BOE). Pulsa cada uno para leerlo.</p>' + h +
        '<button class="btn btn-borde btn-peq" type="button" id="b-abrir-todo">Abrir todos</button>';
      $('#b-abrir-todo').onclick = function () { $$('details.art', c).forEach(function (d) { d.open = true; }); };
    });
  }

  // Test del tema
  function test(i, c) {
    var qs = preguntas(cache[i]);
    if (!qs.length) { c.innerHTML = '<p>Este tema no tiene test todavía.</p>'; return; }
    cuestionario(c, qs.map(function (q) { return { q: q, i: i }; }), function (aciertos, total) {
      var nota = Math.round(aciertos * 100 / total) / 10, previa = notaDe(i);
      guardarLS('husmea:test:' + est.pid + ':' + i, { ultima: nota, mejor: Math.max(nota, previa ? previa.mejor : 0), veces: (previa ? previa.veces : 0) + 1 });
      pintarIndice(); pintarResumen();
      return nota;
    });
  }
  // Cuestionario reutilizable (test de tema y simulacro). fin(aciertos,total) devuelve la nota.
  function cuestionario(c, lista, fin, opciones) {
    opciones = opciones || {};
    var resp = {}, html = '<ol class="test">';
    lista.forEach(function (x, k) {
      html += '<li class="preg" data-k="' + k + '"><p class="preg-t">' + esc(x.q.p) + '</p>' + (opciones.origen ? '<p class="preg-o">Tema ' + esc(temas[x.i].n || x.i + 1) + '</p>' : '') +
        '<div class="opc">' + x.q.o.map(function (o, j) { return '<button type="button" data-j="' + j + '"><span>' + 'abcd'.charAt(j) + ')</span> ' + esc(o) + '</button>'; }).join('') + '</div>' +
        '<p class="preg-e" hidden></p></li>';
    });
    c.innerHTML = html + '</ol><div class="test-fin" id="test-fin"><span id="test-cuenta">0 de ' + lista.length + ' respondidas</span></div>';
    $$('.preg', c).forEach(function (li) {
      var k = +li.dataset.k, q = lista[k].q;
      $$('.opc button', li).forEach(function (b) {
        b.onclick = function () {
          if (resp[k] != null) return;
          var j = +b.dataset.j; resp[k] = j;
          $$('.opc button', li).forEach(function (x) { var jj = +x.dataset.j; x.disabled = true; if (jj === q.c) x.classList.add('bien'); else if (jj === j) x.classList.add('mal'); });
          var e = $('.preg-e', li); e.hidden = false; e.innerHTML = (j === q.c ? '<b class="ok">Correcta.</b> ' : '<b class="ko">Incorrecta.</b> ') + esc(q.e || '');
          var n = Object.keys(resp).length;
          $('#test-cuenta').textContent = n + ' de ' + lista.length + ' respondidas';
          if (n === lista.length) {
            var aciertos = lista.filter(function (x, kk) { return resp[kk] === x.q.c; }).length, nota = fin(aciertos, lista.length);
            $('#test-fin').innerHTML = '<div class="test-nota"><b>' + aciertos + ' de ' + lista.length + ' aciertos · nota ' + String(nota).replace('.', ',') + '</b>' +
              '<span>' + (nota >= 8 ? 'Muy bien: este tema lo tienes.' : nota >= 5 ? 'Aprobado. Repasa las que has fallado.' : 'Vuelve al tema desarrollado y repite el test.') + '</span>' +
              '<button class="btn btn-borde btn-peq" type="button" id="b-repetir">Repetir</button></div>';
            $('#b-repetir').onclick = function () { cuestionario(c, opciones.barajar ? barajar(lista) : lista, fin, opciones); };
          }
        };
      });
    });
  }
  function barajar(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // ───────── simulacro ─────────
  function simulacro() {
    actual = -1; pintarIndice();
    var panel = $('#aula-panel');
    if (!yo.plus) { panel.innerHTML = '<div class="tema-cab"><h2>Simulacro de examen</h2></div><div id="tema-cuerpo"></div>'; return bloqueo($('#tema-cuerpo')); }
    var ids = Object.keys(listos).map(Number);
    if (!ids.length) { panel.innerHTML = '<div class="tema-cab"><h2>Simulacro de examen</h2><p>Abre algunos temas primero: el simulacro mezcla preguntas de los temas que ya están preparados.</p></div>'; return; }
    panel.innerHTML = '<div class="tema-cab"><h2>Simulacro de examen</h2><p>30 preguntas mezcladas de ' + Math.min(ids.length, 30) + ' temas preparados de esta oposición. Como en el examen: sin mirar los apuntes.</p></div><div id="sim" class="tema-espera"><span class="giro"></span> Preparando las preguntas…</div>';
    var elegidos = barajar(ids).slice(0, 30);
    traerVarios(elegidos, 4).then(function () {
      var bolsa = [];
      elegidos.forEach(function (i) { barajar(preguntas(cache[i] || '')).slice(0, Math.max(1, Math.ceil(30 / elegidos.length))).forEach(function (q) { bolsa.push({ q: q, i: i }); }); });
      bolsa = barajar(bolsa).slice(0, 30);
      var c = $('#sim'); c.className = '';
      if (!bolsa.length) { c.textContent = 'No hay preguntas todavía.'; return; }
      cuestionario(c, bolsa, function (a, t) {
        var nota = Math.round(a * 100 / t) / 10, h = leerLS('husmea:simulacros:' + est.pid, []);
        h.push({ f: new Date().toISOString().slice(0, 10), nota: nota }); guardarLS('husmea:simulacros:' + est.pid, h.slice(-20));
        return nota;
      }, { origen: true, barajar: true });
    });
  }
  function traerVarios(ids, a_la_vez, alProgreso) {
    var cola = ids.filter(function (i) { return !cache[i]; }), hechos = ids.length - cola.length;
    function uno() {
      var i = cola.shift(); if (i == null) return Promise.resolve();
      return pedirTema(i).then(function (d) { if (d.ok && d.listo) { cache[i] = d.md; listos[i] = true; } }).catch(function () {}).then(function () { hechos++; if (alProgreso) alProgreso(hechos, ids.length); return uno(); });
    }
    var hilos = []; for (var k = 0; k < a_la_vez; k++) hilos.push(uno());
    return Promise.all(hilos);
  }

  // ───────── PDF ─────────
  function pdfTemario() {
    actual = -1; pintarIndice();
    var panel = $('#aula-panel');
    if (!yo.plus) { panel.innerHTML = '<div class="tema-cab"><h2>Temario completo en PDF</h2></div><div id="tema-cuerpo"></div>'; return bloqueo($('#tema-cuerpo')); }
    var faltan = temas.map(function (t, i) { return i; }).filter(function (i) { return !listos[i]; });
    panel.innerHTML = '<div class="tema-cab"><h2>Temario completo en PDF</h2><p>Todos los temas desarrollados, con esquema y claves, en un solo documento para imprimir o guardar como PDF.</p></div>' +
      '<div class="pdf-caja">' + (faltan.length ?
        '<p><b>' + (temas.length - faltan.length) + ' de ' + temas.length + ' temas ya están preparados.</b> Para el temario completo preparamos ahora los ' + faltan.length + ' que faltan. Puede tardar unos minutos: deja esta pestaña abierta y sigue estudiando en otra si quieres.</p>' +
        '<button class="btn btn-coral" type="button" id="b-preparar">Preparar los ' + faltan.length + ' temas que faltan</button> ' : '<p>Todos los temas están preparados.</p>') +
      '<button class="btn btn-borde" type="button" id="b-pdf-ya">' + (faltan.length ? 'Descargar solo los preparados' : 'Descargar el PDF') + '</button>' +
      '<div id="pdf-prog" class="pdf-prog" hidden><div class="plus-barra"><i style="width:0"></i></div><span></span></div>' +
      '<p class="nota">Se abre la ventana de impresión: elige «Guardar como PDF» como destino.</p></div>';
    $('#b-pdf-ya').onclick = function () {
      var ids = temas.map(function (t, i) { return i; }).filter(function (i) { return listos[i]; });
      var b = this; b.disabled = true; b.textContent = 'Reuniendo los temas…';
      traerVarios(ids, 4).then(function () { b.disabled = false; b.textContent = 'Descargar solo los preparados'; imprimir(ids); });
    };
    var bp = $('#b-preparar');
    if (bp) bp.onclick = function () {
      bp.disabled = true; var pr = $('#pdf-prog'); pr.hidden = false;
      traerVarios(faltan, 2, function (n, t) {
        $('i', pr).style.width = Math.round(n * 100 / t) + '%'; $('span', pr).textContent = n + ' de ' + t + ' temas preparados';
        pintarIndice(); pintarResumen();
      }).then(function () {
        var siguen = faltan.filter(function (i) { return !cache[i]; });
        $('span', pr).textContent = siguen.length ? 'Listo, salvo ' + siguen.length + ' temas que no se han podido preparar hoy (inténtalo mañana).' : '¡Temario completo preparado!';
        bp.remove();
        $('#b-pdf-ya').textContent = 'Descargar el PDF';
      });
    };
  }
  function imprimir(ids) {
    var caja = document.getElementById('imprimir');
    caja.innerHTML = '<div class="imp-portada"><p>Husmea Plus · Temario</p><h1>' + esc(est.titulo) + '</h1><p>' + esc(est.org) + '</p><p>' + ids.length + (ids.length === 1 ? ' tema' : ' temas') + ' · ' + fechaLarga(new Date().toISOString().slice(0, 10)) + '</p></div>' +
      ids.filter(function (i) { return cache[i]; }).map(function (i) {
        var t = temas[i], s = secciones(cache[i]);
        return '<section class="imp-tema"><p class="imp-sup">Tema ' + esc(t.n || i + 1) + (t.bloque ? ' · ' + esc(t.bloque) : '') + '</p><h2>' + esc(t.texto) + '</h2>' +
          '<h3>Esquema</h3>' + md2html(s.esquema || '') + '<h3>Desarrollo</h3>' + md2html(s.desarrollo || '') + '<h3>Claves para el examen</h3>' + md2html(s.claves || '') + '</section>';
      }).join('') +
      '<p class="imp-pie">Material redactado automáticamente a partir del texto consolidado del BOE. Contrasta siempre con la ley vigente y con las bases de la convocatoria. husmea.app</p>';
    document.body.classList.add('imprimiendo');
    setTimeout(function () { window.print(); }, 150);
  }
  window.addEventListener('afterprint', function () { document.body.classList.remove('imprimiendo'); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();
})();
