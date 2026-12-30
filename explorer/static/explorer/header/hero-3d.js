/* =====================================================================
   Landing banner in 3D (hero-3d.js + the "3D banner" part of hero.css)

   Dublin, seen from the foothills of the Dublin Mountains looking north, takes the place of the drawing
   of hero.js: farmland and upland bog in front, then the city, the Liffey and Dublin Bay with Howth Head.
   The landmarks stand in their real order from left to right (Spire, Liberty Hall, Custom House, Samuel
   Beckett Bridge, Convention Centre, Aviva Stadium, Dublin Port, Poolbeg, Howth), but distances and
   heights are not to scale, and the cement works and landfill stand for sites outside the city. Each source releases its gases in the site's colours (CO2 steel blue,
   CH4 orange, N2O purple). Pointing at a source names it; clicking it (or its button under the
   picture) opens a card with its emissions from the page's own sector inventory (SECTOR_DATA).
   The station is still the button of hero-ch4.js, with its readings and card, laid over the mast.

   Dragging the picture (or the arrows under it, or slowly by itself) turns the view through the full circle and back to the
   start: Dublin Bay to the east, the Wicklow Mountains to the south, the farmland of Kildare to the west.
   Directions are right; distances, heights and some of the objects are illustrative.

   The drawing stays in place, and is what visitors see, on screens under 768 px, without WebGL,
   if three.js cannot be loaded, and on computers too slow for the scene.
   The amounts of gas are an illustration; these gases are invisible in reality.
   To go back to the drawing for everyone: remove the hero-3d.js line of index.html
   and the "3D banner" part of hero.css.
   ===================================================================== */
const root = document.documentElement;
const header = document.querySelector('.app-header'), host = header && header.querySelector('.hero-scene');
const wide = matchMedia('(min-width: 768px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
const GAS_COL = ['#536B8E', '#E87522', '#7D5BA6'];
const el = (tag, cls) => { const e = document.createElement(tag); e.className = cls; return e; };

/* ---------- figures: the sector inventory of the page, in the last year of the national inventory ---------- */
const ROWS = { agri: ['Agriculture'], transport: ['Transport'], energy: ['Energy Industries'], industry: ['Manufacturing Combustion', 'Industrial Processes'], homes: ['Residential'], peat: ['Wetlands'], waste: ['Waste'], air: ['Domestic aviation'] };
const GRAPH = { agri: ['Agriculture'], transport: ['Transport'], energy: ['Energy Industries'], industry: ['Manufacturing Combustion'], homes: ['Residential'], peat: ['Land use, land-use change and forestry', 'Wetlands'], waste: ['Waste'], air: ['Transport', 'Domestic aviation'] };
function sectorData(k) {
  const first = SECTOR_YEARS[0], year = Math.min(SECTOR_YEARS[SECTOR_YEARS.length - 1], DATA_YEARS[DATA_YEARS.length - 1]);
  const v = (g, y) => ROWS[k].reduce((s, n) => s + (((SECTOR_DATA[g] || {})[n] || [])[SECTOR_YEARS.indexOf(y)] || 0), 0);
  return { first, year, now: v('Total GHG', year), then: v('Total GHG', first), gas: ['CO₂', 'CH₄', 'N₂O'].map(g => v(g, year)) };
}
// "Show on the graph": the sector in Panel 1 below
function showOnGraph(k) {
  const set = (id, v) => { const s = document.getElementById(id); if (s && [...s.options].some(o => o.value === v)) { s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); } };
  const m = document.getElementById('modeSector'); if (!m) return;
  if (!m.checked) m.click();
  set('secMain', GRAPH[k][0]); set('secSub', GRAPH[k][1] || 'All'); set('secGas', 'Total GHG');
  document.getElementById('chartTitle')?.scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' });
}

async function build() {
const [THREE, { mergeGeometries }, { RoundedBoxGeometry }] = await Promise.all([import('three'), import('three/addons/utils/BufferGeometryUtils.js'), import('three/addons/geometries/RoundedBoxGeometry.js')]);
const tower = header.querySelector('.ch4-tower');
const banner = el('div', 'h3-stage'), cv = document.createElement('canvas'), tag = el('div', 'h3-tag'), card = el('div', 'h3-card'), bar = el('div', 'h3-bar');
cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Dublin seen from the Dublin Mountains: farmland, a bog and homes in front, then the city with the Spire, the Samuel Beckett Bridge and the Aviva Stadium, Dublin Port, the Poolbeg chimneys and Howth Head, with an atmospheric station on the right, each source releasing greenhouse gases. The view turns full circle: Dublin Bay, the Wicklow Mountains and the farmland of Kildare. The buttons below open the figures of each sector');
card.hidden = true; card.setAttribute('aria-live', 'polite'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Gases and sectors shown in the landscape');
const nav = el('div', 'h3-nav'); nav.hidden = true; nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', 'Turn the view');
nav.innerHTML = '<button type="button" data-t="-1" aria-label="Look left"><i class="bi bi-chevron-left" aria-hidden="true"></i></button><button type="button" class="h3-dir" title="Back to Dublin"><svg viewBox="-12 -12 24 24" width="18" height="18" aria-hidden="true"><circle r="10.5" fill="none" stroke="currentColor" stroke-width="1.5"/><g><path d="M0-8.5 3.2 0H-3.2z" fill="#D2442F"/><path d="M0 8.5 3.2 0H-3.2z" fill="#9FB0BC"/></g></svg><span>Drag to look around</span></button><button type="button" data-t="1" aria-label="Look right"><i class="bi bi-chevron-right" aria-hidden="true"></i></button><button type="button" class="h3-auto" aria-label="Pause the turning view" title="Pause the turning view"><i class="bi bi-pause-fill" aria-hidden="true"></i></button>';
banner.append(cv, tag, nav); host.append(banner); header.append(card, bar);
try {
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const rr = (a, b) => a + (b - a) * rnd();
const sm = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return mix(mix(h2(i, j), h2(i + 1, j), u), mix(h2(i, j + 1), h2(i + 1, j + 1), u), v); };
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1, y * 2.1) * .28 + noise(x * 4.3, y * 4.3) * .17;

/* ---------- renderer, camera, light ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });      // throws without WebGL: the drawing stays
let pr = Math.min(devicePixelRatio || 1, 1.5);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 3, 1, 4000);
const EYE = V(0, 14.5, 0), HAZE = new THREE.Color('#c3d8e4'), SUN = V(-.72, .56, .34).normalize();
scene.fog = new THREE.FogExp2(HAZE, .00125);
const sun = new THREE.DirectionalLight('#fff0d6', 3.3);
sun.position.set(SUN.x * 160, SUN.y * 160, SUN.z * 160 - 95); sun.target.position.set(0, 0, -95); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06;
Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 75, bottom: -75, near: 10, far: 330 });
scene.add(new THREE.HemisphereLight('#bcd9f2', '#5b6b3a', 1.05));

const GN = `float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`;
const U = { t: { value: 0 } };

/* ---------- sky with drifting clouds ---------- */
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
  uniforms: { t: U.t, sun: { value: SUN }, haze: { value: HAZE } },
  vertexShader: `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform float t;uniform vec3 sun,haze;varying vec3 d;${GN}
  void main(){vec3 n=normalize(d);float y=max(n.y,0.);
    vec3 c=mix(haze,vec3(.24,.50,.82),smoothstep(0.,.42,y));
    c+=vec3(.25,.2,.1)*pow(max(dot(n,sun),0.),8.);
    vec2 p=n.xz/(y+.13)*1.05+vec2(-t*.006,t*.0015);
    float a=fb(p*1.15),b=fb(p*1.15+sun.xz*.16);
    float cov=smoothstep(.47,.74,a);
    float lit=clamp(.72+(a-b)*2.6,.0,1.);
    vec3 cl=mix(vec3(.60,.68,.76),vec3(1.,.99,.965),lit);
    cl=mix(haze,cl,smoothstep(.0,.13,y));
    c=mix(c,cl,cov*.92*smoothstep(.0,.05,y));
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }` });
const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 24), skyMat); sky.renderOrder = -10; scene.add(sky);
{ const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), skyMat));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, 0, .1, 100).texture; }

/* ---------- the land ---------- */
const HALF = .6;                                          // half the view width per metre of distance
const PADS = [[-41, -168, 24], [-150, -300, 38], [-45, -118, 36, .1], [59, -206, 24]];
function rawFront(x, z) {
  const d = -z, f = x / (d * HALF + .001);
  let y = 6 * (1 - sm(d, 50, 90)) + 2.5 * (1 - sm(d, 132, 168)) + (fbm(x * .05, z * .05) - .5) * 1.3 + 2 * sm(d, 110, 160) - 5 * sm(d, 172, 218);
  y += 9 * sm(d, 180, 330) * sm(-f, .55, .95) * fbm(x * .012 + 4, z * .012);                      // higher ground in the west
  y += (4 + 26 * Math.pow(fbm(x * .0042 + 9, z * .0024 + 2), 1.3)) * sm(d, 560, 1000);            // low country to the north
  const lm = Math.hypot((x + 72) / 22, (z + 182) / 15); y += 7 * (1 - sm(lm, .35, 1));             // landfill mound
  y = mix(y, -13, sm(d, 216, 228) * (1 - sm(d, 256, 266)) * sm(x, -80, -55));                      // the Liffey
  const spit = 1 - sm(Math.hypot((x - 88) / 52, (z + 292) / 24), .8, 1);                           // Poolbeg peninsula
  y = mix(y, -14, sm(d, 178, 226) * sm(f, .40, .56) * (1 - spit)); if (spit > 0) y = mix(y, -3, spit);
  const ho = Math.hypot((x - 335) / 150, (z + 700) / 110); y = Math.max(y, -14 + 54 * (1 - sm(ho, 0, 1)) * (.82 + .36 * fbm(x * .02, z * .02)));   // Howth Head
  return y;
}
// The land all round the viewer (azimuth in degrees, clockwise from north): Dublin (rawFront) fills the north; Dublin Bay
// lies to the east, the Wicklow Mountains to the south and the farmland of Kildare to the west
const D2 = Math.PI / 180, EDGE = Math.atan(1.3 * HALF), wrapA = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const pol = (deg, r) => [Math.sin(deg * D2) * r, -Math.cos(deg * D2) * r];
const bump = (x, z, deg, r, w, h, k = 0) => { const [a, b] = pol(deg, r), f = 1.6 / w, q = Math.hypot(x - a, z - b) / w + (fbm(x * f + 7, z * f) - .5) * .55; return q < 1 ? h * (k ? Math.pow(1 - Math.max(0, q), k) : 1 - sm(q, 0, 1)) * (.86 + .28 * fbm(x * f * 3, z * f * 3 + 5)) : -99; };
function rawAround(x, z, az) {
  const r = Math.hypot(x, z), A = (az / D2 + 360) % 360, n = fbm(x * .004 + 30, z * .004 + 30);
  let y = 6 * (1 - sm(r, 50, 90)) + 2.5 * (1 - sm(r, 132, 168)) + (fbm(x * .05, z * .05) - .5) * 1.3 + 2 * sm(r, 110, 160) - 5 * sm(r, 172, 218);
  y += (4 + 26 * Math.pow(fbm(x * .0042 + 9, z * .0024 + 2), 1.3)) * sm(r, 560, 1000);
  const south = sm(A, 126, 158) * (1 - sm(A, 226, 256)), east = sm(A, 38, 58) * (1 - sm(A, 104, 122));
  y += south * (6 * sm(r, 90, 200) + 14 * sm(r, 200, 430) + (n - .35) * 26 * sm(r, 200, 420) + 62 * sm(r, 430, 950) * (.25 + 1.25 * n));
  y = mix(y, -14, east * sm(r + (noise(A * .3, 5) - .5) * 26, 212, 262));                       // the shore of Dublin Bay
  return Math.max(y, -14 + bump(x, z, 101, 296, 74, 33), -14 + bump(x, z, 117, 640, 150, 62), -4 + bump(x, z, 135, 700, 190, 82, 1.35));      // Killiney Hill, Bray Head, Great Sugar Loaf
}
function rawH(x, z) {
  if (z < 0 && Math.abs(x) < -z * 1.29 * HALF) return rawFront(x, z);
  const az = Math.atan2(x, -z), w = sm(Math.abs(az), EDGE, 1.02);
  return w <= 0 ? rawFront(x, z) : w >= 1 ? rawAround(x, z, az) : mix(rawFront(x, z), rawAround(x, z, az), w);
}
[[262, 122, 26], [300, 234, 34]].forEach(([a, r, w]) => PADS.push([...pol(a, r), w]));
PADS.forEach(p => { p[4] = p[3] || 0; p[3] = rawH(p[0], p[1]); });
const H = (x, z) => { let y = rawH(x, z); for (const [a, b, r, h, k] of PADS) { const q = Math.hypot(x - a, (z - b) * 1.3); if (q < r) y = mix(h + (b - z) * k, y, sm(q, r * .55, r)); } return y; };

// The road runs far back, between the fields and the city, and the traffic is slow: near, fast cars were unpleasant to watch
const roadCurve = new THREE.CatmullRomCurve3([[-135, -149], [-70, -147], [-15, -149], [38, -147], [85, -140], [130, -131], ...[[62, 178], [82, 166], [102, 160], [122, 158], [142, 160], [162, 165], [182, 168], [202, 166], [222, 166], [242, 172], [262, 180], [282, 189], [302, 197]].map(a => pol(...a))].map(p => V(p[0], 0, p[1])), true);
roadCurve.arcLengthDivisions = 1500; const RN = 900;      // a ring round the viewer: traffic never starts or ends in sight
const roadPts = roadCurve.getSpacedPoints(RN); roadPts.forEach(p => p.y = H(p.x, p.z) + .22);
const roadD = (x, z) => { let m = 1e9; for (let i = 0; i < roadPts.length; i += 3) { const p = roadPts[i], q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < m) m = q; } return Math.sqrt(m); };
const bogIn = (x, z) => Math.hypot((x + 45) / 25, (z + 118) / 16) + (noise(x * .22, z * .22) - .5) * .35;

