// Husmea · portada con el mapa vivo de España.
// Cada punto del mapa es un trozo de una provincia; brilla más cuanto más hay publicado y abierto allí.
// Las "ondas de olfato" (como las del logo) recorren el mapa e iluminan lo que encuentran.
import * as THREE from 'three';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const HOY = new Date(); HOY.setHours(0, 0, 0, 0);
const MOVIL = () => innerWidth <= 900;
const QUIETO = matchMedia('(prefers-reduced-motion: reduce)').matches;
const norm = (t) => (t || '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// ───────────────────────── Datos ─────────────────────────
const ALIAS_PROV = {
  'islas baleares': 'Illes Balears', 'baleares': 'Illes Balears', 'mallorca': 'Illes Balears', 'menorca': 'Illes Balears', 'ibiza': 'Illes Balears', 'eivissa': 'Illes Balears',
  'lanzarote': 'Las Palmas', 'fuerteventura': 'Las Palmas', 'gran canaria': 'Las Palmas',
  'tenerife': 'Santa Cruz de Tenerife', 'la palma': 'Santa Cruz de Tenerife', 'la gomera': 'Santa Cruz de Tenerife', 'el hierro': 'Santa Cruz de Tenerife',
  'araba': 'Álava', 'vizcaya': 'Bizkaia', 'guipuzcoa': 'Gipuzkoa', 'gerona': 'Girona', 'lerida': 'Lleida', 'orense': 'Ourense', 'la coruna': 'A Coruña', 'coruna': 'A Coruña',
  'castello': 'Castellón', 'alacant': 'Alicante', 'valencia/valencia': 'Valencia',
};
const ALIAS_CCAA = { 'comunidad de madrid': 'Madrid', 'region de murcia': 'Murcia', 'principado de asturias': 'Asturias', 'islas baleares': 'Illes Balears',
  'comunidad valenciana': 'Comunitat Valenciana', 'comunidad foral de navarra': 'Navarra', 'euskadi': 'País Vasco', 'catalunya': 'Cataluña' };

let PROVS = [];          // del mapa: {id, nombre, ccaa, n, c}
let CCAA = [];           // nombres de comunidades
const ITEMS = [];        // todo lo publicado, normalizado
let provPorNombre = new Map();
let ccaaPorNombre = new Map();

function provDe(texto) {
  const t = norm(texto);
  if (!t || /todas|segun|varias/.test(t)) return '';
  if (provPorNombre.has(t)) return provPorNombre.get(t);
  for (const [a, p] of Object.entries(ALIAS_PROV)) if (t.includes(a)) return p;
  for (const [k, p] of provPorNombre) if (t.includes(k)) return p;
  return '';
}
function ccaaDe(texto, prov) {
  if (prov) return PROVS.find(p => p.nombre === prov)?.ccaa || '';
  const t = norm(texto);
  if (!t) return '';
  if (ccaaPorNombre.has(t)) return ccaaPorNombre.get(t);
  for (const [a, c] of Object.entries(ALIAS_CCAA)) if (t.includes(a)) return c;
  for (const [k, c] of ccaaPorNombre) if (t.startsWith(k)) return c;
  return '';
}
const fecha = (s) => { if (!s || s === 'None') return null; const d = new Date(s + 'T00:00:00'); return isNaN(d) ? null : d; };
const urlOk = (u) => /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(u || '');
const corta = (t, n = 150) => { t = (t || '').toString().trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };
const dominio = (u) => (u.match(/^https?:\/\/(?:www\.)?([^/]+)/i) || [])[1] || '';

async function json(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return { datos: await r.json(), fecha: r.headers.get('last-modified') };
}

function añadir(it) {
  it.prov = it.prov || '';
  it.ccaa = it.ccaa || '';
  it.estatal = !it.prov && !it.ccaa;
  it.pi = it.prov ? PROVS.findIndex(p => p.nombre === it.prov) : -1;
  it.busca = norm([it.titulo, it.org, it.dato, it.prov, it.ccaa].join(' '));
  ITEMS.push(it);
}

async function cargarDatos() {
  const pedir = (u) => json(u).catch(e => { console.warn(e); return null; });
  const [ay, op, pl, de, su, fi] = await Promise.all([
    pedir('/ayudas.json'), pedir('/oposiciones.json'), pedir('/planes_empleo.json'), pedir('/deducciones.json'),
    pedir('/web/subsidios.json'), pedir('/web/ayudas_fijas.json'),
  ]);
  if (ay?.fecha) { const f = new Date(ay.fecha), hoy = f.toDateString() === new Date().toDateString(); $('#fecha-datos').textContent = (hoy ? 'hoy, ' : 'el ') + f.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }); }
  for (const a of ay?.datos || []) {
    if (a.sigue_siendo_relevante === false) continue;
    const fin = fecha(a.plazo_fin);
    if (fin && fin < HOY) continue;
    const z = a.zona || {};
    const prov = z.ambito === 'estatal' ? '' : provDe(z.provincia);
    añadir({ tipo: a.apartado === 'subvencion' ? 'subvencion' : 'ayuda', titulo: a.titulo, org: a.organismo, prov: ['provincial', 'municipal', 'comarcal'].includes(z.ambito) ? prov : '',
      ccaa: z.ambito === 'estatal' ? '' : ccaaDe(z.comunidad, prov), muni: z.municipio, fin, pendiente: !!a.plazo_pendiente, dato: a.cuantia || a.para_quien,
      url: a.url, pub: fecha(a.publicada), ficha: ruta(a.apartado === 'subvencion' ? 'subvenciones' : 'ayudas', a.id, a.titulo) });
  }
  for (const o of op?.datos || []) {
    const fin = fecha(o.plazo_fin);
    if (fin && fin < HOY) continue;
    if (!fin && !o.plazo_pendiente) continue;
    const z = o.zona || {};
    const prov = z.ambito === 'estatal' ? '' : provDe(z.provincia);
    const plazas = Number(o.num_plazas) || 0;
    añadir({ tipo: 'oposicion', titulo: o.titulo, org: o.administracion, prov: ['provincial', 'municipal', 'comarcal'].includes(z.ambito) ? prov : '',
      ccaa: z.ambito === 'estatal' ? '' : ccaaDe(z.comunidad, prov), muni: z.municipio, fin, pendiente: !!o.plazo_pendiente,
      dato: [plazas ? `${plazas.toLocaleString('es-ES')} plaza${plazas > 1 ? 's' : ''}` : '', o.titulacion_texto].filter(Boolean).join(' · '),
      url: o.url, pub: fecha(o.publicada), fuente: o.fuente, ficha: ruta('oposiciones', o.id, o.titulo) });
  }
  for (const p of pl?.datos?.planes || []) {
    const prov = p.ambito === 'estatal' ? '' : provDe(p.provincia);
    añadir({ tipo: 'empleo', titulo: p.titulo, org: p.quien_contrata || p.organismo, prov: p.ambito === 'autonómico' ? '' : prov, ccaa: ccaaDe(p.comunidad, prov),
      dato: [p.puestos ? `${p.puestos}` : '', p.duracion, p.cuando].filter(Boolean).join(' · ') || p.resumen, url: p.url || p.sede, pub: fecha(p.publicado), ficha: p.codigo ? ruta('empleo', p.codigo, p.titulo) : '' });
  }
  for (const [zona, lista] of Object.entries(de?.datos?.comunidades || {})) {
    const prov = ['Álava', 'Bizkaia', 'Gipuzkoa'].includes(zona) ? zona : '';
    for (const d of lista) añadir({ tipo: 'deduccion', titulo: d.nombre, org: prov ? `Hacienda Foral de ${prov}` : 'Agencia Tributaria', prov, ccaa: prov ? 'País Vasco' : ccaaDe(zona, ''),
      dato: d.cuantia || d.resumen, url: d.url });
  }
  for (const s of [...(su?.datos || []), ...(fi?.datos || [])]) {
    añadir({ tipo: (fi?.datos || []).includes(s) ? 'ayuda' : 'subsidio', titulo: s.nombre, org: s.organismo, prov: '', ccaa: s.ambito === 'estatal' ? '' : ccaaDe(s.comunidad, ''),
      dato: s.cuantia, url: s.url, siempre: true });
  }
  const n = (t) => ITEMS.filter(i => t.includes(i.tipo)).length;
  contar('ayudas', n(['ayuda', 'subvencion']));
  contar('oposiciones', n(['oposicion']));
  contar('empleo', n(['empleo']));
  contar('subsidios', n(['subsidio']));
  if (!ITEMS.some(i => i.tipo === 'deduccion')) $('[data-tipo="deduccion"]').dataset.vacio = '1';
}

