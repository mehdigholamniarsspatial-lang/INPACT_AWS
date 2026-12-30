/* =====================================================================
   Landing banner ("hero", hero.css) for the main dashboard.
   On the landing page (before any tab is chosen) the header becomes a wide
   banner: an Irish landscape drawn in SVG (sky, hills, coast, wind turbines,
   a power station, grazing cattle and an atmospheric measurement mast), and the
   dashboard's sections as
   floating cards with figures read from the page's own data (Explorer
   Dashboard is this page, so it has no card). Choosing a section turns the
   header into the slim bar with the menu on the left (atmosphere.css,
   menu.css); Explorer Dashboard brings this page back (menu.js).
   Decoration is aria-hidden; the cards are real buttons.
   ===================================================================== */
(function () {
  "use strict";
  const root = document.documentElement;
  if (root.classList.contains("map-standalone")) return;            // /map/ keeps the compact header
  const header = document.querySelector(".app-header");
  const inner = header && header.querySelector(".header-inner");
  if (!header || !inner || header.querySelector(".hero-scene")) return;

  /* ---------- The landscape (viewBox 1600 x 260, anchored to the bottom) ---------- */
  const turbine = (x, y, s, d) => `<g class="hs-turbine" transform="translate(${x} ${y}) scale(${s})">
      <path d="M-1.4 0L-.6 -58H.6L1.4 0Z" class="hs-tower"/>
      <g class="hs-blades" style="animation-duration:${d}s"><path d="M0 -58L-2 -60L0 -92L2 -60Z"/><path d="M0 -58L-2 -60L0 -92L2 -60Z" transform="rotate(120 0 -58)"/>
      <path d="M0 -58L-2 -60L0 -92L2 -60Z" transform="rotate(240 0 -58)"/><circle cx="0" cy="-58" r="2.2"/></g></g>`;
  // Hidden big front-facing face: now and then a cow stops, turns it to the viewer, smiles, hops and burps CH4 (hero-ch4.js)
  const cowFace = `<g class="hs-face-pos" transform="translate(17 -12)"><g class="hs-face" aria-hidden="true">
      <path d="M-4.5 -6.2c-1.8-1-2.6-2.6-2.4-4.2 1 1.4 2.2 2 3.6 2.2zM4.5 -6.2c1.8-1 2.6-2.6 2.4-4.2-1 1.4-2.2 2-3.6 2.2z" class="hs-horn"/>
      <ellipse cx="-8" cy="-3.2" rx="3.6" ry="1.8" transform="rotate(-18 -8 -3.2)" class="hs-ear"/><ellipse cx="8" cy="-3.2" rx="3.6" ry="1.8" transform="rotate(18 8 -3.2)" class="hs-ear"/>
      <ellipse cx="-8.3" cy="-3.1" rx="2" ry=".8" transform="rotate(-18 -8.3 -3.1)" class="hs-ear-in"/><ellipse cx="8.3" cy="-3.1" rx="2" ry=".8" transform="rotate(18 8.3 -3.1)" class="hs-ear-in"/>
      <ellipse cx="0" cy="-1" rx="6.4" ry="7.2" class="hs-skull"/>
      <path d="M-1.6 -8c1 1.2 2.2 1.2 3.2 0 .6 3-.2 6.4-1.6 9-1.4-2.6-2.2-6-1.6-9z" class="hs-blaze"/>
      <g class="hs-eyes"><circle cx="-2.7" cy="-2.6" r="1.7" class="hs-eye"/><circle cx="2.7" cy="-2.6" r="1.7" class="hs-eye"/>
        <circle cx="-2.5" cy="-2.3" r=".9" class="hs-pupil"/><circle cx="2.9" cy="-2.3" r=".9" class="hs-pupil"/>
        <circle cx="-2.2" cy="-2.7" r=".3" class="hs-glint2"/><circle cx="3.2" cy="-2.7" r=".3" class="hs-glint2"/></g>
      <ellipse cx="0" cy="3.6" rx="5" ry="3.4" class="hs-muzzle"/>
      <ellipse cx="-1.8" cy="2.6" rx=".8" ry=".55" class="hs-nostril"/><ellipse cx="1.8" cy="2.6" rx=".8" ry=".55" class="hs-nostril"/>
      <path d="M-2.6 4.4q2.6 2.8 5.2 0" class="hs-smile"/>
      <circle cx="-4.6" cy="1.6" r="1.1" class="hs-blush"/><circle cx="4.6" cy="1.6" r="1.1" class="hs-blush"/></g></g>`;
  // A cow walks slowly forward, turns, walks back and grazes (hero.css); dur / delay keep the herd out of step
  const cow = (x, y, s, flip, dur, delay) => `<g class="hs-cow" role="button" tabindex="0" aria-label="Cow: release a puff of methane" transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})"><title>Cattle: click to release a puff of methane</title>
      <g class="hs-walk" style="animation-duration:${dur}s;animation-delay:-${delay}s"><g class="hs-bob">
      <path d="M-11 -2v8M-6 -1v7M6 -1v7M10 -2v8" class="hs-leg"/>
      <ellipse cx="0" cy="-6" rx="13" ry="6.5" class="hs-hide"/>
      <path d="M-6 -11c3 2 5 6 3 9-3 1-6-1-7-4zM4 -12c2 3 5 4 7 3l1 4c-3 2-8 1-9-2z" class="hs-patch"/>
      <path d="M12 -9l7-1 3 5-2 3-6 0z" class="hs-head" style="animation-delay:-${(delay * 0.7).toFixed(1)}s"/><path d="M-13 -7c-3 2-3 6-2 9" class="hs-tail"/>
      ${cowFace}</g></g></g>`;
  // Cars on the coast road, both ways: [colour, seconds for the whole road, start offset 0..1, direction]
  const CARS = [["#E9EEF2", 16, 0, 1], ["#D7564A", 19, .36, 1], ["#3E7CB1", 14.5, .7, 1],
                ["#F2C14E", 18, .12, -1], ["#5C6670", 21, .5, -1], ["#FFFFFF", 17, .84, -1]];
  const car = c => `<g class="hs-car" style="--car:${c}"><rect class="hs-body" x="-9" y="-6" width="18" height="7" rx="2"/><rect class="hs-body" x="-5" y="-10" width="10" height="5" rx="2"/>
      <rect class="hs-glass" x="-3.6" y="-9" width="7.2" height="3" rx="1"/><circle class="hs-wheel" cx="-5" cy="1.2" r="1.9"/><circle class="hs-wheel" cx="5" cy="1.2" r="1.9"/>
      <circle class="hs-exhaust" cx="-10" cy="-.5" r=".6"/></g>`;
  const tree = (x, y, r) => `<g class="hs-tree"><circle cx="${x}" cy="${y}" r="${r}"/><circle cx="${x + r * .8}" cy="${y + r * .25}" r="${r * .75}"/><circle cx="${x - r * .8}" cy="${y + r * .3}" r="${r * .7}"/></g>`;

  const scene = `
    <svg class="hs-land" viewBox="0 0 1600 260" preserveAspectRatio="xMidYMax slice" role="group" aria-label="Illustration: Irish farmland, peatland and coast; the cows and the bog can be clicked">
      <defs>
        <linearGradient id="hsSea" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5DB4DE"/><stop offset="1" stop-color="#2E86BD"/></linearGradient>
        <linearGradient id="hsHillA" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#A5CF77"/><stop offset="1" stop-color="#7DB458"/></linearGradient>
        <linearGradient id="hsHillB" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#7EBB52"/><stop offset="1" stop-color="#4F9A3C"/></linearGradient>
        <linearGradient id="hsWaveA" x1="0" x2="1"><stop offset="0" stop-color="#0B6B6A"/><stop offset=".55" stop-color="#0E8C8A"/><stop offset="1" stop-color="#14A3A0"/></linearGradient>
        <linearGradient id="hsWaveB" x1="0" x2="1"><stop offset="0" stop-color="#9FE3DD" stop-opacity=".9"/><stop offset="1" stop-color="#E7FAF7" stop-opacity=".9"/></linearGradient>
      </defs>
      <path class="hs-mtn" d="M0 176C120 150 210 158 300 148S470 128 560 146 700 134 780 150 930 120 1040 146 1180 150 1240 160V200H0Z"/>
      <rect x="980" y="168" width="620" height="60" fill="url(#hsSea)"/>
      <path class="hs-glint" d="M1060 186h90M1180 194h120M1330 182h80M1250 204h70"/>
      <path d="M0 186C160 168 300 176 420 170S640 160 760 176 980 182 1100 196 1200 206 1240 214V260H0Z" fill="url(#hsHillA)"/>
      <g class="hs-peat" role="button" tabindex="0" aria-label="Peatland: release methane bubbles from the bog pools">
        <title>Peatland: wet bogs release methane. Click to see the bog pools bubble</title>
        <path class="hs-bog" d="M24 184C70 176 120 181 170 178S260 175 300 178 380 175 440 179L446 204H18Z"/>
        <path class="hs-bog-dark" d="M40 190C90 186 140 191 190 188S290 186 330 189 400 187 436 190L440 204H30Z"/>
        <ellipse class="hs-heather" cx="70" cy="184" rx="22" ry="3.4"/><ellipse class="hs-heather" cx="205" cy="182" rx="26" ry="3.2"/>
        <ellipse class="hs-heather" cx="330" cy="183" rx="20" ry="3"/><ellipse class="hs-heather" cx="415" cy="185" rx="16" ry="2.6"/>
        <ellipse class="hs-pool" cx="96" cy="190" rx="13" ry="2.6"/><ellipse class="hs-pool" cx="168" cy="194" rx="9" ry="2.1"/>
        <ellipse class="hs-pool" cx="278" cy="189" rx="12" ry="2.4"/><ellipse class="hs-pool" cx="388" cy="193" rx="9" ry="2"/>
        <path class="hs-turf" d="M124 189l4-5 4 5zM131 189l4-5 4 5zM127.5 185l4-4.5 4 4.5zM222 191l4-5 4 5zM229 191l4-5 4 5zM346 189l3.5-4.5 3.5 4.5zM352 189l3.5-4.5 3.5 4.5z"/>
        <path class="hs-turf-bank" d="M110 196h52v2.4h-52zM300 196h46v2.2h-46z"/>
        <g class="hs-cotton"><circle cx="52" cy="182" r="1.3"/><circle cx="61" cy="184" r="1.3"/><circle cx="118" cy="186" r="1.3"/><circle cx="150" cy="182" r="1.3"/><circle cx="190" cy="184" r="1.3"/><circle cx="212" cy="186" r="1.3"/><circle cx="246" cy="182" r="1.3"/><circle cx="262" cy="184" r="1.3"/><circle cx="309" cy="186" r="1.3"/><circle cx="322" cy="182" r="1.3"/><circle cx="360" cy="184" r="1.3"/><circle cx="402" cy="186" r="1.3"/><circle cx="428" cy="182" r="1.3"/></g>
      </g>
      ${turbine(250, 172, .72, 7)}${turbine(300, 168, .62, 8.5)}${turbine(345, 171, .55, 6.4)}
      <g class="hs-plant">
        <rect x="520" y="160" width="120" height="22" rx="1"/><rect x="545" y="148" width="34" height="14"/>
        <rect x="650" y="166" width="46" height="16" rx="1"/>
        <path class="hs-stack" d="M592 182V138h7v44zM612 182V130h8v52zM706 182V144h6v38z"/>
        <path class="hs-band" d="M592 142h7v4h-7zM612 134h8v4h-8zM706 148h6v4h-6z"/>
      </g>
      <!-- chimney tops: where the CO2 leaves the power station (hero-ch4.js); the white smoke puffs were removed -->
      <g class="hs-stack-tops"><circle class="hs-stack-top" cx="595.5" cy="137" r="1.5"/><circle class="hs-stack-top" cx="616" cy="129" r="1.5"/><circle class="hs-stack-top" cx="709" cy="143" r="1.5"/></g>
      ${tree(470, 186, 7)}${tree(760, 184, 8)}${tree(820, 188, 6)}${tree(905, 190, 7)}
      <path d="M0 214C140 198 280 206 420 202S700 196 820 206 1060 222 1200 216 1460 206 1600 214V260H0Z" fill="url(#hsHillB)"/>
      <path class="hs-road" d="M760 260C820 238 900 226 1000 220S1160 210 1240 214"/>
      <path class="hs-road-mid" d="M760 260C820 238 900 226 1000 220S1160 210 1240 214"/>
      <g class="hs-cars">${CARS.map(c => car(c[0])).join("")}</g>
      ${cow(170, 226, .95, false, 80, 5)}${cow(250, 220, .8, true, 64, 30)}${cow(380, 228, 1, false, 96, 52)}
      ${tree(1270, 210, 13)}${tree(1310, 206, 16)}${tree(1600, 200, 22)}${tree(1560, 210, 15)}
      <!-- the measurement tower is its own element now (hero-ch4.js), so it is always on screen -->
      <path d="M0 236C220 252 440 214 760 236S1300 262 1600 222V260H0Z" fill="url(#hsWaveB)"/>
      <path d="M0 246C260 262 520 232 840 248S1360 264 1600 238V260H0Z" fill="url(#hsWaveA)"/>
    </svg>
    <div class="hs-clouds" aria-hidden="true"><span></span><span></span><span></span><span></span></div>`;

  /* ---------- Guided tours button (top right of the banner) ----------
     27 Nov 2026: the menu cards were removed from the banner; on this first page the title bar of each
     panel now opens its section (sections.js).
     3 Dec 2026: this button opens the Guided tours window (data-tour-picker, handled by tour.js; it was the
     User Guide button, which stays in the menu). A soft red light travels round its edge (.hs-halo, hero.css)
     until it is pressed; then the halo stays still. */
  const guide = document.createElement("button");
  guide.type = "button";
  guide.className = "hs-guide";
  guide.setAttribute("data-tour-picker", "");
  guide.innerHTML = `<span class="hs-halo" aria-hidden="true"><span class="hs-halo-ring"></span></span><i class="bi bi-signpost-split" aria-hidden="true"></i><span class="hs-guide-l">Guided tours</span>`;
  guide.title = "Take a guided tour of the dashboard";
  guide.setAttribute("aria-label", "Guided tours: interactive step-by-step walkthroughs of the dashboard");
  guide.addEventListener("click", () => guide.classList.add("hs-calm"));
  const nav = document.createElement("div");      // no menu cards any more: kept empty, so the drag code below moves only the logo

  const wrap = document.createElement("div");
  wrap.className = "hero-scene";               // decorative, except the cows and the bog (buttons, hero-ch4.js)
  wrap.innerHTML = scene;
  header.prepend(wrap);
  header.appendChild(guide);                    // top right corner of the banner (hero.css)

  // The cards line up under the title (its left edge moves with the logo size)
  const text = inner.querySelector(".header-text");
  const funder = inner.querySelector(".brand-funder");
  const align = () => {
    if (text) inner.style.setProperty("--hs-text-x", (text.offsetLeft + 22) + "px");
    // the Guided tours button sits in the corner. Where the funder logo reaches under it, the button first
    // shows its icon only (.hs-compact); if that is not enough the logo moves left, clear of it (or down, if
    // there is no room beside the title)
    if (funder) {
      funder.style.marginRight = ""; funder.style.marginTop = "";
      guide.classList.remove("hs-compact");
      const hits = () => {
        const g = guide.getBoundingClientRect(), f = funder.getBoundingClientRect();
        return g.width && f.width && f.right > g.left - 10 && f.left < g.right && f.top < g.bottom + 6;
      };
      if (hits()) guide.classList.add("hs-compact");
      const g = guide.getBoundingClientRect(), f = funder.getBoundingClientRect();
      if (hits()) {
        funder.style.marginRight = Math.ceil(f.right - (g.left - 10)) + "px";
        const f2 = funder.getBoundingClientRect(), t = text ? text.getBoundingClientRect() : null;
        if (f2.right > g.left - 10 || (t && f2.top < t.bottom && f2.left < t.right + 8)) {
          funder.style.marginRight = "";
          funder.style.marginTop = Math.ceil(parseFloat(getComputedStyle(funder).marginTop) + g.bottom + 6 - f.top) + "px";
        }
      }
    }
  };
  align();
  window.addEventListener("resize", () => { align(); clampAll(); requestAnimationFrame(align); });
  if (window.ResizeObserver) new ResizeObserver(() => requestAnimationFrame(align)).observe(header);   // also once the fonts and logos have loaded
  if (window.ResizeObserver && text) new ResizeObserver(align).observe(text);

  /* ---------- Movable cards and logo: they stay still until you drag them ----------
     A card (or the INPACT logo) follows the pointer (mouse, pen or touch) once it has moved a few
     pixels; a short press is still a click (a card opens its section). Shift + arrow keys move the
     focused card or logo. Positions are offsets from their places. Nothing floats or tilts by itself
     (27 Nov 2026: the slow floating was dizzying).
     3 Dec 2026: the "Reset layout" button was removed, so positions are no longer kept between visits:
     a moved logo goes back to its place when the page is loaded again (old saved positions are cleared). */
  const POS_KEY = "inpact.hero.cards";
  const cards = [...nav.querySelectorAll(".hs-card")];
  cards.forEach(c => { c.dataset.key = c.dataset.tab || "tours"; });
  const brandEl = document.getElementById("brandBtn");
  const logo = inner.querySelector(".brand-inpact");
  if (logo) {
    logo.dataset.key = "logo";
    // the browser's own image dragging would cancel ours after the first few pixels
    logo.querySelectorAll("img").forEach(im => { im.draggable = false; });
    logo.addEventListener("dragstart", e => e.preventDefault());
  }
  const items = logo ? [...cards, logo] : cards;                  // everything that can be moved
  const pos = {};
  try { localStorage.removeItem(POS_KEY); } catch (e) { /* storage blocked */ }
  const savePos = () => {};
  const setOff = (c, x, y) => {
    c.style.setProperty("--dx", Math.round(x) + "px"); c.style.setProperty("--dy", Math.round(y) + "px");
    if (x || y) pos[c.dataset.key] = [Math.round(x), Math.round(y)]; else delete pos[c.dataset.key];
  };
  const offOf = c => (pos[c.dataset.key] || [0, 0]);
  // Keep an item inside the banner (its offset is measured from its own place)
  function bounds(c) {
    const h = header.getBoundingClientRect(), r = c.getBoundingClientRect(), [ox, oy] = offOf(c);
    const bl = r.left - ox, bt = r.top - oy;
    return { minX: h.left + 8 - bl, maxX: h.right - 8 - (bl + r.width), minY: h.top + 8 - bt, maxY: h.bottom - 30 - (bt + r.height) };
  }
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  function clampAll() {
    if (!header.offsetParent) return;
    items.forEach(c => { const [x, y] = offOf(c); if (!x && !y) return; const b = bounds(c); setOff(c, clamp(x, b.minX, b.maxX), clamp(y, b.minY, b.maxY)); });
    savePos(); syncReset();
  }

  // A one-time hint (the "Reset layout" button that was here was removed on 3 Dec 2026)
  const syncReset = () => {};
  const hint = document.createElement("div");
  hint.className = "hs-hint"; hint.setAttribute("role", "status");
  hint.innerHTML = `<i class="bi bi-arrows-move" aria-hidden="true"></i>Tip: drag the cards or the logo to arrange the banner`;
  inner.appendChild(hint);
  const HINT_KEY = "inpact.hero.hint";
  let hinted = false; try { hinted = localStorage.getItem(HINT_KEY) === "1"; } catch (e) { hinted = true; }
  // (the drag tip is no longer shown: with the menu cards gone, only the logo can be moved)
  const hintDone = () => { hint.classList.remove("on"); try { localStorage.setItem(HINT_KEY, "1"); } catch (e) { /* storage blocked */ } };

  items.forEach(c => { const [x, y] = offOf(c); setOff(c, x, y); });
  syncReset();
  requestAnimationFrame(clampAll);

  // Dragging
  let drag = null, justDragged = false, zTop = 3;
  const toFront = c => { if (c !== logo) c.style.zIndex = String(++zTop); };   // the card moved last stays on top
  const startDrag = (c, e) => {
    if (!c || e.button > 0) return;
    const [ox, oy] = offOf(c);
    drag = { c, id: e.pointerId, sx: e.clientX, sy: e.clientY, ox, oy, b: bounds(c), moving: false };
  };
  nav.addEventListener("pointerdown", e => startDrag(e.target.closest(".hs-card"), e));
  if (logo) logo.addEventListener("pointerdown", e => { if (!root.classList.contains("hdr-shrinkable")) startDrag(logo, e); });   // on the banner only
  window.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moving) {
      if (Math.hypot(dx, dy) < 6) return;                            // a click, not a drag (yet)
      drag.moving = true;
      try { drag.c.setPointerCapture(drag.id); } catch (err) { /* old browsers */ }
      drag.c.classList.add("hs-dragging"); nav.classList.add("hs-has-drag");
      hintDone();
    }
    e.preventDefault();
    setOff(drag.c, clamp(drag.ox + dx, drag.b.minX, drag.b.maxX), clamp(drag.oy + dy, drag.b.minY, drag.b.maxY));
  }, { passive: false });
  const endDrag = e => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (drag.moving) {
      drag.c.classList.remove("hs-dragging"); nav.classList.remove("hs-has-drag");
      toFront(drag.c); savePos(); syncReset(); justDragged = true; setTimeout(() => { justDragged = false; }, 0);
    }
    drag = null;
  };
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);
  // A drag must not also open the section (or the tours, or the logo's menu) when the button is released
  const stopAfterDrag = e => { if (justDragged) { e.preventDefault(); e.stopPropagation(); } };
  nav.addEventListener("click", stopAfterDrag, true);
  if (brandEl) brandEl.addEventListener("click", stopAfterDrag, true);

  // Keyboard: Shift + arrows move the focused card, or the logo when the brand is focused (10 px a step)
  const keyMove = (c, e) => {
    const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
    if (!c || !step || !e.shiftKey) return;
    e.preventDefault(); e.stopPropagation();
    const [x, y] = offOf(c), b = bounds(c);
    setOff(c, clamp(x + step[0], b.minX, b.maxX), clamp(y + step[1], b.minY, b.maxY)); toFront(c); savePos(); syncReset(); hintDone();
  };
  nav.addEventListener("keydown", e => keyMove(e.target.closest(".hs-card"), e));
  if (brandEl && logo) brandEl.addEventListener("keydown", e => { if (!root.classList.contains("hdr-shrinkable")) keyMove(logo, e); });

  // A soft highlight follows the pointer over a card (light only: the card itself does not move)
  nav.addEventListener("pointermove", e => {
    const c = e.target.closest(".hs-card"); if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty("--gx", ((e.clientX - r.left) / r.width * 100).toFixed(0) + "%");
    c.style.setProperty("--gy", ((e.clientY - r.top) / r.height * 100).toFixed(0) + "%");
  });

  // Scrolled past the banner (landing page): the menu slides in as a bar at the top (hero.css)
  const onScroll = () => {
    if (root.classList.contains("hdr-shrinkable")) { root.classList.remove("hero-past"); return; }
    root.classList.toggle("hero-past", window.scrollY > header.offsetHeight - 24);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // The cars drive along the coast road, both ways (each in its own lane); hero-ch4.js puffs CO2 from their exhausts
  const carEls = [...wrap.querySelectorAll(".hs-car")], road = wrap.querySelector(".hs-road");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (carEls.length && road && road.getTotalLength) {
    const L = road.getTotalLength();
    const place = now => carEls.forEach((el, i) => {
      const [, dur, off, dir] = CARS[i];
      const f = ((now / 1000) / dur + off) % 1;                        // 0..1 along the trip
      const near = dir > 0 ? f : 1 - f;                                // 0 at the far end, 1 at the near end
      const at = L * (1 - near), ahead = Math.min(L, Math.max(0, at - 2 * dir));
      const p = road.getPointAtLength(at), q = road.getPointAtLength(ahead);
      let a = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
      const nx = -(q.y - p.y), ny = q.x - p.x, nl = Math.hypot(nx, ny) || 1, lane = 2.1;   // each keeps to its left
      const s = 0.55 + 0.45 * near, left = Math.cos(a * Math.PI / 180) < 0;
      if (left) a -= 180;                                              // heading left: mirrored, never upside down
      el.setAttribute("transform", `translate(${(p.x - nx / nl * lane).toFixed(1)} ${(p.y - 1 - ny / nl * lane).toFixed(1)}) rotate(${a.toFixed(1)}) scale(${(left ? -s : s).toFixed(2)} ${s.toFixed(2)})`);
    });
    place(performance.now());
    const step = now => {
      if (!root.classList.contains("hdr-shrinkable") && !root.classList.contains("hero-3d") && !still.matches && !document.hidden) place(now);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
})();