// Fields are painted like an aerial photograph, once for the whole view and once sharper for the near land
const FA = .23, FW = 46, FD = 33, hedges = [], hedges2 = [];
const F2W = (u, v) => [u * Math.cos(FA) - v * Math.sin(FA), u * Math.sin(FA) + v * Math.cos(FA)];       // field axes -> x, distance
function paint(x0, d0, size, px, near, ring) {
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'), k = px / size;
  g.setTransform(k, 0, 0, k, -x0 * k, -d0 * k); g.fillStyle = '#5f8a35'; g.fillRect(x0, d0, size, size);
  const cols = ['#5c8f34', '#6a9a3a', '#4f8230', '#7aa23f', '#5f9238', '#86a548', '#548a3a', '#a09a55', '#6f9c3c'];
  for (let j = ring ? -38 : -14; j < (ring ? 38 : 32); j++) for (let i = ring ? -28 : -16; i < (ring ? 28 : 24); i++) {
    const mid = F2W((i + 1) * FW, (j + .5) * FD); if (ring && (mid[0] < x0 - 60 || mid[0] > x0 + size + 60 || mid[1] < d0 - 60 || mid[1] > d0 + size + 60)) continue;
    const o = h2(j, 3) * FW, P = [[i * FW + o, j * FD], [(i + 1) * FW + o, j * FD], [(i + 1) * FW + o, (j + 1) * FD], [i * FW + o, (j + 1) * FD]].map(p => F2W(...p));
    g.beginPath(); P.forEach((p, n) => n ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fillStyle = cols[Math.floor(h2(i, j) * cols.length)]; g.fill();
    if (h2(i + 9, j) > .45 && !(ring && Math.hypot(...mid) > 430)) { g.save(); g.clip(); g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,255,200,.10)';
      for (let s = 0; s < FW; s += 3.4) { g.beginPath(); g.moveTo(...F2W(i * FW + o + s, j * FD)); g.lineTo(...F2W(i * FW + o + s, (j + 1) * FD)); g.stroke(); } g.restore(); }
    g.lineWidth = 2; g.strokeStyle = 'rgba(38,58,24,.55)'; g.stroke();
    if (!near) (ring ? hedges2 : hedges).push([P[0], P[1]], [P[0], P[3]]);
  }
  const blob = (x, d, rx, ry, col, n = 34, w = .16) => { g.beginPath(); for (let a = 0; a < n; a++) { const q = a / n * 6.283, r = 1 + (h2(a, x) - .5) * w * 2; g.lineTo(x + Math.cos(q) * rx * r, d + Math.sin(q) * ry * r); } g.closePath(); g.fillStyle = col; g.fill(); };
  g.fillStyle = '#8b8d86'; g.fillRect(-260, 205, 420, 265);                                     // the city: streets, yards, small gardens and parks
  for (let i = 0; i < 1500; i++) blob(-260 + h2(i, 21) * 420, 206 + h2(i, 22) * 262, 1 + h2(i, 23) * 5, 1 + h2(i, 24) * 3, ['#6f8a4c', '#777a76', '#9a9b94', '#5f7f42', '#84867f'][i % 5], 7);
  // peatland: heather, bare peat, sphagnum
  blob(-45, 118, 27, 17.5, '#6d6a35'); blob(-45, 118, 24, 15, '#5a4a2c');
  for (let i = 0; i < 560; i++) { const a = h2(i, 1) * 6.28, r = Math.sqrt(h2(i, 2)); blob(-45 + Math.cos(a) * r * 24, 118 + Math.sin(a) * r * 15, .4 + h2(i, 3) * 1.9, .3 + h2(i, 4) * .9, ['#4a3a24', '#6d5a30', '#7a7a3a', '#3b2d1e', '#74506a', '#80743c'][i % 6], 9); }
  // landfill, yards
  blob(-72, 182, 19, 12, '#8a7a5c'); blob(-74, 179, 12, 7, '#6f6350');
  for (let i = 0; i < 260; i++) blob(-74 + (h2(i, 7) - .5) * 24, 179 + (h2(i, 8) - .5) * 13, .3 + h2(i, 9) * .5, .25, ['#d8d8d2', '#4b5a6b', '#a8543a', '#c9b25a', '#39423a'][i % 5], 6);
  blob(-150, 300, 30, 13, '#a5a096'); blob(-41, 168, 15, 5, '#8d9a64');
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const v2 = a => a.map(n => n.toFixed(1)).join(',');
// The ground: painted fields, sharper near the viewer, moor on high ground; "ring" adds what differs outside the northern view
function landM(farT, [fx, fd, fs], nearT, [nx, nd, ns], ring) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .35 });
  m.onBeforeCompile = s => { s.uniforms.fT = { value: farT }; s.uniforms.nT = { value: nearT };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform sampler2D fT,nT;${GN}`)
      .replace('#include <map_fragment>', `vec2 w=vec2(vW.x,-vW.z);vec2 wj=w+(vec2(vn(w*.6),vn(w*.6+9.))-.5)*1.4;float R=w.y;
        ${ring ? `float az=atan(w.x,w.y),A=mod(degrees(az)+360.,360.);R=mix(w.y,length(w),smoothstep(.665,1.02,abs(az)));` : ''}
        vec3 c=texture2D(fT,clamp((wj-vec2(${v2([fx, fd])}))/${fs.toFixed(1)},.002,.998)).rgb;
        vec2 nu=(w+(vec2(vn(w*1.5),vn(w*1.5+9.))-.5)*.5-vec2(${v2([nx, nd])}))/${ns.toFixed(1)};
        vec2 e=smoothstep(0.,.06,nu)*smoothstep(0.,.06,1.-nu);c=mix(c,texture2D(nT,nu).rgb,e.x*e.y);
        float nr=1.-smoothstep(60.,240.,R);
        ${ring ? `float su=smoothstep(136.,162.,A)*(1.-smoothstep(224.,248.,A));
        c=mix(c,mix(vec3(.15,.17,.06),vec3(.21,.13,.11),smoothstep(.3,.7,fb(w*.03))),su*smoothstep(170.,300.,R+40.*(fb(w*.02)-.5)));
        float hi=smoothstep(1.,9.,vW.y+5.*(fb(w*.06)-.5))*smoothstep(190.,240.,R)*(1.-smoothstep(150.,165.,A));      // heath, scrub and rock on the coastal hills
        c=mix(c,mix(mix(vec3(.07,.13,.035),vec3(.20,.20,.07),smoothstep(.3,.65,fb(w*.07))),vec3(.27,.25,.22),smoothstep(.55,.72,fb(w*.11+4.))),hi);
        c=mix(c,mix(vec3(.07,.05,.025),vec3(.19,.16,.06),fb(w*.6)),1.-smoothstep(.8,1.05,length((w-vec2(${v2([SB[0], -SB[1]])}))/vec2(25.,15.))+.5*(vn(w*.22)-.5)));` : ''}
        c*=.72+.56*fb(w*.12);c*=mix(1.,.62+.76*fb(w*vec2(1.6,1.1)),nr*.9);
        float mt=smoothstep(430.,800.,R)${ring ? '*(1.-hi)' : ''};c=mix(c,mix(vec3(.13,.20,.07),vec3(.20,.17,.08),fb(w*.018)),mt);
        c=mix(c,vec3(.42,.39,.31),smoothstep(-3.6,-5.,vW.y));
        diffuseColor.rgb=c;`); };
  m.customProgramCacheKey = () => 'land' + !!ring; return m;
}
const SB = pol(163, 122), farT = paint(-450, 0, 900, 2048, false), nearT = paint(-75, 25, 150, 2048, true);
{
  const N = 220, M = 240, pos = [], idx = [];
  for (let j = 0; j <= M; j++) { const d = 9 * Math.pow(1500 / 9, j / M); for (let i = 0; i <= N; i++) { const x = (i / N * 2 - 1) * 1.3 * HALF * d; pos.push(x, H(x, -d), -d); } }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = landM(farT, [-450, 0, 900], nearT, [-75, 25, 150]);
  const land = new THREE.Mesh(g, m); land.receiveShadow = true; scene.add(land);
}
/* sea */
{
  const m = new THREE.ShaderMaterial({ uniforms: { t: U.t, haze: { value: HAZE }, sun: { value: SUN } },
    vertexShader: `varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `uniform float t;uniform vec3 haze,sun;varying vec3 w;${GN}
    void main(){float d=length(w-cameraPosition);vec2 p=w.xz;
      float a=fb(p*vec2(.05,.16)+vec2(t*.12,t*.16)),b=fb(p*vec2(.16,.5)-vec2(t*.22,-t*.1));
      float r=a*.6+b*.4;vec3 c=mix(vec3(.035,.15,.23),vec3(.20,.40,.52),smoothstep(.3,.66,r));
      c+=smoothstep(.62,.72,r)*.30;c=mix(c,haze*.92,1.-exp(-pow(d*.0011,1.5)));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }` });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(3600, 4400).rotateX(-Math.PI / 2), m); s.position.set(900, -5, -380); scene.add(s);
}

/* ---------- helpers for modelled objects ---------- */
const mats = {}, newM = (c, r, m, o) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
const M = (c, r = .8, m = 0, o) => o ? newM(c, r, m, o) : (mats[[c, r, m]] ||= newM(c, r, m, {}));
function bake(g) {                                         // join the fixed parts of a model that share a material
  [...g.children].forEach(c => { if (c.isGroup) bake(c); }); const by = new Map();
  g.children.forEach(c => { if (c.isMesh && !beacons.includes(c)) by.set(c.material, [...(by.get(c.material) || []), c]); });
  by.forEach((l, m) => { if (l.length < 2) return; const G = l.map(c => { c.updateMatrix(); const q = (c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone()).applyMatrix4(c.matrix); Object.keys(q.attributes).forEach(k => { if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); }); q.clearGroups(); g.remove(c); return q; }); const o = new THREE.Mesh(mergeGeometries(G), m); o.castShadow = o.receiveShadow = l[0].castShadow; o.receiveShadow = true; g.add(o); });
}
const add = (p, g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
const box = (p, w, h, d, m, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z);
const cyl = (p, r1, r2, h, m, x, y, z, s = 20) => add(p, new THREE.CylinderGeometry(r1, r2, h, s), m, x, y + h / 2, z);
const tex = (w, h, f, rx = 1, ry = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t; };
const at = (x, z, s = 1, ry = 0) => { const g = new THREE.Group(); g.position.set(x, H(x, z), z); g.scale.setScalar(s); g.rotation.y = ry; scene.add(g); return g; };
const rod = (a, b, r) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), 5); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); const m = a.clone().add(b).multiplyScalar(.5); return g.translate(m.x, m.y, m.z); };
function lattice(h, w0, w1, n, r) {
  const G = [], c = (i, k) => { const w = mix(w0, w1, k / n) / 2; return V(i & 1 ? w : -w, h * k / n, i & 2 ? w : -w); }, E = [[0, 1], [1, 3], [3, 2], [2, 0]];
  for (let k = 0; k < n; k++) { for (let i = 0; i < 4; i++) G.push(rod(c(i, k), c(i, k + 1), r)); E.forEach(([a, b]) => { G.push(rod(c(a, k), c(b, k + 1), r * .55), rod(c(a, k + 1), c(b, k + 1), r * .55)); }); }
  return mergeGeometries(G);
}
const grime = (g, w, h, n) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(40,40,30,${Math.random() * .07})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, Math.random() * h * .6); } };
const cladding = c => tex(256, 128, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x + 4, 0, 2, h); } grime(g, w, h, 90); });

/* ---------- trees, hedges, grass ---------- */
const leafT = tex(128, 128, (g) => { for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 50, l = 175 + Math.random() * 80 | 0; g.save(); g.translate(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); g.rotate(Math.random() * 6.28); g.fillStyle = `rgb(${l},${l},${l})`; g.beginPath(); g.ellipse(0, 0, 9, 4.6, 0, 0, 6.3); g.fill(); g.restore(); } });
const keepNormal = (m, wind) => { m.onBeforeCompile = s => { s.uniforms.uT = U.t;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING\n vec3 ip=instanceMatrix[3].xyz; ${wind}\n #endif`);
  s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'); }; return m; };
const leafM = keepNormal(new THREE.MeshStandardMaterial({ map: leafT, alphaTest: .45, side: THREE.DoubleSide, vertexColors: true, roughness: .9, envMapIntensity: .3 }), 'transformed.x+=sin(uT*1.3+ip.x+position.y*.9)*.05*position.y;');
function foliage(blobs, n, size) {
  const G = [], q = new THREE.Quaternion(), e = new THREE.Euler(), tot = blobs.reduce((s, b) => s + b[3] ** 2, 0), top = Math.max(...blobs.map(b => b[1] + b[3])), bot = Math.min(...blobs.map(b => b[1] - b[3]));
  for (const [x, y, z, r] of blobs) for (let i = 0, k = Math.round(n * r * r / tot); i < k; i++) {
    const v = V(rr(-1, 1), rr(-1, 1), rr(-1, 1)); if (v.lengthSq() > 1 || v.lengthSq() < .3) { i--; continue; }
    const g = new THREE.PlaneGeometry(size, size); g.applyQuaternion(q.setFromEuler(e.set(rr(0, 6), rr(0, 6), rr(0, 6)))); g.translate(x + v.x * r, y + v.y * r * .85, z + v.z * r);
    const nn = v.clone().normalize().add(V(0, .35, 0)).normalize(), s = mix(.62, 1.35, (y + v.y * r - bot) / (top - bot)) * mix(.75, 1, v.length()) * rr(.85, 1.15), N = [], C = [];
    for (let a = 0; a < 4; a++) { N.push(nn.x, nn.y, nn.z); C.push(s, s, s); }
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.push(g);
  }
  return mergeGeometries(G);
}
const dummy = new THREE.Object3D(), col = new THREE.Color();
function plant(geo, mat, list, shadow) { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((l, i) => { dummy.position.set(l[0], H(l[0], l[1]) + (l[4] || 0), l[1]); dummy.rotation.set(0, l[3] || 0, 0); dummy.scale.setScalar(l[2]); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (l[5]) m.setColorAt(i, col.set(l[5])); }); m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m; }
const clear = (x, z) => roadD(x, z) > 5 && bogIn(x, z) > 1.25 && (z > -196 || x < z * -HALF * -.62) && Math.hypot((x + 150) / 32, (z + 300) / 16) > 1 && Math.hypot((x + 41) / 17, (z + 168) / 8) > 1 && !(z < -122 && x > -28 && x < 100) && Math.hypot((x + 72) / 23, (z + 182) / 17) > 1 && H(x, z) > -2.4 && !(z > -108 && z < -72 && x < -14 && x > -76);
let veg; const greens = ['#5f8f36', '#6f9c3c', '#50822f', '#7f9f42', '#648f3e'];
{
  const treeG = [[[0, 5.2, 0, 2.3], [1.5, 4.3, .4, 1.6], [-1.5, 4.4, -.3, 1.7], [.2, 4.2, 1.3, 1.5], [.3, 6.6, -.2, 1.4]], [[0, 4.8, 0, 2], [.9, 5.9, 0, 1.6], [-1, 5.7, .3, 1.5], [0, 7.2, 0, 1.3], [-1.7, 4, 0, 1.2], [1.9, 4.2, .2, 1.3]]].map(b => foliage(b, 380, 1.15));
  const lists = [[], []], put = (x, z, s) => clear(x, z) && lists[rnd() < .5 ? 0 : 1].push([x, z, s, rr(0, 6), 0, greens[rnd() * 5 | 0]]);
  for (const [a, b] of hedges) if (h2(a[0], a[1]) > .3) for (let i = 0; i < 3; i++) { const t = rnd(), x = mix(a[0], b[0], t), d = mix(a[1], b[1], t); if (d > 92 && !(d < 190 && x > -8 && x < 84) && d < 420 && Math.abs(x) < d * .8 && rnd() < .42) put(x, -d, rr(.7, 1.25)); }
  [[46, -76, 1.1], [50, -73, .9], [-24, -139, .9], [84, -138, 1], [90, -139, 1.1]].forEach(t => put(...t));
  const trunk = mergeGeometries([new THREE.CylinderGeometry(.16, .3, 4.4, 7).translate(0, 2.2, 0), rod(V(0, 2.6, 0), V(1.4, 4.2, .3), .09), rod(V(0, 2.8, 0), V(-1.4, 4.4, -.2), .09)]);
  const nf = (l, f) => { const a = l.filter(q => q[1] > -185), b = l.filter(q => q[1] <= -185); if (a.length) f(a, true); if (b.length) f(b, false); };
  lists.forEach((l, i) => { nf(l, (q, s) => plant(treeG[i], leafM, q, s)); plant(trunk, M('#5a4a3a', 1), l.map(q => q.slice(0, 5)), false); });
  const bushG = foliage([[0, .7, 0, .95], [.9, .6, .2, .75], [-.9, .6, -.1, .8]], 44, .85), B = [];
  for (const [a, b] of hedges) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s < L; s += 2.1) { const x = mix(a[0], b[0], s / L), d = mix(a[1], b[1], s / L); if (d > 78 && d < 330 && Math.abs(x) < d * .72 && rnd() > .08 && clear(x, -d)) B.push([x + rr(-.3, .3), -d, rr(.75, 1.25), rr(0, 6), -.15, greens[rnd() * 5 | 0]]); } }
  nf(B, (q, s) => plant(bushG, leafM, q, s));

  // grass tufts bending in the wind
  const gp = [], gc = []; for (let i = 0; i < 9; i++) { const a = rr(0, 6.3), r = rr(0, .3), x = Math.cos(a) * r, z = Math.sin(a) * r, hh = rr(.22, .5), w = .022, b = rr(0, 6.3), lx = rr(-.14, .14); gp.push(x - Math.cos(b) * w, 0, z - Math.sin(b) * w, x + Math.cos(b) * w, 0, z + Math.sin(b) * w, x + lx, hh, z + rr(-.1, .1)); gc.push(.5, .5, .45, .5, .5, .45, 1.35, 1.35, 1.1); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(gp.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const gm = keepNormal(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .9, envMapIntensity: .3 }), 'float g=sin(uT*1.7+ip.x*.35+ip.z*.2)*.5+sin(uT*3.1+ip.x*1.1)*.25;transformed.x+=(g*.16+.06)*position.y*2.;');
  const T = [], FL = []; while (T.length < 19000) { const d = 23 + 63 * Math.pow(rnd(), 1.05), x = rr(-1, 1) * d * .74, z = -d; if (roadD(x, z) < 3 || bogIn(x, z) < 1) continue; T.push([x, z, rr(.6, 1.25) * mix(1, 1.4, noise(x * .3, z * .3)), rr(0, 6), 0, ['#5f8f33', '#6f9c38', '#517f2d', '#88a344', '#648f3a'][rnd() * 5 | 0]]); if (rnd() < .05 && noise(x * .15, z * .15) > .5) FL.push([x, z, rr(.7, 1.2), 0, .4, rnd() < .55 ? '#f7f4e6' : '#f2cf3a']); }
  plant(gg, gm, T, false); plant(new THREE.IcosahedronGeometry(.065, 0), M('#fff', .8), FL, false);
  veg = { treeG, trunk, bushG, gg, gm };
  // bog: heather and rushes, cotton grass
  const R = [], C = []; for (let i = 0; i < 2100; i++) { const x = -45 + rr(-26, 26), z = -118 + rr(-17, 17), b = bogIn(x, z); if (b > 1.05) continue; if (rnd() < .93) R.push([x, z, rr(.8, 1.7), rr(0, 6), 0, ['#7a6a34', '#8b7f42', '#6d4a5c', '#5f6a30'][rnd() * 4 | 0]]); else C.push([x, z, rr(.9, 1.7), 0, .5, '#fbfaf4']); }
  plant(gg, gm, R, false); plant(new THREE.IcosahedronGeometry(.09, 1), M('#fff', 1), C, false);
}