function contar(clave, n) {
  const el = $(`[data-cifra="${clave}"]`);
  if (!el) return;
  if (QUIETO) { el.textContent = n.toLocaleString('es-ES'); return; }
  const t0 = performance.now(), dur = 1400;
  const paso = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = Math.round(n * e).toLocaleString('es-ES');
    if (k < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

// ───────────────────────── Explorador ─────────────────────────
const estado = { tipo: 'todo', ccaa: '', prov: '', q: '', mostrar: 24 };
const NOMBRE_TIPO = { ayuda: 'Ayuda', subvencion: 'Subvención', subsidio: 'Subsidio', empleo: 'Empleo', oposicion: 'Oposición', deduccion: 'Renta' };
const PLURAL = { todo: 'convocatorias y ayudas', ayuda: 'ayudas', subvencion: 'subvenciones', subsidio: 'subsidios y rentas', empleo: 'planes de empleo', oposicion: 'oposiciones', deduccion: 'deducciones de la Renta' };

function encaja(it) {
  if (estado.tipo !== 'todo' && it.tipo !== estado.tipo) return false;
  if (estado.prov) { if (!(it.prov === estado.prov || (!it.prov && it.ccaa === PROVS.find(p => p.nombre === estado.prov)?.ccaa) || it.estatal)) return false; }
  else if (estado.ccaa) { if (!(it.ccaa === estado.ccaa || it.estatal)) return false; }
  if (estado.q) { for (const w of norm(estado.q).split(/\s+/)) if (w && !it.busca.includes(w)) return false; }
  return true;
}
function peso(it) {
  let w = 0;
  if (estado.prov && it.prov === estado.prov) w -= 3e12; else if ((estado.prov || estado.ccaa) && it.ccaa && !it.prov) w -= 2e12; else if (it.estatal) w -= 0;
  if (estado.ccaa && !estado.prov && it.ccaa === estado.ccaa) w -= 2e12;
  if (it.fin) w += it.fin.getTime() / 1e3; else if (it.siempre) w += 9e9; else w += 5e9 - (it.pub ? it.pub.getTime() / 1e6 : 0);
  return w;
}
function plazoTxt(it) {
  if (it.siempre) return 'Se pide en cualquier momento';
  if (it.pendiente && !it.fin) return 'Plazo aún sin abrir';
  if (!it.fin) return '';
  const dias = Math.round((it.fin - HOY) / 864e5);
  const f = it.fin.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: it.fin.getFullYear() !== HOY.getFullYear() ? 'numeric' : undefined });
  if (dias <= 0) return 'Último día: hoy';
  return dias <= 7 ? `¡Quedan ${dias} día${dias === 1 ? '' : 's'}! Hasta el ${f}` : `Plazo hasta el ${f}`;
}
function zonaTxt(it) {
  if (it.estatal) return 'Toda España';
  return [it.muni, it.prov && it.prov !== it.ccaa ? it.prov : '', !it.prov ? it.ccaa : ''].filter(Boolean)[0] || it.ccaa;
}
const esc = (t) => (t || '').toString().replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Misma regla que slug() en motor/web.py: la ficha fija de cada convocatoria vive en /<sección>/<slug>/
function slug(t, n = 80) {
  let s = String(t).normalize('NFD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (s.length > n) { s = s.slice(0, n); const i = s.lastIndexOf('-'); if (i > 0) s = s.slice(0, i); }
  return s || 'x';
}
const ruta = (carpeta, id, titulo) => (id && titulo ? `/${carpeta}/${slug(`${id}-${titulo}`)}/` : '');

function pintarLista() {
  const res = ITEMS.filter(encaja).sort((a, b) => peso(a) - peso(b));
  const zona = estado.prov || estado.ccaa || 'toda España';
  const vacioRenta = estado.tipo === 'deduccion' && $('[data-tipo="deduccion"]').dataset.vacio;
  $('#resumen').innerHTML = vacioRenta ? 'Estamos terminando de leer el manual de la Renta 2025. Las deducciones aparecerán aquí muy pronto.'
    : `<b>${res.length.toLocaleString('es-ES')}</b> ${PLURAL[estado.tipo]} abiertas para ${esc(zona)}${estado.prov || estado.ccaa ? ' (incluye las de ámbito estatal)' : ''}`;
  const ul = $('#lista');
  ul.innerHTML = res.slice(0, estado.mostrar).map(it => {
    const plazo = plazoTxt(it), urge = it.fin && (it.fin - HOY) / 864e5 <= 7;
    return `<li class="ficha">
      <div class="chips"><span class="chip chip-tipo">${NOMBRE_TIPO[it.tipo]}</span><span class="chip">${esc(zonaTxt(it))}</span>${plazo ? `<span class="chip ${urge ? 'chip-urge' : ''}">${esc(plazo)}</span>` : ''}</div>
      <h4>${it.ficha ? `<a class="a-ficha" href="${esc(it.ficha)}">${esc(corta(it.titulo, 140))}</a>` : esc(corta(it.titulo, 140))}</h4>
      ${it.org ? `<p class="org">${esc(corta(it.org, 90))}</p>` : ''}
      ${it.dato ? `<p class="dato">${esc(corta(it.dato, 170))}</p>` : ''}
      <div class="enlaces">${urlOk(it.url) ? `<a class="oficial" href="${esc(it.url)}" target="_blank" rel="noopener">Fuente oficial: ${esc(dominio(it.url))} ↗</a>` : ''}${it.ficha ? `<a href="${esc(it.ficha)}">Ver ficha completa →</a>` : `<a href="/buscador/#${{ subsidio: 'subsidios', deduccion: 'renta', ayuda: 'ayudas', subvencion: 'subvenciones', empleo: 'empleo', oposicion: 'oposiciones' }[it.tipo] || 'ayudas'}">¿Encaja contigo? →</a>`}</div>
    </li>`;
  }).join('') || (vacioRenta ? '' : '<li class="vacio">Ahora mismo no hay nada abierto con esos filtros. Prueba con otra zona o quita la búsqueda.</li>');
  $('#mas').hidden = res.length <= estado.mostrar;
  mapa?.pintarCalor();
}

function prepararFiltros() {
  const selC = $('#sel-ccaa'), selP = $('#sel-prov');
  selC.innerHTML = '<option value="">Toda España</option>' + CCAA.map(c => `<option>${esc(c)}</option>`).join('');
  const rellenarP = () => {
    const ps = PROVS.filter(p => p.ccaa === estado.ccaa);
    selP.innerHTML = '<option value="">Todas</option>' + ps.map(p => `<option>${esc(p.nombre)}</option>`).join('');
    selP.disabled = ps.length < 2;
    selP.value = estado.prov;
  };
  selC.onchange = () => { estado.ccaa = selC.value; estado.prov = ''; estado.mostrar = 24; rellenarP(); pintarLista(); mapa?.enfocar(); };
  selP.onchange = () => { estado.prov = selP.value; estado.mostrar = 24; pintarLista(); mapa?.enfocar(); };
  $$('.pestanas button').forEach(b => b.onclick = () => {
    $$('.pestanas button').forEach(x => x.setAttribute('aria-selected', String(x === b)));
    estado.tipo = b.dataset.tipo; estado.mostrar = 24; pintarLista();
  });
  let t; $('#buscar').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { estado.q = e.target.value; estado.mostrar = 24; pintarLista(); }, 160); };
  $('#mas').onclick = () => { estado.mostrar += 24; pintarLista(); };
  return {
    elegirProvincia(p) {
      if (!p) return;
      estado.ccaa = p.ccaa; estado.prov = PROVS.filter(x => x.ccaa === p.ccaa).length > 1 ? p.nombre : '';
      selC.value = estado.ccaa; rellenarP(); estado.mostrar = 24; pintarLista(); mapa?.enfocar();
    },
  };
}

