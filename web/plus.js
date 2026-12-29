// Husmea Plus en la web: sesión sin contraseña, estado de la suscripción y herramientas de estudio en las fichas.
// La sesión es un token firmado por avisos.husmea.app guardado en este navegador; el pago lo hace Stripe.
(function () {
  var API = 'https://avisos.husmea.app/plus';
  var CLAVE = 'husmea:sesion';
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function leer() { try { return JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch (e) { return null; } }
  function guardar(d) { try { d ? localStorage.setItem(CLAVE, JSON.stringify(d)) : localStorage.removeItem(CLAVE); } catch (e) { /* modo privado */ } }
  function llamar(ruta, metodo, cuerpo) {
    var s = leer(), h = { 'Content-Type': 'application/json' };
    if (s && s.sesion) h.Authorization = 'Bearer ' + s.sesion;
    return fetch(API + ruta, { method: metodo || 'GET', headers: h, body: cuerpo ? JSON.stringify(cuerpo) : undefined })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }).then(function (d) { d._estado = r.status; return d; }); });
  }

  var cache = null;
  // Estado de la cuenta: { conectado, correo, plus, hasta, plan, cancela }. Se pide a Stripe (vía el servicio) como mucho cada 10 min.
  function estado(forzar) {
    var s = leer();
    if (!s || !s.sesion) return Promise.resolve({ conectado: false });
    if (!forzar && s.estado && Date.now() - (s.cuando || 0) < 600000) return Promise.resolve(s.estado);
    if (cache && !forzar) return cache;
    cache = llamar('/yo').then(function (d) {
      if (d._estado === 401) { guardar(null); return { conectado: false }; }
      if (!d.ok) return s.estado || { conectado: true, correo: s.correo, plus: false };
      var e = { conectado: true, correo: d.correo, plus: !!d.plus, hasta: d.hasta, plan: d.plan, cancela: d.cancela };
      s.estado = e; s.cuando = Date.now(); guardar(s);
      return e;
    }).catch(function () { return s.estado || { conectado: true, correo: s.correo, plus: false }; });
    return cache;
  }

  function pedirEnlace(correo, vuelta) {
    return llamar('/entrar', 'POST', { correo: correo, vuelta: vuelta || location.pathname });
  }
  function canjear(token) {
    return llamar('/sesion', 'POST', { token: token }).then(function (d) {
      if (!d.ok) throw new Error(d.error || 'El enlace ha caducado o no es válido.');
      guardar({ sesion: d.sesion, correo: d.correo, cuando: Date.now(),
        estado: { conectado: true, correo: d.correo, plus: !!d.plus, hasta: d.hasta, plan: d.plan, cancela: d.cancela } });
      return d;
    });
  }
  function pagar(plan) {
    return llamar('/pagar', 'POST', { plan: plan }).then(function (d) {
      if (!d.ok || !d.url) throw new Error(d.error || 'No se ha podido abrir el pago.');
      location.href = d.url;
    });
  }
  function portal() {
    return llamar('/portal', 'POST', {}).then(function (d) {
      if (!d.ok || !d.url) throw new Error(d.error || 'No se ha podido abrir la gestión de la suscripción.');
      location.href = d.url;
    });
  }
  function salir() { guardar(null); location.reload(); }

  // ───────── Herramienta de progreso en las fichas de oposición ─────────
  function progresoClave(id) { return 'husmea:progreso:' + id; }
  function leerProgreso(id) { try { return JSON.parse(localStorage.getItem(progresoClave(id)) || '[]'); } catch (e) { return []; } }

  function montarFicha(caja) {
    var id = caja.dataset.id, temas = Array.prototype.slice.call(document.querySelectorAll('.temario > li'));
    var total = temas.length;
    estado().then(function (e) {
      if (!e.plus) {
        caja.innerHTML = '<div class="plus-in"><span class="chip chip-tipo">Husmea Plus</span>' +
          '<h3>Prepárala con Husmea Plus</h3>' +
          '<p>Marca los temas que llevas estudiados y mira tu avance, con el temario oficial de esta convocatoria' +
          (total ? ' (' + total + ' temas)' : '') + ' siempre a mano. Pronto también: resumen de cada tema, tests de práctica y avisos de examen y listas de admitidos.</p>' +
          '<div class="plus-acc"><a class="btn btn-coral" href="/plus/?desde=' + encodeURIComponent(location.pathname) + '">Ver Husmea Plus · desde 1,67 €/mes</a>' +
          (e.conectado ? '' : '<a class="plus-entrar" href="/plus/?desde=' + encodeURIComponent(location.pathname) + '#entrar">Ya soy Plus: entrar</a>') + '</div></div>';
        return;
      }
      var hechos = leerProgreso(id);
      function pintar() {
        var n = temas.filter(function (li, i) { return hechos.indexOf(i) > -1; }).length;
        var pct = total ? Math.round(n * 100 / total) : 0;
        caja.innerHTML = '<div class="plus-in plus-on"><span class="chip chip-tipo">Husmea Plus</span>' +
          '<h3>Tu avance: ' + n + ' de ' + total + ' temas (' + pct + ' %)</h3>' +
          '<div class="plus-barra"><i style="width:' + pct + '%"></i></div>' +
          '<p>Toca cada tema del temario oficial para marcarlo como estudiado. Se guarda en este navegador.</p></div>';
      }
      temas.forEach(function (li, i) {
        li.classList.add('tema-marcable');
        if (hechos.indexOf(i) > -1) li.classList.add('hecho');
        li.setAttribute('role', 'checkbox'); li.setAttribute('tabindex', '0');
        li.setAttribute('aria-checked', hechos.indexOf(i) > -1 ? 'true' : 'false');
        function alternar(ev) {
          if (ev.target.closest('a')) return;
          var k = hechos.indexOf(i);
          if (k > -1) hechos.splice(k, 1); else hechos.push(i);
          li.classList.toggle('hecho', k === -1); li.setAttribute('aria-checked', k === -1 ? 'true' : 'false');
          try { localStorage.setItem(progresoClave(id), JSON.stringify(hechos)); } catch (e2) { /* sin espacio */ }
          pintar();
        }
        li.addEventListener('click', alternar);
        li.addEventListener('keydown', function (ev) { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); alternar(ev); } });
      });
      pintar();
    });
  }

  window.HusmeaPlus = { estado: estado, pedirEnlace: pedirEnlace, canjear: canjear, pagar: pagar, portal: portal, salir: salir, esc: esc };
  function arrancar() { Array.prototype.forEach.call(document.querySelectorAll('.plus-ficha'), montarFicha); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();
})();