/* ---------- gas sources: position, velocity, look ---------- */
const S = [];   // {sector, pos, vel, gas share, n, life, size, rise, wind, spread}
const src = (sector, gas, n, life, size, rise, spread, pos, wind = 1) => { const s = { sector, gas, n, life, size, rise, spread, wind, pos: pos || V(0, 0, 0), vel: V(0, 0, 0), boost: 0 }; S.push(s); return s; };

/* ---------- peatland pools ---------- */
{
  const wm = M('#141c1e', .16, 0, { envMapIntensity: .55 });
  [[-53, -112, 5.6, 2.3], [-35, -115, 5, 2.1], [-46, -121, 6, 2.2], [-58, -123, 3.8, 1.6], [-31, -124, 3.8, 1.6]].forEach(([x, z, a, b], i) => {
    const s = new THREE.Shape(); for (let k = 0; k <= 26; k++) { const q = k / 26 * 6.2832, r = 1 + Math.sin(q * 3 + i) * .13 + Math.sin(q * 5 + i * 2) * .07; s[k ? 'lineTo' : 'moveTo'](Math.cos(q) * a * r, Math.sin(q) * b * r); }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), wm); m.position.set(x, H(x, z) + .16, z); m.rotation.x = .1; m.receiveShadow = true; scene.add(m);
    if (i < 4) src('peat', 1, 16, 15, 1.5, 3, a * .7, V(x, H(x, z) + .3, z));
  });
  const turf = M('#33241a', 1), g = new THREE.BoxGeometry(.5, .13, .16);       // footed turf, drying
  for (let i = 0; i < 9; i++) { const p = at(-47 + (i % 5) * 2.1 + rr(-.3, .3), -106 - (i / 5 | 0) * 2, 1.5); for (let k = 0; k < 6; k++) { const t = add(p, g, turf, Math.cos(k) * .2, .22, Math.sin(k) * .2); t.rotation.set(0, k, 1.05); } }
}

/* ---------- cattle: smooth bodies from blended volumes (surface nets) ---------- */
function solid(prims, k, lo, hi, cell) {
  const f = (x, y, z) => { let d = 9; for (const p of prims) { let e; const [ax, ay, az, bx, by, bz, r1, r2] = p, dx = bx - ax, dy = by - ay, dz = bz - az, l = dx * dx + dy * dy + dz * dz, t = l ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l)) : 0, sq = p[8] || 1;
    e = Math.hypot(x - ax - dx * t, y - ay - dy * t, (z - az - dz * t) / sq) - mix(r1, r2, t); const h = Math.max(0, k - Math.abs(d - e)) / k; d = Math.min(d, e) - h * h * k * .25; } return d; };
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), I = (a, b, c) => a + n[0] * (b + n[1] * c), F = new Float32Array(n[0] * n[1] * n[2]);
  for (let c = 0; c < n[2]; c++) for (let b = 0; b < n[1]; b++) for (let a = 0; a < n[0]; a++) F[I(a, b, c)] = f(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell);
  const id = new Int32Array(F.length).fill(-1), P = [], X = [];
  for (let c = 0; c < n[2] - 1; c++) for (let b = 0; b < n[1] - 1; b++) for (let a = 0; a < n[0] - 1; a++) {
    let s = [0, 0, 0], m = 0; const v = q => F[I(a + (q & 1), b + (q >> 1 & 1), c + (q >> 2))];
    for (let q = 0; q < 8; q++) for (let ax = 0; ax < 3; ax++) { if (q >> ax & 1) continue; const u = v(q), w = v(q | 1 << ax); if (u < 0 === w < 0) continue; const t = u / (u - w); for (let i = 0; i < 3; i++) s[i] += (q >> i & 1) + (i === ax ? t : 0); m++; }
    if (m) { id[I(a, b, c)] = P.length / 3; P.push(lo[0] + (a + s[0] / m) * cell, lo[1] + (b + s[1] / m) * cell, lo[2] + (c + s[2] / m) * cell); }
  }
  for (let c = 1; c < n[2] - 1; c++) for (let b = 1; b < n[1] - 1; b++) for (let a = 1; a < n[0] - 1; a++) { const o = F[I(a, b, c)] < 0;
    [[1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 1, 0, 0, 0, 1, 1, 0, 0], [0, 0, 1, 1, 0, 0, 0, 1, 0]].forEach(([x, y, z, u, v, w, r, s, t]) => { if (o === F[I(a + x, b + y, c + z)] < 0) return;
      const A = id[I(a, b, c)], B = id[I(a - u, b - v, c - w)], C = id[I(a - u - r, b - v - s, c - w - t)], D = id[I(a - r, b - s, c - t)]; if (o) X.push(A, B, C, A, C, D); else X.push(A, C, B, A, D, C); }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(X); g.computeVertexNormals(); return g;
}
const paintG = (g, f) => { const c = g.clone(), p = c.attributes.position, a = []; for (let i = 0; i < p.count; i++) { col.set(f(p.getX(i), p.getY(i), p.getZ(i))); a.push(col.r, col.g, col.b); } c.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return c; };
const cows = [];
{
  const body = solid([[-.72, 1.17, 0, .62, 1.13, 0, .40, .41, .86], [-.35, .98, 0, .35, .96, 0, .37, .38, .95], [-.78, 1.3, 0, -.6, 1.33, 0, .25, .24, 1.15], [.62, 1.02, 0, .72, 1.2, 0, .37, .32, .8], [-.72, .95, .2, -.68, .75, .2, .2, .14], [-.72, .95, -.2, -.68, .75, -.2, .2, .14], [.58, .85, .17, .58, .72, .17, .17, .13], [.58, .85, -.17, .58, .72, -.17, .17, .13], [-.42, .68, 0, -.4, .6, 0, .16, .13]], .16, [-1.3, .35, -.65], [1.25, 1.75, .65], .055);
  const head = solid([[-.12, -.05, 0, .42, .2, 0, .29, .17, .7], [.45, .24, 0, .82, .0, 0, .15, .095], [.8, .02, 0, .87, -.03, 0, .095, .09, 1.15], [.45, .3, .12, .4, .36, .36, .045, .06], [.45, .3, -.12, .4, .36, -.36, .045, .06]], .09, [-.5, -.45, -.5], [1.05, .55, .5], .038);
  const leg = solid([[0, .1, 0, .02, -.36, 0, .13, .072], [.02, -.36, 0, 0, -.68, 0, .066, .05], [0, -.68, 0, .03, -.78, 0, .06, .068]], .05, [-.25, -.95, -.25], [.25, .35, .25], .036);
  const cm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, envMapIntensity: .5 }), eye = M('#0d0b0a', .15), hoofT = '#2c2620';
  const spots = [[-27, -53, 1, 1], [-19.5, -50, 1.08, -1], [-3, -56.5, 1, 1], [-31.5, -62, 1.05, 1], [4.5, -60, .95, -1], [-10.5, -52.5, 1, -1], ...[[57, 58, 1, 1], [71, 55, .98, -1], [250, 57, 1.05, 1], [262, 61, 1, -1], [274, 55, 1, 1], [287, 61, 1.05, -1]].map(([a, r, s, d]) => [...pol(a, r), s, d, a])];
  spots.forEach(([x, z, s, dir, a = 0], i) => {
    const brown = i % 3 === 2, dk = brown ? '#6e3216' : '#17130f', wh = brown ? '#7f3f1d' : '#ece6d8', pat = (a, b, c) => fbm(a * 1.5 + i * 7.3, b * 1.7 + (c > 0 ? 3 : 0)) > .48;
    const g = at(x, z, 1.35 * s, (dir > 0 ? 0 : Math.PI) + rr(-.5, .5) - a * D2);
    add(g, paintG(body, (a, b, c) => b < .62 && a < -.2 && Math.abs(c) < .16 ? '#d9a08c' : pat(a, b, c) ? dk : wh), cm);
    const hd = new THREE.Group(); hd.position.set(.82, 1.2, 0); g.add(hd);
    add(hd, paintG(head, (a, b, c) => a > .78 ? (brown ? '#d9b08e' : '#5b4a44') : a > .4 && Math.abs(c) < .05 && b > .02 ? '#ece6d8' : a < .1 ? (pat(a + .8, b + 1.2, c) ? dk : wh) : dk), cm);
    [-1, 1].forEach(q => add(hd, new THREE.SphereGeometry(.028, 8, 6), eye, .56, .235, q * .125));
    const legs = [[-.7, .17], [-.7, -.17], [.6, .16], [.6, -.16]].map(([a, b]) => { const l = add(g, paintG(leg, (p, q) => q < -.71 ? hoofT : q < -.25 ? (brown ? '#8a4a24' : '#ece6d8') : pat(a, .9, b) ? dk : wh), cm, a, .8, b); return l; });
    const tail = new THREE.Group(); tail.position.set(-1.1, 1.38, 0); g.add(tail); add(tail, new THREE.CylinderGeometry(.03, .018, .85, 6), M(brown ? dk : wh), -.04, -.42, 0); add(tail, new THREE.SphereGeometry(.06, 8, 6).scale(1, 2, 1), M(dk), -.04, -.88, 0);
    cows.push({ g, hd, legs, tail, ph: i * 2.7, x0: x, z0: z, yaw: g.rotation.y, src: src('agri', 1, 22, 11, .95, 2.6, .2), hop: 0, hy: 1.2, dy: .06 });
  });
  // sheep, on the hillside to the south
  const fleece = solid([[-.42, .74, 0, .38, .74, 0, .34, .32, .95], [-.5, .84, 0, -.42, .84, 0, .28, .27], [.34, .86, 0, .48, .94, 0, .22, .17]], .14, [-1, .25, -.6], [1, 1.35, .6], .06), face = solid([[0, .03, 0, .3, -.07, 0, .125, .075]], .05, [-.25, -.3, -.25], [.5, .3, .25], .035), sl = new THREE.CylinderGeometry(.045, .035, .52, 7).translate(0, -.24, 0), wool = M('#eee7d6', 1), dark = M('#2b2622', .9);
  [[104, 57], [118, 60], [147, 54], [157, 61], [168, 55], [180, 60], [192, 54], [205, 61], [218, 55], [231, 60]].forEach(([a, r], i) => { const [x, z] = pol(a, r), g = at(x, z, 1.25, (i % 2) * Math.PI + rr(-.5, .5) - a * D2); add(g, fleece, wool);
    const hd = new THREE.Group(); g.add(hd); hd.position.set(.6, 1, 0); add(hd, face, dark); [-1, 1].forEach(q => add(hd, new THREE.SphereGeometry(.05, 8, 6).scale(1, .5, 1.7), dark, .02, .08, q * .14)); const legs = [[-.38, .15], [-.38, -.15], [.36, .14], [.36, -.14]].map(([p, q]) => add(g, sl, dark, p, .52, q)), tail = new THREE.Group(); g.add(tail);
    cows.push({ g, hd, legs, tail, ph: i * 1.9 + .7, x0: x, z0: z, yaw: g.rotation.y, src: i % 2 ? null : src('agri', 1, 14, 11, .8, 2.4, .2), hop: 0, hy: 1, dy: .36 }); });
}

/* ---------- tractor spreading slurry ---------- */
const wheel = (p, r, w, x, y, z, hub = '#d9d9d9') => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); const a = add(g, new THREE.CylinderGeometry(r, r, w, 22).rotateX(Math.PI / 2), M('#1c1c1c', .95)); add(g, new THREE.CylinderGeometry(r * .56, r * .56, w * 1.06, 8).rotateX(Math.PI / 2), M(hub, .5, .4)); return g; };
const tractor = at(-12, -112, 1.15); const tw = [];
{ const red = M('#b3261c', .35, .1), dk = M('#2a2c2e', .6), gl = M('#22333c', .08, .3);
  add(tractor, new RoundedBoxGeometry(1.9, .75, .85, 3, .12), red, 1.15, 1.25, 0); box(tractor, 2.6, .35, .5, dk, .6, .7, 0); add(tractor, new RoundedBoxGeometry(1.25, 1.25, 1.25, 2, .08), gl, -.4, 2.05, 0); add(tractor, new RoundedBoxGeometry(1.45, .13, 1.4, 2, .05), red, -.4, 2.72, 0); cyl(tractor, .05, .05, .9, dk, .9, 1.6, .35);
  [-1, 1].forEach(s => { tw.push([wheel(tractor, .88, .42, -.55, .88, s * .85, '#d8b13a'), .88], [wheel(tractor, .55, .32, 1.7, .55, s * .75, '#d8b13a'), .55]); const f = add(tractor, new THREE.CylinderGeometry(1, 1, .45, 18, 1, false, -.2, 2).rotateX(Math.PI / 2), red, -.55, .9, s * .86); f.scale.set(1.02, 1.02, 1); tw.push([wheel(tractor, .62, .4, -4.1, .62, s * .85), .62]); });
  add(tractor, new THREE.CapsuleGeometry(.85, 2.6, 8, 20).rotateZ(Math.PI / 2), M('#8f9a9c', .4, .6), -4, 1.65, 0); box(tractor, 3, .12, .12, dk, -1.6, .8, 0); }
const soil = src('agri', 2, 60, 14, 1.9, 2.6, 2); src('agri', 2, 34, 16, 1.3, 2.2, 13, V(-14, H(-14, -52) + .3, -52));