// ───────────────────────── Mapa 3D ─────────────────────────
let mapa = null;

function crearMapa(M) {
  const canvas = $('#escena');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch { document.body.classList.add('sin-webgl'); canvas.remove(); return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 100);
  const grupo = new THREE.Group();
  escena.add(grupo);
  const CX = 0.35, CY = -0.75;

  // Puntos
  const N = M.pts.length / 3;
  const pos = new Float32Array(N * 3), prov = new Float32Array(N), rnd = new Float32Array(N), calor = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = M.pts[i * 3] - CX; pos[i * 3 + 1] = M.pts[i * 3 + 1] - CY; pos[i * 3 + 2] = 0;
    prov[i] = M.pts[i * 3 + 2]; rnd[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aProv', new THREE.BufferAttribute(prov, 1));
  geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
  const aCalor = new THREE.BufferAttribute(calor, 1); aCalor.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aCalor', aCalor);
  const uni = {
    uTiempo: { value: 0 }, uPixel: { value: renderer.getPixelRatio() }, uOndaO: { value: new THREE.Vector2(0, 0) }, uOndaR: { value: -1 },
    uEscala: { value: 1 }, uSel: { value: -1 }, uSelCcaa: { value: new Float32Array(64) }, uEncima: { value: -1 }, uAparece: { value: 0 },
  };
  const matPuntos = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTiempo, uPixel, uEscala, uOndaR, uSel, uEncima, uAparece; uniform vec2 uOndaO; uniform float uSelCcaa[64];
      attribute float aProv, aRnd, aCalor;
      varying vec3 vColor; varying float vAlfa;
      void main() {
        vec3 p = position;
        float d = distance(p.xy, uOndaO);
        float anillo = uOndaR < 0. ? 0. : exp(-pow((d - uOndaR) * 5.5, 2.)) * (1. - smoothstep(4., 9., uOndaR));
        float anillo2 = uOndaR < 0. ? 0. : exp(-pow((d - uOndaR + .55) * 7., 2.)) * .55 * (1. - smoothstep(4., 9., uOndaR));
        float ola = anillo + anillo2;
        int ip = int(aProv + .5);
        float sel = abs(aProv - uSel) < .5 ? 1. : 0.;
        float enc = abs(aProv - uEncima) < .5 ? 1. : 0.;
        float ccaa = uSelCcaa[ip];
        float aparece = smoothstep(aRnd * .6, aRnd * .6 + .4, uAparece);
        p.z = aCalor * .62 + ola * (.12 + aCalor * .25) + sin(uTiempo * 1.4 + aRnd * 6.283) * .018 + sel * .18 + (1. - aparece) * -1.5;
        vec3 frio = vec3(.26, .38, .7), tibio = vec3(.66, .78, 1.), coral = vec3(1., .36, .28), blanco = vec3(1., .95, .9);
        vec3 c = mix(frio, tibio, smoothstep(0., .55, aCalor));
        c = mix(c, blanco, smoothstep(.55, 1., aCalor) * .8);
        c = mix(c, coral, clamp(ola * (.55 + aCalor), 0., 1.));
        c = mix(c, coral, max(sel, ccaa * .55));
        c += enc * vec3(.35, .3, .3);
        vColor = c;
        vAlfa = (.5 + aCalor * .6 + ola * .5 + sel * .35 + ccaa * .2) * aparece;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_PointSize = (1.6 + aCalor * 3.2 + ola * 2.6 + sel * 1.6 + enc * 1.2) * uPixel * uEscala * (13. / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vAlfa;
      void main() {
        float r = length(gl_PointCoord - .5);
        float a = smoothstep(.5, .0, r);
        gl_FragColor = vec4(vColor * (.6 + a * .6), a * a * vAlfa);
      }`,
  });
  const puntos = new THREE.Points(geo, matPuntos);
  grupo.add(puntos);

  // Costa y límites de provincia
  const segs = (lineas) => {
    const v = [];
    for (const l of lineas) for (let i = 0; i < l.length - 2; i += 2) v.push(l[i] - CX, l[i + 1] - CY, 0, l[i + 2] - CX, l[i + 3] - CY, 0);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g;
  };
  const matCosta = new THREE.LineBasicMaterial({ color: 0xADC4EA, transparent: true, opacity: 0.32, depthWrite: false });
  const matLimite = new THREE.LineBasicMaterial({ color: 0xADC4EA, transparent: true, opacity: 0.09, depthWrite: false });
  grupo.add(new THREE.LineSegments(segs(M.costa), matCosta));
  grupo.add(new THREE.LineSegments(segs(M.lineas), matLimite));

  // Columnas de luz: una por provincia, tan alta como lo que hay publicado allí
  const NP = PROVS.length;
  const geoCol = new THREE.CylinderGeometry(0.022, 0.022, 1, 8, 1, true); geoCol.translate(0, 0.5, 0); geoCol.rotateX(Math.PI / 2);
  const matCol = new THREE.ShaderMaterial({
    uniforms: { uTiempo: uni.uTiempo }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute float aSel; varying float vZ; varying float vSel;
      void main(){ vZ = position.z; vSel = aSel; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform float uTiempo; varying float vZ; varying float vSel;
      void main(){ float a = pow(1. - vZ, 1.6) * (.55 + .2 * sin(uTiempo * 2. + vZ * 8.));
        vec3 c = mix(vec3(1., .38, .3), vec3(1., .92, .86), vZ * .6 + vSel * .3);
        gl_FragColor = vec4(c, a * (.75 + vSel * .5)); }`,
  });
  const columnas = new THREE.InstancedMesh(geoCol, matCol, NP);
  const colSel = new Float32Array(NP);
  geoCol.setAttribute('aSel', new THREE.InstancedBufferAttribute(colSel, 1));
  columnas.frustumCulled = false;
  grupo.add(columnas);
  const cimas = new Float32Array(NP * 3), cimaT = new Float32Array(NP);
  const geoCima = new THREE.BufferGeometry();
  geoCima.setAttribute('position', new THREE.BufferAttribute(cimas, 3));
  geoCima.setAttribute('aT', new THREE.BufferAttribute(cimaT, 1));
  const matCima = new THREE.ShaderMaterial({
    uniforms: { uPixel: uni.uPixel, uTiempo: uni.uTiempo }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uPixel, uTiempo; attribute float aT; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vA = aT; gl_PointSize = (3. + aT * 9. + sin(uTiempo*3. + position.x*4.)*1.2) * uPixel * (13./-mv.z); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord-.5); float a = smoothstep(.5,0.,r); gl_FragColor = vec4(1.,.8,.72, a*a*min(1.,vA*1.6)); }`,
  });
  grupo.add(new THREE.Points(geoCima, matCima));
  const mat4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), vS = new THREE.Vector3(), vP = new THREE.Vector3();
  function ponerColumnas() {
    const sel = uni.uSel.value, cc = uni.uSelCcaa.value;
    for (let i = 0; i < NP; i++) {
      const h = Math.pow(actual[i], 2.8) * 2.7 + .001, base = actual[i] * .62;
      vP.set(PROVS[i].c[0] - CX, PROVS[i].c[1] - CY, base); vS.set(1 + (i === sel ? .6 : 0), 1 + (i === sel ? .6 : 0), h);
      mat4.compose(vP, q0, vS); columnas.setMatrixAt(i, mat4);
      colSel[i] = i === sel || cc[i] ? 1 : 0;
      cimas[i * 3] = vP.x; cimas[i * 3 + 1] = vP.y; cimas[i * 3 + 2] = base + h; cimaT[i] = actual[i];
    }
    columnas.instanceMatrix.needsUpdate = true; geoCol.attributes.aSel.needsUpdate = true;
    geoCima.attributes.position.needsUpdate = true; geoCima.attributes.aT.needsUpdate = true;
  }

  // Chispas: datos que suben desde donde más hay
  const NC = MOVIL() ? 140 : 260;
  const cPos = new Float32Array(NC * 3), cVida = new Float32Array(NC);
  const gC = new THREE.BufferGeometry();
  gC.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  gC.setAttribute('aVida', new THREE.BufferAttribute(cVida, 1));
  const matC = new THREE.ShaderMaterial({
    uniforms: { uPixel: uni.uPixel }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uPixel; attribute float aVida; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vA = sin(aVida*3.1416); gl_PointSize = (1.6 + vA*1.6)*uPixel*(11./-mv.z); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; void main(){ float r=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,r); gl_FragColor=vec4(1.,.55,.45,a*a*vA*.9); }`,
  });
  grupo.add(new THREE.Points(gC, matC));
  let pesoAcum = null;
  const nacer = (i) => {
    let k = 0;
    if (pesoAcum) { const r = Math.random() * pesoAcum[pesoAcum.length - 1]; let lo = 0, hi = pesoAcum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (pesoAcum[m] < r) lo = m + 1; else hi = m; } k = lo; }
    else k = (Math.random() * N) | 0;
    cPos[i * 3] = pos[k * 3] + (Math.random() - .5) * .04; cPos[i * 3 + 1] = pos[k * 3 + 1] + (Math.random() - .5) * .04; cPos[i * 3 + 2] = calor[k] * .62;
    cVida[i] = 0;
  };
  for (let i = 0; i < NC; i++) { nacer(i); cVida[i] = Math.random(); }

  // Calor por provincia según lo que se está viendo
  let selCambio = true;
  const objetivo = new Float32Array(PROVS.length);
  const actual = new Float32Array(PROVS.length);
  function pintarCalor() {
    const directo = new Float32Array(PROVS.length), porCcaa = {}, guarda = { ...estado, prov: '', ccaa: '' };
    let estatal = 0;
    for (const it of ITEMS) {
      if (guarda.tipo !== 'todo' && it.tipo !== guarda.tipo) continue;
      if (estado.q) { let ok = true; for (const w of norm(estado.q).split(/\s+/)) if (w && !it.busca.includes(w)) { ok = false; break; } if (!ok) continue; }
      if (it.pi >= 0) directo[it.pi]++; else if (it.ccaa) porCcaa[it.ccaa] = (porCcaa[it.ccaa] || 0) + 1; else estatal++;
    }
    let max = 0;
    const bruto = PROVS.map((p, i) => {
      const nP = PROVS.filter(x => x.ccaa === p.ccaa).length;
      const v = directo[i] + (porCcaa[p.ccaa] || 0) * (nP > 1 ? .55 : 1) + estatal * .02;
      max = Math.max(max, v); return v;
    });
    bruto.forEach((v, i) => { objetivo[i] = max ? Math.log1p(v) / Math.log1p(max) : 0; });
    const pa = new Float32Array(N); let acc = 0;
    for (let i = 0; i < N; i++) { acc += .02 + Math.pow(objetivo[prov[i]], 3); pa[i] = acc; }
    pesoAcum = pa;
    const sel = estado.prov ? PROVS.findIndex(p => p.nombre === estado.prov) : -1;
    uni.uSel.value = sel;
    const arr = uni.uSelCcaa.value; arr.fill(0);
    if (estado.ccaa && !estado.prov) PROVS.forEach((p, i) => { if (p.ccaa === estado.ccaa) arr[i] = 1; });
    selCambio = true;
  }

  // Planos de cámara
  const madrid = PROVS.findIndex(p => p.nombre === 'Madrid');
  const cen = (i) => i >= 0 ? new THREE.Vector3(PROVS[i].c[0] - CX, PROVS[i].c[1] - CY, 0) : new THREE.Vector3();
  // Cada plano: a qué mira, desde qué dirección, cuánto mapa debe caber de ancho y cuánto se desplaza en pantalla
  // (dx > 0 lleva el mapa a la izquierda; dy > 0 lo sube). La distancia se calcula para que quepa en cualquier pantalla.
  function encuadre(t, dir, ancho, dx, dy) {
    const asp = innerWidth / innerHeight, vf = THREE.MathUtils.degToRad(camara.fov);
    const hf = 2 * Math.atan(Math.tan(vf / 2) * asp);
    const util = 1 - Math.abs(dx) * 1.7, utilV = 1 - Math.abs(dy) * 1.7;
    const d = Math.max((ancho / 2) / Math.tan(hf / 2) / Math.max(.35, util), (ancho * .62 / 2) / Math.tan(vf / 2) / Math.max(.35, utilV));
    const v = new THREE.Vector3(...dir).normalize().multiplyScalar(d);
    return { o: t.clone().add(v), t: t.clone(), dx, dy };
  }
  function plano(nombre) {
    const m = MOVIL(), C0 = new THREE.Vector3(0.1, 0.1, 0.4);
    const c = (i) => cen(i).setZ(0.3);
    switch (nombre) {
      case 'portada': return m ? encuadre(C0.clone().setY(-.4), [0, -.9, 1], 11.4, 0, .26) : encuadre(C0.clone().setX(.6), [-.2, -1, .8], 9.6, -.25, .02);
      case 'boletines': return m ? encuadre(C0.clone().setY(-.4), [-.25, -.85, .9], 10.8, 0, .24) : encuadre(C0.clone().setX(.6), [-.5, -.95, .72], 9.4, -.24, 0);
      case 'zoom': return m ? encuadre(c(madrid), [.05, -.9, 1], 4.4, 0, .24) : encuadre(c(madrid), [-.1, -1, .85], 5.6, -.2, 0);
      case 'rastro': return m ? encuadre(C0.clone().setY(-.4), [0, -.25, 1], 11.6, 0, .24) : encuadre(C0.clone().setX(.6), [0, -.3, 1], 10.4, -.24, 0);
      case 'explorar': {
        const i = estado.prov ? PROVS.findIndex(p => p.nombre === estado.prov) : -1;
        let t = C0.clone(), ancho = m ? 11.6 : 11;
        if (i >= 0) { t = c(i); ancho = m ? 3.4 : 4.2; }
        else if (estado.ccaa) { const ks = PROVS.map((p, k) => k).filter(k => PROVS[k].ccaa === estado.ccaa); t = ks.reduce((a, k) => a.add(c(k)), new THREE.Vector3()).divideScalar(ks.length); ancho = m ? 6 : 6.8; }
        return m ? encuadre(t, [0, -.7, 1], ancho, 0, .2) : encuadre(t, [0, -.82, 1], ancho, .17, 0);
      }
      case 'final': return m ? encuadre(C0, [0, -.5, 1], 14, 0, .1) : encuadre(C0, [0, -.9, 1.05], 15, 0, 0);
      default: return encuadre(C0, [0, -1, 1], 12, 0, 0);
    }
  }
  const desplaza = { x: 0, y: 0 };
  let actualPlano = 'portada', meta = plano('portada');
  camara.position.copy(meta.o).add(new THREE.Vector3(0, -3, 3));
  const mira = meta.t.clone();
  function irA(nombre) { actualPlano = nombre; meta = plano(nombre); document.body.classList.toggle('sin-velo', nombre === 'explorar'); }

  // Ondas de olfato
  let ondaT = 0, ondaO = new THREE.Vector2();
  function nuevaOnda() {
    if (actualPlano === 'zoom') { const c = cen(madrid); ondaO.set(c.x, c.y); }
    else if (actualPlano === 'explorar' && (estado.prov || estado.ccaa)) { const i = estado.prov ? PROVS.findIndex(p => p.nombre === estado.prov) : PROVS.findIndex(p => p.ccaa === estado.ccaa); const c = cen(i); ondaO.set(c.x, c.y); }
    else { const k = Math.random() * PROVS.length | 0; const c = cen(k); ondaO.set(c.x, c.y); }
    uni.uOndaO.value.copy(ondaO); ondaT = 0;
  }
  nuevaOnda();

  // Selección con el ratón o el dedo
  const ray = new THREE.Raycaster(), suelo = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.15), v2 = new THREE.Vector2(), v3 = new THREE.Vector3();
  const CEL = 0.2, rejilla = new Map();
  for (let i = 0; i < N; i++) { const k = `${Math.floor(pos[i * 3] / CEL)},${Math.floor(pos[i * 3 + 1] / CEL)}`; (rejilla.get(k) || rejilla.set(k, []).get(k)).push(i); }
  function provinciaEn(x, y) {
    v2.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(v2, camara);
    if (!ray.ray.intersectPlane(suelo, v3)) return null;
    const gx = Math.floor(v3.x / CEL), gy = Math.floor(v3.y / CEL);
    let mejor = -1, md = 0.09;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of rejilla.get(`${gx + a},${gy + b}`) || []) {
      const d = (pos[i * 3] - v3.x) ** 2 + (pos[i * 3 + 1] - v3.y) ** 2; if (d < md) { md = d; mejor = i; }
    }
    return mejor >= 0 ? PROVS[prov[mejor]] : null;
  }
  const zonaEl = $('.explorar-mapa'), etiqueta = $('#etiqueta-zona');
  zonaEl.style.pointerEvents = 'auto';
  zonaEl.style.cursor = 'crosshair';
  const rotular = (p) => {
    const sel = estado.prov || estado.ccaa;
    const n = p ? ITEMS.filter(it => (estado.tipo === 'todo' || it.tipo === estado.tipo) && (it.prov === p.nombre || (!it.prov && it.ccaa === p.ccaa))).length : 0;
    etiqueta.innerHTML = p ? `${esc(p.nombre)}<small>${n.toLocaleString('es-ES')} de su provincia y su comunidad · toca para ver</small>`
      : sel ? `${esc(sel)}<small>${esc(estado.prov ? PROVS.find(x => x.nombre === estado.prov)?.ccaa || '' : 'Comunidad')}</small>` : '';
  };
  zonaEl.addEventListener('pointermove', (e) => { const p = provinciaEn(e.clientX, e.clientY); uni.uEncima.value = p ? PROVS.indexOf(p) : -1; rotular(p); });
  zonaEl.addEventListener('pointerleave', () => { uni.uEncima.value = -1; rotular(null); });
  zonaEl.addEventListener('click', (e) => { const p = provinciaEn(e.clientX, e.clientY); if (p) { filtros.elegirProvincia(p); rotular(null); if (MOVIL()) $('#panel').scrollIntoView({ behavior: 'smooth' }); } });

  // Bucle
  let visible = true, ultimo = performance.now(), giro = 0, aparece = 0;
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; ultimo = performance.now(); });
  function tamaño() { renderer.setSize(innerWidth, innerHeight, false); camara.aspect = innerWidth / innerHeight; camara.updateProjectionMatrix(); meta = plano(actualPlano); }
  addEventListener('resize', tamaño); tamaño();
  function cuadro(t) {
    requestAnimationFrame(cuadro);
    if (!visible) return;
    const dt = Math.min(0.05, (t - ultimo) / 1000); ultimo = t;
    uni.uTiempo.value = t / 1000;
    aparece = Math.min(1.2, aparece + dt * .45); uni.uAparece.value = aparece;
    // calor suave hacia el objetivo
    let cambio = false;
    for (let i = 0; i < actual.length; i++) { const d = objetivo[i] - actual[i]; if (Math.abs(d) > 1e-3) { actual[i] += d * Math.min(1, dt * 2.5); cambio = true; } }
    if (cambio) { for (let i = 0; i < N; i++) calor[i] = actual[prov[i]] * (.85 + rnd[i] * .3); aCalor.needsUpdate = true; }
    if (cambio || selCambio) { ponerColumnas(); selCambio = false; }
    // ondas
    if (!QUIETO) { ondaT += dt; uni.uOndaR.value = ondaT * 2.1; if (ondaT > (actualPlano === 'zoom' ? 2.6 : 4.2)) nuevaOnda(); } else uni.uOndaR.value = -1;
    // chispas
    for (let i = 0; i < NC; i++) { cVida[i] += dt * (.25 + (i % 7) * .03); cPos[i * 3 + 2] += dt * .5; if (cVida[i] >= 1) nacer(i); }
    gC.attributes.position.needsUpdate = true; gC.attributes.aVida.needsUpdate = true;
    // cámara
    const k = 1 - Math.pow(0.0015, dt);
    camara.position.lerp(meta.o, k * .9); mira.lerp(meta.t, k * .9);
    giro += dt * (actualPlano === 'boletines' ? .12 : .03);
    grupo.rotation.z = QUIETO ? 0 : Math.sin(giro) * (actualPlano === 'explorar' ? .015 : .05);
    desplaza.x += ((meta.dx || 0) - desplaza.x) * k; desplaza.y += ((meta.dy || 0) - desplaza.y) * k;
    camara.setViewOffset(innerWidth, innerHeight, desplaza.x * innerWidth, desplaza.y * innerHeight, innerWidth, innerHeight);
    camara.lookAt(mira);
    uni.uEscala.value = Math.min(2.6, Math.max(1, camara.position.distanceTo(mira) / (MOVIL() ? 13 : 15)));
    renderer.render(escena, camara);
  }
  requestAnimationFrame(cuadro);
  return { irA, pintarCalor, enfocar: () => { if (actualPlano === 'explorar') meta = plano('explorar'); nuevaOnda(); } };
}

// ───────────────────────── Arranque ─────────────────────────
let filtros;
(async () => {
  const M = await (await fetch('/web/mapa.json')).json();
  PROVS = M.provs;
  CCAA = [...new Set(PROVS.map(p => p.ccaa))].sort((a, b) => a.localeCompare(b, 'es'));
  provPorNombre = new Map(PROVS.map(p => [norm(p.nombre), p.nombre]));
  ccaaPorNombre = new Map(CCAA.map(c => [norm(c), c]));
  filtros = prepararFiltros();
  mapa = crearMapa(M);
  if (mapa) {
    const planos = $$('[data-plano]');
    const vis = new Map();
    const io = new IntersectionObserver((ents) => {
      for (const e of ents) vis.set(e.target, e.intersectionRatio);
      let mejor = null, r = 0;
      for (const [el, v] of vis) if (v > r) { r = v; mejor = el; }
      if (mejor) mapa.irA(mejor.dataset.plano);
    }, { threshold: [0, .15, .3, .5, .7, .9] });
    planos.forEach(p => io.observe(p));
  }
  await cargarDatos();
  pintarLista();
})();
