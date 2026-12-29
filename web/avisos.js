// «Avísame cuando salga algo así»: formulario de avisos por correo de husmea.app.
// Se monta en cada <div class="avisame" data-prov="Sevilla" data-sec="ayudas,subvenciones" data-titulo="…">.
// El alta la hace avisos.husmea.app (doble confirmación por correo); aquí no se guarda nada.
(function () {
  var SERVICIO = 'https://avisos.husmea.app/alta';
  var PROVINCIAS = ['A Coruña', 'Álava', 'Albacete', 'Alicante', 'Almería', 'Asturias', 'Ávila', 'Badajoz', 'Barcelona', 'Bizkaia', 'Burgos', 'Cáceres',
    'Cádiz', 'Cantabria', 'Castellón', 'Ceuta', 'Ciudad Real', 'Córdoba', 'Cuenca', 'Gipuzkoa', 'Girona', 'Granada', 'Guadalajara', 'Huelva', 'Huesca',
    'Illes Balears', 'Jaén', 'La Rioja', 'Las Palmas', 'León', 'Lleida', 'Lugo', 'Madrid', 'Málaga', 'Melilla', 'Murcia', 'Navarra', 'Ourense', 'Palencia',
    'Pontevedra', 'Salamanca', 'Santa Cruz de Tenerife', 'Segovia', 'Sevilla', 'Soria', 'Tarragona', 'Teruel', 'Toledo', 'Valencia', 'Valladolid', 'Zamora', 'Zaragoza'];
  var SECCIONES = [['ayudas', 'Ayudas'], ['subvenciones', 'Subvenciones'], ['empleo', 'Empleo temporal'], ['oposiciones', 'Oposiciones']];
  var n = 0;
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function guardado() { try { return JSON.parse(localStorage.getItem('husmea:avisos') || 'null'); } catch (e) { return null; } }

  function montar(el) {
    if (!el || el.dataset.montado) return;
    el.dataset.montado = '1';
    var id = 'av' + (++n);
    var prov = el.dataset.prov || '';
    var marcadas = (el.dataset.sec || 'ayudas,subvenciones').split(',');
    var ya = guardado();
    var titulo = el.dataset.titulo || 'Avísame cuando salga algo así';
    el.innerHTML =
      '<div class="av-in"><div class="av-txt"><b class="av-t">🔔 ' + esc(titulo) + '</b>' +
      '<p>Un correo solo cuando aparezca algo nuevo en tu provincia. Sin spam y con baja en un clic.</p></div>' +
      (ya ? '<p class="av-ok">Ya te apuntaste con ' + esc(ya.correo) + '. Si no te llegó el correo para confirmar, mira en spam o promociones, o vuelve a apuntarte.</p>' : '') +
      '<form class="av-form" novalidate>' +
      '<div class="av-fila"><label class="av-campo"><span>Tu correo</span><input type="email" name="correo" autocomplete="email" required placeholder="tucorreo@ejemplo.com"></label>' +
      '<label class="av-campo"><span>Provincia</span><select name="provincia" required><option value="">Elige…</option>' +
      PROVINCIAS.map(function (p) { return '<option' + (p === prov ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select></label></div>' +
      '<fieldset class="av-secs"><legend>Avísame de</legend>' +
      SECCIONES.map(function (s) { return '<label><input type="checkbox" name="sec" value="' + s[0] + '"' + (marcadas.indexOf(s[0]) > -1 ? ' checked' : '') + '> ' + s[1] + '</label>'; }).join('') +
      '</fieldset>' +
      '<input type="text" name="web" tabindex="-1" autocomplete="off" class="av-trampa" aria-hidden="true">' +
      '<label class="av-acepto"><input type="checkbox" name="acepto" required><span>Acepto recibir estos avisos y la <a href="/privacidad" target="_blank">política de privacidad</a>. Guardamos solo tu correo, tu provincia y lo que marcas.</span></label>' +
      '<div class="av-enviar"><button class="btn btn-coral" type="submit">Avisarme</button><span class="av-msg" role="status" aria-live="polite"></span></div>' +
      '</form></div>';
    var f = el.querySelector('form'), msg = el.querySelector('.av-msg'), boton = el.querySelector('button');
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var correo = f.correo.value.trim(), provincia = f.provincia.value;
      var secs = Array.prototype.filter.call(f.querySelectorAll('[name=sec]'), function (c) { return c.checked; }).map(function (c) { return c.value; });
      msg.className = 'av-msg av-error';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) { msg.textContent = 'Revisa el correo.'; f.correo.focus(); return; }
      if (!provincia) { msg.textContent = 'Elige tu provincia.'; f.provincia.focus(); return; }
      if (!secs.length) { msg.textContent = 'Marca al menos un apartado.'; return; }
      if (!f.acepto.checked) { msg.textContent = 'Acepta la política de privacidad para continuar.'; return; }
      boton.disabled = true; msg.className = 'av-msg'; msg.textContent = 'Apuntándote…';
      fetch(SERVICIO, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo: correo, provincia: provincia, secciones: secs, acepto: true, web: f.web.value, origen: location.pathname }) })
        .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
        .then(function (d) {
          if (!d.ok) throw new Error(d.error || 'Ahora mismo no podemos apuntarte. Inténtalo en unos minutos.');
          try { localStorage.setItem('husmea:avisos', JSON.stringify({ correo: correo, provincia: provincia })); } catch (e) { /* modo privado */ }
          el.querySelector('.av-in').innerHTML = '<div class="av-hecho"><b>📬 Casi está: revisa tu correo</b><p>Te hemos enviado un mensaje a <b>' + esc(correo) +
            '</b>. Pulsa «Sí, quiero los avisos» para activarlos. Si no lo ves en unos minutos, mira en spam o promociones.</p></div>';
        })
        .catch(function (e) { boton.disabled = false; msg.className = 'av-msg av-error'; msg.textContent = e.message || 'No se ha podido enviar. Inténtalo de nuevo.'; });
    });
  }
  function todos() { Array.prototype.forEach.call(document.querySelectorAll('.avisame'), montar); }
  window.HusmeaAvisos = { montar: montar, todos: todos };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', todos); else todos();
})();