/* ---------- Poolbeg: the two landmark chimneys (out of use), the gas-fired station and the waste-to-energy plant ---------- */
const beacons = [], rotors = [], POOL = V(90, 0, -290);
{ const p = at(POOL.x, POOL.z), a = cladding('#a9b4ba'), A = M('#fff', .7, .1, { map: a }), dk = M('#4d565c', .8), con = M('#b9b4a8', .9), steel = M('#c3cbd0', .35, .6); a.repeat.set(3, 1);
  const st = tex(32, 512, (g, w, h) => { g.fillStyle = '#c9c2b4'; g.fillRect(0, 0, w, h); for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? '#efe9de' : '#b83a2c'; g.fillRect(0, i * 36, w, 36); } grime(g, w, h, 40); });
  [[-4, 2], [6, -2]].forEach(([x, z]) => { cyl(p, 1.05, 1.75, 37, M('#fff', .85, 0, { map: st }), x, 0, z, 28); cyl(p, .8, .8, .3, M('#222'), x, 36.9, z); beacons.push(add(p, new THREE.SphereGeometry(.3, 8, 8), new THREE.MeshBasicMaterial({ color: '#ff3a26' }), x + 1.2, 36.4, z + .8)); });
  box(p, 15, 7, 8, con, 0, 0, -6); box(p, 9, 9, 7, A, 17, 0, 0); box(p, 7, 5.5, 8, A, 25, 0, 1); box(p, 9.3, .4, 7.3, dk, 17, 9, 0);
  [[14.5, 13.5], [19.5, 13.5]].forEach(([x, h]) => { cyl(p, .7, .8, h, steel, x, 0, -4.5, 20); p.updateMatrixWorld(); src('energy', 0, 75, 11.5, 5.4, 3.5, .4, p.localToWorld(V(x, h + .4, -4.5)), 2); });
  const w = add(p, new THREE.CylinderGeometry(7, 7, 13, 32, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), M('#aeb9c0', .28, .65), -19, 0, 2); w.scale.y = 1.15; [-1, 1].forEach(s => cyl(p, .6, .6, 15, steel, -19 + s * 1.6, 0, -5, 16)); p.updateMatrixWorld(); src('energy', 0, 40, 10, 4, 3, .4, p.localToWorld(V(-19, 15.4, -5)), 2);
  for (let i = 0; i < 4; i++) cyl(p, 2.4, 2.4, 3, M('#e4e4de', .7), 33 + i * 5.4 - 5, 0, 5 + (i % 2) * 2, 24);
  for (let i = 0; i < 3; i++) { const x = -108 - i * 40, q = at(x, -226 - i * 26, 1); add(q, lattice(17, 3, .7, 7, .1), dk); [11.5, 14.5].forEach(y => box(q, .2, .2, 8, dk, 0, y, 0)); }
}

/* ---------- the city: streets of brick houses, offices, and the landmarks ---------- */
let kit; const boats = [], LAND = [];                                                               // [name, position, radius, height]: named when pointed at
{ const win = (wall, glass, nx, ny, frame) => tex(128, 128, (g, w, h) => { g.fillStyle = wall; g.fillRect(0, 0, w, h); grime(g, w, h, 30); const a = w / nx, b = h / ny; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { g.fillStyle = frame; g.fillRect(i * a + a * .2, j * b + b * .2, a * .6, b * .62); g.fillStyle = h2(i + j * 7, nx) > .75 ? '#8fa3b0' : glass; g.fillRect(i * a + a * .26, j * b + b * .25, a * .48, b * .52); } });
  const flat = o => { const g = o.index ? o.toNonIndexed() : o; g.clearGroups(); return g; };
  const wallG = flat(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0)), rs = new THREE.Shape(); rs.moveTo(-.55, 0); rs.lineTo(0, .42); rs.lineTo(.55, 0);
  const roofG = flat(new THREE.ExtrudeGeometry(rs, { depth: 1.02, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-.51, 1, 0)), capG = flat(new THREE.BoxGeometry(1.02, .06, 1.02).translate(0, 1.02, 0));
  const W = [[], [], []], brick = ['#a8644c', '#94543f', '#b98269', '#c9b9a2', '#d9d2c4', '#8c5a49', '#b0a08c'], office = ['#c9ccca', '#a9b0b2', '#d8d2c6', '#93a0a6'];
  const keep = [[-22, -322, 9], [-8, -290, 10], [8, -282, 17], [54, -282, 14]];
  for (let d = 222; d < 470; d += 6.6) for (let x = -d * .62; x < Math.min(d * .24, 92); x += 6.6) {
    const X = x + rr(-1.4, 1.4), Z = -d + rr(-1.2, 1.2), y = H(X, Z); if (y < -3.7 || (X > -60 && d < 268) || keep.some(k => Math.hypot(X - k[0], Z - k[1]) < k[2]) || Math.hypot((X + 150) / 34, (Z + 300) / 19) < 1 || rnd() < .12) continue;
    const core = Math.exp(-(((X - 8) / 60) ** 2) - ((Z + 300) / 60) ** 2), tall = rnd() < .1 + core * .4, yaw = .25 + Math.round(rnd()) * Math.PI / 2 + rr(-.08, .08);
    if (tall) W[rnd() < .4 + core * .25 ? 2 : 1].push([X, y, Z, rr(4.2, 6.4), rr(4.5, 7) + core * rr(1, 6), rr(4, 6), yaw, office[rnd() * 4 | 0]]); else W[0].push([X, y, Z, rr(5, 7.6), rr(2.6, 4.2), rr(3.6, 4.8), yaw, brick[rnd() * 7 | 0]]);
  }
  const put = (g, m, L, tint) => { const o = new THREE.InstancedMesh(g, m, L.length); L.forEach((l, i) => { dummy.position.set(l[0], l[1] - .3, l[2]); dummy.rotation.set(0, l[6], 0); dummy.scale.set(l[3], l[4], l[5]); dummy.updateMatrix(); o.setMatrixAt(i, dummy.matrix); o.setColorAt(i, col.set(tint ? tint[i % tint.length] : l[7])); }); o.receiveShadow = true; scene.add(o); };
  kit = { win, wallG, roofG, brick, put };
  put(wallG, M('#fff', .9, 0, { map: win('#ffffff', '#3c464d', 4, 2, '#f4f1ea') }), W[0]); put(roofG, M('#fff', .85), W[0], ['#565d66', '#4a5058', '#6b6058', '#5d646b']);
  put(wallG, M('#fff', .8, 0, { map: win('#ffffff', '#46545e', 5, 5, '#dfe3e4') }), W[1]); put(capG, M('#7d8282', .9), W[1], ['#8a8f8f', '#737878']);
  put(wallG, M('#fff', .18, .45, { map: win('#7e97a6', '#4f7088', 6, 6, '#9db6c4'), envMapIntensity: 1.3 }), W[2]); put(capG, M('#7d8282', .9), W[2], ['#8a8f8f', '#737878']);
  // Street and garden trees
  const T = []; for (let i = 0; i < 260; i++) { const d = rr(212, 440), x = rr(-d * .6, Math.min(d * .24, 85)); if (H(x, -d) > -3.6 && !(x > -60 && d < 268)) T.push([x, -d, rr(.55, .95), rr(0, 6), -.5, greens[rnd() * 5 | 0]]); }
  plant(foliage([[0, 4, 0, 2.4], [1.2, 3.4, 0, 1.7], [-1.2, 3.5, .3, 1.7]], 90, 1.6), leafM, T, false);

  const stone = M('#d9d4c6', .9), white = M('#f2f3f1', .5, .1), steel = M('#c9d1d6', .22, .75, { envMapIntensity: 1.5 }), glassy = M('#6f93a8', .1, .5, { envMapIntensity: 1.6 }), copper = M('#5f9f88', .7), dk = M('#4d565c', .8);
  const mark = (name, g, r, h) => LAND.push([name, g.position, r, h]);
  { const p = at(-22, -322); cyl(p, .1, .75, 34, steel, 0, 0, 0, 16); mark('The Spire', p, 4, 14); }
  { const p = at(-8, -290, 1, .25); box(p, 5, 17, 5, M('#fff', .5, .2, { map: win('#c7ced0', '#5d7c8c', 6, 14, '#dfe6e6') }), 0, 0, 0); for (let i = 0; i < 4; i++) add(p, new THREE.CylinderGeometry(.75, .75, 5.8, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), copper, -1.9 + i * 1.27, 17, 0); mark('Liberty Hall', p, 5, 9); }
  { const p = at(8, -280, 1, .12); box(p, 25, 4.2, 5, M('#fff', .9, 0, { map: win('#dcd7c9', '#5b6266', 14, 2, '#c9c3b3') }), 0, 0, 0); box(p, 25.6, .4, 5.5, stone, 0, 4.2, 0); [-11, 0, 11].forEach(x => box(p, 4, 5, 6, stone, x, 0, .3)); for (let i = 0; i < 6; i++) cyl(p, .22, .25, 4.2, white, -1.6 + i * .64, 0, 3.6, 10);
    cyl(p, 1.7, 1.9, 2.6, stone, 0, 5, 0, 20); for (let i = 0; i < 10; i++) cyl(p, .13, .13, 2, white, Math.cos(i * .628) * 2, 5.4, Math.sin(i * .628) * 2, 6); add(p, new THREE.SphereGeometry(1.75, 20, 12, 0, 6.3, 0, 1.6), copper, 0, 7.6, 0).scale.y = 1.25; cyl(p, .1, .25, 1.6, stone, 0, 9.7, 0, 8); mark('The Custom House', p, 11, 4); }
  { const p = at(54, -281, 1, -.12); box(p, 17, 10, 8, M('#cfc9bb', .85), 0, 0, -1); box(p, 17.4, .5, 8.4, dk, 0, 10, -1); const c = add(p, new THREE.CylinderGeometry(3.7, 3.7, 14, 36), M('#fff', .08, .5, { map: win('#a7bfcb', '#7fa5b8', 14, 9, '#c3d6de'), envMapIntensity: 1.6 }), 0, 5.6, 3.4); c.rotation.x = .3; mark('Convention Centre Dublin', p, 9, 6); }
  // Samuel Beckett Bridge: a leaning curved pylon with its fan of cables, like a harp lying on its edge
  { const p = new THREE.Group(); p.position.set(16, -3, -242); p.rotation.y = .42; scene.add(p); box(p, 54, .55, 5, white, 0, 0, 0); [-14, 15].forEach(x => box(p, 1.6, 5, 4, stone, x, -5, 0));
    const c = new THREE.QuadraticBezierCurve3(V(12, 0, 0), V(12.5, 12, 0), V(23, 19, 0)); const tube = new THREE.TubeGeometry(c, 24, .62, 10); add(p, tube, white); const C = [];
    for (let i = 0; i < 22; i++) { const q = c.getPoint(.28 + .7 * i / 21); C.push(rod(q, V(8 - i * 1.55, .5, (i % 2 ? 1 : -1) * .9), .07)); } for (let i = 0; i < 4; i++) C.push(rod(c.getPoint(.7 + i * .1), V(24.5 + i * .6, .5, i % 2 ? 1 : -1), .13)); add(p, mergeGeometries(C), white); mark('Samuel Beckett Bridge', p, 17, 7); }
  // Aviva Stadium: a glass bowl whose rim dips at the north end
  { const p = at(59, -206, 1, .3), P = [], X = [], n = 64, m = 10; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = i / n * 6.2832, k = j / m, rim = 6.2 + 2.6 * Math.cos(2 * a) - 1.6 * Math.sin(a), o = Math.sin(k * Math.PI * .62), rad = k < .62 ? 1 + .05 * Math.sin(k * 5) : 1.05 - (k - .62) * 1.0; P.push(Math.cos(a) * 12 * rad, Math.min(1, k * 1.25) ** .8 * rim + (k > .8 ? (k - .8) * 2.5 : 0) + o * .2, Math.sin(a) * 9 * rad); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; X.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap((_, i) => i % 3 ? [] : [(i / 3 % (n + 1)) / n, Math.floor(i / 3 / (n + 1)) / m]), 2)); g.setIndex(X); g.computeVertexNormals();
    add(p, g, M('#fff', .16, .45, { side: THREE.DoubleSide, envMapIntensity: 1.5, map: tex(512, 128, (c, w, h) => { c.fillStyle = '#b9cfda'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { c.fillStyle = 'rgba(70,105,125,.5)'; c.fillRect(x, 0, 2, h); } for (let y = 0; y < h; y += 13) { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(0, y, w, 2); } }) })); mark('Aviva Stadium', p, 11, 4); }
  // Dublin Port: ship-to-shore cranes and containers; the ferry crosses the bay
  { const cc = ['#b0402f', '#2f6b9a', '#d8d6cf', '#3d8a5a', '#d08a2c', '#6b4a7a']; [[58, -306, '#c4482f'], [68, -309, '#2f6fa3'], [47, -312, '#c4482f']].forEach(([x, z, c]) => { const p = at(x, z, 1, .35), m = M(c, .5, .2); [-2, 2].forEach(a => [-2, 2].forEach(b => box(p, .5, 12, .5, m, a, 0, b))); [4, 11.6].forEach(y => [-2, 2].forEach(b => box(p, 4.5, .5, .5, m, 0, y, b))); box(p, 22, .7, 1.2, m, 4, 12, 0); box(p, 2, 1.6, 2, M('#e9e9e4'), -3, 12.6, 0); add(p, mergeGeometries([rod(V(0, 12, 0), V(1, 18, 0), .28), rod(V(1, 18, 0), V(14, 12.6, 0), .12), rod(V(1, 18, 0), V(-6, 12.6, 0), .12)]), m); mark('Dublin Port', p, 6, 7); });
    const L = [[], [], [], [], [], []], g = new THREE.BoxGeometry(3.4, 1.3, 1.3); for (let i = 0; i < 110; i++) { const x = 46 + (i % 11) * 3.7, z = -299 - (i / 11 | 0) % 5 * 1.6, k = i / 55 | 0; if (rnd() < .2) continue; L[rnd() * 6 | 0].push(g.clone().translate(x, H(x, z) + .65 + k * 1.3, z)); } L.forEach((l, i) => l.length && add(scene, mergeGeometries(l), M(cc[i], .7))); }
}
const ferry = new THREE.Group(); scene.add(ferry);
{ const w = M('#f5f6f5', .5), b = M('#1f4e86', .5), k = M('#2a3a44', .3); const s = new THREE.Shape(); [[-11, 0], [9.5, 0], [12.5, 2.6], [-11.4, 2.6]].forEach((q, i) => s[i ? 'lineTo' : 'moveTo'](...q)); add(ferry, new THREE.ExtrudeGeometry(s, { depth: 5, bevelEnabled: false }).translate(0, 0, -2.5), b); box(ferry, 20, 1.8, 4.8, w, -1, 2.6, 0); box(ferry, 16, 1.6, 4.4, w, -1.5, 4.4, 0); box(ferry, 4, 1.4, 4.6, w, 5, 6, 0); [3.3, 5].forEach(y => box(ferry, 14, .45, 4.95, k, -1.5, y, 0)); box(ferry, 2.4, 2.6, 2, b, -5, 6, 0); }
const ferrySrc = src('transport', 0, 34, 10, 3, 2.4, .2);

