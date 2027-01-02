// Contador de visitas: Cloudflare Web Analytics (sin cookies, datos agregados).
// Pega aquí el «token» que da Cloudflare (Web Analytics → Añadir sitio → husmea.app). Vacío = no cuenta nada.
(function () {
  var TOKEN = '3a3ac7d9880547d39472480225841a7e';
  if (!TOKEN || location.hostname !== 'husmea.app') return;
  var s = document.createElement('script');
  s.defer = true;
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.setAttribute('data-cf-beacon', JSON.stringify({ token: TOKEN }));
  document.head.appendChild(s);
})();