/* ---------- homes and a hay barn ---------- */
{ const slate = M('#fff', .85, 0, { map: tex(128, 128, (g, w, h) => { g.fillStyle = '#4a525b'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 12) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},${Math.random() * .16})`; g.fillRect(x + (y / 8 % 2) * 6, y, 11, 7); } }, .25, .25) }), win = M('#26343d', .1, .4), wt = M('#f7f6f1', .8);
  const house = (x, z, w, h, d, c, dc, ry) => { const p = at(x, z, .93, ry); box(p, w, h, d, M(c, .95), 0, 0, 0); const s = new THREE.Shape(); s.moveTo(-d / 2 - .3, 0); s.lineTo(0, d * .42); s.lineTo(d / 2 + .3, 0); add(p, new THREE.ExtrudeGeometry(s, { depth: w + .5, bevelEnabled: false }).rotateY(Math.PI / 2), slate, -w / 2 - .25, h, 0);
    const n = Math.floor(w / 1.7), fl = h > 4 ? [1, 3.4] : [1.1]; fl.forEach((y, r) => { for (let i = 0; i < n; i++) { const X = (i - (n - 1) / 2) * 1.65; if (!r && i === n >> 1) { box(p, .95, 2, .1, M(dc, .5), X, 0, d / 2 + .03); continue; } box(p, 1, 1.25, .06, wt, X, y - .1, d / 2 + .02); box(p, .8, 1.05, .1, win, X, y, d / 2 + .03); } });
    [-1, 1].forEach(q => { box(p, .7, 1.7, .7, M(c, .95), q * (w / 2 - .4), h + d * .42 - .7, 0); cyl(p, .14, .17, .4, M('#a35a3a'), q * (w / 2 - .4), h + d * .42 + 1, 0, 8); }); p.updateMatrixWorld(); return p.localToWorld(V(w / 2 - .4, h + d * .42 + 1.5, 0)); };
  [[-50, -168, 6.4, 5, 5, '#a05a42', '#b3261c', .1], [-43.9, -168.6, 6.4, 5, 5, '#935039', '#1f6f8b', .1], [-37.8, -169.2, 6.4, 5, 5, '#a9644b', '#2d6a3e', .1], [-31.7, -169.8, 6.4, 5, 5, '#985640', '#d2a02a', .1]].forEach(a => src('homes', 0, 34, 12, 2.6, 4, .15, house(...a), 1.4));
  const b = at(78, -128, .8, -.2); box(b, 8, 3.6, 5.5, M('#fff', .7, .2, { map: cladding('#9aa39b') }), 0, 0, 0); add(b, new THREE.CylinderGeometry(3, 3, 8.4, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), M('#8f2f22', .7, .2), 0, 3.5, 0).scale.y = .7; }

/* ---------- cement works ---------- */
{ const p = at(-150, -300, 1.15), c = M('#c4bfb2', .95), c2 = M('#a9a598', .95), dk = M('#6b6e6c', .8);
  for (let i = 0; i < 4; i++) { cyl(p, 2.2, 2.2, 11, i % 2 ? c : c2, -15 + i * 4.6, 0, 0, 26); add(p, new THREE.ConeGeometry(2.3, 1, 26), dk, -15 + i * 4.6, 11.5, 0); } box(p, 15, 1.4, 1.6, dk, -8, 12, 0);
  for (let k = 0; k < 5; k++) { box(p, 6.5, .3, 6, dk, 6, k * 3.6 + 3.3, 0); [-1, 1].forEach(a => [-1, 1].forEach(b => box(p, .4, 3.6, .4, c2, 6 + a * 3, k * 3.6, b * 2.8))); add(p, new THREE.CylinderGeometry(1.3, .5, 2.8, 16), c, 4.7, k * 3.6 + 1.8, 0); add(p, new THREE.CylinderGeometry(1.3, .5, 2.8, 16), c, 7.4, k * 3.6 + 1.8, 0); }
  const kiln = add(p, new THREE.CylinderGeometry(1.2, 1.2, 19, 22).rotateZ(Math.PI / 2), M('#8d7a68', .7, .3), 17, 4.2, 3); kiln.rotation.z = -.05; [11, 17, 23].forEach(x => box(p, 1.4, 3, 2.6, c, x, 0, 3)); box(p, 7, 6, 7, M('#fff', .8, 0, { map: cladding('#b8b3a6') }), 27, 0, 0);
  cyl(p, .8, 1.1, 22, c, 11.5, 0, -3, 22); p.updateMatrixWorld(); src('industry', 0, 90, 15, 6, 6, .4, p.localToWorld(V(11.5, 22.6, -3)), 2);
  add(p, new THREE.ConeGeometry(5, 4, 24), M('#b7ac93', 1), -23, 2, 4); }

/* ---------- landfill: vents, compactor, gulls ---------- */
const gulls = []; let digger;
{ [[-83, -180], [-73, -177], [-64, -182], [-75, -186]].forEach(([x, z]) => { const p = at(x, z, 1.2); cyl(p, .13, .13, 2.4, M('#d8dcd8', .5, .3), 0, 0, 0, 8); add(p, new THREE.ConeGeometry(.35, .25, 10), M('#7a807c'), 0, 2.7, 0); src('waste', 1, 34, 14, 2.4, 4, .15, V(x, p.position.y + 3.2, z), 1.3); });
  digger = at(-78, -175, 1.25); const y = M('#dca51e', .5, .1), d = M('#25282a', .8); [-1, 1].forEach(s => add(digger, new RoundedBoxGeometry(3.2, .7, .5, 3, .3), d, 0, .4, s * .9)); add(digger, new RoundedBoxGeometry(2.6, .95, 1.8, 2, .12), y, -.3, 1.25, 0); box(digger, 1, 1.1, .8, M('#22333c', .1, .3), .5, 1.6, .5);
  const a1 = new THREE.Group(); a1.position.set(.9, 1.5, -.3); digger.add(a1); add(a1, new THREE.BoxGeometry(2.9, .35, .3), y, 1.25, .8, 0).rotation.z = .55; add(a1, new THREE.BoxGeometry(2, .28, .25), y, 2.9, .75, 0).rotation.z = -1.1; add(a1, new THREE.BoxGeometry(.7, .6, .8), d, 3.3, -.2, 0); digger.userData.arm = a1;
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.18, 0, 0, .2, 1.05, .1, .05], 3)); wg.computeVertexNormals(); const wm = new THREE.MeshStandardMaterial({ color: '#fafafa', side: THREE.DoubleSide, roughness: .8 });
  for (let i = 0; i < 12; i++) { const g = new THREE.Group(); add(g, new THREE.CapsuleGeometry(.09, .5, 3, 6).rotateX(Math.PI / 2), wm); const a = add(g, wg, wm), b = add(g, wg, wm); b.scale.x = -1; g.scale.setScalar(1.1); scene.add(g); gulls.push({ g, a, b, r: rr(5, 15), h: rr(4, 10), s: rr(.18, .4) * (i % 2 ? 1 : -1), p: rr(0, 6) }); } }

/* ---------- road and vehicles ---------- */
const vehicles = [];
{ const n = roadPts.length, P = [], uv = [], ix = [], W = 3.1; roadPts.forEach((p, i) => { const q = roadPts[Math.min(n - 1, i + 1)], o = roadPts[Math.max(0, i - 1)], t = V(q.x - o.x, 0, q.z - o.z).normalize(); [-1, 1].forEach(s => { const x = p.x - t.z * W * s, z = p.z + t.x * W * s; P.push(x, Math.max(H(x, z), p.y - .22) + .22, z); uv.push(s < 0 ? 0 : 1, i / 4); }); if (i < n - 1) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const t = tex(256, 256, (c, w, h) => { c.fillStyle = '#55585a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { const l = 60 + Math.random() * 70 | 0; c.fillStyle = `rgba(${l},${l},${l},.45)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } c.fillStyle = 'rgba(30,30,30,.18)'; [50, 95, 145, 190].forEach(x => c.fillRect(x, 0, 18, h)); c.fillStyle = '#efeee6'; c.fillRect(w / 2 - 4, 0, 8, h * .5); c.fillStyle = '#d9b53a'; c.fillRect(9, 0, 5, h); c.fillRect(w - 14, 0, 5, h); });
  const r = new THREE.Mesh(g, M('#fff', .9, 0, { map: t, side: THREE.DoubleSide })); r.receiveShadow = true; scene.add(r);
  const ext = (pts, w, b = .07) => { const s = new THREE.Shape(); pts.forEach((q, i) => s[i ? 'lineTo' : 'moveTo'](...q)); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 3 }).translate(0, 0, -w / 2 + b); };
  const lowG = ext([[-2.05, .4], [-2.1, .85], [-1.95, 1.0], [-1.0, 1.04], [.75, 1.0], [1.85, .86], [2.08, .7], [2.05, .38]], 1.78, .09), glassG = ext([[-1.75, 1.0], [-1.25, 1.42], [.1, 1.45], [.95, 1.0]], 1.5, .08), roofG = ext([[-1.3, 1.46], [-1.15, 1.51], [.0, 1.53], [.15, 1.47]], 1.46, .04);
  const gl = M('#141e24', .05, .4, { envMapIntensity: 1.4 }), hl = new THREE.MeshBasicMaterial({ color: '#fffbe8' }), tl = new THREE.MeshBasicMaterial({ color: '#d2201a' });
  const base = () => { const g = new THREE.Group(); scene.add(g); return { g, w: [] }; };
  const carOf = c => { const v = base(), pm = M(c, .28, .35, { envMapIntensity: 1.2 }); add(v.g, lowG, pm); add(v.g, glassG, gl); add(v.g, roofG, pm); const tr = M('#1b1d1f', .7), ch = M('#d5d9db', .25, .8);
    box(v.g, 3.7, .16, 1.7, tr, 0, .3, 0); box(v.g, .08, .2, .9, tr, 2.12, .48, 0); box(v.g, .04, .11, .46, M('#f3f3ee'), 2.17, .5, 0); box(v.g, .04, .11, .46, M('#f3f3ee'), -2.2, .62, 0);
    [-1, 1].forEach(s => { [-.42, .52].forEach(x => { const q = box(v.g, .07, .5, .05, x < 0 ? pm : tr, x, .98, s * .74); q.rotation.x = s * -.03; }); [-1.02, -.4, .72].forEach(x => box(v.g, .018, .5, .02, tr, x, .46, s * .885)); [-.75, .2].forEach(x => box(v.g, .16, .03, .03, ch, x, .86, s * .89));
      add(v.g, new RoundedBoxGeometry(.14, .13, .2, 2, .04), pm, .62, 1.08, s * .95); [-1.28, 1.3].forEach(x => add(v.g, new THREE.TorusGeometry(.39, .05, 6, 18, Math.PI), tr, x, .36, s * .87)); });
    [-1, 1].forEach(s => { [-1.28, 1.3].forEach(x => v.w.push([wheel(v.g, .34, .24, x, .34, s * .8), .34])); box(v.g, .1, .15, .38, hl, 2.13, .64, s * .62); box(v.g, .1, .16, .34, tl, -2.17, .74, s * .64); }); v.back = 2.2; v.eh = .35; return v; };
  const truckOf = () => { const v = base(), c = M('#1f5d8c', .35, .2); add(v.g, new RoundedBoxGeometry(2, 2.5, 2.3, 3, .15), c, 3.5, 1.9, 0); box(v.g, .1, .95, 2, gl, 4.48, 2, 0); add(v.g, new RoundedBoxGeometry(7, 2.9, 2.4, 2, .05), M('#fff', .6, 0, { map: cladding('#eceeea') }), -1.2, 2.4, 0); box(v.g, 9, .3, 1.2, M('#222'), -.2, .6, 0); [-1, 1].forEach(s => [-3.6, -2.5, 3.4].forEach(x => v.w.push([wheel(v.g, .5, .35, x, .5, s * 1), .5]))); v.back = 2.3; v.eh = 3.5; return v; };
  const L = roadCurve.getLength();
  ['#c0392b', '#e8ebec', 'truck', '#2f6f9f', '#d8a72c', '#3a4046', '#e8ebec', '#5b7f4a', '#2f6f9f', '#3a4046', '#d8a72c', '#c0392b', 'truck', '#e8ebec', '#7a4a6b', '#c0392b'].map((c, i) => [c, i < 8 ? 2.5 : 2.35, ((i % 8) + h2(i, 5) * .5) / 8, i < 8 ? 1 : -1]).forEach(([c, sp, o, dir]) => { const v = c === 'truck' ? truckOf() : carOf(c); v.g.scale.setScalar(c === 'truck' ? .95 : 1.2); Object.assign(v, { sp: sp / L, o, dir, mps: sp, src: src('transport', 0, 22, 9, 1.9, 2.4, .1) }); vehicles.push(v); });
}

/* ---------- aircraft ---------- */
const plane = new THREE.Group(); scene.add(plane);
{ const w = M('#f4f6f7', .35, .15), g = M('#0b7a4b', .4, .1), k = M('#9aa3a8', .4, .5); const pts = [[0, -8.2], [.35, -7.4], [.8, -5.6], [1, -3.5], [1, 4.6], [.88, 6], [.55, 7.2], [0, 7.7]].map(p => new THREE.Vector2(...p));
  add(plane, new THREE.LatheGeometry(pts, 24).rotateZ(-Math.PI / 2), w);
  const wing = (a, m, x, y, s) => { const sh = new THREE.Shape(); a.forEach((p, i) => sh[i ? 'lineTo' : 'moveTo'](...p)); return add(plane, new THREE.ExtrudeGeometry(sh, { depth: .16, bevelEnabled: false }).rotateX(s * Math.PI / 2), m, x, y, 0); };
  [-1, 1].forEach(s => { wing([[2, 0], [-1.6, 0], [-3.4, 8.2], [-2.3, 8.2]], w, 0, -.3, s); wing([[0, 0], [-1.6, 0], [-2.3, 3], [-1.5, 3]], w, -5.9, .3, s); add(plane, new THREE.CapsuleGeometry(.48, 1.3, 6, 14).rotateZ(Math.PI / 2), k, .3, -.95, s * 2.9); });
  const f = new THREE.Shape(); [[-5, .7], [-7.6, .6], [-8.4, 3.9], [-7.2, 3.9]].forEach((p, i) => f[i ? 'lineTo' : 'moveTo'](...p)); add(plane, new THREE.ExtrudeGeometry(f, { depth: .16, bevelEnabled: false }), g, 0, 0, -.08);
  for (let i = 0; i < 16; i++) add(plane, new THREE.BoxGeometry(.24, .28, .04), M('#22303a', .2), 4.4 - i * .56, .28, .96); plane.traverse(o => o.castShadow = false); }
const planes = [];      // three aircraft on a wide circle; filled once the model is joined together

/* ---------- measurement mast ---------- */
const MAST = V(33, 0, -63);
{ const p = at(MAST.x, MAST.z), s = M('#dfe4e6', .4, .6), r = M('#c23b2a', .5, .2); add(p, lattice(11.4, .75, .5, 15, .035), s); MAST.y = p.position.y + 12.4; MAST.foot = p.position.y;
  [4, 7.6, 11].forEach(y => { box(p, 2.2, .06, .06, s, 0, y, 0); [-1, 1].forEach(q => { cyl(p, .09, .12, .3, M('#f3f3f0'), q * 1.1, y, 0, 10); }); }); cyl(p, .02, .02, 1.2, r, 0, 11.4, 0, 6); beacons.push(add(p, new THREE.SphereGeometry(.09, 8, 8), new THREE.MeshBasicMaterial({ color: '#ff3a26' }), 0, 12.6, 0));
  add(p, mergeGeometries([[4.4, 2], [-4.4, 1.5], [0, -4.5]].flatMap(([x, z]) => [rod(V(0, 10.5, 0), V(x, -.4, z), .011), rod(V(0, 6, 0), V(x, -.4, z), .011)])), s);
  const hut = at(MAST.x - 3, MAST.z + .8, 1, .1); add(hut, new RoundedBoxGeometry(2.6, 1.7, 1.7, 2, .06), M('#fff', .7, .1, { map: cladding('#eef0ec') }), 0, .95, 0); box(hut, 2.8, .1, 1.9, M('#5a656b'), 0, 1.8, 0); box(hut, .7, 1.35, .05, M('#5c7f8b', .5), .5, .15, .87); box(hut, .55, .4, .4, M('#c9cfd0', .4, .4), -.7, .7, 1); }

{ const live = new Set([...cows.map(c => c.g), ...gulls.map(b => b.g)]); scene.children.filter(o => o.isGroup && !live.has(o)).forEach(bake); }

/* ---------- the rest of the circle: built in small steps once the first view is on screen ---------- */
const P3 = (deg, r, up = 0) => { const [x, z] = pol(deg, r); return V(x, H(x, z) + up, z); }, sees = a => ((a / D2) % 360 + 360) % 360;
const azOf = (x, z) => sees(Math.atan2(x, -z)), SBOG = pol(163, 122), sBog = (x, z) => Math.hypot((x - SBOG[0]) / 25, (z - SBOG[1]) / 15) + (noise(x * .22, z * .22) - .5) * .3;
src('agri', 2, 34, 16, 1.3, 2.2, 13, P3(268, 52, .3)); [[158, 119], [168, 126]].forEach(a => src('peat', 1, 16, 15, 1.5, 3, 3, P3(...a, .3)));
[[74, 204], [90, 200], [300, 234]].forEach(a => src('homes', 0, 34, 12, 2.6, 4, .15, P3(...a, 6), 1.4));
[['Dún Laoghaire Harbour', 77, 268, 26, 4], ['Killiney Hill', 101, 292, 22, 5], ['Bray Head', 117, 640, 60, 20], ['Great Sugar Loaf', 135, 700, 70, 0], ['Wicklow Mountains', 188, 900, 130, 0], ['Wind farm: electricity without these gases', 177, 350, 34, 14], ['Round tower, as at Glendalough', 208, 138, 7, 7], ['Dairy farm', 262, 122, 13, 4], ['Village in Kildare', 300, 234, 20, 6]].forEach(([n, a, r, w, up]) => LAND.push([n, P3(a, r), w, up]));
const JOBS = [], ringT = {};
JOBS.push(() => { ringT.f = paint(-900, -900, 1800, 2048, false, true); renderer.initTexture(ringT.f); }, () => { ringT.n = paint(-170, -170, 340, 2048, true, true); renderer.initTexture(ringT.n); ringT.m = landM(ringT.f, [-900, -900, 1800], ringT.n, [-170, -170, 340], true); });
for (let q = 0; q < 6; q++) JOBS.push(() => {                                 // the ground, in six pieces that meet the northern one edge to edge
  const N = 46, M2 = 240, a0 = EDGE + (2 * Math.PI - 2 * EDGE) * q / 6, da = (2 * Math.PI - 2 * EDGE) / 6 / N, W = N + 3, pos = [], all = [], idx = [];
  for (let j = 0; j <= M2; j++) { const r = 9 * Math.pow(1500 / 9, j / M2) / Math.cos(EDGE); for (let i = -1; i <= N + 1; i++) { const a = a0 + i * da, x = Math.sin(a) * r, z = -Math.cos(a) * r; pos.push(x, H(x, z), z); } }
  for (let j = 0; j < M2; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + W, t = [a, a + 1, b, b, a + 1, b + 1]; all.push(...t); if (i > 0 && i < W - 2) idx.push(...t); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(all); g.computeVertexNormals(); g.setIndex(idx);
  const o = new THREE.Mesh(g, ringT.m); o.receiveShadow = true; scene.add(o);
});
const bySec = (l, f) => { const b = [[], [], [], [], [], []]; l.forEach(q => b[Math.min(5, Math.max(0, Math.floor((azOf(q[0], q[1]) - 36) / 48)))].push(q)); b.forEach(x => x.length && f(x)); };
const clear2 = (x, z) => roadD(x, z) > 5.5 && H(x, z) > -2.6 && sBog(x, z) > 1.15 && Math.hypot(x - pol(262, 122)[0], z - pol(262, 122)[1]) > 19 && Math.hypot(x - pol(300, 234)[0], z - pol(300, 234)[1]) > 24 && Math.hypot(x - pol(208, 138)[0], z - pol(208, 138)[1]) > 6;
for (let q = 0; q < 6; q++) JOBS.push(() => { const T = [], F = []; for (let i = 0; i < 6800; i++) { const a = 36 + 48 * (q + rnd()), r = 29 + 63 * Math.pow(rnd(), 1.05), [x, z] = pol(a, r); T.push([x, z, rr(.6, 1.25) * mix(1, 1.4, noise(x * .3, z * .3)), rr(0, 6), 0, ['#5f8f33', '#6f9c38', '#517f2d', '#88a344', '#648f3a'][rnd() * 5 | 0]]); if (rnd() < .06 && noise(x * .15, z * .15) > .5) F.push([x, z, rr(.7, 1.2), 0, .4, rnd() < .55 ? '#f7f4e6' : '#f2cf3a']); }
  plant(veg.gg, veg.gm, T, false); if (F.length) plant(new THREE.IcosahedronGeometry(.065, 0), M('#fff', .8), F, false); });
JOBS.push(() => {                                                              // hedges, gorse and hedgerow trees
  const B = [], T = [[], []], ok = (x, z, far) => { const r = Math.hypot(x, z), a = azOf(x, z); return !(r > 215 && a > 85 && a < 125) && r > 80 && r < far && a > 36 && a < 324 && !(a > 138 && a < 244 && r > 205); };
  for (const [a, b] of hedges2) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!ok(a[0], -a[1], 420) && !ok(b[0], -b[1], 420)) continue;
    for (let s = 0; s < L; s += 2.3) { const x = mix(a[0], b[0], s / L), z = -mix(a[1], b[1], s / L); if (ok(x, z, 270) && rnd() > .1 && clear2(x, z)) B.push([x + rr(-.3, .3), z, rr(.75, 1.25), rr(0, 6), -.15, azOf(x, z) < 200 && rnd() < .28 ? '#d8b62c' : greens[rnd() * 5 | 0]]); }
    if (h2(a[0], a[1]) > .3) for (let i = 0; i < 3; i++) { const t = rnd(), x = mix(a[0], b[0], t), z = -mix(a[1], b[1], t); if (ok(x, z, 400) && Math.hypot(x, z) > 96 && rnd() < .42 && clear2(x, z)) T[rnd() * 2 | 0].push([x, z, rr(.7, 1.25), rr(0, 6), 0, greens[rnd() * 5 | 0]]); } }
  for (let i = 0; i < 90; i++) { const [x, z] = pol(rr(312, 328), rr(225, 330)); if (H(x, z) > -3.6) T[0].push([x, z, rr(.5, .9), rr(0, 6), -.3, greens[rnd() * 5 | 0]]); }
  for (let i = 0; i < 26; i++) { const [x, z] = pol(208 + rr(-7, 7), 138 + rr(4, 16)); if (roadD(x, z) > 6) T[1].push([x, z, rr(.6, .95), rr(0, 6), 0, greens[rnd() * 5 | 0]]); }
  bySec(B, l => plant(veg.bushG, leafM, l, true)); T.forEach((l, i) => { bySec(l, k => plant(veg.treeG[i], leafM, k, true)); bySec(l.map(k => k.slice(0, 5)), k => plant(veg.trunk, M('#5a4a3a', 1), k, false)); });
});
JOBS.push(() => {                                                              // south: bog, conifer plantation, wind farm, round tower
  const R = []; for (let i = 0; i < 1900; i++) { const x = SBOG[0] + rr(-26, 26), z = SBOG[1] + rr(-16, 16); if (sBog(x, z) < 1.05) R.push([x, z, rr(.8, 1.7), rr(0, 6), 0, ['#7a6a34', '#8b7f42', '#6d4a5c', '#5f6a30'][rnd() * 4 | 0]]); } plant(veg.gg, veg.gm, R, false);
  const wm = M('#141c1e', .16, 0, { envMapIntensity: .55 }); [[158, 119, 5.4, 2.2], [168, 126, 5, 2], [163, 115, 3.6, 1.5], [173, 119, 3.6, 1.5]].forEach(([a, r, w, d]) => { const p = P3(a, r, .2), m = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), wm); m.position.copy(p); m.scale.set(w, 1, d); scene.add(m); });
  const cone = mergeGeometries([[1.9, 3.6, 2.6], [1.5, 3.2, 4.4], [1, 2.8, 6.2]].map(([r, h, y]) => new THREE.ConeGeometry(r, h, 7).translate(0, y, 0))), C = [];
  for (let i = 0; i < 620; i++) { const a = rr(194, 229), r = rr(184, 300), [x, z] = pol(a, r); if (roadD(x, z) > 7 && noise(x * .02 + 3, z * .02) > .3) C.push([x, z, rr(.75, 1.3), rr(0, 6), -.4, ['#2f5a35', '#3a6a3c', '#2a5030', '#466f3e'][rnd() * 4 | 0]]); } plant(cone, M('#fff', 1), C, false);
  const w = M('#f2f4f4', .5, .1); [[161, 352], [167, 330], [172.5, 362], [178, 338], [184, 366], [189.5, 345]].forEach(([a, r], i) => { const p = at(...pol(a, r), 1, -a * D2 + .25); cyl(p, .35, .7, 17, w, 0, -1, 0, 14); add(p, new RoundedBoxGeometry(.9, .9, 2.2, 2, .2), w, 0, 16.2, .2); const g = new THREE.Group(); g.position.set(0, 16.2, 1.5); p.add(g); add(g, new THREE.SphereGeometry(.5, 12, 8), w);
    const s = new THREE.Shape(); [[-.14, 0], [-.42, 1.6], [-.1, 8.2], [.05, 8.2], [.2, 0]].forEach((q, k) => s[k ? 'lineTo' : 'moveTo'](...q)); for (let k = 0; k < 3; k++) add(g, new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: false }).rotateZ(k * 2.0944 + i), w); rotors.push([g, .55 + (i % 3) * .06]); });
  const st = M('#a39d8f', .95), p = at(...pol(208, 138)); cyl(p, 1.15, 1.45, 13, st, 0, -.4, 0, 20); add(p, new THREE.ConeGeometry(1.35, 2.2, 20), st, 0, 13.6, 0); [[0, 2.6], [.9, 11]].forEach(([a, y]) => { const o = box(p, .4, .9, .2, M('#2d2b28', 1), Math.sin(a) * 1.2, y, 0); o.position.applyAxisAngle(V(0, 1, 0), -208 * D2); o.position.add(V(...[-Math.sin(208 * D2) * 1.2, 0, Math.cos(208 * D2) * 1.2])); o.rotation.y = -208 * D2; });
});
JOBS.push(() => {                                                              // east: the towns on the bay, harbour, sails; north-west: suburbs; west: village and farm
  const W = [], add1 = (x, z, yaw) => W.push([x, H(x, z), z, rr(5, 7.6), rr(2.8, 4.4), rr(3.6, 4.8), yaw + rr(-.1, .1), kit.brick[rnd() * 7 | 0]]);
  for (let r = 180; r < 236; r += 7.5) for (let a = 58; a < 98; a += 7.6 / r / D2) { const [x, z] = pol(a + rr(-.3, .3), r + rr(-1.2, 1.2)); if (H(x, z) > -3.3 && roadD(x, z) > 7 && rnd() > .22) add1(x, z, -a * D2 + (rnd() < .3 ? Math.PI / 2 : 0)); }
  for (let d = 224; d < 330; d += 7) for (let x = -d * .62 - 3; x > -262; x -= 7) if (rnd() > .25 + .45 * sm(-x, 190, 262) && Math.hypot((x + 150) / 36, (d - 300) / 20) > 1 && roadD(x, -d) > 7) add1(x + rr(-1.4, 1.4), -d + rr(-1.2, 1.2), .25 + (rnd() < .5 ? Math.PI / 2 : 0));
  for (let i = 0; i < 34; i++) { const [x, z] = pol(300, 234), a = i * 2.4, r = 6 + Math.sqrt(i) * 3.3; if (roadD(x + Math.cos(a) * r, z + Math.sin(a) * r) > 7) add1(x + Math.cos(a) * r, z + Math.sin(a) * r, 1 + (i % 2) * Math.PI / 2); }
  kit.put(kit.wallG, M('#fff', .9, 0, { map: kit.win('#ffffff', '#3c464d', 4, 2, '#f4f1ea') }), W); kit.put(kit.roofG, M('#fff', .85), W, ['#565d66', '#4a5058', '#6b6058', '#5d646b']);
  const stone = M('#b3ada0', .95), white = M('#f4f4f0', .6), grey = M('#8f9a9c', .4, .6);
  { const p = at(...pol(300, 234), 1, 1); box(p, 4.4, 5, 10, stone, 0, 0, 0); const rf = new THREE.Shape(); rf.moveTo(-2.6, 0); rf.lineTo(0, 2.8); rf.lineTo(2.6, 0); add(p, new THREE.ExtrudeGeometry(rf, { depth: 10.2, bevelEnabled: false }).translate(0, 0, -5.1), M('#4d555e', .9), 0, 5, 0); box(p, 3, 10, 3, stone, 0, 0, 6); add(p, new THREE.ConeGeometry(2, 8, 4).rotateY(Math.PI / 4), M('#5a626b', .85), 0, 14, 6); }
  [[70, 72.5, '#c0392b'], [85.5, 80.5, '#2d7d46']].forEach(([a0, a1, c], k) => { const n = 14; let o = null; for (let i = 0; i <= n; i++) { const f = i / n, [x, z] = pol(mix(a0, a1, f * f), 226 + 78 * f); if (o) { const dx = x - o[0], dz = z - o[1], b = add(scene, new THREE.BoxGeometry(Math.hypot(dx, dz) + .6, 6, 3.4), stone, (x + o[0]) / 2, -6, (z + o[1]) / 2); b.rotation.y = Math.atan2(-dz, dx); } o = [x, z]; }
    const p = new THREE.Group(); p.position.set(o[0], -3, o[1]); scene.add(p); cyl(p, 2.6, 2.8, 1.2, stone, 0, 0, 0, 18); cyl(p, .8, 1.1, 5.4, white, 0, 1.2, 0, 16); cyl(p, .7, .7, 1, M(c, .5), 0, 6.6, 0, 14); add(p, new THREE.SphereGeometry(.72, 14, 8, 0, 6.3, 0, 1.6), M(c, .5), 0, 7.6, 0); });
  const sail = new THREE.Shape(); sail.moveTo(-.2, 1); sail.lineTo(-.2, 8.4); sail.lineTo(-3.1, 1.2); const jib = new THREE.Shape(); jib.moveTo(.1, 1); jib.lineTo(.1, 7.4); jib.lineTo(2.6, .9);
  const sg = mergeGeometries([new THREE.ShapeGeometry(sail), new THREE.ShapeGeometry(jib)]), sm2 = M('#fdfdfa', .8, 0, { side: THREE.DoubleSide }), hull = new THREE.CapsuleGeometry(.7, 4.6, 4, 10).rotateZ(Math.PI / 2).scale(1, .7, 1);
  [[64, 330], [69, 400], [75, 345], [79, 372], [83, 440], [88, 350], [92, 395], [109, 420], [112, 350]].forEach(([a, r], i) => { const [x, z] = pol(a, r), p = new THREE.Group(); p.position.set(x, -4.9, z); p.rotation.y = -a * D2 + rr(-.6, .6) + (i % 2) * Math.PI; scene.add(p); add(p, hull, M(['#f4f4f0', '#1f4e86', '#b0402f'][i % 3], .5), 0, .3, 0); add(p, sg, sm2); boats.push(p); });
  { const p = at(...pol(101, 296)); add(p, new THREE.ConeGeometry(1.1, 6, 4), white, 0, 2.6, 0); }
  { const p = at(...pol(262, 122), .9, -262 * D2); box(p, 13, 4, 8, M('#fff', .7, .2, { map: cladding('#9aa39b') }), 0, 0, 0); add(p, new THREE.CylinderGeometry(4.3, 4.3, 13.4, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), M('#8f2f22', .7, .2), 0, 3.9, 0).scale.y = .6; box(p, 3.4, 3.4, .1, M('#2b2f31', .9), 2, 0, 4.02);
    [-9.4, -13].forEach((x, i) => { cyl(p, 1.6, 1.6, 7.5 + i, grey, x, 0, -1, 20); add(p, new THREE.SphereGeometry(1.6, 18, 8, 0, 6.3, 0, 1.6), grey, x, 7.5 + i, -1).scale.y = .6; }); box(p, 8, 3.6, 5, M('#f3efe4', .95), 14, 0, 1); const rf = new THREE.Shape(); rf.moveTo(-2.9, 0); rf.lineTo(0, 2.3); rf.lineTo(2.9, 0); add(p, new THREE.ExtrudeGeometry(rf, { depth: 8.4, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-4.2, 0, 0), M('#4a525b', .9), 14, 3.6, 1); [-2.4, 0, 2.4].forEach(x => box(p, .9, 1.1, .1, M('#26343d', .1, .4), 14 + x, 1.3, 3.52)); }
  const straw = M('#c9ab5c', 1), bale = new THREE.CylinderGeometry(.75, .75, 1.3, 16).rotateZ(Math.PI / 2); for (let i = 0; i < 15; i++) { const a = rr(277, 296), p = at(...pol(a, rr(80, 100)), 1.1, rr(0, 3)); add(p, bale, straw, 0, .7, 0); }
});
function buildRing() {                                     // one step at a time, while the browser is idle, so that the page stays responsive
  if (dead) return; const f = JOBS.shift(); if (!f) { ready = true; slow = 16; frames = 1; nav.hidden = false; cv.classList.add('h3-grab'); wake(); return; }
  const n = scene.children.length; try { f(); } catch (e) { console.warn('3D banner: the full circle is not available:', e.message); return; }
  scene.children.slice(n).filter(o => o.isGroup).forEach(bake); (window.requestIdleCallback || (g => setTimeout(g, 30)))(buildRing, { timeout: 300 });
}

for (let i = 0; i < 3; i++) { const g = i ? plane.clone() : plane; if (i) scene.add(g); planes.push({ g, o: i * 2.0944, src: src('air', 0, 80, 16, 2.4, 0, .3, null, .1) }); }

/* ---------- the gases (moved on the graphics card) ---------- */
const GC = GAS_COL.map(c => new THREE.Color(c));
const NS = S.length, uP = S.map(s => s.pos), uV = S.map(s => s.vel), uB = new Float32Array(NS).fill(1);
const gasU = { t: U.t, uP: { value: uP }, uV: { value: uV }, uB: { value: uB }, uC: { value: GC }, px: { value: 1 }, puff: { value: tex(128, 128, (g, w) => { const im = g.createImageData(w, w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const r = Math.hypot(x - 64, y - 64) / 64, n = fbm(x * .055, y * .055), a = Math.max(0, 1 - r * (1.05 + (n - .5) * 1.5)), l = 200 + 55 * Math.min(1, Math.max(0, .5 + (64 - y) / 100 + (64 - x) / 160)), i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = l; im.data[i + 3] = 255 * Math.pow(a, 1.3) * (r < 1 ? 1 : 0); } g.putImageData(im, 0, 0); }) } };
{ const N = S.reduce((a, s) => a + s.n, 0), sd = new Float32Array(N * 4), a = new Float32Array(N * 4), b = new Float32Array(N * 3); let i = 0;
  S.forEach((s, k) => { for (let j = 0; j < s.n; j++, i++) { sd.set([(j + rnd() * .8) / s.n, rnd(), rnd(), rnd()], i * 4); a.set([k, s.gas, s.life, s.size], i * 4); b.set([s.rise, s.spread, s.wind], i * 3); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('sd', new THREE.BufferAttribute(sd, 4)); g.setAttribute('a', new THREE.BufferAttribute(a, 4)); g.setAttribute('b', new THREE.BufferAttribute(b, 3));
  const m = new THREE.ShaderMaterial({ uniforms: gasU, transparent: true, depthWrite: false, vertexShader: `
    uniform float t,px;uniform vec3 uP[${NS}],uV[${NS}],uC[3];uniform float uB[${NS}];attribute vec4 sd,a;attribute vec3 b;varying vec4 vC;varying float vR;
    void main(){int k=int(a.x+.5);float g=fract(t/a.z+sd.x),s=g*a.z;
      vec3 p=uP[k]-uV[k]*s;float q=1.-exp(-g*2.6);
      p+=(sd.yzw-.5)*vec3(2.,.4,1.2)*b.y;p.y+=b.x*q;p.x+=b.z*s*.85*(.35+.65*g);
      float tb=g*(b.x*.32+.25);p+=vec3(sin(t*.5+sd.y*30.+s*.6),sin(t*.4+sd.z*40.+s*.5)*.7,sin(t*.45+sd.w*50.))*tb;
      float bo=uB[k];float sz=a.w*(.28+1.25*sqrt(g))*(.8+.5*sd.w)*mix(.9,1.18,clamp(bo-1.,0.,1.));
      vec4 mv=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=sz*px/-mv.z;
      vec3 c=uC[int(a.y+.5)];vC=vec4(c,smoothstep(0.,.06,g)*pow(1.-g,1.25)*.52*bo);vR=sd.y*6.28+s*.12*(sd.z-.5);}`,
    fragmentShader: `uniform sampler2D puff;varying vec4 vC;varying float vR;void main(){vec2 u=gl_PointCoord-.5;float c=cos(vR),s=sin(vR);u=mat2(c,-s,s,c)*u+.5;vec4 x=texture2D(puff,u);float a=x.a*min(vC.a,.85);if(a<.004)discard;gl_FragColor=vec4(vC.rgb*x.rgb*1.35,a);
      #include <colorspace_fragment>
    }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 5; scene.add(p); }

/* ---------- interaction ---------- */
const SEC = { agri: 'Agriculture', transport: 'Transport', energy: 'Power and energy', industry: 'Industry', homes: 'Homes', peat: 'Peatland', waste: 'Waste', air: 'Domestic flights' };
const NOTE = { agri: 'Cattle release methane as they digest grass. Fertiliser, slurry and grazing release nitrous oxide from soils.', transport: 'Almost all of it is carbon dioxide from road traffic.', energy: 'Fuel burnt to make electricity and refine oil. Poolbeg’s two tall chimneys closed in 2010; the gas-fired station beside them still runs.', industry: 'Fuel burnt in factories, plus process emissions such as those from making cement.', homes: 'Oil, gas and solid fuel burnt for heating.', peat: 'Wetlands category, a land-use emission reported apart from the sector total.', waste: 'Mostly methane from landfills.', air: 'Part of transport. Flights to other countries are not included.' };
const ANCH = [...cows.map(c => ['agri', c.g.position, 2.2, 1.6]), ['agri', tractor.position, 4.5, 1.8], ['peat', V(-45, H(-45, -118), -118), 20, .5], ['energy', V(90, 4, -290), 27, 6, 'Poolbeg'], ['homes', V(-41, H(-41, -168), -168), 13, 3], ['industry', V(-146, 6, -300), 26, 5], ['waste', V(-73, H(-73, -181), -181), 14, 1], ['transport', ferry.position, 12, 3, 'Ferry'], ...planes.map(p => ['air', p.g.position, 11, 0]), ...vehicles.map(v => ['transport', v.g.position, 4.5, 1]), ...LAND.map(l => [null, l[1], l[2], l[3], l[0]])];
let sel = null, hov = null, gas = -1; const mouse = { x: 0, y: 0, in: false, px: 0, py: 0 }, look = { x: 0, y: 0 };
const mt = v => v >= 1000 ? (v / 1000).toFixed(1) : v >= 100 ? (v / 1000).toFixed(2) : (v / 1000).toFixed(3);
function open(k) { if (tower && tower.classList.contains('open')) tower.click(); sel = k === sel ? null : k; const side = sel ? lookFor(sel) : null; card.hidden = !sel; card.classList.toggle('h3-right', side ?? ['agri', 'peat', 'homes', 'industry', 'waste', 'air'].includes(sel)); bar.querySelectorAll('[data-s]').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === sel));
  if (!sel) return; const d = sectorData(sel), tot = d.gas.reduce((a, b) => a + Math.max(0, b), 0), ch = Math.round((d.now / d.then - 1) * 100), n = ['CO₂', 'CH₄', 'N₂O'], c = GAS_COL;
  card.innerHTML = `<button type="button" class="h3-x" aria-label="Close"><i class="bi bi-x-lg"></i></button><h2>${SEC[sel]}</h2><div class="h3-big">${mt(d.now)} <small>Mt CO₂e, all Ireland, ${d.year}</small></div><p><b>${ch > 0 ? '+' : '−'}${Math.abs(ch)}%</b> since ${d.first}</p><div class="h3-mix">${d.gas.map((v, i) => `<span style="width:${Math.max(0, v) / tot * 100}%;background:${c[i]}"></span>`).join('')}</div><div class="h3-mixl">${d.gas.map((v, i) => v / tot >= .005 ? `<span><i class="h3-dot" style="background:${c[i]}"></i>${n[i]} ${Math.round(v / tot * 100)}%</span>` : '').join('')}</div><p>${NOTE[sel]}</p><button type="button" class="h3-go"><i class="bi bi-graph-up" aria-hidden="true"></i> Show on the graph</button>`;
  header.dispatchEvent(new CustomEvent('h3-burst', { detail: sel }));
  card.querySelector('.h3-x').onclick = () => open(sel); card.querySelector('.h3-go').onclick = () => { const k = sel; open(k); showOnGraph(k); }; S.forEach(s => { if (s.sector === sel) s.boost = 1; }); if (sel === 'agri') cows.forEach(c => c.hop = 1); wake(); }
bar.innerHTML = ['All gases', 'CO₂', 'CH₄', 'N₂O'].map((n, i) => `<button type="button" data-g="${i - 1}" aria-pressed="${!i}">${i ? `<span class="h3-dot" style="background:${GAS_COL[i - 1]}"></span>` : ''}${n}</button>`).join('') + '<i></i>' + Object.entries(SEC).map(([k, n]) => `<button type="button" data-s="${k}" aria-pressed="false">${n}</button>`).join('');
bar.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.s) return open(b.dataset.s); gas = +b.dataset.g; bar.querySelectorAll('[data-g]').forEach(x => x.setAttribute('aria-pressed', x === b)); wake(); };
bar.onpointerover = e => { const b = e.target.closest('[data-s]'); hov = b ? b.dataset.s : null; }; bar.onpointerleave = () => hov = null;
const pv = V(0, 0, 0);
function pick() { let best = null, bd = 1; const w = cv.clientWidth, h = cv.clientHeight; for (const [k, p, r, up, name] of ANCH) { pv.copy(p); pv.y += up; const dist = -pv.clone().applyMatrix4(cam.matrixWorldInverse).z; if (dist < 1) continue; pv.project(cam); const x = (pv.x + 1) / 2 * w, y = (1 - pv.y) / 2 * h, R = Math.max(18, r * h / (2 * Math.tan(cam.fov * Math.PI / 360) * dist)), q = Math.hypot(mouse.px - x, (mouse.py - y) * 1.5) / R * (r > 8 ? 1 : .7); if (q < bd) { bd = q; best = [k, x, y - Math.min(R * .7, 60), name]; } } return best; }
if (tower) tower.addEventListener('click', () => { if (sel) open(sel); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sel) open(sel); });
cv.addEventListener('pointermove', e => { if (drag) return; const r = cv.getBoundingClientRect(); mouse.px = e.clientX - r.left; mouse.py = e.clientY - r.top; mouse.x = mouse.px / r.width * 2 - 1; mouse.y = mouse.py / r.height * 2 - 1; mouse.in = true; if (still.matches) wake(); });
cv.addEventListener('pointerleave', () => { mouse.in = false; mouse.x = mouse.y = 0; hov = null; tag.classList.remove('on'); });
cv.addEventListener('click', e => { if (moved) { moved = false; return; } const r = cv.getBoundingClientRect(); mouse.px = e.clientX - r.left; mouse.py = e.clientY - r.top; const p = pick(); if (p && p[0]) { if (p[0] === sel) { S.forEach(s => { if (s.sector === sel) s.boost = 1; }); } else open(p[0]); } else if (sel) open(sel); });

/* ---------- turning the view: drag, arrows, arrow keys; the circle closes on itself ---------- */
let yaw = 0, spin = 0, goal = null, drag = null, moved = false, ready = false, seen = false;
const focal = () => cv.clientHeight / 2 / Math.tan(cam.fov * Math.PI / 360);      // pixels per radian in the middle of the picture
const pitchY = () => 100 * Math.tan((cam.fov / 2 - 8.3 - Math.max(0, cam.fov - 20) * .38) * Math.PI / 180);
// By itself, the view turns slowly and steadily, 1 degree every 5 seconds (half an hour for the full circle). It stops softly while
// somebody drags, points at the banner or reads a card, goes on 3 s later, and never turns by itself with reduced motion
const PAN = D2 / 5, REST = 3;
let auto = true, wait = REST, pan = 0;
const autoB = nav.querySelector('.h3-auto'); autoB.hidden = still.matches; still.addEventListener('change', () => { autoB.hidden = still.matches; pan = 0; });
const busy = () => !!(drag || spin || goal !== null || sel || header.matches(':hover') || header.querySelector(':focus-visible') || (tower && tower.classList.contains('open')));
const turnTo = a => { if (!ready) return; spin = 0; pan = 0; wait = 0; goal = yaw + wrapA(a - yaw); if (still.matches) { yaw = goal; goal = null; } wake(); };
function lookFor(k) { if (!ready) return; const half = Math.atan(cv.clientWidth / 2 / focal()) * .92; let b = null; S.forEach(s => { if (s.sector !== k) return; const a = Math.atan2(s.pos.x, -s.pos.z), q = Math.abs(wrapA(a - yaw)); if (!b || q < b[0]) b = [q, a]; }); if (!b) return; if (b[0] > half) turnTo(b[1]);
  if (Math.abs(wrapA(goal ?? yaw)) > .15) return wrapA(b[1] - (goal ?? yaw)) < .02; }      // true: the card opens on the right, clear of the source
cv.addEventListener('pointerdown', e => { if (!ready || e.button) return; drag = { x: e.clientX, x0: e.clientX, y0: e.clientY, t: performance.now() }; moved = false; spin = 0; goal = null; pan = 0; });
addEventListener('pointermove', e => { if (!drag) return; if (!moved) { if (Math.abs(e.clientX - drag.x0) < 5) return; moved = true; seen = true; drag.x = e.clientX; try { cv.setPointerCapture(e.pointerId); } catch (_) { } cv.classList.add('h3-dragging'); mouse.in = false; hov = null; tag.classList.remove('on'); }
  const now = performance.now(), d = -(e.clientX - drag.x) / focal(); yaw += d; spin = mix(spin, d / Math.max(.008, (now - drag.t) / 1000), .35); drag.x = e.clientX; drag.t = now; wake(); });
const drop = () => { if (!drag) return; if (performance.now() - drag.t > 90 || still.matches) spin = 0; spin = Math.max(-1.6, Math.min(1.6, spin)); drag = null; cv.classList.remove('h3-dragging'); wake(); };
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
nav.onclick = e => { const b = e.target.closest('button'); if (!b) return;
  if (b === autoB) { auto = !auto; wait = REST; const n = auto ? 'Pause the turning view' : 'Let the view turn by itself'; b.setAttribute('aria-label', n); b.title = n; b.firstElementChild.className = 'bi ' + (auto ? 'bi-pause-fill' : 'bi-play-fill'); return; }
  seen = true; turnTo(b.dataset.t ? (goal ?? yaw) + b.dataset.t * Math.PI / 4 : 0); };
nav.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); seen = true; turnTo((goal ?? yaw) + d * Math.PI / 8); } };
if (tower) tower.addEventListener('focus', () => { if (tower.matches(':focus-visible') && tower.classList.contains('h3-off')) turnTo(0); });
const dirTx = nav.querySelector('span'), needle = nav.querySelector('g');
function turn(dt) {
  if (ready && !still.matches) {
    const hold = busy(); wait = hold ? 0 : wait + dt;
    pan += ((auto && !hold && wait >= REST ? PAN : 0) - pan) * (1 - Math.exp(-dt * 2.5)); if (goal === null && !drag) yaw += pan * dt;
  }
  if (goal !== null) { yaw += (goal - yaw) * (1 - Math.exp(-dt * 3.2)); if (Math.abs(goal - yaw) < .0008) { yaw = goal; goal = null; } }
  else if (!drag && spin) { yaw += spin * dt; spin *= Math.exp(-dt * 2.4); if (Math.abs(spin) < .004) spin = 0; }
  if (goal === null) yaw = wrapA(yaw);
  if (!ready) return; const tx = seen || Math.abs(wrapA(yaw)) > .2 ? ['North · Dublin city', 'East · Dublin Bay', 'South · Wicklow Mountains', 'West · Kildare farmland'][Math.round(sees(yaw) / 90) % 4] : 'Drag to look around'; if (dirTx.textContent !== tx) dirTx.textContent = tx;
  needle.setAttribute('transform', `rotate(${(-yaw / D2).toFixed(1)})`);
}
let shA = 0;                                               // the shadows are drawn for the part of the land in view
function aimSun() { const a = Math.round(yaw / (Math.PI / 12)) * Math.PI / 12; if (a === shA) return; shA = a; const x = Math.sin(a) * 95, z = -Math.cos(a) * 95; sun.target.position.set(x, 0, z); sun.position.set(SUN.x * 160 + x, SUN.y * 160, SUN.z * 160 + z); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true; }

/* ---------- frame ---------- */
// The station is the real button of hero-ch4.js (readings, card): it is laid over the mast of the scene
let tk = '';
function placeTower() { if (!tower) return; const w = cv.clientWidth, h = cv.clientHeight, off = Math.abs(wrapA(Math.atan2(MAST.x, -MAST.z) - yaw)) > Math.atan(w / 2 / focal()) + .02; tower.classList.toggle('h3-off', off); if (off) return; const a = pv.set(MAST.x, MAST.y, MAST.z).project(cam), x = (a.x + 1) / 2 * w, y0 = (1 - a.y) / 2 * h, y1 = (1 - pv.set(MAST.x, MAST.foot, MAST.z).project(cam).y) / 2 * h, k = [x - 24, y0 - 6, y1 - y0 + 10].map(Math.round).join('px '); if (k === tk) return; tk = k; const [l, t, hh] = k.split(' '); tower.style.setProperty('--tx', l); tower.style.setProperty('--ty', t); tower.style.setProperty('--th', hh.replace(/(px)?$/, 'px')); }
// For the drifting gas of hero-ch4.js: where each source and the station's inlet are on the banner, in pixels
const SHARE = { agri: .55, peat: .16, energy: .26, industry: .2, homes: .2, transport: .28, waste: .2, air: .05 };        // puffs a second per sector (illustration)
// Positions are on an unrolled picture of the whole circle (x = direction, y = height), so that the gas travels round with the view
const nOf = {}, front = s => Math.abs(Math.atan2(s.pos.x, -s.pos.z)) < .62;
const toPx = (x, y, z) => { pv.set(x, y, z).project(cam); return { x: (pv.x + 1) / 2 * cv.clientWidth, y: (1 - pv.y) / 2 * cv.clientHeight }; };
const pano = (x, y, z) => { const F = focal(), yh = cv.clientHeight / 2 + F * pitchY() / 100; return { x: Math.atan2(x, -z) * F, y: yh - F * (y - EYE.y) / Math.hypot(x, z) }; };
window.inpactScene = {
  sources: () => { Object.keys(SHARE).forEach(k => nOf[k] = 0); S.forEach(s => { if (front(s)) nOf[s.sector]++; }); return S.map(s => Object.assign(pano(s.pos.x, s.pos.y, s.pos.z), { gas: ['co2', 'ch4', 'n2o'][s.gas], sector: s.sector, rate: SHARE[s.sector] / Math.max(2, nOf[s.sector]) * (s.gas === 2 ? 1.8 : 1) * (front(s) ? 1 : .5), spread: s.spread > 5 ? cv.clientWidth * .34 : 8 })); },
  circle: () => 2 * Math.PI * focal(),
  inlet: () => pano(MAST.x, MAST.foot + 11.2, MAST.z),
  inletPx: () => Math.abs(wrapA(Math.atan2(MAST.x, -MAST.z) - yaw)) < 1 ? toPx(MAST.x, MAST.foot + 11.2, MAST.z) : null,
  // from the unrolled picture to the banner; null when it is out of view
  project: () => { const F = focal(), w = cv.clientWidth / 2, yh = cv.clientHeight / 2 + F * pitchY() / 100, lim = Math.atan(w / F) + .03; return (x, y) => { const a = wrapA(x / F - yaw); return Math.abs(a) > lim ? null : [w + F * Math.tan(a), yh + (y - yh) / Math.cos(a)]; }; },
  shown: (g, sector) => (gas < 0 || ['co2', 'ch4', 'n2o'][gas] === g ? 1 : 0) * (!(hov || sel) || (hov || sel) === sector ? 1 : .22)
};
function size() { const w = banner.clientWidth, h = banner.clientHeight; if (!w || !h) return; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = Math.min(32, 2 * Math.atan(HALF / cam.aspect) * 180 / Math.PI); cam.updateProjectionMatrix(); gasU.px.value = h * pr / (2 * Math.tan(cam.fov * Math.PI / 360)); wake(); }
const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
// A cow's walk: a small closed loop (half circle, straight, half circle, straight). It turns round, walks on, grazes, and
// later comes back the same way; it always faces the way it goes, so it never walks backwards.
function stroll(c, t) {
  const D = 1.6, R = .5, half = D + Math.PI * R, k = t * .02 + c.ph * .13, n = Math.floor(k), u = Math.min(1, (k - n) / .38), r = .15;
  const e = u < r ? u * u / (2 * r) / (1 - r) : u > 1 - r ? 1 - (1 - u) * (1 - u) / (2 * r) / (1 - r) : (u - r / 2) / (1 - r), walk = Math.min(1, u / r, (1 - u) / r);
  const s = e * half, q = Math.min(Math.PI, s / R), w = n % 2 ? -1 : 1, a = w * (-D / 2 - R * Math.sin(q) + Math.max(0, s - Math.PI * R)), b = w * R * Math.cos(q), cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
  return { x: c.x0 + a * cs - b * sn, z: c.z0 - a * sn - b * cs, yaw: c.yaw + q + (w > 0 ? Math.PI : 0), dist: n * half + s, walk, turn: walk * Math.sin(q) };
}
function animate(t, dt) {
  U.t.value = t;
  rotors.forEach(([r, s]) => r.rotation.z = -t * s); beacons.forEach((b, i) => b.visible = Math.sin(t * 2.4 + i) > -.2);
  cows.forEach(c => { const { x, z, yaw, dist, walk, turn } = stroll(c, t); c.hop = Math.max(0, c.hop - dt * .7); c.g.position.set(x, H(x, z) + .03, z); c.g.rotation.y = yaw;
    const gr = 1 - walk, up = sm(Math.sin(t * .21 + c.ph * 3), .55, .8), down = gr * (1 - up) * (1 - sm(c.hop, 0, .25)); c.hd.rotation.z = -1.02 * down + .05 * Math.sin(t * 2.1 + c.ph) * (.4 + down) + .2 * sm(c.hop, 0, .4); c.hd.rotation.y = .5 * up * gr * Math.sin(t * .4 + c.ph) + .3 * turn;
    c.hd.position.y = c.hy - c.dy * down; c.legs.forEach((l, i) => l.rotation.z = walk * .36 * Math.sin(dist * 7.9 + [0, 3.14, 1.6, 4.7][i])); c.tail.rotation.x = .35 * Math.sin(t * 1.9 + c.ph) * (.3 + sm(Math.sin(t * .5 + c.ph), .2, .8)); c.tail.rotation.z = -.1;
    if (!c.src) return; c.src.pos.copy(tmp.set(.75, 0, 0).applyEuler(c.hd.rotation)); c.src.pos.add(c.hd.position); c.g.updateMatrixWorld(); c.g.localToWorld(c.src.pos); });
  { const L = 52, u = (t * .9) % (2 * L), back = u > L, x = -10 + (back ? 2 * L - u : u), z = -112 + (back ? 5 : 0), dir = back ? -1 : 1; tractor.position.set(x, H(x, z) + .02, z); tractor.rotation.y = back ? Math.PI : 0; tw.forEach(([w, r]) => w.rotation.z = -t * .9 / r); soil.pos.set(x - dir * 6.5, H(x, z) + .5, z); soil.vel.set(dir * .9, 0, 0); }
  vehicles.forEach(v => { let f = (t * v.sp + v.o) % 1; if (v.dir < 0) f = 1 - f; const i = f * RN, a = Math.min(RN - 1, Math.floor(i)), p = roadPts[a], q = roadPts[a + 1]; tmp.lerpVectors(p, q, i - a); const o = roadPts[(a - 3 + RN) % RN], n = roadPts[(a + 4) % RN]; tmp2.subVectors(n, o).normalize().multiplyScalar(v.dir); v.g.position.set(tmp.x - -tmp2.z * -1.5, tmp.y, tmp.z - tmp2.x * 1.5); v.g.rotation.set(0, Math.atan2(-tmp2.z, tmp2.x), Math.asin(tmp2.y), 'YXZ'); v.w.forEach(([w, r]) => w.rotation.z = -t * v.mps / r); v.src.pos.copy(v.g.position).addScaledVector(tmp2, -v.back); v.src.pos.y += v.eh; v.src.vel.copy(tmp2).multiplyScalar(v.mps * .8); });
  planes.forEach(p => { const a = t * .0155 + p.o - .55, c = Math.cos(a), s = Math.sin(a); p.g.position.set(s * 320, 35 + 2 * Math.sin(a * 2), -c * 320); p.g.rotation.set(.06, -a, .03, 'YXZ'); p.src.pos.set(s * 320 - c * 8, p.g.position.y - .7, -c * 320 - s * 8); p.src.vel.set(c * 4.96, 0, s * 4.96); });
  boats.forEach((b, i) => { b.position.y = -4.9 + Math.sin(t * .7 + i * 2) * .12; b.rotation.z = Math.sin(t * .5 + i) * .05; });
  { const q = t * .012 + 2.3, dx = -110 * Math.sin(q), dz = 50 * Math.cos(q), l = Math.hypot(dx, dz); ferry.position.set(250 + 110 * Math.cos(q), -4.9 + Math.sin(t * .6) * .08, -385 + 50 * Math.sin(q)); ferry.rotation.y = Math.atan2(-dz, dx); ferrySrc.pos.set(ferry.position.x - 5 * dx / l, ferry.position.y + 9, ferry.position.z - 5 * dz / l); }      // a loop in the bay
  digger.userData.arm.rotation.z = .12 + .28 * Math.sin(t * .5); digger.rotation.y = -.3 + .7 * Math.sin(t * .23);
  gulls.forEach(b => { const a = t * b.s + b.p; b.g.position.set(-72 + Math.cos(a) * b.r, 9 + b.h + Math.sin(t * .7 + b.p), -180 + Math.sin(a) * b.r * .6); b.g.rotation.y = -a + (b.s > 0 ? Math.PI : 0); const w = Math.sin(t * 7 + b.p * 5) * .5 * (.4 + .6 * sm(Math.sin(t * .6 + b.p), -.3, .5)); b.a.rotation.z = w; b.b.rotation.z = -w; });
  const foc = hov || sel; S.forEach((s, i) => { s.boost = Math.max(0, s.boost - dt * .22); const want = (gas < 0 || s.gas === gas ? 1 : .0) * (foc ? (s.sector === foc ? 1.6 : .4) : 1) + s.boost * .9 * (gas < 0 || s.gas === gas ? 1 : 0); uB[i] += (want - uB[i]) * Math.min(1, dt * 5 + (still.matches ? 1 : 0)); });
  if (still.matches) mouse.x = mouse.y = 0; look.x += (mouse.x - look.x) * Math.min(1, dt * 2); look.y += (mouse.y - look.y) * Math.min(1, dt * 2);
  turn(dt); aimSun(); const cs = Math.cos(yaw), sn = Math.sin(yaw);
  cam.position.set(EYE.x + look.x * .5 * cs, EYE.y - look.y * .15, EYE.z + look.x * .5 * sn); cam.lookAt(look.x * .2 * cs + 100 * sn, EYE.y + pitchY() - look.y * .1, look.x * .2 * sn - 100 * cs);
  cam.updateMatrixWorld(); placeTower();
  if (mouse.in) { const p = pick(); hov = p ? p[0] : null; cv.style.cursor = hov ? 'pointer' : ''; tag.classList.toggle('on', !!p); if (p) { tag.textContent = p[3] ? (p[0] ? p[3] + ' · ' + SEC[p[0]] : p[3]) : SEC[p[0]]; tag.style.left = Math.min(cv.clientWidth - 70, Math.max(70, p[1])) + 'px'; tag.style.top = Math.max(30, p[2]) + 'px'; } }
}
let time = 40, last = 0, vis = true, raf = 0, slow = 16, frames = 0, dead = false;
const active = () => !dead && vis && !document.hidden && banner.clientWidth > 0 && !root.classList.contains('hdr-shrinkable');
function loop(n) {
  raf = 0; if (!active()) return;
  const real = n - last, dt = Math.min(.05, Math.max(0, real / 1000)); last = n; if (!still.matches) time += dt;
  animate(time, dt); if (frames % 3 === 0 || still.matches) renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam);
  if (!frames) { root.classList.add('hero-3d'); header.dispatchEvent(new Event('h3-ready')); setTimeout(buildRing, 600); }                                  // first picture ready: it takes the place of the drawing
  // slower computers: fewer pixels first; if that is not enough, the drawing comes back
  if (++frames > 60 && real < 400 && !JOBS.length) { slow = slow * .97 + Math.min(real, 120) * .03;
    if (slow > 30 && pr > .8) { pr = Math.max(.8, pr - .25); slow = 16; frames = 1; size(); } else if (slow > 75 && !still.matches) return stop(); }
  if (!raf && (!still.matches || goal !== null)) raf = requestAnimationFrame(loop);      // size() above may have asked for it already: never two loops
}
function wake() { if (!raf && active()) { last = performance.now(); raf = requestAnimationFrame(loop); } }
function stop() { dead = true; delete window.inpactScene; cancelAnimationFrame(raf); root.classList.remove('hero-3d'); [banner, tag, bar, card].forEach(e => e.remove()); renderer.dispose(); }
cv.addEventListener('webglcontextlost', stop);
new IntersectionObserver(e => { vis = e[e.length - 1].isIntersecting; wake(); }).observe(banner);
document.addEventListener('visibilitychange', wake);
new MutationObserver(wake).observe(root, { attributes: true, attributeFilter: ['class'] });          // back from a section
new ResizeObserver(size).observe(banner); size();
} catch (e) { [banner, tag, card, bar].forEach(x => x.remove()); root.classList.remove('hero-3d'); throw e; }
}

/* ---------- start once the dashboard itself has loaded; phones never load the scene ---------- */
if (header && host && !root.classList.contains('map-standalone')) {
  let started = false;
  const start = () => { if (started || !wide.matches || root.classList.contains('hdr-shrinkable')) return; started = true;
    (window.requestIdleCallback || (f => setTimeout(f, 200)))(() => build().catch(e => console.warn('3D banner not shown, the drawing stays:', e.message)), { timeout: 1500 }); };
  const go = () => { start(); wide.addEventListener('change', start); new MutationObserver(start).observe(root, { attributes: true, attributeFilter: ['class'] }); };
  if (document.readyState === 'complete') go(); else addEventListener('load', go);
}
