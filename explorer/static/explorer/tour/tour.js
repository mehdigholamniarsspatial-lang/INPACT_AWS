/* =====================================================================
   INPACT Explorer: in-app guided walkthroughs
   ---------------------------------------------------------------------
   A step-by-step tour that dims the dashboard, puts a spotlight on the
   control being explained and shows a short professional description in
   a card beside it. Each step can be done by the viewer (the spotlight is
   a hole, so the real control is usable). The steps build on each other:
   pressing Next on a step whose task is not done yet performs it first.

   Works on the main dashboard (controls in the page and inside the
   Spatial Mapping frame, /map/?embed=1, same origin) and on /map/ opened
   on its own. Inside the frame (map-embed) it does nothing: the parent
   page runs the tour.

   Tours are defined in TOURS below. A step:
     id, phase, title, text (HTML), tip / warn (HTML), summary (one line for the User Guide outline)
     where   : "page" (dashboard) or "map" (Spatial Mapping workspace)
     pageOnly: skip on /map/ opened on its own
     target  : selector, list of selectors or fn(ctx) -> Element(s); none = centred card
     place   : preferred card side: "right" | "left" | "bottom" | "top" (or a function returning one)
     prepare : async fn(ctx) run before the step is shown (open a section…)
     task    : what the viewer should do (shown with a tick when done)
     done    : fn(ctx) -> true once the step's task is complete
     auto    : async fn(ctx) that performs the step (Next, when not done; Auto-play)
     noReplay (not repeated when a tour is started mid-way, e.g. downloads)
     skip    : true leaves the step out (kept for later)

   Launch: window.inpactTour.start(id, stepIndex), [data-tour-start="id"]
   (optional data-tour-step), [data-tour-picker]. [data-tour-outline="id"]
   is filled with the tour's steps as text (User Guide).
   Progress is kept in this browser only (localStorage).
   ===================================================================== */
(function () {
  "use strict";
  const root = document.documentElement;
  if (root.classList.contains("map-embed")) return;          // the dashboard around the frame runs tours
  const STANDALONE = root.classList.contains("map-standalone");
  const STORE_POS = "inpact.tour.pos", STORE_DONE = "inpact.tour.done", STORE_NUDGE = "inpact.tour.nudged";
  const STORE_LAST = "inpact.tour.last";                 // id of the tour started last (Guided tours opens on its page)
  const STORE_WELCOME = "inpact.tour.welcome";         // { last: time shown, never: true } (welcome window)
  const WELCOME_EVERY_DAYS = 30;                         // shown again at most once a month, unless "Don't show this again"
  // ".v3": the default delay became 5 s (3 Dec 2026, a calmer Auto-play), so an earlier saved value does not carry over
  const PLAY_DELAY = 5;
  const STORE_DELAY = "inpact.tour.delay.v3", STORE_DL = "inpact.tour.playDownloads";
  /* Soft step changes: the card fades out, the highlight glides to the next control, then the new card fades in.
     In Auto-play the change from one card to the next takes one second (0.5 s out + 0.5 s in, matching .gt-slow
     in tour.css). Each step then stays for the Delay only (no extra reading time, 4 Dec 2026). Values in ms. */
  const SWAP = { out: 260, in: 320, playOut: 500, playIn: 500, maxHidden: 900 };
  const calmMotion = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function waitFor(fn, timeout = 9000, every = 120) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try { const v = fn(); if (v) return v; } catch (e) { /* not ready yet */ }
      await sleep(every);
    }
    return null;
  }
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } }
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- The Spatial Mapping workspace (frame or this page) ---------- */
  const frameEl = () => (STANDALONE ? null : document.getElementById("smFrame"));
  function mapDoc() {
    if (STANDALONE) return document;
    const f = frameEl();
    try {
      const d = f && f.contentDocument;
      return d && d.getElementById("msSteps") && d.readyState !== "loading" ? d : null;
    } catch (e) { return null; }
  }
  const tabActive = name => { const p = document.getElementById("tab-" + name); return !!(p && p.classList.contains("active")); };
  async function ensureMapping() {
    if (!STANDALONE && !tabActive("mapping") && typeof window.activateTab === "function") {
      if (!location.hash.startsWith("#mapping")) history.replaceState(null, "", location.pathname + location.search + "#mapping/RasterLayer");
      await openTab("mapping");
    }
    const d = await waitFor(mapDoc, 20000);
    if (!d) throw new Error("The Spatial Mapping workspace did not load. Please check your connection and try again.");
    if (!STANDALONE && window.scrollY > 0) window.scrollTo({ top: 0, behavior: "smooth" });   // the workspace fills the screen
    // Raster Layer view (not Air Quality), and the layer panel open; the Air Quality tour keeps its own view
    const ras = d.getElementById("msMapping");
    if (tourMode() !== "aq" && ras && ras.getAttribute("aria-pressed") !== "true") { await tap(ras); await sleep(300); }
    return d;
  }

  /* Helpers handed to the steps (ctx) */

  /* ---------- Click marker (8 Dec 2026) ----------
     When the tour performs a step for the viewer (Next on an unfinished step, or Auto-play), every control it
     presses is shown: a pointer moves onto it and presses, and soft red rings spread out from the spot and fade
     (.gt-clickfx, tour.css). pClick and ctx.click pause a moment first so the pointer is seen before the click;
     other presses (radios, checkboxes, lists, sliders) are marked as they happen. */
  // fx.on: a step's action is running; while a tour is open, its set-up (prepare) is marked too, except
  // fx.ff: the quick set-up of the earlier steps when a tour starts part-way through
  const fx = { on: false, ff: false, last: null, at: 0, docs: new WeakSet() };
  const fxActive = () => { if (fx.ff) return false; if (fx.on) return true; try { return !!(st && st.tour); } catch (e) { return false; } };
  // the element the viewer sees: a hidden radio or checkbox (e.g. a Bootstrap button-style option, clipped away) shows its label
  function fxTarget(el) {
    if (!el || !el.getBoundingClientRect) return null;
    if (el.labels && el.labels[0]) {
      const r = el.getBoundingClientRect(), cs = (el.ownerDocument.defaultView || window).getComputedStyle(el);
      const hidden = r.width < 4 || r.height < 4 || cs.opacity === "0" || cs.visibility === "hidden" ||
        (cs.clip && cs.clip !== "auto") || (cs.clipPath && cs.clipPath !== "none") || el.classList.contains("btn-check");
      if (hidden) return el.labels[0];
    }
    return el;
  }
  function fxSpot(el) {
    el = fxTarget(el);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    let x = r.left + r.width / 2, y = r.top + r.height / 2;
    const fr = el.ownerDocument !== document && el.ownerDocument.defaultView && el.ownerDocument.defaultView.frameElement;
    if (fr) { const f = fr.getBoundingClientRect(); x += f.left; y += f.top; }
    if (x < 4 || y < 4 || x > window.innerWidth - 4 || y > window.innerHeight - 4) return null;
    // covered by something else (e.g. the sticky menu at the top of a narrow window): not seen yet
    const d = el.ownerDocument, lx = x - (fr ? fr.getBoundingClientRect().left : 0), ly = y - (fr ? fr.getBoundingClientRect().top : 0);
    // the tour's own layers (dimming, card, markers) are not the page
    const under = (doc, px, py) => doc.elementsFromPoint(px, py).find(e => !e.closest(".gt-root, .gt-picker, .gt-clickfx, .gt-nudge"));
    const top = under(d, lx, ly);
    // covered by something else; a sibling in the same small widget (the two handles of a range slider) does not count
    if (top && !el.contains(top) && !top.contains(el) && top.parentElement !== el.parentElement) return null;
    if (fr) { const ft = under(document, x, y); if (ft && ft !== fr && !ft.contains(fr)) return null; }
    return { x, y };
  }
  function clickFx(el) {
    if (!fxActive()) return;
    const now = Date.now();
    if (fx.last === el && now - fx.at < 700) return;              // one marker per press
    fx.last = el; fx.at = now;
    drawFx(fxSpot(el));
  }
  // the marker itself, at a point of the window
  function drawFx(p) {
    if (!p || p.x < 4 || p.y < 4 || p.x > window.innerWidth - 4 || p.y > window.innerHeight - 4) return false;
    const m = document.createElement("div");
    m.className = "gt-clickfx";
    m.setAttribute("aria-hidden", "true");
    m.style.left = p.x + "px"; m.style.top = p.y + "px";
    m.innerHTML = `<span class="r"></span><span class="r"></span><span class="r"></span><span class="d"></span>
      <svg class="c" viewBox="0 0 24 24" width="28" height="28"><path d="M3 2 L3 19 L7.6 14.8 L10.6 21.4 L13.6 20.1 L10.7 13.6 L16.8 13.6 Z" fill="#111" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    document.body.appendChild(m);
    setTimeout(() => m.remove(), 1700);
    return true;
  }
  // a click on a spot that is not a control, e.g. a year on the Trend Analysis chart
  async function fxAt(p) {
    if (!fxActive() || !p) return;
    if (drawFx(p)) await sleep(420);
  }
  // presses made by the tour's own code (not the viewer's): isTrusted is false
  function fxListen(doc) {
    if (!doc || fx.docs.has(doc)) return;
    fx.docs.add(doc);
    doc.addEventListener("click", e => { if (fxActive() && !e.isTrusted && !e.target.closest(".gt-root, .gt-picker")) clickFx(e.target); }, true);
  }
  fxListen(document);
  setInterval(() => { if (fxActive()) { try { fxListen(mapDoc()); } catch (e) { /* no frame */ } } }, 300);
  // Before the tour presses or sets a control: bring it into view if needed, show the pointer, then wait a moment
  async function fxBefore(el) {
    if (!fxActive() || !el) return;
    if (!fxSpot(el)) {
      const t = fxTarget(el);
      if (t && t.getBoundingClientRect().width) {
        try { revealEl(t); } catch (e) { /* stays where it is */ }
        await waitFor(() => fxSpot(el), 1500, 80);                  // a smooth scroll takes a moment
        // still hidden behind something on this page (a sticky bar): bring it to the middle of the window
        if (!fxSpot(el) && t.ownerDocument === document) {
          t.scrollIntoView({ block: "center", behavior: calmMotion() ? "smooth" : "auto" });
          await waitFor(() => fxSpot(el), 1500, 80);
        }
        // in Spatial Mapping the map's left panel can lie over the results panel: fold it away, as the steps do
        if (!fxSpot(el) && t.ownerDocument !== document) {
          try { await ctx.uncover(t); } catch (e) { /* leave it */ }
          await waitFor(() => fxSpot(el), 1000, 80);
        }
        await sleep(150);
      }
    }
    clickFx(el);
    if (fxSpot(el)) await sleep(380);
  }
  // Press a control the way a viewer would, with the marker
  async function tap(el) { if (!el) return; await fxBefore(el); el.click(); }
  // Set a drop-down list, slider or field, with the marker
  async function setVal(el, v, types = ["input", "change"]) {
    await fxBefore(el);
    el.value = v;
    types.forEach(t => fire(el, t));
  }
  // Open a section of the dashboard; the marker shows its button in the left menu
  async function openTab(name) {
    if (STANDALONE || typeof window.activateTab !== "function" || tabActive(name)) return;
    const b = document.querySelector(`#mainMenu .tab-btn[data-tab="${name}"]`);
    if (b) await fxBefore(b);
    window.activateTab(name);
  }
  function fire(el, type) {
    const W = el.ownerDocument.defaultView || window;
    if (type === "change" || type === "input") clickFx(el);          // a list, slider or field set by the tour
    el.dispatchEvent(new W.Event(type, { bubbles: true }));
  }
  const ctx = {
    doc: mapDoc,
    q(sel) { const d = mapDoc(); return d ? d.querySelector(sel) : null; },
    page(sel) { return document.querySelector(sel); },
    wait: waitFor,
    sleep,
    // Open a numbered step of the map's left panel (its header button) if it is folded
    async openStep(btnId) {
      await ctx.showSide();
      const b = await waitFor(() => ctx.q("#" + btnId));
      if (b && b.getAttribute("aria-expanded") !== "true") { await tap(b); await sleep(260); }
    },
    // The map's left (layer) panel: on medium and small screens it lies over the results panel below
    // the map. showSide opens it again; uncover folds it away when it covers the element of a step.
    sideHidden() { const d = mapDoc(); return !!d && d.documentElement.classList.contains("ms-side-hidden"); },
    async showSide() { if (ctx.sideHidden()) { const t = ctx.q("#msSideToggle"); if (t) { await tap(t); await sleep(350); } } },
    async uncover(el) {
      const side = ctx.q("#mapSide");
      if (!el || !side || ctx.sideHidden()) return;
      const a = side.getBoundingClientRect(), b = el.getBoundingClientRect();
      if (a.width && a.right > b.left + 4 && a.left < b.right - 4 && a.bottom > b.top && a.top < b.bottom) {
        const t = ctx.q("#msSideToggle"); if (t) { await tap(t); await sleep(400); }
      }
    },
    async click(sel) {
      const el = await waitFor(() => { const e = ctx.q(sel); return e && !e.disabled && e; });
      if (!el) throw new Error("This control is not available yet. Complete the previous steps first.");
      await fxBefore(el);
      await tap(el); await sleep(200); return el;
    },
    // Choose an option of a drop-down by value or label, once it is enabled and filled
    async select(sel, val) {
      const match = e => [...e.options].find(o => o.value === val || o.textContent.trim() === val);
      const el = await waitFor(() => { const e = ctx.q(sel); return e && !e.disabled && match(e) && e; }, 12000);
      if (!el) throw new Error("The list is still loading or this option is not available. Please try again in a moment.");
      await setVal(el, match(el).value); await sleep(250);
    },
    pressed: sel => { const e = ctx.q(sel); return !!e && (e.getAttribute("aria-checked") === "true" || e.getAttribute("aria-selected") === "true" || e.getAttribute("aria-pressed") === "true"); },
    fire
  };

  // The layer selected in the left panel is in the time series plot: its "Add to plot" button then
  // reads "Already in the plot" (a layer of another gas, or none, does not count)
  const inPlot = c => { const b = c.q("#tsAdd"); return !!b && /already/i.test(b.textContent); };
  // Time series analysis on (the tab above step 1 works as a switch: clicking it when ON closes it)
  const tsOn = c => c.pressed("#msTabTs");
  // The menu: floating cards on the landing banner, a rail on the left once a section is open (768 px and
  // wider), or the fold-away menu on phones. menuPrep shows it; menuSide puts the card beside it.
  const railOn = () => root.classList.contains("hdr-shrinkable") && window.innerWidth >= 768;
  const menuSide = () => (railOn() ? "right" : "bottom");
  async function menuPrep() {
    if (!root.classList.contains("hdr-shrinkable")) { window.scrollTo({ top: 0, behavior: "smooth" }); await sleep(450); return; }
    if (!railOn() && typeof window.showMainMenu === "function") { window.showMainMenu(false); await sleep(350); }
  }
  const menuItem = tab => [`.panel-head[data-go-section="${tab}"]`, `#mainMenu .tab-btn[data-tab="${tab}"]`];

  /* =====================================================================
     TOURS
     A tour with requireTs keeps the Time series analysis on during its map steps.
     ===================================================================== */
  const TOURS = {};

  /* ---------- Spatial Mapping: time series (recorded workflow) ---------- */
  TOURS["mapping-timeseries"] = {
    title: "Spatial Mapping: build a time series",
    icon: "bi-graph-up",
    eyebrow: "Time series tour",
    summary: "Plot livestock methane from MapEIre, style and download the map, then export, animate and map its change for Dublin.",
    minutes: 8,
    requireTs: true,
    steps: [
      {
        id: "intro", phase: "Overview",
        title: "Build an emission time series from the maps",
        text: `<p>This walkthrough takes you through a complete Spatial Mapping analysis using a real example: <b>methane (CH&#8324;) emitted by livestock</b>, from the EPA&rsquo;s MapEIre national emission maps.</p>
               <ul class="gt-outline">
                 <li><i class="bi bi-check2-circle"></i>Select a dataset and a layer</li>
                 <li><i class="bi bi-check2-circle"></i>Plot its time series</li>
                 <li><i class="bi bi-check2-circle"></i>Style the map</li>
                 <li><i class="bi bi-check2-circle"></i>Download the map as a JPEG</li>
                 <li><i class="bi bi-check2-circle"></i>Focus the analysis on a county</li>
                 <li><i class="bi bi-check2-circle"></i>Export a grid of maps with the graph</li>
                 <li><i class="bi bi-check2-circle"></i>Animate the maps over time</li>
                 <li><i class="bi bi-check2-circle"></i>Map the change from the first year</li>
               </ul>`,
        tip: `Each step highlights the control to use. Use it yourself, or just press <b>Next</b>: a step you have not done is performed for you before the tour moves on. Five steps can save a file to your computer.`
      },
      {
        id: "open", phase: "Getting started", where: "page", pageOnly: true,
        title: "Open the Spatial Mapping section",
        text: `<p><b>Spatial Mapping</b> is the dashboard&rsquo;s map workspace. It places gridded emission estimates for Ireland on a satellite base map, so you can see <b>where</b> emissions occur and <b>how they change</b> over time.</p>`,
        target: menuItem("mapping"), place: menuSide,
        prepare: menuPrep,
        task: "Click the title of panel 2, Spatial Environmental Mapping (or Spatial Mapping in the menu).",
        done: () => tabActive("mapping"),
        auto: async () => { await ensureMapping(); }
      },
      {
        id: "analysis", phase: "Getting started", where: "map",
        title: "Check that the Time series analysis is on",
        summary: "Time series opens by default (its tab shows ON). Leave it on: clicking an open analysis again closes it and hides the time series panel.",
        text: `<p>The workspace offers two analyses. <b>Time series</b> follows a layer through every year in which it is available, for a single grid cell, a region you define or the whole map. <b>Compare</b> maps the difference between two layers.</p>
               <p><b>Time series</b> opens by default: its tab shows <b>ON</b>, the panel lists six steps and the time series panel is open on the right of the map. If it does not show ON, select it.</p>`,
        warn: `Do not click <b>Time series</b> when it already shows ON. The tab works as a switch: clicking an open analysis closes it, which hides the time series panel and steps 3 and 4. If this happens, the tour switches it back on for you.`,
        target: "#msModes", place: "right",
        task: "Make sure Time series shows ON.",
        done: tsOn,
        auto: async c => { if (!tsOn(c)) await c.click("#msTabTs"); }
      },
      {
        id: "gas", phase: "Select the data", where: "map",
        title: "Step 1a · Choose the gas and its dataset",
        summary: "The analysis starts with what you want to follow and where the numbers come from. This example uses Methane (CH₄) from MapEIre, the EPA national inventory on a 1 km grid.",
        text: `<p>One list holds every <b>greenhouse gas</b> and <b>air pollutant</b>, in groups. Beside each one are the <b>datasets that have it</b>: press a dataset to choose both together.</p>
               <ul><li><b>MapEIre</b>: the EPA national inventory mapped on a 1&nbsp;km grid (2015, 2016, 2019), with the widest list of substances.</li>
                   <li><b>EDGAR</b>: the European Commission&rsquo;s bottom-up inventory: greenhouse gases 2000&ndash;2024, and air pollutants 1970&ndash;2022.</li>
                   <li><b>EMEP</b>: reported ammonia for the whole island (2024).</li>
                   <li><b>Inverse model</b>: top-down estimates of CH&#8324; and N&#8322;O derived from atmospheric measurements.</li></ul>
               <p>Open the list and, beside <b>CH&#8324; &middot; Methane</b>, press <b>MapEIre</b>.</p>`,
        tip: `Later you can press another dataset beside the same gas, to plot CH&#8324; from MapEIre, EDGAR and the Inverse model in one graph. Choosing another gas or dataset clears step 2.`,
        target: [".ms-gas", "#msGasMenu"], place: "right",
        prepare: c => c.openStep("msStep1Btn"),
        task: "Beside CH₄ · Methane, press MapEIre.",
        done: c => { const g = c.q("#msGas"), s = c.q("#mapDataset"); return !!g && g.value === "CH4" && !!s && s.value === "mapeire"; },
        auto: async c => {
          if (!c.q("#msGasMenu")?.matches(":popover-open")) await c.click("#msGasBtn");
          await c.click('.ms-gm-row[data-gas="CH4"] [data-ds="mapeire"]');
        }
      },
      {
        id: "dataset", phase: "Select the data", where: "map",
        title: "Step 1b · Choose the boundary",
        summary: "The boundary is the area the map, the totals and the graph cover. MapEIre covers the Republic of Ireland (ROI).",
        text: `<p>Pick <b>one</b> of the areas the dataset covers: <b>All-island</b>, <b>ROI</b> (Republic of Ireland) or <b>NI</b> (Northern Ireland). Only the areas the dataset has are shown.</p>
               <p>MapEIre and EDGAR have <b>ROI</b>; the Inverse model and EMEP have all three.</p>`,
        target: "#msArea", place: "right",
        prepare: c => c.openStep("msStep1Btn"),
        task: "Keep ROI (Republic of Ireland) selected.",
        done: c => c.q("#mapArea")?.value === "roi",
        auto: c => c.click('.ms-area-btn[data-area="roi"]')
      },
      {
        id: "year", phase: "Select the data", where: "map",
        title: "Step 2 · Select the layer: year",
        text: `<p>The drop-downs in <b>Select the layer</b> narrow the dataset down to a single map. They unlock one after another. The gas is already set from step 1, so they only offer the years and sectors with <b>CH&#8324;</b> emissions.</p>
               <p>Start with the <b>Year</b> and choose <b>2019</b>, the most recent MapEIre year.</p>`,
        tip: `The year chosen here sets only the map. The time series always uses <b>every year</b> of the layer.`,
        target: c => { const e = c.q("#rasterYear"); return e && e.closest(".raster-field"); }, place: "right",
        prepare: c => c.openStep("msStep2Btn"),
        task: "Set Year to 2019.",
        done: c => { const s = c.q("#rasterYear"); return !!s && s.value === "2019"; },
        auto: c => c.select("#rasterYear", "2019")
      },
      {
        id: "sector", phase: "Select the data", where: "map",
        title: "Step 2 · Select the layer: sector",
        text: `<p>Sectors follow the <b>GNFR</b> classification used in European emission reporting. Choose <b>Agriculture &ndash; livestock &middot; GNFR K</b>: emissions from farmed animals, mainly digestion in cattle (enteric fermentation) and the storage of manure.</p>`,
        target: c => { const e = c.q("#rasterSector"); return e && e.closest(".raster-field"); }, place: "right",
        prepare: c => c.openStep("msStep2Btn"),
        task: "Set Sector to Agriculture – livestock · GNFR K. The CH₄ layer is then drawn on the map.",
        done: c => { const s = c.q("#rasterSector"); return !!s && s.value === "K_AgriLivestock"; },
        auto: c => c.select("#rasterSector", "K_AgriLivestock")
      },
      {
        id: "area", phase: "Plot the time series", where: "map",
        title: "Step 3 · Choose the area",
        summary: "Decide which grid cells the series is calculated from: one pixel, a region (drawn or a county) or the whole image. Keep Whole image for now.",
        text: `<p>The area decides which grid cells the time series is calculated from:</p>
               <ul><li><b>Pixel</b>: the single cell you click on the map.</li>
                   <li><b>Region</b>: a rectangle or polygon you draw, or a county.</li>
                   <li><b>Whole image</b>: every cell of the layer.</li></ul>
               <p>Keep <b>Whole image</b> for now. Later in this walkthrough you will narrow the analysis to one county.</p>`,
        target: '[data-step="area"]', place: "right",
        prepare: c => c.openStep("msStepAreaBtn")
      },
      {
        id: "add", phase: "Plot the time series", where: "map",
        title: "Step 4 · Add the layer to the plot",
        text: `<p>This step summarises the layer you have selected. Press <b>Add to plot</b> to calculate its time series. The graph appears in the panel to the right of the map.</p>`,
        target: '[data-step="add"]', place: "right",
        prepare: c => c.openStep("msStepAddBtn"),
        tip: `Only layers of the same gas can share a graph. If you change the gas in step 1 while the plot holds another one, a warning appears here: press <b>Remove all</b> under <b>Layers in the plot</b> first.`,
        task: "Press Add to plot.",
        done: inPlot,
        auto: async c => {
          if (inPlot(c)) return;
          const warn = c.q("#tsGasWarn");                      // another gas in the plot: clear it first
          if (warn && !warn.hidden && c.q("#tsClear")) { await tap(c.q("#tsClear")); await sleep(400); }
          await c.click("#tsAdd");
          if (!await c.wait(() => inPlot(c), 15000)) throw new Error("The layer could not be added. Check the message above the Add to plot button.");
        }
      },
      {
        id: "graph", phase: "Plot the time series", where: "map",
        title: "Read the time series graph",
        text: `<p>Each layer you add becomes a line in the graph and an entry under <b>Layers in the plot</b>, where it can be shown, hidden or removed.</p>
               <p>MapEIre provides three years, so this series has <b>three data points</b>. The dashed line between 2016 and 2019 only connects them: no values exist for the years in between.</p>`,
        tip: `To compare sectors, go back to Step 2, choose another sector and press <b>Add to plot</b> again. To compare datasets, open the list in Step 1 and press another dataset beside CH&#8324;.`,
        target: ["#tsResults .ts-chart", "#tsList"], place: "left",
        prepare: async c => { await c.wait(() => +c.q("#tsCount").textContent > 0, 4000); }
      },
      {
        id: "filter", phase: "Style the map", where: "map",
        title: "Step 5 · Map style: the value filter",
        text: `<p><b>Map style</b> controls how the layer is drawn. The <b>Filter</b> has two handles that set the lowest and the highest value shown, with the values at each end. Cells outside the range are hidden, while the colour scale stays the same.</p>
               <p>For this example, show every value: the left handle should sit at the far left, which is where it starts. If you have moved it, drag it back to the left.</p>`,
        tip: `Dragging the left handle to the right hides the many low-value cells around the coast and offshore, and focuses the map on the main sources. Cells with a value of zero are always left uncoloured.`,
        target: c => { const e = c.q("#msRs"); return e && e.closest(".ms-bgrow"); }, place: "right",
        prepare: c => c.openStep("msStep3Btn"),
        task: "Check that the left handle of the Filter is at the far left.",
        done: c => { const s = c.q("#msRsMin"); return !!s && +s.value === +s.min; },
        auto: async c => { const s = c.q("#msRsMin"); if (!s) throw new Error("Show a layer on the map first."); await setVal(s, s.min); await sleep(200); }
      },
      {
        id: "palette", phase: "Style the map", where: "map",
        title: "Step 5 · Map style: colour palette",
        text: `<p>Click the bar that shows the current palette to open the list. Palettes are grouped and can be searched by name.</p>
               <p>Choose <b>Jet</b> in the Rainbow group. The map and its legend are recoloured immediately, and the downloaded map will use the same colours.</p>`,
        tip: `The small box to the right of the palette <b>reverses</b> it, so that low and high values swap colours.`,
        target: ["#msCpPop", "#msCp"], place: "right",
        prepare: c => c.openStep("msStep3Btn"),
        task: "Open the palette list and choose Jet.",
        done: c => { const n = c.q("#msCpName"); return !!n && n.textContent.trim() === "Jet"; },
        auto: async c => {
          const pop = c.q("#msCpPop");
          if (pop && pop.hidden) await c.click("#msCpBtn");
          const opt = await c.wait(() => c.q("#msCpOpt-jet"));
          if (!opt) throw new Error("The palette list did not open. Click the palette bar and choose Jet.");
          await tap((opt.querySelector(".bar") || opt)); await sleep(250);
        }
      },
      {
        id: "format", phase: "Download the map", where: "map",
        title: "Step 6 · Download the map: file format",
        summary: "Save the map as a JPEG image with legend, as GeoTIFF cell values for GIS software, or both in one ZIP file. Select JPEG.",
        text: `<p>The map on screen can be saved in three formats:</p>
               <ul><li><b>JPEG</b>: a map image with title, legend and source, ready for reports and presentations.</li>
                   <li><b>GeoTIFF</b>: the cell values themselves, georeferenced for GIS software such as QGIS or ArcGIS.</li>
                   <li><b>Both</b>: one ZIP file containing the two.</li></ul>
               <p>Select <b>JPEG</b>.</p>`,
        target: "#msDl", place: "right",
        prepare: c => c.openStep("msStep4Btn"),
        task: "Select JPEG.",
        done: c => c.pressed('#msDlFmts [data-fmt="jpeg"]'),
        auto: c => c.click('#msDlFmts [data-fmt="jpeg"]')
      },
      {
        id: "download", phase: "Download the map", where: "map", noReplay: true,
        title: "Step 6 · Download the map: save the JPEG",
        text: `<p>Press <b>Download JPEG map</b>. The image is prepared with the colour palette and filter you chose and saved to your computer, normally in the Downloads folder.</p>`,
        target: "#msDlGo", place: "right",
        prepare: c => c.openStep("msStep4Btn"),
        task: "Press Download JPEG map (optional).",
        auto: c => c.click("#msDlGo")
      },
      {
        id: "about", phase: "Check the source", where: "map",
        title: "About this dataset: check the metadata",
        text: `<p>Before you interpret a map, check what the data represent. <b>About this dataset</b>, at the bottom of the left panel, summarises the provider, resolution, projection, coverage, years and contents of MapEIre, with notes on interpretation and links to the original report.</p>
               <p>Click it to open the summary. While it is open, the numbered steps above fold away to make room; click it again and they come back.</p>`,
        target: '[data-step="about"]', place: "right",
        task: "Open About this dataset.",
        done: c => { const b = c.q("#msAboutBtn"); return !!b && b.getAttribute("aria-expanded") === "true"; },
        auto: async c => { const b = c.q("#msAboutBtn"); if (b && b.getAttribute("aria-expanded") !== "true") { await tap(b); await sleep(300); } }
      },
      {
        id: "region", phase: "Focus on a county", where: "map",
        title: "Change the area to a region",
        text: `<p>The <b>Area</b> card at the top of the graph panel repeats the area choice, so you can change it at any time. Every series in the graph is recalculated for the new area.</p>
               <p>Select <b>Region</b>.</p>`,
        target: "#tsWhere", place: "left",
        task: "Select Region.",
        done: c => c.pressed('#tsWhere [data-where="region"]'),
        auto: c => c.click('#tsWhere [data-where="region"]')
      },
      {
        id: "county", phase: "Focus on a county", where: "map",
        title: "Use a county as the region",
        text: `<p>A region can be a <b>Rectangle</b> or a <b>Polygon</b> that you draw on the map, or a <b>County</b>.</p>
               <p>Select <b>County</b>, then choose <b>Dublin</b> from the list. The county boundary is drawn on the map and the series uses every cell that touches it: the cells inside it and those its boundary crosses.</p>`,
        target: "#tsRegionTools", place: "left",
        prepare: async c => { if (!c.pressed('#tsWhere [data-where="region"]')) await c.click('#tsWhere [data-where="region"]'); },
        task: "Select County and choose Dublin.",
        done: c => { const s = c.q("#tsRegionTools .ts-county"); return !!s && !s.hidden && s.value === "Dublin"; },
        auto: async c => {
          if (!c.pressed('#tsShape [data-shape="county"]')) await c.click('#tsShape [data-shape="county"]');
          await c.select("#tsRegionTools .ts-county", "Dublin");
        }
      },
      {
        id: "combine", phase: "Focus on a county", where: "map",
        title: "Decide how the cells are combined",
        summary: "Summarise the county's cells each year by their Mean, Median or Sum (the county total).",
        text: `<p>For a region, <b>Combine cells by</b> sets how its cells are summarised each year:</p>
               <ul><li><b>Mean</b> or <b>Median</b>: the typical value of a cell in the county.</li>
                   <li><b>Sum</b>: the total emission of the county.</li></ul>
               <p>The graph and the statistics update as soon as you change it.</p>`,
        target: "#tsAggBox", place: "left"
      },
      {
        id: "incmap", phase: "Export the results", where: "map",
        title: "Include the map in the exported image",
        text: `<p>On its own, the graph is exported as a PNG image, and <b>CSV</b> saves its values. Tick <b>Include map</b> to export a single image that combines the map (left), the graph (top right) and a details box (bottom right).</p>`,
        target: "#tsMapBox", place: "left",
        task: "Tick Include map.",
        done: c => { const b = c.q("#tsMap"); return !!b && b.checked; },
        auto: async c => { const b = await c.wait(() => { const e = c.q("#tsMap"); return e && !e.disabled && e; }); if (!b) throw new Error("Show a layer on the map first."); if (!b.checked) await tap(b); await sleep(250); }
      },
      {
        id: "grid", phase: "Export the results", where: "map",
        title: "Choose a Time Series Grid",
        text: `<p><b>Current Map</b> adds the map exactly as it is now. <b>Time Series Grid</b> draws one map for every time step of the layer, all with one shared colour scale, which makes change over the years easy to see.</p>
               <p>Select <b>Time Series Grid</b>. Because Dublin is the area, every map shows only Dublin, with its boundary.</p>`,
        tip: `<b>Statistics table</b> adds a final panel with each map&rsquo;s maximum, mean, minimum, median and standard deviation. <b>Panel layout</b> sets the rows and columns of the grid.`,
        target: "#tsMapOpts", place: "left",
        prepare: async c => { await c.wait(() => { const o = c.q("#tsMapOpts"); return o && !o.hidden; }, 2500); },
        task: "Select Time Series Grid.",
        done: c => c.pressed('#tsMapMode [data-mode="grid"]'),
        auto: c => c.click('#tsMapMode [data-mode="grid"]')
      },
      {
        id: "export", phase: "Export the results", where: "map", noReplay: true,
        title: "Export the image",
        text: `<p>The export button now reads <b>JPG</b>. Press it to download the combined image: the grid of Dublin maps, the time series graph and a details box that lists the layer, the area and the data sources.</p>
               <p>The small <b>CSV</b> button beside it downloads the values of every series in the plot.</p>`,
        target: ".ts-export", place: "left",
        task: "Press JPG to download the image (optional).",
        auto: c => c.click("#tsPng")
      },
      {
        id: "animate", phase: "Animate the maps", where: "map",
        title: "Play the maps as an animation",
        summary: "Open the Animation box under Include map, keep the time per frame at 2 seconds and press Run: the map steps through 2015, 2016 and 2019 while the red dot follows on the graph.",
        text: `<p>The <b>Animation</b> box, below <b>Include map</b>, shows the same maps <b>one after another</b> on the base map instead of side by side.</p>
               <ul><li>It animates the layer chosen in <b>Map series</b> at the top of the graph (shown when the plot holds two or more layers), here MapEIre livestock methane.</li>
                   <li><b>Time per frame</b>: how long each year stays on screen, 2 seconds by default.</li>
                   <li><b>Loop</b>: start again after the last year.</li></ul>
               <p>Open the box and press <b>Run</b>. The map steps through 2015, 2016 and 2019, a badge at the top of the map shows the year, and the red dot on the graph moves with it. Every frame keeps your <b>Map style</b>.</p>`,
        tip: `Press <b>Stop</b> to end the animation: the map goes back to the year it showed before.`,
        target: "#tsAnim", place: "left",
        prepare: async c => { const h = c.q("#tsAnimToggle"); if (h && h.getAttribute("aria-expanded") !== "true") { await tap(h); await sleep(250); } },
        task: "Open Animation and press Run.",
        done: c => { const b = c.q("#tsAnimStop"); return !!b && !b.disabled; },
        auto: async c => {
          const h = c.q("#tsAnimToggle"); if (h && h.getAttribute("aria-expanded") !== "true") { await tap(h); await sleep(250); }
          const run = await c.wait(() => { const e = c.q("#tsAnimRun"); return e && !e.disabled && e; });
          if (!run) throw new Error("Add a layer to the plot first.");
          await tap(run);
          if (!await c.wait(() => { const b = c.q("#tsAnimStop"); return b && !b.disabled; }, 15000)) throw new Error("The animation did not start. Check the message under the buttons.");
        }
      },
      {
        id: "animgif", phase: "Animate the maps", where: "map", noReplay: true,
        title: "Save the animation as a GIF",
        text: `<p>Press <b>Animated GIF</b> to save the animation. Each frame is the same image as the JPG you exported: the Dublin map of that year, the graph with the red dot at that year and the details box, shown for the time per frame you set.</p>
               <p>A progress bar shows the frames being prepared; the file is then saved to your computer, normally in the Downloads folder.</p>`,
        target: "#tsAnimBody .ts-anim-btns", place: "left",
        prepare: async c => { const h = c.q("#tsAnimToggle"); if (h && h.getAttribute("aria-expanded") !== "true") { await tap(h); await sleep(250); } },
        task: "Press Animated GIF to download it (optional).",
        auto: c => c.click("#tsAnimGif")
      },
      /* Change map (13 Dec 2026): the same grid, graph and animation as the change from the first year */
      {
        id: "chgon", phase: "Map the change", where: "map",
        title: "Change map: compare every year with 2015",
        summary: "Tick Change map above the graph and keep 2015, the first year, as the base year: the graph, the Time Series Grid and the Animation then show each year's change from 2015.",
        text: `<p>So far the graph and the maps show the <b>values</b> of each year. <b>Change map</b>, the row above the graph, shows instead how each year <b>differs from a base year</b>:</p>
               <ul><li>the <b>graph</b>: each line becomes its change from its own value in the base year, so the base year sits at 0;</li>
                   <li>the <b>Time Series Grid</b> and the <b>Animation</b>: each map becomes its change from the base map, on one blue&ndash;white&ndash;red scale centred on 0;</li>
                   <li>the <b>map</b> shows the base map itself, with its values and your Map style.</li></ul>
               <p>Tick <b>Change map</b> and set <b>Base year</b> to <b>2015</b>, the first MapEIre year.</p>`,
        tip: `If the animation is still playing, the tour stops it first: Change map cannot be switched while it runs. While Change map is on, <b>Add to plot</b> is locked; untick it to add more layers.`,
        target: "#tsChgBox", place: "left",
        prepare: async c => {
          const stop = c.q("#tsAnimStop");
          if (stop && !stop.disabled) { await tap(stop); await sleep(400); }
          await c.wait(() => { const b = c.q("#tsChgBox"); return b && !b.hidden; }, 4000);
        },
        task: "Tick Change map and set Base year to 2015.",
        done: c => { const b = c.q("#tsChg"), y = c.q("#tsChgYear"); return !!b && b.checked && !!y && y.value === "2015"; },
        auto: async c => {
          const stop = c.q("#tsAnimStop");
          if (stop && !stop.disabled) { await tap(stop); await sleep(400); }
          const b = await c.wait(() => { const e = c.q("#tsChg"); const box = c.q("#tsChgBox"); return e && !e.disabled && box && !box.hidden && e; }, 15000);
          if (!b) throw new Error("Change map is not available yet. Wait for the animation or the GIF to finish, then try again.");
          if (!b.checked) { await tap(b); await sleep(300); }
          await c.select("#tsChgYear", "2015");
        }
      },
      {
        id: "chgdiff", phase: "Map the change", where: "map",
        title: "Show the difference and read the graph",
        summary: "Choose Difference (map − base, in the layer's unit) instead of % change: the graph now shows how much each year's methane differs from 2015.",
        text: `<p>The change can be shown in two ways:</p>
               <ul><li><b>% change</b>: (map &minus; base) / base &times; 100, cell by cell.</li>
                   <li><b>Difference</b>: map &minus; base in the layer&rsquo;s own unit, negative where a year is lower than 2015.</li></ul>
               <p>Select <b>Difference</b> and watch the graph: the 2015 point now sits at <b>0</b>, and the 2016 and 2019 points show how much Dublin&rsquo;s livestock methane rose or fell since 2015. Hover over a point: the tooltip gives both the difference and the value.</p>`,
        tip: `Lines above 0 mean more emissions than in 2015, lines below 0 mean less. Switch back to <b>% change</b> at any time to compare the change in relative terms.`,
        target: ["#tsChgBox", "#tsResults .ts-chart"], place: "left",
        task: "Select Difference and look at the graph.",
        done: c => c.pressed('#tsChgMode [data-mode="diff"]'),
        auto: async c => { await c.click('#tsChgMode [data-mode="diff"]'); await sleep(600); }
      },
      {
        id: "chgjpg", phase: "Map the change", where: "map", noReplay: true,
        title: "Export the change as a JPEG",
        text: `<p>Press <b>JPG</b> again. Because the Time Series Grid is still selected, the image now shows the <b>2015 base map</b> followed by the <b>difference maps</b> of 2016 and 2019 on one diverging scale, with the difference graph and the details box.</p>`,
        target: ".ts-export", place: "left",
        task: "Press JPG to download the change image (optional).",
        auto: c => c.click("#tsPng")
      },
      {
        id: "chggif", phase: "Map the change", where: "map", noReplay: true,
        title: "Save the change as an animated GIF",
        text: `<p>Press <b>Animated GIF</b> in the <b>Animation</b> box. Each frame now shows that year&rsquo;s <b>difference from 2015</b> on the Dublin map, the difference graph with the red dot at that year, and the details box.</p>
               <p>A progress bar shows the frames being prepared; the file is then saved to your computer, normally in the Downloads folder.</p>`,
        tip: `Untick <b>Change map</b> to return the graph, the grid and the animation to the values of each year.`,
        target: "#tsAnimBody .ts-anim-btns", place: "left",
        prepare: async c => { const h = c.q("#tsAnimToggle"); if (h && h.getAttribute("aria-expanded") !== "true") { await tap(h); await sleep(250); } },
        task: "Press Animated GIF to download it (optional).",
        auto: c => c.click("#tsAnimGif")
      },
      {
        id: "finish", phase: "Done",
        title: "Walkthrough complete",
        text: `<p>You have built a complete Spatial Mapping analysis: you selected a layer, plotted its time series, styled and downloaded the map, focused on a county, exported a grid of maps with the graph, animated the maps over time and mapped the change from 2015.</p>
               <p><b>Next, try this:</b></p>
               <ul><li>Repeat the analysis with <b>EDGAR</b>, which has every year from 2000 to 2024 and monthly values.</li>
                   <li>Add a second sector, or the same gas from EDGAR or the Inverse model (another dataset beside the gas in step 1), to compare the lines.</li>
                   <li>Switch the area to <b>Pixel</b> and click a cell to follow one square kilometre.</li>
                   <li>Animate <b>EDGAR</b> to watch 25 years of maps, with a shorter time per frame.</li></ul>`,
        finish: [
          { label: "Open User Guide 3.1", icon: "bi-book", run: () => { if (!STANDALONE && window.activateTab) { window.activateTab("guide"); location.hash = "#guide/mapping"; } else window.open("/#guide/mapping", "_blank"); } }
        ]
      }
    ]
  };

  /* ---------- Spatial Mapping: Compare two layers (B − A) ----------
     Example: two independent inverse models of Ireland's methane in 2024, ELRIS (layer A) and InTEM
     (layer B), both run with the FLEXPART transport model, posterior estimates. Change the example
     here; the step texts quote the results of this pair (totals, agreement, hotspots). */
  const CMP_A = { invModel: "ELRIS", invTransport: "FLEXPART", invGas: "CH4", invYear: "2024", invEstimate: "posterior" };
  const CMP_B = { cmpB_model: "InTEM", cmpB_transport: "FLEXPART", cmpB_year: "2024", cmpB_estimate: "posterior" };
  const CMP_HIDE = 67;            // % of the cells closest to zero hidden by the reverse filter
  const CMP_OPACITY = "65";       // % layer opacity (the slider moves in steps of 5)
  const cmpOn = c => c.pressed("#msTabCompare");
  const valsAre = (c, o) => Object.entries(o).every(([id, v]) => { const e = c.q("#" + id); return !!e && e.value === v; });
  const cmpReady = c => { const t = c.q("#cmpResTitle"); return !!c.q("#cmpMoreBtn") && !!t && /−/.test(t.textContent) && t.textContent.length > 6; };
  const cmpMoreOpen = c => { const m = c.q("#cmpMore"); return !!m && m.classList.contains("open"); };
  async function cmpWait(c) {
    if (!await c.wait(() => cmpReady(c), 20000)) throw new Error("The comparison is not ready. Check that layers A and B are both complete (steps 4 and 5).");
  }
  async function cmpOpenMore(c) {
    await cmpWait(c);
    if (!cmpMoreOpen(c)) { await tap(c.q("#cmpMoreBtn")); await sleep(450); }
  }
  // A ranked cell (first of "Largest increases" or "Largest decreases") is shown: its values are open on the map
  const cellShown = (c, cls) => {
    const b = c.q(`#cmpMore button.${cls}`), pane = c.q(".leaflet-tooltip-pane");
    const where = b && b.querySelector("span");
    return !!where && !!pane && pane.textContent.includes(where.textContent.trim());
  };
  // The map shown in compare (the legend's Map row: "a" | "b" | "diff")
  const cmpViewIs = (c, v) => { const b = c.q('.raster-colorbar.cmp-card .cmp-view [aria-checked="true"]'); return !!b && b.dataset.view === v; };
  const cmpViewAB = c => cmpViewIs(c, "a") || cmpViewIs(c, "b");
  async function cmpView(c, v) {
    await cmpWait(c);
    if (cmpViewIs(c, v)) return;
    const b = await c.wait(() => c.q(`.raster-colorbar.cmp-card .cmp-view [data-view="${v}"]`), 6000);
    if (!b) throw new Error("The Map row appears in the legend once the comparison is drawn.");
    await tap(b);
    await c.wait(() => cmpViewIs(c, v), 4000); await sleep(400);
  }
  async function showCell(c, cls) {
    await cmpOpenMore(c);
    const b = await c.wait(() => c.q(`#cmpMore button.${cls}`), 5000);
    if (!b) throw new Error("No cell is listed here for this comparison.");
    b.scrollIntoView({ block: "nearest" }); await sleep(250);
    await tap(b); await sleep(900);
  }

  TOURS["mapping-compare"] = {
    title: "Spatial Mapping: compare two maps",
    icon: "bi-layout-split",
    eyebrow: "Compare tour",
    summary: "Map the 2024 methane difference between two inverse models, read its statistics, style the maps and download the results.",
    minutes: 8,
    requireMode: "compare",
    steps: [
      {
        id: "intro", phase: "Overview",
        title: "Compare two emission maps",
        text: `<p><b>Compare</b> places two emission maps side by side in a single picture: the map shows, cell by cell, <b>layer B minus layer A</b>. It answers questions such as <i>where did emissions rise between two years?</i> or <i>where do two models disagree?</i></p>
               <p>This walkthrough compares two independent estimates of Ireland&rsquo;s <b>methane (CH&#8324;) in 2024</b>, from the inverse models <b>ELRIS</b> and <b>InTEM</b>:</p>
               <ul class="gt-outline">
                 <li><i class="bi bi-check2-circle"></i>Switch on the Compare analysis</li>
                 <li><i class="bi bi-check2-circle"></i>Choose layers A and B</li>
                 <li><i class="bi bi-check2-circle"></i>Read the difference map and its statistics</li>
                 <li><i class="bi bi-check2-circle"></i>Style the map and hide the small differences</li>
                 <li><i class="bi bi-check2-circle"></i>Download the map</li>
                 <li><i class="bi bi-check2-circle"></i>Find the largest changes and export the statistics</li>
                 <li><i class="bi bi-check2-circle"></i>Style maps A, B and B &minus; A and download the result figure</li>
               </ul>`,
        tip: `Each step highlights the control to use. Use it yourself, or just press <b>Next</b>: a step you have not done is performed for you. Two steps can save a file to your computer.`
      },
      {
        id: "open", phase: "Getting started", where: "page", pageOnly: true,
        title: "Open the Spatial Mapping section",
        text: `<p><b>Spatial Mapping</b> is the dashboard&rsquo;s map workspace, where gridded emission estimates for Ireland are drawn on a satellite base map. Both of its analyses, Time series and Compare, start here.</p>`,
        target: menuItem("mapping"), place: menuSide,
        prepare: menuPrep,
        task: "Click the title of panel 2, Spatial Environmental Mapping (or Spatial Mapping in the menu).",
        done: () => tabActive("mapping"),
        auto: async () => { await ensureMapping(); }
      },
      {
        id: "analysis", phase: "Getting started", where: "map", noKeep: true,
        title: "Switch on the Compare analysis",
        summary: "Under Choose an analysis, select Compare: layer B appears beside layer A and the Comparison results panel opens beside the map.",
        text: `<p>Under <b>Choose an analysis</b>, select <b>Compare</b>. Its tab moves to the front and shows <b>ON</b>, and the workspace changes:</p>
               <ul><li>Step 2 gets a second column, <b>Layer B</b>, beside Layer A.</li>
                   <li>The <b>Comparison results</b> panel opens beside the map, ready for the statistics.</li></ul>`,
        warn: `Select <b>Compare</b> once. An analysis tab works as a switch: clicking it when it already shows ON closes it. If this happens, the tour switches it back on for you.`,
        target: "#msModes", place: "right",
        task: "Select Compare, so that it shows ON.",
        done: cmpOn,
        auto: async c => { if (!cmpOn(c)) await c.click("#msTabCompare"); }
      },
      {
        id: "gas", phase: "Choose the layers", where: "map",
        title: "Step 1a · Choose the gas and its dataset",
        summary: "Both layers are always of one gas from one dataset, so like is compared with like. Choose Methane (CH₄) from the Inverse model.",
        text: `<p>Both layers, A and B, are of the <b>same gas</b> and come from the <b>same dataset</b>, so the difference is meaningful. The list shows, beside each gas, the datasets that have it. What you can vary then depends on the dataset: the year, month or sector, or, for the inverse model, the inversion system, the transport model and the estimate.</p>
               <p>Open the list and, beside <b>CH&#8324; &middot; Methane</b>, press <b>Inverse model</b>: top-down estimates from the PARIS project, derived from atmospheric measurements. Comparing two inversion systems shows how far independent estimates of the same emissions agree.</p>`,
        tip: `Choosing another gas or dataset later clears both layers.`,
        target: [".ms-gas", "#msGasMenu"], place: "right",
        prepare: c => c.openStep("msStep1Btn"),
        task: "Beside CH₄ · Methane, press Inverse model.",
        done: c => { const g = c.q("#msGas"), s = c.q("#mapDataset"); return !!g && g.value === "CH4" && !!s && s.value === "inverse"; },
        auto: async c => {
          if (!c.q("#msGasMenu")?.matches(":popover-open")) await c.click("#msGasBtn");
          await c.click('.ms-gm-row[data-gas="CH4"] [data-ds="inverse"]');
        }
      },
      {
        id: "dataset", phase: "Choose the layers", where: "map",
        title: "Step 1b · Choose the boundary",
        summary: "The boundary is the area both layers and their statistics cover. This example keeps ROI, the Republic of Ireland.",
        text: `<p>Pick <b>one</b> of the areas the dataset covers. The Inverse model has all three: <b>All-island</b>, <b>ROI</b> (Republic of Ireland) and <b>NI</b> (Northern Ireland).</p>
               <p>Keep <b>ROI</b>.</p>`,
        target: "#msArea", place: "right",
        prepare: c => c.openStep("msStep1Btn"),
        task: "Keep ROI (Republic of Ireland) selected.",
        done: c => c.q("#mapArea")?.value === "roi",
        auto: c => c.click('.ms-area-btn[data-area="roi"]')
      },
      {
        id: "layerA", phase: "Choose the layers", where: "map",
        title: "Step 2 · Layer A: the reference",
        summary: "Layer A is the reference that B is measured against: ELRIS · FLEXPART · 2024 · Posterior (CH₄, set in step 1).",
        text: `<p><b>Layer A</b> is the reference: every difference on the map is measured <b>from A</b>. Its gas is the one chosen in step 1 (CH&#8324;); its drop-downs unlock one after another. Choose:</p>
               <ul><li><b>Inverse model</b>: ELRIS</li>
                   <li><b>Transport model</b>: FLEXPART, which simulates how air moves from the sources to the measuring stations</li>
                   <li><b>Year</b>: 2024</li>
                   <li><b>Estimate</b>: Posterior, the emissions corrected by the atmospheric measurements</li></ul>`,
        tip: `As soon as layer A is complete, <b>layer B starts as a copy of it</b>. You then change only what you want to compare.`,
        target: c => { const e = c.q("#inverseFields"); return e && (e.closest(".raster-bar") || e); }, place: "right",
        prepare: c => c.openStep("msStep2Btn"),
        task: "Set layer A to ELRIS · FLEXPART · 2024 · Posterior.",
        done: c => valsAre(c, CMP_A),
        auto: async c => { for (const [id, v] of Object.entries(CMP_A)) if (id !== "invGas") await c.select("#" + id, v); }
      },
      {
        id: "layerB", phase: "Choose the layers", where: "map",
        title: "Step 2 · Layer B: what you compare",
        summary: "Change only the inverse model of layer B to InTEM; the gas is locked to layer A's.",
        text: `<p><b>Layer B</b> holds the same choices as A. Its <b>Gas</b> is the one from step 1, shown locked (&ldquo;Same as layer A&rdquo;), and its lists offer the same layers as A&rsquo;s: only those with emissions of that gas.</p>
               <p>Change only the <b>Inverse model</b> to <b>InTEM</b>, the UK Met Office&rsquo;s inversion system. Keep FLEXPART, 2024 and Posterior, so that the map shows the difference between the two <b>models</b> and nothing else.</p>`,
        tip: `Changing one field at a time is what makes a comparison clear. Change the <b>Year</b> instead to see how emissions changed over time.`,
        target: "#cmpColB", place: "right",
        prepare: c => c.openStep("msStep2Btn"),
        task: "Set layer B's Inverse model to InTEM (keep FLEXPART, 2024 and Posterior).",
        done: c => valsAre(c, CMP_B),
        auto: async c => {
          await c.wait(() => c.q("#cmpB_model"), 8000);
          for (const [id, v] of Object.entries(CMP_B)) await c.select("#" + id, v);
          await cmpWait(c);
        }
      },
      {
        id: "mode", phase: "Choose the layers", where: "map",
        title: "Absolute difference or % change",
        summary: "Absolute shows B − A in the layer's units; % change shows it relative to A. Keep Absolute.",
        text: `<p><b>Map shows B &minus; A as</b> sets how the difference is expressed:</p>
               <ul><li><b>Absolute</b>: B &minus; A in the layer&rsquo;s own units (here kg CH&#8324; per km&sup2; per year). Large sources dominate the map.</li>
                   <li><b>% change</b>: (B &minus; A) / A &times; 100. Small and large sources count equally; cells where A is close to zero are left out to avoid misleading ratios.</li></ul>
               <p>Try <b>% change</b> to see the map redrawn, then return to <b>Absolute</b> for the rest of the walkthrough.</p>`,
        target: "#cmpModeBox", place: "right",
        prepare: c => c.openStep("msStep2Btn"),
        task: "Keep (or set back) Absolute.",
        done: c => c.pressed('#cmpModeBox [data-mode="abs"]') && cmpReady(c),
        auto: async c => {
          await c.click('#cmpModeBox [data-mode="pct"]'); await sleep(900);
          await c.click('#cmpModeBox [data-mode="abs"]'); await cmpWait(c);
        }
      },
      {
        id: "readmap", phase: "Read the result", where: "map",
        title: "Read the difference map",
        summary: "The card names layers B and A; the legend shows which colour means higher or lower in B, on a scale of ±98th percentile of |B − A|.",
        text: `<p>The map now shows <b>InTEM &minus; ELRIS</b> for every grid cell. The card at the top right names the two layers, and the legend at the bottom left gives the colours: one colour where <b>B is higher</b>, another where it is <b>lower</b>, and a neutral colour where they agree.</p>
               <p>The colour scale ends at the 98th percentile of the differences, so one extreme cell cannot wash out the rest of the map. Hover over any cell to read A, B and their difference.</p>`,
        target: c => [c.q(".leaflet-control-container .raster-title.cmp-card"), c.q(".leaflet-control-container .raster-colorbar.cmp-card")].filter(Boolean),
        place: "left",
        prepare: cmpWait
      },
      {
        id: "results", phase: "Read the result", where: "map",
        title: "Comparison results",
        summary: "National totals of A and B and their difference, the cell statistics of B − A, a histogram of the cell differences and the share of cells higher or lower in B.",
        text: `<p>The <b>Comparison results</b> panel summarises the whole map:</p>
               <ul><li><b>Total A</b>, <b>Total B</b> and <b>B &minus; A</b>: here InTEM estimates about 652 Gg of methane against 858 Gg for ELRIS, roughly <b>24% lower</b>.</li>
                   <li><b>Cell difference</b>: the mean, median, spread, minimum and maximum of B &minus; A.</li>
                   <li><b>Distribution</b>: a histogram of the cell differences, with zero, the mean and the median marked. Hover over a bar for its count.</li>
                   <li><b>Cells that changed</b>: the share of cells lower in B, unchanged and higher in B.</li></ul>`,
        target: "#cmpResults", place: "left",
        prepare: async c => { await cmpWait(c); await c.uncover(c.q("#cmpResults")); const b = c.q("#cmpResBody"); if (b) b.scrollTop = 0; }
      },
      {
        id: "palette", phase: "Style the map", where: "map",
        title: "Step 3 · Map style: a diverging palette",
        summary: "A difference map uses diverging palettes (two colours either side of a neutral middle). Choose Spectral.",
        text: `<p>For a difference, <b>Map style</b> offers <b>diverging</b> palettes: two contrasting colours either side of a neutral middle, so that increases and decreases stand apart and zero stays neutral.</p>
               <p>Click the palette bar (it reads <b>Blue &ndash; red</b>) and choose <b>Spectral</b>. The map, its legend and the histogram are recoloured together.</p>`,
        tip: `The small box to the right of the palette <b>reverses</b> it, swapping the colours of increases and decreases.`,
        target: ["#msCpPop", "#msCp"], place: "right",
        prepare: c => c.openStep("msStep3Btn"),
        task: "Open the palette list and choose Spectral.",
        done: c => { const n = c.q("#msCpName"); return !!n && /^Spectral/.test(n.textContent.trim()); },
        auto: async c => {
          const pop = c.q("#msCpPop");
          if (pop && pop.hidden) await c.click("#msCpBtn");
          const opt = await c.wait(() => c.q("#msCpOpt-spectral"));
          if (!opt) throw new Error("The palette list did not open. Click the palette bar and choose Spectral.");
          await tap((opt.querySelector(".bar") || opt)); await sleep(300);
        }
      },
      {
        id: "reverse", phase: "Style the map", where: "map",
        title: "Step 3 · The reverse filter: hide the small differences",
        summary: "Only on a Compare map: the box at the right end of the Filter turns the slider into the share of cells closest to zero to hide, so only the larger differences stay on the map.",
        text: `<p>Most cells of a difference map change only a little, and their many faint colours can hide the pattern that matters. The small box at the <b>right end of the Filter</b> is the <b>reverse filter</b>, and it appears only on a Compare map.</p>
               <p>Tick it and the Filter changes meaning:</p>
               <ul><li>The slider no longer sets a range of values: it becomes the <b>share of cells closest to zero to hide</b>, from 0% to 99% (10% when you tick it).</li>
                   <li>The cells are ranked by the size of their difference, <b>|B &minus; A|</b>, whatever its sign. That share of the smallest is left uncoloured, while increases and decreases stay on the map.</li>
                   <li>The colours, the legend scale and the statistics do not change: only what is drawn. The legend states how many cells are hidden and below which difference.</li></ul>`,
        tip: `Untick the box to return to the ordinary Filter, which shows a range of values.`,
        target: c => { const e = c.q("#msRs"); return e && e.closest(".ms-bgrow"); }, place: "right",
        prepare: async c => { await c.openStep("msStep3Btn"); await cmpWait(c); },
        task: "Tick the box at the right end of the Filter.",
        done: c => { const b = c.q("#msRsInv"); return !!b && b.checked; },
        auto: async c => {
          const b = await c.wait(() => { const e = c.q("#msRsInv"); return e && !e.hidden && e; }, 6000);
          if (!b) throw new Error("The box appears once the difference map is drawn. Complete layers A and B first.");
          if (!b.checked) { await tap(b); await sleep(400); }
        }
      },
      {
        id: "hide", phase: "Style the map", where: "map",
        title: `Step 3 · Hide the ${CMP_HIDE}% of cells closest to zero`,
        summary: `Drag the slider to ${CMP_HIDE}%: two thirds of the cells, those that hardly differ, disappear and the largest disagreements stand out.`,
        text: `<p>Drag the slider to <b>${CMP_HIDE}%</b>. The value at its right end gives the share hidden. Two thirds of the cells, those where the models nearly agree, disappear, and what remains are the places where <b>InTEM and ELRIS disagree most</b>.</p>
               <p>Read the line at the foot of the legend: it gives the hidden share, the size of difference below which cells are hidden and how many cells that is.</p>`,
        target: c => { const e = c.q("#msRs"); return e && e.closest(".ms-bgrow"); }, place: "right",
        prepare: async c => { await c.openStep("msStep3Btn"); const b = c.q("#msRsInv"); if (b && !b.hidden && !b.checked) { await tap(b); await sleep(300); } },
        task: `Drag the slider to ${CMP_HIDE}%.`,
        done: c => { const h = c.q("#msRsHi"), b = c.q("#msRsInv"); return !!b && b.checked && !!h && h.textContent.trim() === CMP_HIDE + "%"; },
        auto: async c => {
          const s = c.q("#msRsMax");
          if (!s || s.disabled) throw new Error("Show the difference map first.");
          await setVal(s, String(Math.round(CMP_HIDE / 99 * 1000))); await sleep(400);
        }
      },
      {
        id: "opacity", phase: "Style the map", where: "map",
        title: "Step 3 · Opacity",
        summary: `Lower the layer opacity to ${CMP_OPACITY}% to see the land beneath the cells.`,
        text: `<p><b>Opacity</b> sets how strongly the difference layer covers the base map. Lower it to <b>${CMP_OPACITY}%</b> so that the land, coast and towns beneath the remaining cells show through.</p>`,
        target: c => { const e = c.q("#rasterOpacity"); return e && e.closest(".raster-field"); }, place: "right",
        prepare: c => c.openStep("msStep3Btn"),
        task: `Set Opacity to ${CMP_OPACITY}%.`,
        done: c => { const o = c.q("#rasterOpacity"); return !!o && o.value === CMP_OPACITY; },
        auto: async c => { const o = c.q("#rasterOpacity"); await setVal(o, CMP_OPACITY); await sleep(300); }
      },
      {
        id: "format", phase: "Download the map", where: "map",
        title: "Step 4 · Download the map: file format",
        summary: "Save the difference map as a JPEG with legend, as GeoTIFF values for GIS software, or both in one ZIP. Select JPEG.",
        text: `<p>The difference map can be saved as a <b>JPEG</b> image with its title, legend and sources, as <b>GeoTIFF</b> cell values for GIS software, or as <b>Both</b> in one ZIP file. The JPEG keeps your palette, opacity and reverse filter.</p>
               <p>Select <b>JPEG</b>.</p>`,
        target: "#msDl", place: "right",
        prepare: c => c.openStep("msStep4Btn"),
        task: "Select JPEG.",
        done: c => c.pressed('#msDlFmts [data-fmt="jpeg"]'),
        auto: c => c.click('#msDlFmts [data-fmt="jpeg"]')
      },
      {
        id: "download", phase: "Download the map", where: "map", noReplay: true,
        title: "Step 4 · Save the JPEG",
        text: `<p>Press <b>Download JPEG map</b>. The image of B &minus; A is prepared and saved to your computer, normally in the Downloads folder.</p>`,
        target: "#msDlGo", place: "right",
        prepare: c => c.openStep("msStep4Btn"),
        task: "Press Download JPEG map (optional).",
        auto: c => c.click("#msDlGo")
      },
      {
        id: "more", phase: "Find the largest changes", where: "map",
        title: "More statistics",
        summary: "The full distribution, how well A and B agree (Pearson r, Spearman ρ, RMSD, bias), a scatter plot of A against B, and the cells that changed most.",
        text: `<p>Press <b>More statistics</b>, below the summary in the results panel. It adds:</p>
               <ul><li><b>Full distribution</b>: quartiles, 5th and 95th percentiles and skewness of B &minus; A.</li>
                   <li><b>Agreement between A and B</b>: <b>Pearson r</b> (the same spatial pattern; about 0.96 here), <b>Spearman &rho;</b> (the same ranking of cells), the root-mean-square and mean absolute differences, and the <b>normalised mean bias</b>.</li>
                   <li>A <b>scatter plot</b> of A against B, one point per cell, with the 1:1 line.</li>
                   <li>The <b>Largest increases</b> and <b>Largest decreases</b>.</li></ul>`,
        target: "#cmpResults", place: "left",
        prepare: async c => { await cmpWait(c); await c.uncover(c.q("#cmpResults")); const b = c.q("#cmpMoreBtn"); if (b) revealEl(b); },
        task: "Press More statistics.",
        done: cmpMoreOpen,
        auto: cmpOpenMore
      },
      {
        id: "maxcell", phase: "Find the largest changes", where: "map",
        title: "Show the largest increase on the map",
        summary: "Click the first cell of Largest increases: the map zooms to it and shows its A and B values.",
        text: `<p><b>Largest increases</b> lists the five cells where B is most above A, with the position of each cell and its difference.</p>
               <p>Click the <b>first cell</b> in the list. The map zooms to it and opens its values: B, A, the difference and the percentage change.</p>`,
        target: c => { const h = c.q("#cmpMore .cmp-two"); return h && h.children[0]; }, place: "top",
        prepare: async c => { await cmpOpenMore(c); const s = c.q("#cmpMore .cmp-two"); if (s) { revealEl(s); await c.uncover(s); } await sleep(250); },
        task: "Click the first cell under Largest increases.",
        done: c => cellShown(c, "up"),
        auto: c => showCell(c, "up")
      },
      {
        id: "mincell", phase: "Find the largest changes", where: "map",
        title: "Show the largest decrease on the map",
        summary: "Click the first cell of Largest decreases to jump to the place where B is furthest below A.",
        text: `<p><b>Largest decreases</b> lists the cells where B is most below A. Click its <b>first cell</b>: the map moves to the place where InTEM is furthest below ELRIS.</p>
               <p>These hotspots are where to look first, for instance to check which sources the two models treat differently.</p>`,
        tip: `<b>Reset View</b>, in the toolbar above the map, zooms back out to the whole of Ireland.`,
        target: c => { const h = c.q("#cmpMore .cmp-two"); return h && h.children[1]; }, place: "top",
        prepare: async c => { await cmpOpenMore(c); const s = c.q("#cmpMore .cmp-two"); if (s) { revealEl(s); await c.uncover(s); } await sleep(250); },
        task: "Click the first cell under Largest decreases.",
        done: c => cellShown(c, "down"),
        auto: c => showCell(c, "down")
      },
      {
        id: "csv", phase: "Find the largest changes", where: "map", noReplay: true,
        title: "Download the statistics (CSV)",
        text: `<p><b>Download statistics (CSV)</b> saves every figure of the panel in one table: the two layers, the totals, the cell statistics, the shares of cells and the agreement measures. It opens in Excel or any statistics software.</p>`,
        target: "#cmpCsv", place: "top",
        prepare: async c => { await cmpOpenMore(c); const b = c.q("#cmpCsv"); if (b) { revealEl(b); await c.uncover(b); } await sleep(250); },
        task: "Press Download statistics (CSV) (optional).",
        auto: c => c.click("#cmpCsv")
      },
      {
        id: "viewab", phase: "Style maps A, B and B − A", where: "map",
        title: "Show map A or B on the map",
        summary: "The Map row of the legend switches between layer A, layer B and the difference B − A. Show layer A.",
        text: `<p>The legend&rsquo;s <b>Map</b> row has three buttons: <b>A</b>, <b>B</b> and <b>B &minus; A</b>. Each puts that map on the base map, and <b>Map style</b> (step 3) then shows <b>its</b> settings.</p>
               <ul><li><b>A</b> and <b>B</b> are drawn on <b>one shared colour scale</b>, so the same colour means the same emission in both maps.</li>
                   <li><b>B &minus; A</b> keeps its own colour scale and style.</li></ul>
               <p>Click <b>A</b> to show ELRIS on the map.</p>`,
        tip: `Hover over a button to read the name of its layer. Hover over a cell to read A, B and their difference, whichever map is shown.`,
        target: c => c.q(".leaflet-control-container .raster-colorbar.cmp-card"), place: "left",
        prepare: async c => { await cmpWait(c); const r = c.q("#msResetView"); if (r) { await tap(r); await sleep(900); } },
        task: "Click A in the legend's Map row.",
        done: cmpViewAB,
        auto: async c => { await cmpView(c, "a"); }
      },
      {
        id: "abstyle", phase: "Style maps A, B and B − A", where: "map",
        title: "Step 3 · One style for A and B",
        summary: "With A or B on the map, Map style offers sequential palettes, low → high. Choose Viridis: A and B take it together.",
        text: `<p>With A or B on the map, <b>Map style</b> offers <b>sequential</b> palettes, from low to high values. Click the palette bar and choose <b>Viridis</b>.</p>
               <p>A and B always <b>share one style</b> (palette, Reverse and Filter), because they share one legend and you compare them with each other. Click <b>B</b> in the legend afterwards: InTEM is drawn in the same Viridis colours.</p>`,
        tip: `The Filter works here as on any map: hide the cells below or above a value in both A and B at once.`,
        target: ["#msCpPop", "#msCp"], place: "right",
        prepare: async c => { await cmpWait(c); if (!cmpViewAB(c)) await cmpView(c, "a"); await c.openStep("msStep3Btn"); },
        task: "Open the palette list and choose Viridis.",
        done: c => cmpViewAB(c) && /^Viridis/.test((c.q("#msCpName") || {}).textContent?.trim() || ""),
        auto: async c => {
          const pop = c.q("#msCpPop");
          if (pop && pop.hidden) await c.click("#msCpBtn");
          const opt = await c.wait(() => c.q("#msCpOpt-viridis"));
          if (!opt) throw new Error("The palette list did not open. Click the palette bar and choose Viridis.");
          await tap((opt.querySelector(".bar") || opt)); await sleep(400);
          await cmpView(c, "b");
        }
      },
      {
        id: "viewdiff", phase: "Style maps A, B and B − A", where: "map",
        title: "Back to B − A: its own style",
        summary: "Click B − A: the difference map comes back with its own style (Spectral, 67% of cells hidden), kept while A and B were shown.",
        text: `<p>Click <b>B &minus; A</b> in the legend. The difference map comes back exactly as you left it: <b>Spectral</b> colours and the <b>${CMP_HIDE}%</b> of cells closest to zero hidden. Map style shows these settings again.</p>
               <p>So there are <b>two styles</b>: one for maps A and B, one for B &minus; A. Each is kept while the other is shown, and both are used when you export the result figure in the next step.</p>`,
        target: c => c.q(".leaflet-control-container .raster-colorbar.cmp-card"), place: "left",
        prepare: cmpWait,
        task: "Click B − A in the legend's Map row.",
        done: c => cmpViewIs(c, "diff"),
        auto: async c => { await cmpView(c, "diff"); }
      },
      {
        id: "figure", phase: "Style maps A, B and B − A", where: "map", noReplay: true,
        title: "Download the result figure (JPG)",
        summary: "The JPG button above the results saves one figure: maps A, B and B − A in your styles, the totals, statistics, agreement, histogram, scatter plot and notes. 300 dpi by default.",
        text: `<p>The <b>JPG</b> button at the top of the Comparison results saves the whole comparison as <b>one figure</b>, ready for a report or a paper:</p>
               <ul><li>Maps <b>A</b>, <b>B</b> and <b>B &minus; A</b> side by side, each in the style you chose, with their colour bars.</li>
                   <li>The totals, the cell statistics of B &minus; A, the agreement between A and B and the largest changes.</li>
                   <li>The histogram, the scatter plot of A against B and the value distributions, with notes on the method and the sources.</li></ul>
               <p>The list beside it sets the resolution: <b>300 dpi</b> (default) for print, 150 or 200 dpi for a lighter file. Press <b>JPG</b>.</p>`,
        target: c => { const b = c.q("#cmpJpg"); return b && (b.closest(".cmp-export") || b); }, place: "left",
        prepare: async c => { await cmpWait(c); await c.uncover(c.q("#cmpResults")); const b = c.q("#cmpResBody"); if (b) b.scrollTop = 0; },
        task: "Press JPG (optional).",
        auto: c => c.click("#cmpJpg")
      },
      {
        id: "finish", phase: "Done",
        title: "Comparison complete",
        text: `<p>You have compared two emission maps: chosen layers A and B, read the difference map and its statistics, hidden the small differences, saved the map, located the largest changes, styled maps A, B and B &minus; A and saved the result figure.</p>
               <p><b>Next, try this:</b></p>
               <ul><li>Keep ELRIS and change layer B&rsquo;s <b>Year</b> to see how methane changed over time.</li>
                   <li>Compare the <b>Prior</b> and <b>Posterior</b> of one model, to see what the atmospheric measurements corrected.</li>
                   <li>With <b>EDGAR</b> or <b>MapEIre</b>, compare two years of one sector.</li></ul>`,
        finish: [
          { label: "Open User Guide 3.2", icon: "bi-book", primary: true, run: () => { if (!STANDALONE && window.activateTab) { window.activateTab("guide"); location.hash = "#guide/mapping/compare"; } else window.open("/#guide/mapping/compare", "_blank"); } },
          { label: "Time series tour", icon: "bi-graph-up", run: () => setTimeout(() => api.start("mapping-timeseries"), 50) }
        ]
      }
    ]
  };

  /* ---------- Spatial Mapping: the Air Quality view (recorded workflow, 14 Dec 2026) ----------
     Example: sulphur dioxide (SO₂) emissions in 2016 from EDGAR v8.1, with the OpenStreetMap health facilities
     of County Dublin on top; then the SO₂ time series of a rectangle drawn over Dublin, exported as one JPG.
     Change the example in AQ; the map hook used to draw and move the rectangle is window.inpactAqPlot
     (index.html, "4h" Plot tab). */
  const AQ = {
    pol: "SO2", year: "2016", palette: "plasma", paletteName: "Plasma", fromT: 4,
    layer: "osm_health_facilities", county: "Dublin", cls: "pharmacy", colour: "#E6007E", size: "11",
    draw: [53.18, -6.55, 53.64, -6.00]       // the rectangle (s, w, n, e): County Dublin, from Bray to Balbriggan
  };
  const aqView = c => c.pressed("#msAirQuality");
  const aqp = c => { const d = c.doc(), w = d && d.defaultView; return (w && w.inpactAqPlot) || null; };
  const aqState = c => { const p = aqp(c); try { return p ? p.state() : null; } catch (e) { return null; } };
  const aqTabIs = (c, t) => c.pressed(t === "plot" ? "#aqTabPlot" : "#aqTabStyle");
  async function aqTab(c, t) {
    const b = await c.wait(() => c.q(t === "plot" ? "#aqTabPlot" : "#aqTabStyle"), 8000);
    if (b && !aqTabIs(c, t)) { await tap(b); await sleep(350); }
  }
  const aqSym = c => c.q(`#ov-${AQ.layer}-sym`);
  const aqBox = c => c.q(`#ovList input.ov-on[aria-controls="ov-${AQ.layer}-sym"]`);
  const aqShp = c => c.q("#ovList details.ov-shp");
  const cardOpen = el => !!el && !el.hidden && !el.classList.contains("collapsed");
  // open a settings card of the Style tab (its header button), once the layer is on
  async function openCard(c, get, what) {
    await aqTab(c, "style");
    const e = await c.wait(() => { const x = get(c); return x && !x.hidden && x; }, 10000);
    if (!e) throw new Error(`The settings of ${what} appear once the layer is ticked on the left.`);
    if (e.classList.contains("collapsed")) { await tap(e.querySelector(".ov-card-h")); await sleep(400); }
    revealEl(e);
  }
  const aqLo = c => { const t = c.q("#aqrSym .ms-rs-val.lo"); return t ? parseFloat(t.textContent.replace(/,/g, "")) : NaN; };
  const swatchOf = c => { const g = c.q(`#ov-${AQ.layer}-sym [data-catcol="${AQ.cls}"] circle`); return g ? (g.getAttribute("fill") || "").toUpperCase() : ""; };
  const plotHas = (c, src) => { const s = aqState(c); return !!s && s.layers.some(l => l.src === src && l.pol === AQ.pol); };
  const plotReady = (c, src) => { const s = aqState(c); return !!s && s.layers.some(l => l.src === src && l.pol === AQ.pol && l.ready); };
  // the series loads once the area is set (the whole map, a pixel or a region drawn)
  const areaSet = c => { const s = aqState(c); return !!s && (s.where === "whole" || !!s.loc); };
  async function plotWait(c, src) {
    if (!areaSet(c)) return;
    if (!await c.wait(() => plotReady(c, src) || (aqState(c) || { layers: [] }).layers.some(l => l.src === src && l.error), 25000))
      throw new Error("The time series is still loading. Please try again in a moment.");
  }
  // The emission card folds when another section of the panel opens: open it again for its steps
  const aqrUnfold = async c => { const a = c.q("#aqr"); if (a && a.classList.contains("folded") && c.q("#aqrFold")) { await c.click("#aqrFold"); await sleep(250); } };
  const isRect = c => { const s = aqState(c); return !!s && s.where === "region" && !!s.loc && s.loc.type === "rect"; };
  async function aqAddSrc(c, src) {
    await aqTab(c, "plot");
    if (!plotHas(c, src)) await c.click(`#aqpAdd [data-add="${src}"]`);
    await plotWait(c, src);
  }

  TOURS["mapping-airquality"] = {
    title: "Spatial Mapping: air quality",
    icon: "bi-wind",
    eyebrow: "Air Quality tour",
    summary: "Map 2016 SO₂ emissions with Dublin's health facilities on top, style both layers, then plot the SO₂ time series of a region and export it with its maps.",
    minutes: 9,
    requireMode: "aq",
    steps: [
      {
        id: "intro", phase: "Overview",
        title: "Air pollution and the places people use",
        text: `<p>The <b>Air Quality</b> view of Spatial Mapping places an <b>air pollutant emission map</b> under layers of the places where people live, learn and are cared for: health centres, pharmacies, schools and, for Dublin, measured road-level air quality.</p>
               <p>This walkthrough maps <b>sulphur dioxide (SO&#8322;) in 2016</b> with the <b>health facilities of County Dublin</b>, then follows the SO&#8322; emissions of a region over time:</p>
               <ul class="gt-outline">
                 <li><i class="bi bi-check2-circle"></i>Open the Air Quality view</li>
                 <li><i class="bi bi-check2-circle"></i>Map a pollutant and a year</li>
                 <li><i class="bi bi-check2-circle"></i>Add a health layer on top</li>
                 <li><i class="bi bi-check2-circle"></i>Style the emission map and the health layer</li>
                 <li><i class="bi bi-check2-circle"></i>Plot the emissions of a region you draw</li>
                 <li><i class="bi bi-check2-circle"></i>Download the figure: two maps, the graph and a key</li>
               </ul>`,
        tip: `Each step highlights the control to use. Use it yourself, or just press <b>Next</b>: a step you have not done is performed for you. One step can save a file to your computer.`
      },
      {
        id: "open", phase: "Getting started", where: "page", pageOnly: true,
        title: "Open the Spatial Mapping section",
        text: `<p><b>Spatial Mapping</b> is the dashboard&rsquo;s map workspace. Its <b>Raster Layer</b> view maps greenhouse gas emissions; its <b>Air Quality</b> view, used here, maps air pollutants together with health and education layers.</p>`,
        target: menuItem("mapping"), place: menuSide,
        prepare: menuPrep,
        task: "Click the title of panel 2, Spatial Environmental Mapping (or Spatial Mapping in the menu).",
        done: () => tabActive("mapping"),
        auto: async () => { await ensureMapping(); }
      },
      {
        id: "aqview", phase: "Getting started", where: "map", noKeep: true,
        title: "Switch to the Air Quality view",
        summary: "The Air Quality button above the map swaps the panels: Layer Overlay on the left, the layer settings and the plot on the right.",
        text: `<p>Click <b>Air Quality</b> in the toolbar above the map. The workspace rearranges into three areas:</p>
               <ul><li><b>Layer Overlay</b> (left): the air pollutant emission map and the layers you can place on top of it.</li>
                   <li><b>The map</b> (centre), with a legend for each layer shown.</li>
                   <li><b>Layer settings</b> (right), in two tabs: <b>Style</b> and <b>Plot</b>.</li></ul>`,
        tip: `<b>Back to Raster Layer</b>, at the top of the left panel, returns to the greenhouse gas maps. Your Air Quality layers are kept for when you come back.`,
        target: "#msAirQuality", place: "bottom",
        task: "Click Air Quality in the toolbar above the map.",
        done: aqView,
        auto: async c => { if (!aqView(c)) { await c.click("#msAirQuality"); await sleep(500); } }
      },
      {
        id: "emission", phase: "Map an air pollutant", where: "map",
        title: "Show the emission map",
        summary: "Tick Emission map: the national emissions of one air pollutant, all sectors together, drawn under the other layers.",
        text: `<p>The <b>Emission map</b> shows where one air pollutant is emitted, all sectors together, for a year you choose. It is drawn <b>under</b> the overlay layers, so you can see which communities and services sit in the areas of highest emissions.</p>
               <p>Tick <b>Emission map</b>. The card opens to show its pollutant, year and source; when you open another part of the panel it folds again, and its chevron opens it.</p>`,
        target: "#aqr .aqr-card", place: "right",
        task: "Tick Emission map.",
        done: c => { const b = c.q("#aqrOn"); return !!b && b.checked; },
        auto: async c => {
          const b = await c.wait(() => { const e = c.q("#aqrOn"); return e && !e.disabled && e; }, 12000);
          if (!b) throw new Error("The list of pollutants is still loading. Please try again in a moment.");
          if (!b.checked) { await tap(b); await sleep(600); }
        }
      },
      {
        id: "pollutant", phase: "Map an air pollutant", where: "map",
        title: "Choose the pollutant: sulphur dioxide",
        summary: "The list holds the air pollutants, particulate matter, heavy metals and persistent organic pollutants of EDGAR and MapEIre. Choose SO₂.",
        text: `<p>The <b>Pollutant</b> list groups every substance of the two air pollutant datasets: nitrogen oxides, sulphur dioxide, ammonia and other <b>air pollutants</b>, <b>particulate matter</b> (PM&#8322;.&#8325;, PM&#8321;&#8320;, black carbon), <b>heavy metals</b> and <b>persistent organic pollutants</b>.</p>
               <p>Choose <b>SO&#8322; &middot; Sulphur dioxide</b>, which comes mainly from burning coal, peat and heavy oil in power plants, industry and homes.</p>`,
        target: "#aqr .aqr-f-pol", place: "right",
        prepare: aqrUnfold,
        task: "Set Pollutant to SO₂ · Sulphur dioxide.",
        done: c => { const e = c.q("#aqrPol"); return !!e && e.value === AQ.pol; },
        auto: c => c.select("#aqrPol", AQ.pol)
      },
      {
        id: "year", phase: "Map an air pollutant", where: "map",
        title: "Choose the year and the source",
        summary: "Choose 2016. EDGAR v8.1 (0.1° grid) covers 1970–2022; MapEIre (1 km grid) covers 2015, 2016 and 2019.",
        text: `<p>Set <b>Year</b> to <b>2016</b>. The two buttons below choose the <b>source</b> of the map:</p>
               <ul><li><b>EDGAR</b> v8.1 (European Commission JRC): a 0.1&deg; grid, about 7 &times; 11 km, every year from 1970 to 2022.</li>
                   <li><b>MapEIre</b> (EPA): a 1 km grid with much finer local detail, for 2015, 2016 and 2019.</li></ul>
               <p>Keep <b>EDGAR</b>. The line under the card gives Ireland&rsquo;s national total for the year: about 33,800 tonnes of SO&#8322; in 2016.</p>`,
        tip: `Hover over the map to read the emissions of any grid cell.`,
        target: c => [c.q("#aqr .aqr-f-yr"), c.q("#aqrSrc")].filter(Boolean), place: "right",
        prepare: aqrUnfold,
        task: "Set Year to 2016 and keep EDGAR as the source.",
        done: c => { const y = c.q("#aqrYear"); return !!y && y.value === AQ.year && c.pressed('#aqrSrc [data-src="edgar"]'); },
        auto: async c => {
          await c.select("#aqrYear", AQ.year);
          if (!c.pressed('#aqrSrc [data-src="edgar"]')) await c.click('#aqrSrc [data-src="edgar"]');
          await sleep(500);
        }
      },
      {
        id: "reset", phase: "Map an air pollutant", where: "map",
        title: "See the whole country",
        summary: "Reset View zooms back to the whole of Ireland, to see the pattern of SO₂ emissions across the country.",
        text: `<p>Press <b>Reset View</b> to see the whole of Ireland. The highest SO&#8322; emissions stand out around large combustion sources, such as power stations and heavy industry, and in the main towns.</p>`,
        target: "#msResetView", place: "bottom",
        task: "Press Reset View.",
        auto: async c => { await c.click("#msResetView"); await sleep(900); }
      },
      {
        id: "shapefiles", phase: "Add a health layer", where: "map",
        title: "Open the Shapefile layers",
        summary: "Health and education layers (points and building outlines) are folded under Shapefile layers. Open it.",
        text: `<p>Below <b>Google Air View</b>, the measured road-level air quality of Dublin, the point and outline layers are grouped under <b>Shapefile layers</b>:</p>
               <ul><li><b>Health locations</b>: HSE health centres, health facility outlines and health facilities by dispensing status.</li>
                   <li><b>Schools &amp; education</b>: school points and school grounds.</li></ul>
               <p>Click <b>Shapefile layers</b> to open the list.</p>`,
        target: c => aqShp(c), place: "right",
        task: "Click Shapefile layers to open it.",
        done: c => { const d = aqShp(c); return !!d && d.open; },
        auto: async c => {
          const d = await c.wait(() => aqShp(c), 10000);
          if (!d) throw new Error("The layer list is still loading. Please try again in a moment.");
          if (!d.open) { await tap(d.querySelector("summary")); await sleep(400); }
        }
      },
      {
        id: "health", phase: "Add a health layer", where: "map",
        title: "Show the health facilities",
        summary: "Tick Health facilities (dispensing status): pharmacies, doctors, dentists and clinics from OpenStreetMap, drawn above the emission map.",
        text: `<p>Tick <b>Health facilities (dispensing status)</b>. It shows the healthcare places mapped in <b>OpenStreetMap</b>, about 3,700 in Ireland: pharmacies, doctors, dentists, clinics and others, as points and building outlines.</p>
               <p>The points appear above the emission map, and the layer&rsquo;s legend joins the map. Its settings card opens on the right.</p>`,
        tip: `Every layer has an <b>About this dataset</b> note in its settings card: read it to know who mapped the features, when and what they leave out.`,
        target: c => { const b = aqBox(c); return b && b.closest(".ov-item"); }, place: "right",
        prepare: async c => { const d = aqShp(c); if (d && !d.open) { await tap(d.querySelector("summary")); await sleep(350); } },
        task: "Tick Health facilities (dispensing status).",
        done: c => { const b = aqBox(c); return !!b && b.checked; },
        auto: async c => { const b = aqBox(c); if (!b) throw new Error("Open Shapefile layers first."); if (!b.checked) { await tap(b); await sleep(1500); } }
      },
      {
        id: "styletab", phase: "Style the layers", where: "map",
        title: "The Style tab: one card per layer",
        summary: "The right panel's Style tab holds a settings card for each layer shown: the emission map first, then the overlay layers.",
        text: `<p>The right panel has two tabs. <b>Style</b>, open by default, holds one <b>settings card</b> for each layer on the map: the emission map first, then each overlay layer you ticked. One card is open at a time; click a card&rsquo;s title to open it.</p>
               <p>Make sure <b>Style</b> is selected.</p>`,
        target: "#ovSettings .aq-tabs", place: "left",
        task: "Select the Style tab.",
        done: c => aqTabIs(c, "style"),
        auto: c => aqTab(c, "style")
      },
      {
        id: "emcard", phase: "Style the layers", where: "map",
        title: "Open the Emission map settings",
        summary: "Click Emission map: its card shows the cell statistics, the colour palette, the value filter, the scale and the opacity.",
        text: `<p>Click <b>Emission map</b> to open its card. It gives the statistics of the cells shown, then the same style controls as the Compare map: a <b>colour palette</b> with a Reverse box, a value <b>Filter</b>, a <b>Log</b> or <b>Linear</b> scale and the <b>opacity</b>.</p>`,
        target: "#aqrSym", place: "left",
        prepare: c => aqTab(c, "style"),
        task: "Click Emission map in the Style tab.",
        done: c => aqTabIs(c, "style") && cardOpen(c.q("#aqrSym")),
        auto: c => openCard(c, x => x.q("#aqrSym"), "the emission map")
      },
      {
        id: "palette", phase: "Style the layers", where: "map",
        title: "Choose a colour palette",
        summary: "Click the palette bar and choose Plasma: a perceptually uniform palette that stays readable in grey and for colour-blind readers.",
        text: `<p>Click the palette bar and choose <b>Plasma</b>. Like Viridis, it is <b>perceptually uniform</b>: equal steps in emissions look like equal steps in colour, and it stays readable when printed in grey or seen with colour-blindness.</p>
               <p>The map and its legend are recoloured at once.</p>`,
        target: ["#aqrCpPop", "#aqrCp"], place: "left",
        prepare: c => openCard(c, x => x.q("#aqrSym"), "the emission map"),
        task: "Open the palette list and choose Plasma.",
        done: c => { const n = c.q("#aqrCpBtn .nm"); return !!n && n.textContent.trim().startsWith(AQ.paletteName); },
        auto: async c => {
          const pop = c.q("#aqrCpPop");
          if (pop && pop.hidden) await c.click("#aqrCpBtn");
          const opt = await c.wait(() => c.q(`#aqrCpOpt-${AQ.palette}`), 5000);
          if (!opt) throw new Error("The palette list did not open. Click the palette bar and choose Plasma.");
          await tap(opt.querySelector(".bar") || opt); await sleep(400);
        }
      },
      {
        id: "filter", phase: "Style the layers", where: "map",
        title: "Hide the cells of low emissions",
        summary: `Drag the left handle of the Filter until it reads about ${AQ.fromT} t: cells below it are no longer coloured, so the main sources stand out.`,
        text: `<p>The <b>Filter</b> sets the range of values coloured on the map. Drag its <b>left handle</b> to the right until it reads about <b>${AQ.fromT} t</b>: the many cells of very low SO&#8322; emissions are no longer coloured, and the overlay points stay readable on top of the main sources.</p>
               <p>The colours, the legend scale and the statistics do not change: only what is drawn.</p>`,
        tip: `The small box at the right end of the Filter is the <b>reverse filter</b>: it hides a percentage of the cells with the lowest emissions instead of a range of values.`,
        target: c => { const e = c.q("#aqrSym .ms-bgrow"); return e; }, place: "left",
        prepare: async c => {
          await openCard(c, x => x.q("#aqrSym"), "the emission map");
          const inv = c.q("#aqrRsInv"); if (inv && inv.checked && !inv.disabled) { await tap(inv); await sleep(300); }
        },
        task: `Drag the left handle of the Filter to about ${AQ.fromT} t.`,
        done: c => { const inv = c.q("#aqrRsInv"); return !!inv && !inv.checked && aqLo(c) >= AQ.fromT * 0.85; },
        auto: async c => {
          const mn = c.q("#aqrSym .aqr-rs-min");
          if (!mn || mn.disabled) throw new Error("Show the emission map first.");
          await fxBefore(mn);
          // move the handle step by step until the value it shows reaches the target (the scale depends on the data)
          for (let v = +mn.value; v <= 1000; v += 10) {
            mn.value = String(v); mn.dispatchEvent(new (mn.ownerDocument.defaultView.Event)("input", { bubbles: true }));
            if (aqLo(c) >= AQ.fromT) break;
            await sleep(12);
          }
          await sleep(400);
        }
      },
      {
        id: "hfcard", phase: "Style the layers", where: "map",
        title: "Open the health facilities settings",
        summary: "Click the title of the Health facilities card: it opens its filter, symbols, classes and About this dataset.",
        text: `<p>Click <b>Health facilities (dispensing status)</b> to open its card; the emission map&rsquo;s card folds. An overlay card offers:</p>
               <ul><li>a <b>county filter</b>;</li>
                   <li>the <b>symbology</b>: one symbol for every feature, or <b>Unique Values</b>, a colour for each class of a field (here the type of amenity);</li>
                   <li>the <b>symbol size</b>, outline and opacity, and <b>About this dataset</b>.</li></ul>`,
        target: c => aqSym(c), place: "left",
        prepare: c => aqTab(c, "style"),
        task: "Click the title of the Health facilities (dispensing status) card.",
        done: c => aqTabIs(c, "style") && cardOpen(aqSym(c)),
        auto: c => openCard(c, aqSym, "Health facilities (dispensing status)")
      },
      {
        id: "county", phase: "Style the layers", where: "map",
        title: "Show only County Dublin",
        summary: "Filter by county: choose County Dublin to show only its health facilities (about 1,100 of them).",
        text: `<p>Under <b>Filter by county</b>, choose <b>County Dublin</b>. Only the facilities in Dublin stay on the map, about 1,100 of the 3,700 in the country. The list gives each county&rsquo;s number of features.</p>`,
        tip: `<b>Clear</b>, beside the list, shows every county again.`,
        target: c => { const e = c.q(`#ov-${AQ.layer}-county`); return e && (e.closest(".ov-filter") || e); }, place: "left",
        prepare: c => openCard(c, aqSym, "Health facilities (dispensing status)"),
        task: "Choose County Dublin in Filter by county.",
        done: c => { const e = c.q(`#ov-${AQ.layer}-county`); return !!e && e.value === AQ.county; },
        auto: c => c.select(`#ov-${AQ.layer}-county`, AQ.county)
      },
      {
        id: "colour", phase: "Style the layers", where: "map",
        title: "Give pharmacies their own colour",
        summary: "Click the symbol of Pharmacy in the class list and choose magenta (#E6007E) in the colour palette.",
        text: `<p>With <b>Unique Values</b>, each class of the field has its own colour, listed under <b>Classes &middot; Amenity</b> with the number of features. Click the round symbol of <b>Pharmacy</b>: a palette opens beside it.</p>
               <p>Choose the bright <b>magenta</b> (#E6007E) of the top row of colours, so that pharmacies stand out from the other facilities and from the emission colours.</p>`,
        tip: `Untick a class to hide it. <b>Reset</b>, in the palette, returns a class to its scheme colour.`,
        target: c => { const sw = c.q(`#ov-${AQ.layer}-sym [data-catcol="${AQ.cls}"]`); return [sw && sw.closest("li"), c.q(".ov-cpop:not([hidden])")].filter(Boolean); },
        place: "left",
        prepare: c => openCard(c, aqSym, "Health facilities (dispensing status)"),
        task: "Click the Pharmacy symbol and choose magenta (#E6007E).",
        done: c => swatchOf(c) === AQ.colour,
        auto: async c => {
          const sw = await c.wait(() => c.q(`#ov-${AQ.layer}-sym [data-catcol="${AQ.cls}"]`), 6000);
          if (!sw) throw new Error("The class list appears once the layer is drawn. Try again in a moment.");
          await tap(sw);
          const cell = await c.wait(() => c.q(`.ov-cpop:not([hidden]) [data-c="${AQ.colour}"]`), 4000);
          if (!cell) throw new Error("The colour palette did not open. Click the Pharmacy symbol.");
          await sleep(500); await tap(cell); await sleep(700);
          const x = c.q(".ov-cpop:not([hidden]) [data-x]"); if (x) x.click();
        }
      },
      {
        id: "size", phase: "Style the layers", where: "map",
        title: "Enlarge the symbols",
        summary: `Drag Size from 8 to ${AQ.size} px, so the facility points read clearly over the emission map.`,
        text: `<p>Drag <b>Size</b> from 8 to <b>${AQ.size} px</b>. Larger points read more easily over the coloured cells of the emission map, and in the downloaded figure.</p>`,
        target: c => { const e = c.q(`#ov-${AQ.layer}-size`); return e && (e.closest(".ov-f") || e); }, place: "left",
        prepare: async c => { await openCard(c, aqSym, "Health facilities (dispensing status)"); const e = c.q(`#ov-${AQ.layer}-size`); if (e) revealEl(e); },
        task: `Set Size to ${AQ.size} px.`,
        done: c => { const e = c.q(`#ov-${AQ.layer}-size`); return !!e && e.value === AQ.size; },
        auto: async c => { const e = c.q(`#ov-${AQ.layer}-size`); if (!e) throw new Error("Open the Health facilities card first."); await setVal(e, AQ.size); await sleep(500); }
      },
      {
        id: "plottab", phase: "Plot a region", where: "map",
        title: "The Plot tab",
        summary: "Plot draws the time series of the emission map's pollutant, from EDGAR and MapEIre, for a pixel, a region or the whole map.",
        text: `<p>Select the <b>Plot</b> tab. It draws the <b>time series</b> of the emission map&rsquo;s pollutant (here SO&#8322;, all sectors) over every year of its sources, as the Time series analysis does for greenhouse gases:</p>
               <ul><li><b>Emission layer</b>: add EDGAR v8.1 and MapEIre to the graph.</li>
                   <li><b>Area</b>: one grid cell (Pixel), a <b>Region</b> you draw or choose, or the whole map.</li>
                   <li>The <b>graph</b>, its downloads and the list of <b>layers in the plot</b>.</li></ul>`,
        target: "#ovSettings .aq-tabs", place: "left",
        task: "Select the Plot tab.",
        done: c => aqTabIs(c, "plot"),
        auto: c => aqTab(c, "plot")
      },
      {
        id: "mapeire", phase: "Plot a region", where: "map",
        title: "Add MapEIre to the plot",
        summary: "Press + MapEIre: the EPA's 1 km SO₂ national totals (2015, 2016 and 2019) are added to the graph.",
        text: `<p>The <b>Emission layer</b> card names the pollutant of the emission map, SO&#8322;. Each button adds one source of it to the graph, all sectors together. Press <b>+ MapEIre</b>.</p>
               <p>MapEIre has three years, 2015, 2016 and 2019, so its line has three points.</p>`,
        target: c => { const e = c.q("#aqpAdd"); return e && (e.closest(".ts-card") || e); }, place: "left",
        prepare: c => aqTab(c, "plot"),
        task: "Press + MapEIre.",
        done: c => plotHas(c, "mapeire"),
        auto: c => aqAddSrc(c, "mapeire")
      },
      {
        id: "region", phase: "Plot a region", where: "map",
        title: "Choose a region: a rectangle",
        summary: "Under Area, select Region, then the Rectangle shape: the graph will follow the emissions inside the area you draw.",
        text: `<p>Under <b>Area</b>, select <b>Region</b>, then the <b>Rectangle</b> shape. A region can also be a <b>Polygon</b> of points you click, or a <b>County</b> chosen from a list.</p>
               <p>Two buttons now appear on the map, under the zoom buttons: a <b>rectangle</b> and a <b>polygon</b>. They start drawing directly on the map.</p>`,
        target: c => { const e = c.q("#aqpWhere"); return e && (e.closest(".ts-card") || e); }, place: "left",
        prepare: c => aqTab(c, "plot"),
        task: "Select Region, then Rectangle.",
        done: c => { const s = aqState(c); return !!s && s.where === "region" && s.shape === "rect"; },
        auto: async c => {
          await c.click('#aqpWhere [data-where="region"]');
          if (!c.pressed('#aqpShape [data-shape="rect"]')) await c.click('#aqpShape [data-shape="rect"]');
        }
      },
      {
        id: "draw", phase: "Plot a region", where: "map",
        title: "Draw the rectangle on the map",
        summary: "Click the rectangle button on the map, then press and drag on the map from one corner to the other.",
        text: `<p>Click the <b>rectangle</b> button on the map (it turns teal while drawing), then <b>press and drag</b> on the map from one corner of the area to the other. Release the mouse: the rectangle stays on the map and the graph shows the SO&#8322; of its cells, combined by their <b>mean</b>.</p>
               <p>Draw it over <b>County Dublin</b>: from the Dublin Mountains in the south-west to Balbriggan in the north-east.</p>`,
        tip: `<b>Esc</b> cancels the drawing. To move the rectangle later, press on it and <b>drag</b> it: the graph is redrawn for its new place. <b>Combine cells by</b> (under the area) switches from the mean to the median or the sum of the cells.`,
        target: c => c.q("#map .map-draw"), place: "right",
        prepare: async c => {
          await aqTab(c, "plot");
          const s = aqState(c); if (s && (s.where !== "region" || s.shape !== "rect")) { await c.click('#aqpWhere [data-where="region"]'); if (!c.pressed('#aqpShape [data-shape="rect"]')) await c.click('#aqpShape [data-shape="rect"]'); }
        },
        task: "Click the rectangle button on the map, then drag a rectangle over Dublin.",
        done: isRect,
        auto: async c => {
          const p = aqp(c); if (!p) throw new Error("Open the Plot tab of the Air Quality view first.");
          const [s, w, n, e] = AQ.draw;
          p.fit([[s - 0.2, w - 0.35], [n + 0.2, e + 0.35]]); await sleep(1000);     // the Dublin area, so the drawing is seen
          if (!aqState(c).drawing) { await c.click('#map .map-draw [data-shape="rect"]'); await sleep(300); }
          await p.drawRect(s, w, n, e);
          await sleep(300); p.fit(); await sleep(1000);
        }
      },
      {
        id: "edgar", phase: "Plot a region", where: "map",
        title: "Add EDGAR to the plot",
        summary: "Press + EDGAR v8.1: its SO₂ series for the same rectangle joins the graph, every year from 1970 to 2022.",
        text: `<p>Press <b>+ EDGAR v8.1</b>. Its SO&#8322; series for the same rectangle joins the graph, with every year from <b>1970 to 2022</b>, so you can follow how SO&#8322; emissions changed as coal, peat and heavy oil gave way to natural gas and lower-sulphur fuels.</p>`,
        target: c => { const e = c.q("#aqpAdd"); return e && (e.closest(".ts-card") || e); }, place: "left",
        prepare: c => aqTab(c, "plot"),
        task: "Press + EDGAR v8.1.",
        done: c => plotHas(c, "edgar"),
        auto: c => aqAddSrc(c, "edgar")
      },
      {
        id: "graph", phase: "Plot a region", where: "map",
        title: "Read the graph",
        summary: "One line per source: the mean of the rectangle's cells, year by year. The dashed line marks 2016, the year of the emission map.",
        text: `<p>The graph shows one line per source: the <b>mean SO&#8322; of the cells</b> in the rectangle, year by year. Hover over a point to read its value.</p>
               <ul><li>The <b>dashed line</b> marks <b>2016</b>, the year of the emission map: change the map&rsquo;s year on the left and it moves with it.</li>
                   <li>EDGAR and MapEIre differ in grid and method, so their values need not match. Compare their <b>trends</b>, or tick <b>Scale to first layer</b> to put them on one footing.</li></ul>`,
        target: c => { const e = c.q("#aqpChart"); return e && (e.closest(".ts-card") || e); }, place: "left",
        prepare: async c => { await aqTab(c, "plot"); await c.wait(() => plotReady(c, "edgar"), 15000); const e = c.q("#aqpChart"); if (e) revealEl(e); }
      },
      {
        id: "remove", phase: "Plot a region", where: "map",
        title: "Remove a layer from the plot",
        summary: "Layers in the plot lists each line. Remove SO₂ · MapEIre with its bin button, to keep the long EDGAR series.",
        text: `<p><b>Layers in the plot</b> lists the lines of the graph. Each has a box to hide it for a moment and a <b>bin</b> button to remove it.</p>
               <p>Remove <b>SO&#8322; &middot; MapEIre</b> with its bin button: the figure keeps the full EDGAR series, from 1970 to 2022.</p>`,
        tip: `<b>Remove all</b>, at the top of the list, empties the plot.`,
        target: c => { const e = c.q("#aqpList"); return e && (e.closest(".ts-card") || e); }, place: "left",
        prepare: async c => { await aqTab(c, "plot"); const e = c.q("#aqpList"); if (e) revealEl(e); },
        task: "Press the bin button of SO₂ · MapEIre.",
        done: c => !plotHas(c, "mapeire") && plotHas(c, "edgar"),
        auto: async c => {
          const b = [...(c.doc()?.querySelectorAll("#aqpList [data-rm]") || [])].find(x => /MapEIre/.test(x.getAttribute("aria-label") || ""));
          if (b) { await tap(b); await sleep(500); }
        }
      },
      {
        id: "incmap", phase: "Download the figure", where: "map",
        title: "Include the maps in the image",
        summary: "Tick Include map: the download becomes a JPG with two maps of the region, the graph and a key.",
        text: `<p>Tick <b>Include map</b>, above the graph. The download button then reads <b>JPG</b>, and the image holds:</p>
               <ul><li>the <b>emission map</b> of the region, as you styled it (Plasma, low cells hidden);</li>
                   <li>a second map with the <b>overlay layers</b>, the health facilities, on the background map you see (satellite, unless you change it with the layers button on the map), clipped to the region;</li>
                   <li>the <b>graph</b>, marked with the map&rsquo;s year, and a <b>key</b> with the legends and sources.</li></ul>`,
        tip: `Untick it to download the graph alone, as a PNG.`,
        target: c => { const e = c.q("#aqpMapBox"); return e && (e.closest(".ts-bar") || e); }, place: "left",
        prepare: c => aqTab(c, "plot"),
        task: "Tick Include map.",
        done: c => { const e = c.q("#aqpMap"); return !!e && e.checked; },
        auto: async c => { const e = c.q("#aqpMap"); if (e && !e.checked && !e.disabled) { await tap(e); await sleep(300); } }
      },
      {
        id: "jpg", phase: "Download the figure", where: "map", noReplay: true,
        title: "Download the JPG",
        summary: "Choose the resolution (300 dpi by default) and press JPG: the figure is saved to your computer.",
        text: `<p>The list beside the button sets the resolution: <b>300 dpi</b> (default) for print, 90 or 200 dpi for a lighter file. Press <b>JPG</b>.</p>
               <p>The figure is prepared on the server and saved to your computer, normally in the Downloads folder. The CSV button beside it saves the values of the graph.</p>`,
        target: c => { const e = c.q("#aqpPng"); return e && (e.closest(".ts-export") || e); }, place: "left",
        prepare: c => aqTab(c, "plot"),
        task: "Press JPG (optional).",
        auto: c => c.click("#aqpPng")
      },
      {
        id: "finish", phase: "Done",
        title: "Air quality map complete",
        text: `<p>You have mapped 2016 SO&#8322; emissions, placed Dublin&rsquo;s health facilities on top, styled both layers, followed the SO&#8322; of a region you drew over Dublin, and saved the figure.</p>
               <p><b>Next, try this:</b></p>
               <ul><li>Choose <b>NO&#8339;</b> or <b>PM&#8322;.&#8325;</b> and tick <b>Google Air View</b> to compare emissions with road-level concentrations measured in Dublin.</li>
                   <li>Switch the source to <b>MapEIre</b> for 1 km detail around schools or health centres.</li>
                   <li>Choose <b>County</b> as the region to plot a whole county.</li></ul>`,
        finish: [
          { label: "Open User Guide 3.3", icon: "bi-book", primary: true, run: () => { if (!STANDALONE && window.activateTab) { window.activateTab("guide"); location.hash = "#guide/mapping/airquality"; } else window.open("/#guide/mapping/airquality", "_blank"); } },
          { label: "Time series tour", icon: "bi-graph-up", run: () => setTimeout(() => api.start("mapping-timeseries"), 50) }
        ]
      }
    ]
  };

  /* ---------- Getting around the dashboard: the Explorer Dashboard, panel by panel ----------
     Explains every panel of the main page, changes a few of its controls, opens each section
     from its panel and comes back with "Explorer Dashboard" in the left menu. The finish step
     puts the panels' filters back as they were when the page opened. */
  const EX = sel => document.querySelector("#tab-explorer " + sel);
  const exPanel = label => `#tab-explorer section.panel[aria-label="${label}"]`;
  const exHead = label => exPanel(label) + " > .panel-head";
  const exFilters = () => ["ccSource", "ccGas", "sectorExplorerControls"].map(id => document.getElementById(id)).filter(e => e && e.offsetParent);
  const polCb = v => EX(`.policy-cat-cb[value="${v}"]`);
  const checked = id => { const e = document.getElementById(id); return !!e && e.checked; };
  const valIs = (id, v) => { const e = document.getElementById(id); return !!e && e.value === v; };
  async function exTop() { await openTab("explorer"); window.scrollTo({ top: 0, behavior: "smooth" }); await sleep(450); }
  async function radio(id) { const e = document.getElementById(id); if (e && !e.checked) { await tap(e); await sleep(350); } }
  async function setYears(a, b) {
    // widest start first: the page swaps the two lists when the start is after the end
    for (const [id, v] of [["yearFrom", 1990], ["yearTo", b], ["yearFrom", a]]) { const e = document.getElementById(id); await setVal(e, String(v)); }
    await sleep(350);
  }
  async function setPol(v, on) { const cb = polCb(v); if (cb && cb.checked !== on) { await tap(cb); await sleep(250); } }
  async function openHead(label) { await pClick(exPanel(label) + " .panel-go"); await sleep(400); }
  // Back to the main page: close the dataset drawer first if it is open
  async function goHome() {
    const d = document.getElementById("dcDrawer");
    if (d && d.getAttribute("aria-hidden") === "false") { const x = document.getElementById("dcClose"); if (x) await tap(x); await sleep(300); }
    await openTab("explorer");
    await sleep(400); window.scrollTo({ top: 0 });
  }
  // Scroll the page so that an element sits just below the menu bar, which stays at the top of the window
  async function underMenu(el) {
    if (!el) return;
    window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 76), behavior: calmMotion() ? "smooth" : "auto" });
    await sleep(500);
  }
  // Panel 1's policy dots and lines. A line on the graph has a chip in the Lines row, with its colour field
  const ETS = "Emissions Trading System", ESD = "Effort Sharing Decision", RED = "Renewable Energy Directive";
  const polArea = () => ["ccPolicies", "ccLines", "tsPlot"].map(id => document.getElementById(id));
  const polDot = year => [...document.querySelectorAll("#polLanes .pol-mk")].find(b => b.getAttribute("aria-label").startsWith(year + ":"));
  const lineChip = name => document.querySelector(`#plList input[data-color][aria-label*="${name}"]`);
  const polEye = name => EX(`#polPop:not([hidden]) .eye[aria-label*="${name}"]`);
  const closePolList = () => { const x = EX("#polPop:not([hidden]) .hd .x"); if (x) x.click(); };
  // The list beside a dot, kept open (markerPop: the page's script). Pressing a button of the tour closes it, so each action opens it again
  const polList = () => EX("#polPop:not([hidden]) .hd .x");
  async function openPolList(year, name) {
    if (polList() && polEye(name)) return;
    const dot = polDot(year);
    if (!dot) throw new Error("The policy dots are not on the graph yet. Please try again in a moment.");
    await fxBefore(dot);
    window.markerPop(dot, true); await sleep(500);
  }
  const listColour = name => EX(`#polPop:not([hidden]) input[data-color][aria-label*="${name}"]`);
  // has the line a colour other than the policy's own? (POLICIES: the page's script)
  const recoloured = name => {
    const c = lineChip(name), p = POLICIES.find(x => x.name.includes(name));
    return !!c && !!p && c.value.toLowerCase() !== p.color.toLowerCase();
  };
  // Choose a colour with the circle in the list. A script cannot show the browser's own colour picker,
  // so a small set of colours stands in for it while the tour performs the step
  async function pickColour(name, colour) {
    const c = listColour(name);
    if (!c || c.hidden) throw new Error("Show this policy's line first, then try again.");
    const set = () => { c.value = colour; c.dispatchEvent(new Event("input", { bubbles: true })); };
    if (!fxActive()) { set(); return; }
    await fxBefore(c); await sleep(300);
    const r = c.getBoundingClientRect(), box = document.createElement("div");
    box.className = "gt-swatches"; box.setAttribute("aria-hidden", "true");
    box.innerHTML = "<b>Choose a colour</b>" + ["#16324f", "#0e8c8a", "#00843d", "#e07b00", "#cc1464", "#6a3fb5"].map(x => `<i style="background:${x}" data-c="${x}"></i>`).join("");
    box.style.left = Math.max(8, Math.min(window.innerWidth - 200, r.left - 80)) + "px"; box.style.top = r.bottom + 10 + "px";
    document.body.appendChild(box);
    try {
      await sleep(900);
      const s = box.querySelector(`[data-c="${colour}"]`), q = s.getBoundingClientRect();
      drawFx({ x: q.left + q.width / 2, y: q.top + q.height / 2 }); await sleep(450);
      s.classList.add("on"); set(); await sleep(1100);
    } finally { box.remove(); }
  }
  // the name written along a line: its Aa button in the Lines row
  const nameBtn = name => { const c = lineChip(name); return c && c.parentNode.querySelector("[data-name]"); };
  let nameHidden = false;                                  // the viewer has hidden the name once
  // the EU row and the years 2003 and 2009 must be on the graph
  async function polReady() {
    await underMenu(document.getElementById("ccPolicies"));
    await setPol("eu", true);
    if (+document.getElementById("yearFrom").value > 2003 || +document.getElementById("yearTo").value < 2009) await setYears(1990, 2024);
    await waitFor(() => polDot("2003"), 3000);
  }
  // Panel 2: its layers and the folded Map style section
  const mapPanel = () => [".raster-bar", "#dashStyle", "#map"].map(s => document.querySelector("#mapPanel " + s));
  const showMapPanel = () => underMenu(document.querySelector("#mapPanel .raster-bar"));
  const styleSum = () => (document.getElementById("dashStyleSum") || {}).textContent || "";
  async function showLivestock() {
    await pSelect("#mapDataset", "mapeire"); await pSelect("#rasterYear", "2019");
    await pSelect("#rasterSector", "K_AgriLivestock"); await pSelect("#rasterParam", "CH4");
  }
  const invShown = () => valIs("mapDataset", "inverse") && valIs("invModel", "RHIME") && valIs("invTransport", "FLEXPART") &&
    valIs("invGas", "CH4") && valIs("invYear", "2024") && valIs("invEstimate", "posterior");
  async function showInverse() {
    await pSelect("#mapDataset", "inverse"); await pSelect("#invModel", "RHIME"); await pSelect("#invTransport", "FLEXPART");
    await pSelect("#invGas", "CH4"); await pSelect("#invYear", "2024"); await pSelect("#invEstimate", "posterior");
  }
  async function mapStyleOpen(on) {
    const b = document.getElementById("dashStyleBtn");
    if (b && (b.getAttribute("aria-expanded") === "true") !== on) { await tap(b); await sleep(300); }
  }
  const openMapStyle = () => mapStyleOpen(true), foldMapStyle = () => mapStyleOpen(false);
  // The palette and background map are remembered by the browser: keep the viewer's own, to put them back at the end.
  // GRID_UI and BASEMAPS belong to the page's script (index.html)
  let ownStyle = null;
  function keepMapStyle() {
    if (!ownStyle) ownStyle = { palette: GRID_UI.palette.get(), base: BASEMAPS.get(), opacity: document.getElementById("rasterOpacity").value };
  }
  async function resetMapPanel() {
    if (ownStyle) {
      GRID_UI.palette.set(ownStyle.palette); BASEMAPS.set(ownStyle.base);
      const o = document.getElementById("rasterOpacity"); o.value = ownStyle.opacity; fire(o, "input");
      ownStyle = null;
    }
    GRID_UI.range.clear();
    await foldMapStyle();
    const ds = document.getElementById("mapDataset"), clear = document.getElementById("rasterClear");
    if (ds.value !== "inverse") await setVal(ds, "inverse", ["change"]);
    if (clear && !clear.disabled) await tap(clear);
  }
  // The filters as the page opens them, so the tour leaves the dashboard as it found it
  async function resetExplorer() {
    await openTab("explorer");
    closePolList();
    for (const [id, v] of [["secMain", "All"], ["secGas", "Total GHG"]]) { const e = document.getElementById(id); if (e && e.value !== v) { e.value = v; fire(e, "change"); } }
    await radio("modeInventory"); await radio("indGHG");
    const last = document.getElementById("yearTo"); await setYears(1990, last ? last.options[last.options.length - 1].value : 2024);
    for (const v of ["intl", "eu", "natl"]) await setPol(v, true);
    if (typeof window.resetPolicyLines === "function") window.resetPolicyLines();
    nameHidden = false;
    await resetMapPanel();
  }
  const tlNode = name => [...document.querySelectorAll("#tab-explorer .tl-node")].find(n => n.textContent.includes(name));
  // The roadmap's EU ETS node, then its profile in the Policy Timeline (used by the roadmap, intel and timeline steps, so the
  // Policy Timeline step also works when the viewer pressed Next instead of opening the profile)
  async function pickEts() {
    if (!tabActive("explorer") && window.activateTab) { await openTab("explorer"); await sleep(400); }
    await setPol("intl", true); await setPol("eu", true);
    const n = await waitFor(() => tlNode("EU Emissions Trading System"), 8000);
    if (!n) throw new Error("The roadmap is still loading. Please try again in a moment.");
    n.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }); await sleep(300);
    await tap(n); await sleep(400);
  }
  async function openEts() {
    if (tabActive("policy") && /eu-ets/.test(location.hash)) return;
    if (!/Emissions Trading/i.test((document.getElementById("piName") || {}).textContent || "")) await pickEts();
    // the link is matched to the chosen policy a moment after the roadmap click
    await waitFor(() => /eu-ets/.test((document.getElementById("piTimelineLink") || {}).dataset.path || ""), 6000);
    // the profile link itself is hidden on the main page: show the press on the panel's "Open Policy Timeline" button
    await fxBefore(document.querySelector(exPanel("Policy intelligence") + " .panel-go"));
    await pClick("#piTimelineLink");
    await waitFor(() => tabActive("policy"), 6000); await sleep(400);
  }
  // The MapEIre card of the data catalogue. A search, gas or type filter left from an earlier visit can hide it:
  // then clear every filter and keep only the Spatial emission maps category.
  const mapEIreCard = () => [...document.querySelectorAll("#dcResults .dc-card[data-open]")].find(c => /^MapEIre/i.test(c.getAttribute("aria-label") || ""));
  async function showMapEIre() {
    let card = await waitFor(mapEIreCard, 1500);
    if (card) return card;
    const reset = document.getElementById("dcReset");
    if (reset && !reset.hidden) { await tap(reset); await sleep(250); }
    const cat = document.querySelector('#dcCats .dc-cat[data-cat="raster"]');
    if (cat && cat.getAttribute("aria-pressed") !== "true") { await tap(cat); await sleep(250); }
    return waitFor(mapEIreCard, 5000);
  }
  const HOME_TASK ="Click Explorer Dashboard at the top of the left menu.";
  const homeStep = (id, phase, text) => ({
    id, phase, where: "page",
    title: "Back to the Explorer Dashboard",
    text, target: '#mainMenu .tab-btn[data-tab="explorer"]', place: menuSide,
    prepare: menuPrep,
    task: HOME_TASK,
    done: () => tabActive("explorer"),
    auto: goHome
  });

  TOURS["dashboard"] = {
    title: "Getting around the dashboard",
    icon: "bi-compass",
    eyebrow: "Dashboard tour",
    summary: "A panel-by-panel overview of the main page: what each panel shows and how to open its full section.",
    minutes: 10,
    pageOnly: true,
    steps: [
      {
        id: "intro", phase: "Overview",
        title: "Welcome to the INPACT Explorer",
        text: `<p>The <b>Ireland Greenhouse Gas Policy Impact Explorer</b> brings Ireland&rsquo;s greenhouse gas emissions, emission maps and climate policies together in one place, so you can ask a simple question with evidence: <b>did the policies make a difference?</b></p>
               <p>This tour takes you through the main page, the <b>Explorer Dashboard</b>, one panel at a time:</p>
               <ul class="gt-outline">
                 <li><i class="bi bi-check2-circle"></i>The header</li>
                 <li><i class="bi bi-check2-circle"></i>Panel 1: emissions over time, by sector, with the policies as lines</li>
                 <li><i class="bi bi-check2-circle"></i>Panel 2: three emission datasets on the map, and the map style</li>
                 <li><i class="bi bi-check2-circle"></i>Panels 3A and 3B: the policies and the roadmap to 2050</li>
                 <li><i class="bi bi-check2-circle"></i>Panels 4, 5 and 6: feedback, the research team and the data</li>
                 <li><i class="bi bi-check2-circle"></i>The User Guide, for more detail on every section</li>
                 <li><i class="bi bi-check2-circle"></i>Opening each section, and coming back here</li>
               </ul>`,
        tip: `Use <kbd>&rarr;</kbd> and <kbd>&larr;</kbd> to move between steps and <kbd>Esc</kbd> to leave. Pressing <b>Next</b> performs a step you have not done; <b>Auto-play</b> runs the whole tour.`
      },
      {
        id: "header", phase: "The main page", where: "page", tab: "explorer",
        title: "The header",
        summary: "The title bar of every page: the project name, the EPA, which funds INPACT, and the User Guide button.",
        text: `<p>The header names the platform and its funder, the <b>Environmental Protection Agency</b>. Its <b>User Guide</b> button opens the full manual, with a chapter, videos and walkthroughs for every section.</p>
               <p>The landscape behind it is Ireland&rsquo;s emission story in miniature: power, transport, farming and the sea.</p>`,
        tip: `Click one of the cows in the landscape: it releases a puff of methane, a reminder that agriculture is Ireland&rsquo;s largest source of this gas.`,
        target: ".app-header", place: "bottom",
        prepare: exTop
      },
      {
        id: "view", phase: "Panel 1 · Emissions over time", where: "page", tab: "explorer",
        title: "Panel 1 · Choose the emission series",
        summary: "National inventory shows national totals by gas; By sector narrows the graph to one sector and one gas. Choose By sector, Agriculture and CH₄.",
        text: `<p><b>Data</b> chooses the series:</p>
               <ul><li><b>National inventory</b>: Ireland&rsquo;s total, for all gases or one.</li>
                   <li><b>By sector</b>: where the emissions come from.</li></ul>
               <p>Select <b>By sector</b>, then the main sector <b>Agriculture</b> and the gas <b>CH&#8324;</b>. Methane, mostly from cattle, is the largest part of farming&rsquo;s emissions. The second list narrows the sector to a subsector.</p>`,
        target: exFilters, place: "bottom",
        prepare: async () => { const b = document.getElementById("tsFilters"); if (b) b.scrollIntoView({ block: "center", behavior: "smooth" }); await sleep(300); },
        task: "Select By sector, then Agriculture and CH₄.",
        done: () => checked("modeSector") && valIs("secMain", "Agriculture") && valIs("secGas", "CH₄"),
        auto: async () => { await radio("modeSector"); await pSelect("#secMain", "Agriculture"); await pSelect("#secGas", "CO₂"); await sleep(500); await pSelect("#secGas", "CH₄"); }
      },
      {
        id: "policies", phase: "Panel 1 · Emissions over time", where: "page", tab: "explorer",
        title: "Panel 1 · Show a policy on the graph",
        summary: "Each policy is a dot above the graph, in the International, EU or National row; click a dot to show or hide its line. Show the EU Emissions Trading System (2003).",
        text: `<p>Each dot is a climate policy at its year, in the row of its level: <b>International</b>, <b>EU</b> or <b>National</b>. The main policies for the gas are already drawn as lines.</p>
               <p><b>Click a dot</b> to show or hide its line. Try <b>2003</b> in the EU row: the <b>EU Emissions Trading System</b>.</p>`,
        tip: `A small list opens beside the dot, with the policy&rsquo;s name. <b>Hover over a dot</b> to see it without a click.`,
        target: polArea, place: "right",
        prepare: polReady,
        task: "Click the 2003 dot in the EU row.",
        done: () => !!lineChip(ETS),
        auto: async () => { if (!lineChip(ETS)) await tap(polDot("2003")); await sleep(1300); }
      },
      {
        id: "linestyle", phase: "Panel 1 · Emissions over time", where: "page", tab: "explorer",
        title: "Panel 1 · Change the colour of a line",
        summary: "In the list beside a policy's dot, click the coloured circle to change the colour of its line. Give the EU Emissions Trading System a new colour.",
        text: `<p>The list beside the dot has two controls for each policy:</p>
               <ul><li>the <b>eye</b> shows or hides its line;</li>
                   <li>the <b>coloured circle</b> changes its colour.</li></ul>
               <p><b>Click the circle</b> and pick a colour, such as magenta. The line, its name and the ring around the dot change together.</p>`,
        target: polArea, place: "right",
        prepare: async () => {
          await polReady();
          if (!lineChip(ETS)) { await tap(polDot("2003")); await sleep(300); }
          await openPolList("2003", ETS);
        },
        task: "Click the coloured circle in the list and pick a new colour.",
        done: () => recoloured(ETS),
        auto: async () => { await openPolList("2003", ETS); await pickColour(ETS, "#cc1464"); await sleep(1000); }
      },
      {
        id: "polgroup", phase: "Panel 1 · Emissions over time", where: "page", tab: "explorer",
        title: "Panel 1 · Several policies in one year",
        summary: "A dot with a number holds several policies. Click the 2009 dot, change the colour of the Effort Sharing Decision with its circle, and hide the Renewable Energy Directive with its eye.",
        text: `<p>A <b>number</b> in a dot means several policies. Click <b>2009</b> in the EU row: both lines appear, and the list opens beside the dot.</p>
               <ul><li>Click the <b>coloured circle</b> of the <b>Effort Sharing Decision</b> and pick a colour.</li>
                   <li>Click the <b>eye</b> of the <b>Renewable Energy Directive</b> to hide its line.</li></ul>`,
        target: polArea, place: "right",
        prepare: async () => { if (!polEye(ESD)) closePolList(); await polReady(); },
        task: "Recolour the Effort Sharing Decision and hide the Renewable Energy Directive.",
        done: () => recoloured(ESD) && !lineChip(RED),
        auto: async () => {
          if (!lineChip(ESD) && !lineChip(RED)) { await tap(polDot("2009")); await sleep(1300); }
          await openPolList("2009", ESD);
          if (!lineChip(ESD)) { await tap(polEye(ESD)); await sleep(600); }
          if (!recoloured(ESD)) { await pickColour(ESD, "#e07b00"); await sleep(500); }
          if (lineChip(RED)) await tap(polEye(RED));
          await sleep(1500);
        }
      },
      {
        id: "polname", phase: "Panel 1 · Emissions over time", where: "page", tab: "explorer",
        title: "Panel 1 · Show or hide the policy names",
        summary: "Each line carries its policy's name. The Aa button in the Lines row hides or shows one name; Hide names does it for all.",
        text: `<p>The <b>name</b> of each policy is written along its line. The <b>Lines</b> row above the graph lists every line: <b>Aa</b> hides or shows its name, the circle changes its colour and <b>&times;</b> removes it.</p>
               <p>Press <b>Aa</b> beside <b>2020 Climate &amp; Energy Package</b> to hide its name, then again to bring it back.</p>`,
        warn: `A line shows <b>when</b> a policy was adopted, not its effect.`,
        target: polArea, place: "right",
        prepare: async () => {
          closePolList(); await polReady(); nameHidden = false;
          if (!lineChip(ESD)) { await openPolList("2009", ESD); await tap(polEye(ESD)); await sleep(300); closePolList(); }
          const l = document.getElementById("plList"), s = lineChip(ESD).parentNode; l.scrollLeft = s.offsetLeft - l.offsetLeft - 4;
        },
        task: "Press Aa beside 2020 Climate & Energy Package twice.",
        done: () => { const b = nameBtn(ESD), on = !!b && b.getAttribute("aria-pressed") === "true"; if (b && !on) nameHidden = true; return nameHidden && on; },
        auto: async () => {
          if (nameBtn(ESD).getAttribute("aria-pressed") === "true") { await tap(nameBtn(ESD)); await sleep(1400); }
          nameHidden = true;
          await tap(nameBtn(ESD)); await sleep(1200);
        }
      },
      {
        id: "years", phase: "Panel 1 · Emissions over time", where: "page", tab: "explorer",
        title: "Panel 1 · Set the years",
        summary: "Click two years on the graph, or drag across it, to zoom to that period, here 2009 to 2020. The lists above the graph do the same.",
        text: `<p>To zoom, <b>click two years on the graph</b>, or drag across it. The buttons and year lists above the graph do the same, and <b>Show all years</b> brings back the full record from 1990.</p>
               <p>Show <b>2009 to 2020</b>: the period of the EU&rsquo;s first binding national targets, set in 2009 for 2020.</p>`,
        target: () => ["ccYears", "tsPlot"].map(id => document.getElementById(id)), place: "right",
        prepare: async () => { closePolList(); await underMenu(document.getElementById("ccYears")); },
        task: "Set the years to 2009 and 2020.",
        done: () => valIs("yearFrom", "2009") && valIs("yearTo", "2020"),
        auto: () => setYears(2009, 2020)
      },
      {
        id: "chart", phase: "Panel 1 · Emissions over time", where: "page", tab: "explorer",
        title: "Panel 1 · Emissions over time",
        summary: "The chosen series with its policy lines and three headline figures; the title bar opens Trend Analysis.",
        text: `<p>The graph now shows agricultural methane from 2009 to 2020, with the policies you chose. Hover over it to read a year.</p>
               <p>The three figures below follow the years shown: the <b>change</b>, the <b>average per year</b> and the <b>highest year</b>. They do not measure the effect of any policy.</p>
               <p>For a deeper analysis, press <b>Open Trend Analysis</b> in the panel&rsquo;s title bar.</p>`,
        target: exPanel("Emissions analysis"), place: "right",
        task: "Press Open Trend Analysis in the title bar.",
        done: () => tabActive("trend"),
        auto: async () => { await openHead("Emissions analysis"); await ensureTrend(); }
      },
      {
        id: "trend", phase: "Panel 1 · Emissions over time", where: "page", tab: "trend",
        title: "Trend Analysis at a glance",
        summary: "Trend Analysis fits trends to one gas and sector, finds the years where they break, and overlays the policies in force.",
        text: `<p><b>Trend Analysis</b> takes one gas and one sector at a time. It fits statistical trends, finds the <b>breakpoints</b> where the trend changed, and draws the policies in force beside them, with full statistics and exports.</p>
               <p>It has its own guided tour, which you can take after this one.</p>`,
        target: ".trend-shell", place: "left"
      },
      homeStep("home1", "Panel 1 · Emissions over time",
        `<p>Once a section is open, the menu sits on the <b>left side</b> of the page. <b>Explorer Dashboard</b>, at its top, always brings you back to the main page.</p>`),
      {
        id: "map", phase: "Panel 2 · Emissions on the map", where: "page", tab: "explorer",
        title: "Panel 2 · MapEIre, the national emission map",
        summary: "Panel 2 maps where emissions occur, from four datasets (MapEIre, EDGAR, EMEP, the Inverse model). Start with MapEIre: livestock methane in 2019, on a 1 km grid.",
        text: `<p>Panel 2 shows <b>where</b> emissions occur, from four datasets. Start with <b>MapEIre</b>, the national inventory on a 1&nbsp;km grid.</p>
               <p>Choose <b>2019</b>, <b>Agriculture &ndash; livestock</b> and <b>CH&#8324;</b>. Each list unlocks the next.</p>`,
        tip: `Hover over the map to read a cell. To zoom with the wheel, <b>click the map first</b>.`,
        target: mapPanel, place: "left",
        prepare: showMapPanel,
        task: "Show MapEIre · 2019 · Agriculture – livestock · CH₄.",
        done: () => valIs("mapDataset", "mapeire") && valIs("rasterYear", "2019") && valIs("rasterSector", "K_AgriLivestock") && valIs("rasterParam", "CH4"),
        auto: showLivestock
      },
      {
        id: "palette", phase: "Panel 2 · Emissions on the map", where: "page", tab: "explorer",
        title: "Panel 2 · Map style: the colours",
        summary: "Map style, folded under the selectors, sets the colour palette, its direction, a value filter, the opacity and the background map. Choose the Plasma palette.",
        text: `<p><b>Map style</b>, under the lists, controls how the layer is drawn. Open the palette list and choose <b>Plasma</b>.</p>
               <p>Like <b>Magma</b>, it brightens evenly from low to high values, so it is easier to read than a rainbow, also for colour-blind readers.</p>`,
        tip: `<b>Reverse</b> swaps the two ends of the palette. Tick it to see the effect, then untick it.`,
        target: mapPanel, place: "left",
        prepare: async () => { keepMapStyle(); await showMapPanel(); await openMapStyle(); },
        task: "Choose the Plasma palette, not reversed.",
        done: () => /^Plasma ·/.test(styleSum()),
        auto: async () => {
          if (!/^Plasma/.test(styleSum())) {
            const b = document.getElementById("msCpBtn");
            if (b.getAttribute("aria-expanded") !== "true") { await tap(b); await sleep(350); }
            await pClick("#msCpOpt-plasma"); await sleep(500);
          }
          const r = document.getElementById("msPalRev");
          if (!r.checked) { await tap(r); await sleep(900); }
          await tap(r); await sleep(300);
        }
      },
      {
        id: "basemap", phase: "Panel 2 · Emissions on the map", where: "page", tab: "explorer",
        title: "Panel 2 · Map style: the background",
        summary: "The background map can be satellite, light grey, topographic or streets. Choose Light grey, so the emission colours stand out.",
        text: `<p>The <b>Background map</b> lies under the emission layer. Choose <b>Light grey</b>: a plain background makes the emission colours stand out.</p>
               <p>Lower the <b>Opacity</b> to see more of the places beneath.</p>`,
        tip: `<b>Reset to default</b> brings back the first palette, opacity and value range.`,
        target: mapPanel, place: "left",
        prepare: async () => { keepMapStyle(); await showMapPanel(); await openMapStyle(); },
        task: "Set Background map to Light grey.",
        done: () => valIs("dashBase", "light"),
        auto: () => pSelect("#dashBase", "light")
      },
      {
        id: "edgar", phase: "Panel 2 · Emissions on the map", where: "page", tab: "explorer",
        title: "Panel 2 · EDGAR, the European view",
        summary: "EDGAR, the European Commission's global inventory, covers more years on a coarser grid. Show methane from agriculture in 2024.",
        text: `<p><b>EDGAR</b> is the European Commission&rsquo;s global inventory. Its cells are larger than MapEIre&rsquo;s, but it covers every year up to 2024.</p>
               <p>Choose <b>EDGAR</b>, <b>CH&#8324;</b>, <b>Agriculture</b> and <b>2024</b>. Your map style is kept.</p>`,
        warn: `Each layer has its own colour scale (see the legend): compare the <b>patterns</b>, not the colours.`,
        target: mapPanel, place: "left",
        prepare: showMapPanel,
        task: "Show EDGAR · CH₄ · Agriculture · 2024.",
        done: () => valIs("mapDataset", "edgar") && valIs("edgarGas", "CH4") && valIs("edgarSector", "AGRICULTURE") && valIs("edgarYear", "2024"),
        auto: async () => {
          await pSelect("#mapDataset", "edgar");
          await pSelect("#edgarGas", "CH4"); await pSelect("#edgarSector", "AGRICULTURE"); await pSelect("#edgarYear", "2024");
        }
      },
      {
        id: "inverse", phase: "Panel 2 · Emissions on the map", where: "page", tab: "explorer",
        title: "Panel 2 · The inverse model, from the atmosphere",
        summary: "Inverse models estimate emissions from measurements of the air. Show RHIME with FLEXPART: methane, 2024, posterior.",
        text: `<p>The <b>Inverse model</b> starts from <b>measurements of the air</b> and corrects a first estimate, the <b>prior</b>, to match them. The result is the <b>posterior</b>.</p>
               <p>Choose <b>RHIME</b>, the transport model <b>FLEXPART</b>, <b>CH&#8324;</b>, <b>2024</b> and <b>Posterior</b>.</p>`,
        warn: `It covers <b>all</b> methane, natural sources included, so it is not directly comparable with the agriculture maps.`,
        target: mapPanel, place: "left",
        prepare: showMapPanel,
        task: "Show Inverse Model · RHIME · FLEXPART · CH₄ · 2024 · Posterior.",
        done: invShown,
        auto: showInverse
      },
      {
        id: "filter", phase: "Panel 2 · Emissions on the map", where: "page", tab: "explorer",
        title: "Panel 2 · Focus on the highest values",
        summary: "The Filter in Map style hides cells outside a range of values, while the colours keep their scale. Drag its left handle past the middle.",
        text: `<p>The two handles of the <b>Filter</b> set the lowest and the highest value shown. Cells outside the range are hidden; the colours keep their scale.</p>
               <p>Drag the <b>left handle</b> a little past the middle to keep only the higher values.</p>`,
        tip: `The filter belongs to the layer on the map: a new layer starts with every value shown.`,
        target: mapPanel, place: "left",
        prepare: async () => { keepMapStyle(); await showMapPanel(); if (!invShown()) await showInverse(); await openMapStyle(); await waitFor(() => !document.getElementById("msRsMin").disabled, 8000); },
        task: "Drag the left handle of the Filter past the middle.",
        done: () => { const s = document.getElementById("msRsMin"); return !!s && !s.disabled && +s.value >= 500; },
        auto: async () => {
          const s = await waitFor(() => { const e = document.getElementById("msRsMin"); return e && !e.disabled && e; }, 8000);
          if (!s) throw new Error("The map layer is still loading. Please try again in a moment.");
          await setVal(s, "592"); await sleep(400);
        }
      },
      {
        id: "openmap", phase: "Panel 2 · Emissions on the map", where: "page", tab: "explorer",
        title: "Open Spatial Mapping",
        text: `<p>The full map workspace adds analysis tools to the map. Press <b>Open Spatial Mapping</b> in the title bar of panel 2.</p>`,
        target: exHead("Spatial environmental mapping"), place: "bottom",
        prepare: foldMapStyle,
        task: "Press Open Spatial Mapping.",
        done: () => tabActive("mapping"),
        // press the button the text names (the marker shows it), then wait for the workspace
        auto: async () => { if (!tabActive("mapping")) await openHead("Spatial environmental mapping"); await ensureMapping(); }
      },
      {
        id: "mapping", phase: "Panel 2 · Emissions on the map", where: "page",
        title: "Spatial Mapping at a glance",
        summary: "The map workspace: Raster Layer maps with Time series and Compare analyses, and Air Quality, with street-level air pollution and health facility locations.",
        text: `<p><b>Spatial Mapping</b> is the full map workspace:</p>
               <ul><li><b>Raster Layer</b>: the emission maps, with a <b>Time series</b> of any area through the years, or a <b>Compare</b> of two maps.</li>
                   <li><b>Air Quality</b>: street-level air pollution, such as Google Air View, and the locations of health facilities.</li></ul>
               <p>Its own guided tour builds a complete time series from the maps.</p>`,
        target: "#smFrame", place: "right",
        prepare: async () => { await ensureMapping(); }
      },
      homeStep("home2", "Panel 2 · Emissions on the map",
        `<p>Return to the main page with <b>Explorer Dashboard</b>. The map you chose in panel 2 is still there.</p>`),
      {
        id: "roadmap", phase: "Panels 3A and 3B · Policies", where: "page", tab: "explorer",
        title: "Panel 3B · The climate policy roadmap",
        summary: "Every major climate policy from the UNFCCC (1992) to climate neutrality (2050), coloured by level. Click a node to inspect it: here the EU Emissions Trading System (2003).",
        text: `<p>The <b>roadmap</b> places Ireland&rsquo;s climate policy on one line, from the <b>UN Framework Convention</b> of 1992 to a <b>climate-neutral Ireland</b> in 2050, coloured by level: international, EU, national and targets.</p>
               <p>Click the node <b>2003 EU Emissions Trading System</b>, the EU carbon market.</p>`,
        target: exPanel("Climate policy roadmap"), place: "top",
        prepare: async () => { await setPol("intl", true); await setPol("eu", true); },
        task: "Click the 2003 EU Emissions Trading System node.",
        done: () => /Emissions Trading/i.test((document.getElementById("piName") || {}).textContent || ""),
        auto: pickEts
      },
      {
        id: "intel", phase: "Panels 3A and 3B · Policies", where: "page", tab: "explorer",
        title: "Panel 3A · Policy intelligence",
        summary: "The policy chosen on the roadmap, in brief: year, level, lead body, intended effect and a short summary, and its title bar opens the Policy Timeline.",
        text: `<p><b>Policy Intelligence</b> now describes the policy you chose: its year, level and lead body, its intended effect on emissions and a short summary of what it did.</p>
               <p>To see the policy in full, press <b>Open Policy Timeline</b> in this panel&rsquo;s title bar.</p>`,
        tip: `Panels 3A and 3B work together: the roadmap chooses the policy, this panel explains it.`,
        target: exPanel("Policy intelligence"), place: "right",
        task: "Press Open Policy Timeline in the title bar of panel 3A.",
        done: () => tabActive("policy"),
        auto: openEts
      },
      {
        id: "timeline", phase: "Panels 3A and 3B · Policies", where: "page",
        title: "The Policy Timeline at a glance",
        summary: "Each policy's profile: overview, timeline, instruments, related policies, OECD policy scores, air-quality links and methods.",
        text: `<p>The <b>Policy Timeline</b> holds a profile for every policy. Its tabs cover the <b>Overview</b>, the <b>Timeline</b> of its stages, its <b>Instruments</b>, the related <b>Policies</b>, its <b>OECD scores</b> for stringency, the links to <b>Air quality</b>, and the <b>Methods</b> behind the figures.</p>
               <p>Here it shows the <b>EU Emissions Trading System</b>. Search for any other policy with the box at the top.</p>`,
        target: "#tab-policy", place: "right",
        prepare: async () => { await openEts(); await waitFor(() => { const l = document.getElementById("ptLoading"); return !l || l.hidden; }, 15000); }
      },
      homeStep("home3", "Panels 3A and 3B · Policies",
        `<p>Return to the main page with <b>Explorer Dashboard</b>.</p>`),
      {
        id: "feedback", phase: "Panel 4 · Have your say", where: "page", tab: "explorer",
        title: "Panel 4 · Public participation",
        summary: "An anonymous research consultation (5 to 8 minutes) on how effective Ireland's climate policies have been. It is being finalised and will open to the public soon.",
        text: `<p>INPACT will ask people how effective they think Ireland&rsquo;s climate policies have been, and compare their views with the evidence. The consultation takes <b>5 to 8 minutes</b>, is <b>anonymous</b> and is used for research only.</p>
               <p><b>Open Feedback</b> in the title bar will take you to it.</p>`,
        warn: `<b>Coming soon.</b> This section is still being prepared and will be open to the public in the near future.`,
        target: exPanel("Public participation"), place: "top"
      },
      {
        id: "team", phase: "The people and the data", where: "page", tab: "explorer",
        title: "Panel 5 · The research team",
        summary: "The researchers behind INPACT, at the University of Galway, with their partners; the title bar opens About INPACT.",
        text: `<p>INPACT is developed by researchers at the <b>University of Galway</b>, led by the Centre for Climate and Air Pollution Studies with its partners. Each card links to the researcher&rsquo;s profile.</p>
               <p>Press <b>Open About INPACT</b> to read about the project.</p>`,
        target: exPanel("Research team"), place: "top",
        task: "Press Open About INPACT.",
        done: () => tabActive("about"),
        auto: () => openHead("Research team")
      },
      {
        id: "about", phase: "The people and the data", where: "page", tab: "about",
        title: "About INPACT at a glance",
        text: `<p><b>About INPACT</b> explains the project&rsquo;s aims, its methods and its funding by the EPA, and introduces the team in full.</p>`,
        target: "#tab-about .about-wrap", place: "right",
        prepare: async () => { window.scrollTo({ top: 0 }); await sleep(200); }
      },
      homeStep("home4", "The people and the data",
        `<p>Return to the main page with <b>Explorer Dashboard</b>.</p>`),
      {
        id: "datasets", phase: "The people and the data", where: "page", tab: "explorer",
        title: "Panel 6 · Datasets",
        summary: "The sources behind every chart, map and policy view, by category; a category opens the catalogue filtered on it. Open Spatial emission maps.",
        text: `<p>Every chart, map and policy view rests on published data. Panel 6 summarises the <b>catalogue</b>: how many datasets it holds and the years it covers, by category.</p>
               <p>Click <b>Spatial emission maps</b> to open the catalogue on that category.</p>`,
        target: exPanel("Datasets"), place: "top",
        task: "Click Spatial emission maps.",
        done: () => { const c = document.querySelector('#dcCats .dc-cat[data-cat="raster"]'); return tabActive("data") && !!c && c.getAttribute("aria-pressed") === "true"; },
        auto: async () => { await pClick('#dsCats .ds-cat[data-cat="raster"]'); await sleep(500); }
      },
      {
        id: "catalogue", phase: "The people and the data", where: "page", tab: "data",
        title: "The data catalogue",
        summary: "Each dataset has a card; its details give an overview, the metadata, the files and fields, how to cite it, and a button that opens it in the dashboard.",
        text: `<p>Each dataset has a card. Click <b>MapEIre</b> to open its details: an <b>Overview</b>, the <b>Metadata</b> (provider, resolution, coverage, licence), the <b>Files &amp; fields</b> and how to <b>Cite</b> it.</p>
               <p><b>Open in dashboard</b>, at the foot of the details, shows the dataset in the section that uses it.</p>`,
        target: "#dcResults", place: "left",
        prepare: showMapEIre,
        task: "Click the MapEIre card.",
        done: () => { const d = document.getElementById("dcDrawer"); return !!d && d.getAttribute("aria-hidden") === "false"; },
        auto: async () => {
          const card = await showMapEIre();
          if (!card) throw new Error("The MapEIre card is not listed. Clear the catalogue's filters and try again.");
          await tap(card); await sleep(500);
        }
      },
      homeStep("home5", "The people and the data",
        `<p>Close the details with <b>&times;</b>, then return to the main page with <b>Explorer Dashboard</b>.</p>`),
      {
        id: "guide", phase: "Help", where: "page", tab: "explorer",
        title: "The User Guide",
        summary: "The User Guide, in the menu, explains every section of the dashboard in more detail. Open it.",
        text: `<p>This tour gave you the overview. For more detail on any section, open the <b>User Guide</b>: from <b>User Guide</b> in the menu, or from <b>Open the User Guide</b> at the bottom of the <b>Guided tours</b> window (the button with the red light at the top right of the header).</p>
               <p>Open it now, or press <b>Next</b> and the tour opens it for you.</p>`,
        target: () => { const t = document.querySelector(`#mainMenu .tab-btn[data-tab="guide"]`); return t && t.getBoundingClientRect().width ? t : null; },
        place: menuSide,
        prepare: async () => { await exTop(); await menuPrep(); },
        task: "Open the User Guide.",
        done: () => tabActive("guide"),
        auto: async () => { await openTab("guide"); await waitFor(() => tabActive("guide"), 5000); window.scrollTo({ top: 0 }); await sleep(400); }
      },
      {
        id: "guidelook", phase: "Help", where: "page", tab: "guide",
        title: "The User Guide at a glance",
        summary: "One chapter per section, with step-by-step instructions, videos, worked examples and the guided tours.",
        text: `<p>The guide has one <b>chapter</b> for each section, listed on the left: the Introduction, the Policy Timeline, Spatial Mapping (with Time series, Compare and Air Quality) and Trend Analysis.</p>
               <p>Each chapter explains the section step by step, with videos and worked examples, and can start its own <b>guided tour</b>. The bar under the chapters shows how much of the guide you have read.</p>`,
        target: "#tab-guide .ug-side", place: "right",
        prepare: async () => { window.scrollTo({ top: 0 }); await sleep(200); }
      },
      homeStep("home6", "Help",
        `<p>Return to the main page with <b>Explorer Dashboard</b>. The User Guide is always one click away in the menu.</p>`),
      {
        id: "finish", phase: "Done",
        title: "You are ready to explore",
        text: `<p>You have seen every panel of the Explorer Dashboard, opened each section from it and come back. The tour has put the filters and the map back as they were.</p>
               <p><b>Next, try a hands-on tour:</b> analyse a trend and its breakpoints in <b>Trend Analysis</b>, or build a time series from the emission maps in <b>Spatial Mapping</b>.</p>`,
        prepare: resetExplorer,
        finish: [
          { label: "Trend Analysis tour", icon: "bi-activity", primary: true, run: () => setTimeout(() => api.start("trend"), 50) },
          { label: "Spatial Mapping tour", icon: "bi-graph-up", run: () => setTimeout(() => api.start("mapping-timeseries"), 50) }
        ]
      }
    ]
  };

  /* ---------- Trend Analysis: breakpoints, chart settings and policy overlay ----------
     Example: CO₂ from Agriculture/Forestry fuel combustion, then from Energy Industries. The chart
     actions that need a click on the chart use the hooks in trend-chart.js (window.TrendAnalysis). */
  const TA = () => window.TrendAnalysis;
  const trS = () => { const a = TA(); return a && a.ready() ? a.state() : null; };
  async function ensureTrend() {
    await openTab("trend");
    const ok = await waitFor(() => TA() && TA().ready(), 20000);
    if (!ok) throw new Error("Trend Analysis did not load. Please check your connection and try again.");
  }
  // Controls of the dashboard page (the ctx helpers act inside the Spatial Mapping frame)
  async function pClick(sel) {
    const el = await waitFor(() => { const e = document.querySelector(sel); return e && !e.disabled && e; });
    if (!el) throw new Error("This control is not available yet. Complete the previous steps first.");
    await fxBefore(el);
    await tap(el); await sleep(250); return el;
  }
  async function pSelect(sel, val) {
    const match = e => [...e.options].find(o => o.value === val || o.textContent.trim() === val);
    const el = await waitFor(() => { const e = document.querySelector(sel); return e && !e.disabled && match(e) && e; }, 12000);
    if (!el) throw new Error("This option is not available yet. Please try again in a moment.");
    if (el.value !== match(el).value) { await setVal(el, match(el).value, ["change"]); await sleep(300); }
  }
  // A policy's tick box in the Policy overlay list (keys can hold quotes and dashes, so no attribute selector)
  const polBox = key => [...document.querySelectorAll("#trPolBody input[data-polkey]")].find(i => i.dataset.polkey === key);
  const pinned = key => { const s = trS(); return !!s && s.pins.includes(key); };
  async function pin(key, tab) {
    if (trS().polTab !== tab) await pClick(`#trPolPanel [data-poltab="${tab}"]`);
    // a folded group (Core policies without a filter) lists nothing: open the folded groups
    if (!polBox(key)) for (const b of document.querySelectorAll('#trPolBody [data-togglegroup][aria-expanded="false"]')) {
      const g = b.dataset.togglegroup, again = document.querySelector(`#trPolBody [data-togglegroup="${CSS.escape(g)}"]`);
      if (again && again.getAttribute("aria-expanded") === "false") { await tap(again); await sleep(150); }
      if (polBox(key)) break;
    }
    const cb = await waitFor(() => { const b = polBox(key); return b && !b.disabled && b; }, 5000);
    if (!cb) throw new Error("This policy is not listed. Check the gas, the sector and the start-year filter.");
    if (!cb.checked) { await tap(cb); await sleep(300); }
  }
  const TR_GAS = "CO₂", TR_SECTOR = "Agriculture/Forestry fuel combustion", TR_SECTOR2 = "Energy Industries", TR_MANUAL = 2020;
  const POL_ACT = "s|capmf-act-2015--cross-sectoral", POL_ESD = "c|2009|2020 Climate & Energy Package — Effort Sharing Decision 406/2009";
  // the policy card on the chart (opened by clicking a policy line) and its "new tab" link
  const polCardOpen = key => { const s = trS(); return !!s && s.card === key; };
  const polCardLink = () => document.querySelector('.tr-pcard:not([hidden]) a[target="_blank"]');
  let polTabOpened = null;                                      // the policy whose page was opened in a new tab
  document.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest('.tr-pcard a[target="_blank"]');
    if (a) { const s = trS(); polTabOpened = s && s.card; }
  }, true);
  // the policy card opens at the top of the chart: bring the chart just below the dashboard's header
  async function chartBelowHeader() {
    const wrap = document.getElementById("trPlotWrap"), hdr = document.querySelector(".app-header");
    if (!wrap) return;
    const hb = hdr && /sticky|fixed/.test(getComputedStyle(hdr).position) ? Math.max(0, hdr.getBoundingClientRect().bottom) : 0;
    const want = window.scrollY + wrap.getBoundingClientRect().top - hb - 8;
    if (Math.abs(want - window.scrollY) > 4) { window.scrollTo({ top: Math.max(0, want) }); await sleep(250); }
  }
  async function openPolCard(key) {
    await trTidy();
    await chartBelowHeader();
    if (!pinned(key)) await pin(key, "relevant");
    if (!polCardOpen(key)) {
      if (TA().policyPoint) await fxAt(TA().policyPoint(key));          // the marker on the policy line
      if (!TA().showPolicy(key)) throw new Error("The policy line is not on the chart. Tick the Climate Action and Low Carbon Development Act 2015 in the Policy overlay first.");
    }
    await sleep(300);
  }
  const detectedFor = (sector, n) => { const s = trS(); return !!s && !!s.detected && s.detected.current && s.detected.key === `${TR_GAS}|${sector}|${n}`; };
  const trSide = sel => c => { const e = c.page(sel); return e && (e.closest(".form-check") || e); };
  // leave Edit plot (its box would cover the chart) and turn Split the trend back on
  async function trTidy() {
    if (window.TrendPlotStyle) window.TrendPlotStyle.closeEdit();
    const s = trS(); if (s && s.mode !== "breakpoint") { await trMode("breakpoint"); await sleep(200); }
  }
  // Choose a chart tool (Split the trend, Zoom in, Edit plot); the marker shows its button
  async function trMode(mode) {
    const s = trS();
    if (!TA() || (s && s.mode === mode)) return;
    await fxBefore(document.querySelector(`#trModes [data-mode="${mode}"]`));
    TA().setMode(mode);
  }

  TOURS["trend"] = {
    title: "Trend Analysis: breakpoints and policies",
    icon: "bi-activity",
    eyebrow: "Trend Analysis tour",
    summary: "Find breakpoints in agricultural CO₂, overlay climate policies, switch sectors, then export the chart and statistics.",
    minutes: 8,
    pageOnly: true,
    steps: [
      {
        id: "intro", phase: "Overview",
        title: "When did the trend change, and which policies were in force?",
        text: `<p>This walkthrough takes you through a complete Trend Analysis using a real example: <b>carbon dioxide (CO&#8322;) from fuel burned in agriculture and forestry</b>, in the EPA&rsquo;s national inventory from 1990. It then compares it with <b>Energy Industries</b>.</p>
               <ul class="gt-outline">
                 <li><i class="bi bi-check2-circle"></i>Choose a gas and a sector</li>
                 <li><i class="bi bi-check2-circle"></i>Detect breakpoints automatically, then add one by hand</li>
                 <li><i class="bi bi-check2-circle"></i>Read the trend of each period</li>
                 <li><i class="bi bi-check2-circle"></i>Change the chart&rsquo;s settings and edit it directly</li>
                 <li><i class="bi bi-check2-circle"></i>Overlay climate policies on the chart</li>
                 <li><i class="bi bi-check2-circle"></i>Open a policy&rsquo;s details and its Policy Timeline page</li>
                 <li><i class="bi bi-check2-circle"></i>Switch the sector and watch the policy list follow</li>
                 <li><i class="bi bi-check2-circle"></i>Download the chart (PNG) and the statistics (CSV)</li>
               </ul>`,
        tip: `Each step highlights the control to use. Use it yourself, press <b>Next</b> to have a step you have not done performed for you, or press <b>Auto-play</b> to watch every step being performed for you. The last two steps can save a file to your computer.`
      },
      {
        id: "open", phase: "Getting started", where: "page",
        title: "Open the Trend Analysis section",
        text: `<p><b>Trend Analysis</b> fits statistical trends to Ireland&rsquo;s national greenhouse gas inventory, one gas and one sector at a time. Every calculation runs in your browser, so the chart, the headline figures and the statistics update as soon as you change anything.</p>`,
        target: menuItem("trend"), place: menuSide,
        prepare: menuPrep,
        task: "Click the title of panel 1, Time-Series Emissions Analysis (or Trend Analysis in the menu).",
        done: () => tabActive("trend"),
        auto: ensureTrend
      },
      {
        id: "gas", phase: "Choose the series", where: "page", tab: "trend",
        title: "Panel 1 · Choose the greenhouse gas",
        summary: "Choose CO₂. Total GHG adds every gas in CO₂-equivalent; CO₂, CH₄ and N₂O show one gas each.",
        text: `<p><b>Total GHG</b> adds every gas together in CO&#8322;-equivalent. <b>CO&#8322;</b>, <b>CH&#8324;</b> (methane) and <b>N&#8322;O</b> (nitrous oxide) show one gas at a time, still in kilotonnes of CO&#8322;-equivalent so that the gases can be compared.</p>
               <p>Choose <b>CO&#8322;</b>, the main gas from burning fossil fuels.</p>`,
        target: c => [c.page('label[for="trGas"]'), c.page("#trGas")], place: "right",
        task: "Set Greenhouse gas to CO₂.",
        done: () => { const s = trS(); return !!s && s.gas === TR_GAS; },
        auto: () => pSelect("#trGas", TR_GAS)
      },
      {
        id: "sector", phase: "Choose the series", where: "page", tab: "trend",
        title: "Panel 1 · Choose the sector",
        text: `<p>Sectors follow the inventory&rsquo;s reporting categories, with their subsectors listed beneath them. Choose <b>Agriculture/Forestry fuel combustion</b>: the diesel, oil and other fuels burned in tractors, farm machinery, forestry and heated farm buildings.</p>
               <p>The chart now shows the observed emissions (points) and the fitted trend (dashed line with its confidence band).</p>`,
        tip: `The <b>Regression method</b> and <b>Confidence level</b> below also belong to the model. Ordinary Least Squares at 95% is the standard choice; the robust methods limit the influence of unusual years.`,
        target: c => [c.page('label[for="trSector"]'), c.page("#trSector")], place: "right",
        task: "Set Sector / subsector to Agriculture/Forestry fuel combustion.",
        done: () => { const s = trS(); return !!s && s.gas === TR_GAS && s.sector === TR_SECTOR; },
        auto: () => pSelect("#trSector", TR_SECTOR)
      },
      {
        id: "clearbp", phase: "Find the breakpoints", where: "page", tab: "trend",
        title: "Panel 2 · Start from a single trend",
        summary: "A breakpoint is a year in which the trend changes direction or speed. Remove any existing breakpoints with the bin button to start from one trend.",
        text: `<p>A <b>breakpoint</b> is a year in which the trend changes its direction, its speed, or both. Breakpoints split the series into periods (<b>segments</b>), and each segment gets its own straight-line trend.</p>
               <p>The current breakpoints are listed as chips above the year box. Press the <b>bin</b> button to remove them all and start from a single trend over the whole period.</p>`,
        target: c => [c.page("#trBpChips"), c.page("#trBpClear").closest(".input-group")], place: "right",
        task: "Press the bin button to remove all breakpoints.",
        done: () => { const s = trS(); return !!s && s.bps.length === 0; },
        auto: () => pClick("#trBpClear")
      },
      {
        id: "autodetect", phase: "Find the breakpoints", where: "page", tab: "trend",
        title: "Panel 2 · Detect the breakpoints automatically",
        summary: "Set the maximum to up to 3 breaks and press Auto-detect: the dashboard tests every combination and keeps the one with the lowest BIC.",
        text: `<p><b>Auto-detect</b> tests every possible combination of breakpoint years and keeps the set that explains the series best, with a penalty for each extra break (the <b>BIC</b>), so that the series is not split more than the data justify. Each segment keeps at least four years.</p>
               <p>Set the maximum to <b>up to 3 breaks</b>, then press <b>Auto-detect</b>. For this series it finds <b>1995</b>, <b>2008</b> and <b>2014</b>: 2008 marks the financial crisis, after which emissions fell steeply until 2014.</p>`,
        target: c => c.page("#trBpAuto").closest(".input-group"), place: "right",
        task: "Choose up to 3 breaks, then press Auto-detect.",
        done: () => detectedFor(TR_SECTOR, 3),
        auto: async () => { await pSelect("#trBpMax", "3"); await pClick("#trBpAuto"); }
      },
      {
        id: "read", phase: "Read the result", where: "page", tab: "trend",
        title: "Read the trend of each period",
        summary: "Each segment has its own trend line and colour; Direction of trend under the chart says whether each period rose, fell or stayed flat, with its test statistic.",
        text: `<p>Each segment now has its own trend line and colour, and the dashed vertical lines mark the breaks. Under the chart, <b>Direction of trend</b> states whether emissions rose, fell or stayed flat in each period, with the statistical test behind it.</p>
               <p>The figures above the chart summarise the latest year, the change since the start of the series and the slope of the current period, in kt CO&#8322;-eq per year.</p>`,
        tip: `Read a break as a change in the <b>rate</b> of emissions. A steeper decline after a break means the reduction sped up.`,
        target: ["#trPlotWrap", "#trDirection"], place: "left",
        prepare: async () => { if (TA()) await trMode("breakpoint"); }
      },
      {
        id: "manual", phase: "Find the breakpoints", where: "page", tab: "trend",
        title: "Add a breakpoint by hand",
        summary: "With Split the trend on, click a year on the chart (here 2020, the COVID-19 pandemic) to add your own break; drag a dashed line to move it.",
        text: `<p>You can also test a year you have a reason to expect. With the <b>Split the trend</b> tool on, <b>click a year on the chart</b> to add a breakpoint there. Add <b>${TR_MANUAL}</b>, the year of the COVID-19 pandemic, to check whether the rise after 2014 changed pace.</p>
               <p>Drag any dashed line left or right to move it: the trends are refitted as you drag. Remove a break with the &times; on its chip in panel 2.</p>`,
        tip: `You can also type years in the box of panel 2, for example <b>2008, 2020</b>, and press <b>Add</b>.`,
        target: ["#trModes", "#trPlotWrap"], place: "left",
        prepare: async () => { if (TA()) await trMode("breakpoint"); },
        task: `Click ${TR_MANUAL} on the chart.`,
        done: () => { const s = trS(); return !!s && s.bps.includes(TR_MANUAL); },
        auto: async () => {
          await trMode("breakpoint");
          if (TA().pointAt) await fxAt(TA().pointAt(TR_MANUAL));         // the marker on the year clicked
          TA().addBreakpoint(TR_MANUAL); await sleep(300);
        }
      },
      {
        id: "display", phase: "Adjust the chart", where: "page", tab: "trend",
        title: "Panel 3 · Choose what the chart shows",
        summary: "The Display switches add or remove layers: the confidence band of each trend, the prediction interval, the breakpoint lines, a log scale and the Mann–Kendall test. Switch on Prediction interval.",
        text: `<p>The <b>Display</b> switches add or remove layers of the chart:</p>
               <ul><li><b>Confidence band</b>: where the trend line itself is likely to lie.</li>
                   <li><b>Prediction interval</b>: the wider range in which a single year&rsquo;s value is expected to fall.</li>
                   <li><b>Log scale</b> and <b>Mann&ndash;Kendall per segment</b>, a test of the direction that does not assume a straight line.</li></ul>
               <p>Switch on <b>Prediction interval</b>.</p>`,
        target: c => ["#trShowBand", "#trShowPred", "#trShowBp", "#trLogY", "#trEnableMk"].map(s => trSide(s)(c)), place: "right",
        task: "Switch on Prediction interval.",
        done: () => { const s = trS(); return !!s && s.opt.pred; },
        auto: async () => { const e = document.getElementById("trShowPred"); if (!e.checked) { await tap(e); await sleep(300); } }
      },
      {
        id: "edit", phase: "Adjust the chart", where: "page", tab: "trend",
        title: "Edit the chart directly",
        summary: "Press Edit plot (key E) in the chart toolbar: the chart becomes selectable, part by part.",
        text: `<p>The chart toolbar has three tools: <b>Split the trend</b> adds breakpoints, <b>Zoom in</b> draws a box to zoom, and <b>Edit plot</b> changes the look of the chart itself.</p>
               <p>Press <b>Edit plot</b>. The chart gets a dashed frame, and each part (title, axes, lines, legend) is outlined and named as you move over it.</p>`,
        target: '#trModes [data-mode="edit"]', place: "bottom",
        task: "Press Edit plot.",
        done: () => { const s = trS(); return !!s && s.mode === "edit"; },
        auto: async () => { await trMode("edit"); await sleep(250); }
      },
      {
        id: "editpart", phase: "Adjust the chart", where: "page", tab: "trend",
        title: "Change one part of the chart",
        summary: "In Edit plot, click a part of the chart, such as the observed emissions, to open a small box with only its settings; changes show at once.",
        text: `<p>Click the <b>observed emissions</b> (the line with square markers). A small box opens with only that part&rsquo;s settings: line, colour, width and markers. Changes show at once.</p>
               <p>Change the marker <b>Symbol</b> to <b>Circle</b>.</p>`,
        tip: `<b>Reset this part</b> in the box puts it back to its default look; <b>All settings</b> opens Advanced Plot Settings at the same place.`,
        target: "#trPlotWrap", place: "left",
        prepare: async () => { if (TA()) await trMode("edit"); },
        task: "Click the observed emissions and choose a new marker symbol.",
        done: () => { const s = trS(); return !!s && s.editing; },
        auto: async () => {
          if (TA().partPoint) await fxAt(TA().partPoint("obs", { meta: "obs" }));   // the marker on the observed line
          if (!TA().editPart("obs", { meta: "obs" })) throw new Error("The chart is not ready yet. Please try again.");
          const sel = await waitFor(() => document.querySelector('.ps-pop:not([hidden]) select[data-ps="obs.marker.symbol"]'), 3000);
          if (sel && sel.value !== "circle") { await setVal(sel, "circle", ["change"]); await sleep(300); }
        }
      },
      {
        id: "plotsettings", phase: "Adjust the chart", where: "page", tab: "trend",
        title: "Advanced Plot Settings",
        summary: "Every setting of the chart in one panel, with presets such as Scientific publication, and styles you can save or export.",
        text: `<p><b>Advanced Plot Settings</b>, under the chart, holds every visual setting in one place: colours, lines, markers, axes, legend and size. It also offers <b>presets</b> (Scientific publication, MATLAB style, Minimal, High contrast) and lets you save a style in this browser or export it as a file.</p>
               <p>Your chart style is remembered in this browser, so the next chart you open keeps it.</p>`,
        tip: `The tour has left <b>Edit plot</b> and turned <b>Split the trend</b> back on. Press <b>E</b> at any time to edit the chart again.`,
        target: ".tr-ps", place: "top",
        prepare: trTidy
      },
      {
        id: "relevant", phase: "Overlay policies", where: "page", tab: "trend",
        title: "Policy overlay · The most relevant policies",
        summary: "The Most relevant tab ranks the policies for the chart's gas and sector by strength, reported effect and key-policy status. Tick the Climate Action and Low Carbon Development Act 2015.",
        text: `<p>The <b>Policy overlay</b> panel draws climate policies on the chart as vertical lines at the year they started.</p>
               <p><b>Most relevant</b> ranks the policies for the gas and sector on the chart, here CO&#8322; and agricultural fuel use (matched to the <b>Agriculture</b> policy sector), by strength, reported effect and key-policy status. Tick the <b>Climate Action and Low Carbon Development Act 2015</b>, Ireland&rsquo;s first climate law, which came into force just after the 2014 break.</p>`,
        target: "#trPolPanel", place: "left",
        prepare: trTidy,
        task: "Tick Climate Action and Low Carbon Development Act 2015.",
        done: () => pinned(POL_ACT),
        auto: () => pin(POL_ACT, "relevant")
      },
      {
        id: "polfilter", phase: "Overlay policies", where: "page", tab: "trend",
        title: "Filter the policies by start year",
        summary: "Switch on Filter policies by start year and set 2000: the lists keep only policies that started in 2000 or later.",
        text: `<p>The policy lists can be long. Switch on <b>Filter policies by start year</b>, then drag the slider or type a year: only policies that started in that year or later are listed. Lines already on the chart stay.</p>
               <p>Set the filter to <b>2000</b>, to focus on the policies of the last two decades.</p>`,
        target: ".tp-filter", place: "left",
        task: "Switch on the filter and set it to 2000.",
        done: () => { const s = trS(); return !!s && s.polFilter.on && s.polFilter.a === 2000; },
        auto: async () => {
          const on = document.getElementById("trPolFilterOn");
          if (!on.checked) { await tap(on); await sleep(250); }
          const sl = document.getElementById("trPolMin");
          await setVal(sl, "2000", ["input"]); await sleep(300);
        }
      },
      {
        id: "core", phase: "Overlay policies", where: "page", tab: "trend",
        title: "Add a core milestone",
        summary: "Core policies lists the main national, EU and international climate laws and agreements. Tick the EU Effort Sharing Decision (2009).",
        text: `<p><b>Core policies</b> lists the main climate laws, plans and agreements at national, EU and international level, grouped and coloured by level.</p>
               <p>Open the tab and tick the <b>2020 Climate &amp; Energy Package &mdash; Effort Sharing Decision</b> (2009), which set Ireland&rsquo;s targets for the sectors outside the EU Emissions Trading System, agriculture among them. Its line falls just after the 2008 break.</p>`,
        warn: `A policy line next to a break is a question worth investigating, not proof that the policy caused the change.`,
        target: "#trPolPanel", place: "left",
        task: "Open Core policies and tick the Effort Sharing Decision (2009).",
        done: () => pinned(POL_ESD),
        auto: () => pin(POL_ESD, "core")
      },
      {
        id: "polline", phase: "Overlay policies", where: "page", tab: "trend",
        title: "Read a policy on the chart",
        summary: "Hover a policy line for its description and a link to the Policy Timeline; the Policies button hides or shows every policy line.",
        text: `<p>Each ticked policy is now a labelled vertical line on the chart. <b>Move the pointer over a line</b> to read the policy&rsquo;s full description, with a link to it in the Policy Timeline.</p>
               <p>In the chart toolbar, <b>Policies</b> hides or shows every policy line, and <b>Clear policies</b> removes them all.</p>`,
        target: "#trPlotWrap", place: "left"
      },
      {
        id: "polcard", phase: "Policy details", where: "page", tab: "trend",
        title: "Open a policy&rsquo;s details on the chart",
        summary: "Click the line of the Climate Action and Low Carbon Development Act 2015: its card stays open with the policy's description, its details and links to the Policy Timeline.",
        text: `<p><b>Click</b> the line of the <b>Climate Action and Low Carbon Development Act 2015</b>, labelled at 2015. Its card stays open, so you can read it and use its links:</p>
               <ul><li>the policy&rsquo;s <b>sector</b>, <b>mechanism</b>, <b>years in force</b> and <b>description</b>;</li>
                   <li>its <b>instrument</b>, the <b>gases</b> it acts on, its <b>strength</b> and its <b>reported effect</b>, as recorded in the Policy Timeline;</li>
                   <li><b>Open policy profile</b> and <b>new tab</b>, which open the policy in the Policy Timeline, and <b>Remove line</b>.</li></ul>`,
        tip: `Moving the pointer over a line shows the same card for a moment; a click keeps it open. Close it with <b>&times;</b> or by clicking elsewhere on the page.`,
        target: "#trPlotWrap", place: "left",
        prepare: async () => { await trTidy(); await chartBelowHeader(); },
        task: "Click the line of the Climate Action and Low Carbon Development Act 2015.",
        done: () => polCardOpen(POL_ACT),
        auto: () => openPolCard(POL_ACT)
      },
      {
        id: "polnewtab", phase: "Policy details", where: "page", tab: "trend", opensPage: true,
        title: "Open the policy in a new web page",
        summary: "Press new tab in the policy card: the policy's profile in the Policy Timeline opens in a new browser tab, and the chart stays as it is here.",
        text: `<p>Press <b>new tab</b> in the card. The policy&rsquo;s profile in the <b>Policy Timeline</b> opens in a <b>new browser tab</b>: its full description, its sector and instrument, and its place among the other policies over time.</p>
               <p>Your chart stays as it is in this tab. When you have looked at the profile, <b>come back to this tab</b> to continue the tour.</p>`,
        tip: `<b>Open policy profile</b> opens the same page in this tab instead, which leaves Trend Analysis. During the tour, use <b>new tab</b>. Auto-play shows this step without opening a tab.`,
        target: () => { const a = polCardLink(); return a ? a.closest(".tr-pcard") : "#trPlotWrap"; }, place: "right",
        prepare: async () => { polTabOpened = null; await openPolCard(POL_ACT); },
        task: "Press new tab in the policy card.",
        done: () => polTabOpened === POL_ACT,
        auto: async () => {
          await openPolCard(POL_ACT);
          const a = polCardLink();
          if (!a) throw new Error("The policy card is not open. Click the policy line on the chart first.");
          await fxBefore(a);                                             // the marker on the card's new-tab link
          window.open(a.href, "_blank", "noopener");
          polTabOpened = POL_ACT;
          await sleep(300);
        }
      },
      {
        id: "sector2", phase: "Switch the sector", where: "page", tab: "trend",
        title: "Change the sector to Energy Industries",
        summary: "Keep CO₂ and switch the sector to Energy Industries (power generation and refining): the chart is redrawn for the new series.",
        text: `<p>Now compare a very different source of the same gas. Keep <b>CO&#8322;</b> and switch the sector to <b>Energy Industries</b>: electricity and heat production, petroleum refining and other energy industries. The chart, the headline figures and the statistics are recalculated for the new series.</p>`,
        target: c => [c.page('label[for="trSector"]'), c.page("#trSector")], place: "right",
        prepare: async () => { if (TA()) TA().closePolicy(); },
        task: "Set Sector / subsector to Energy Industries.",
        done: () => { const s = trS(); return !!s && s.gas === TR_GAS && s.sector === TR_SECTOR2; },
        auto: async () => { await pSelect("#trGas", TR_GAS); await pSelect("#trSector", TR_SECTOR2); }
      },
      {
        id: "polfollow", phase: "Switch the sector", where: "page", tab: "trend",
        title: "The policy list follows the series",
        summary: "The Policy overlay returns to Most relevant, now matched to the Electricity policy sector: the EU Emissions Trading System and the renewable electricity schemes lead the list.",
        text: `<p>The Policy overlay has returned to <b>Most relevant</b>, now matched to the <b>Electricity</b> policy sector. A short highlight on the note at the top shows that the list has changed.</p>
               <p>The electricity measures now lead the ranking: the <b>EU Emissions Trading System</b> (the carbon price on power stations), the <b>REFIT/RESS</b> renewable electricity schemes and <b>CHP deployment</b>, followed by the cross-sectoral climate laws. Changing the gas works the same way: the list keeps only the policies that act on the gas shown.</p>`,
        tip: `The policy lines already on the chart stay when you change the series. Remove them with <b>Clear policies</b> (next step).`,
        target: "#trPolPanel", place: "left"
      },
      {
        id: "clearpol", phase: "Switch the sector", where: "page", tab: "trend",
        title: "Clear the policy lines",
        text: `<p>Press <b>Clear policies</b> in the chart toolbar. Every policy line is removed from the chart and unticked in the panel, so you can start again for the new series.</p>`,
        target: "#trPolClearChart", place: "bottom",
        task: "Press Clear policies.",
        done: () => { const s = trS(); return !!s && s.pins.length === 0; },
        auto: async () => { if (trS().pins.length) await pClick("#trPolClearChart"); }
      },
      {
        id: "autodetect2", phase: "Switch the sector", where: "page", tab: "trend",
        title: "Detect the breakpoints of the new series",
        summary: "Breakpoints belong to a series: set up to 2 breaks and press Auto-detect again for Energy Industries.",
        text: `<p>Breakpoints belong to a series: the years that suit farm fuel use need not suit power generation. Remove the current breaks with the <b>bin</b> button, set <b>up to 2 breaks</b> and press <b>Auto-detect</b> again.</p>
               <p>For CO&#8322; from Energy Industries it finds <b>2000</b> and <b>2014</b>.</p>`,
        target: c => [c.page("#trBpChips"), c.page("#trBpClear").closest(".input-group"), c.page("#trBpAuto").closest(".input-group")], place: "right",
        task: "Set up to 2 breaks, then press Auto-detect.",
        done: () => detectedFor(TR_SECTOR2, 2),
        auto: async () => { await pClick("#trBpClear"); await pSelect("#trBpMax", "2"); await pClick("#trBpAuto"); }
      },
      {
        id: "stats", phase: "Check the statistics", where: "page", tab: "trend",
        title: "Advanced Statistics",
        summary: "The statistics behind the chart: each segment's slope and fit, the Chow test at each break, the Auto-detect BIC table and residual diagnostics.",
        text: `<p><b>Advanced Statistics</b> shows the evidence behind the chart:</p>
               <ul><li><b>Segment statistics</b>: slope per year, confidence interval, R&sup2; and p-value of each period.</li>
                   <li><b>Chow test</b>: whether the lines on either side of each break really differ.</li>
                   <li><b>Break detection (BIC)</b>: the best set of breaks for each number of breaks.</li>
                   <li><b>Residual diagnostics</b>: four plots and tests that check the model&rsquo;s assumptions.</li></ul>
               <p>Open the panel.</p>`,
        target: c => c.page("#trAdvancedPanel").closest("section"), place: "left",
        task: "Open Advanced Statistics.",
        done: c => { const p = c.page("#trAdvancedPanel"); return !!p && p.classList.contains("show"); },
        auto: async () => {
          const p = document.getElementById("trAdvancedPanel");
          if (!p.classList.contains("show")) { await tap(p.closest("section").querySelector(".trend-adv-toggle")); await waitFor(() => p.classList.contains("show"), 3000); }
          p.closest("section").scrollIntoView({ block: "start", behavior: "smooth" }); await sleep(500);
        }
      },
      {
        id: "png", phase: "Export the results", where: "page", tab: "trend", noReplay: true,
        title: "Download the chart as a PNG image",
        text: `<p>Press <b>PNG</b> at the bottom of the left panel. The chart is saved as a high-resolution image (1400 px wide), with its title and a full legend, ready for a report or a presentation. It keeps the style you set.</p>`,
        target: "#trPngBtn", place: "right",
        prepare: async () => { window.scrollTo({ top: 0, behavior: "smooth" }); await sleep(400); },
        task: "Press PNG to download the chart (optional).",
        auto: () => pClick("#trPngBtn")
      },
      {
        id: "csv", phase: "Export the results", where: "page", tab: "trend", noReplay: true,
        title: "Download the statistics as CSV",
        text: `<p>Press <b>CSV</b> to save the statistics as a table that opens in Excel or any analysis software: one row per segment (period, slope, confidence interval, R&sup2;, p-value, Mann&ndash;Kendall and Sen&rsquo;s slope) and one row per Chow test.</p>
               <p><b>Link</b>, beside it, copies an address that reopens this exact analysis, with its gas, sector, breakpoints and policies.</p>`,
        target: "#trCsvBtn", place: "right",
        task: "Press CSV to download the statistics (optional).",
        auto: () => pClick("#trCsvBtn")
      },
      {
        id: "finish", phase: "Done",
        title: "Walkthrough complete",
        text: `<p>You have completed a full Trend Analysis: you found the breakpoints of a series automatically and by hand, read the trend of each period, adjusted the chart, overlaid climate policies, switched the sector and watched the policy list follow, and exported the chart and the statistics.</p>
               <p><b>Next, try this:</b></p>
               <ul><li>Analyse <b>CH&#8324;</b> or <b>N&#8322;O</b> from <b>Agriculture</b>, Ireland&rsquo;s largest source of both, and compare the most relevant policies.</li>
                   <li>Switch the <b>Regression method</b> to Theil&ndash;Sen and see whether the breaks still hold.</li>
                   <li>Apply the <b>Scientific publication</b> preset in Advanced Plot Settings before exporting the PNG.</li></ul>`,
        finish: [
          { label: "Open User Guide chapter 4", icon: "bi-book", run: () => { if (window.activateTab) { window.activateTab("guide"); location.hash = "#guide/trend"; } } }
        ]
      }
    ]
  };

  /* =====================================================================
     ENGINE
     ===================================================================== */
  const ui = {};
  const st = { tour: null, id: null, steps: [], i: 0, raf: 0, busy: false, last: "", lastCheck: 0, doneNow: false, gen: 0 };
  // Auto-play: delay in whole seconds (3 by default, 1 to 30, changed 1 s at a time), downloads included or not
  const delayOf = v => Math.min(30, Math.max(1, Math.round(+v) || PLAY_DELAY));
  const play = { on: false, token: 0, delay: delayOf(store.get(STORE_DELAY, PLAY_DELAY)), dl: !!store.get(STORE_DL, false) };
  // The Delay box sits beside every Auto-play button: on the tour card (every step), on each
  // tour in the Guided tours window and in the User Guide. All of them show the same value.
  const delayField = () => `<label class="gt-delay" title="Seconds each step stays on screen during Auto-play. Type a value, then press Auto-play (or Enter)"><i class="bi bi-stopwatch" aria-hidden="true"></i><input type="number" min="1" max="30" step="1" value="${play.delay}" inputmode="numeric" aria-label="Auto-play delay for each step, in seconds"><span>s</span></label>`;
  // One control: the Auto-play button and its delay in seconds, joined in a single pill
  const autoPlayGroup = btn => `<span class="gt-ap">${btn}${delayField()}</span>`;
  function syncDelays(except) {
    document.querySelectorAll(".gt-delay input").forEach(i => { if (i !== except) i.value = play.delay; });
    if (ui.playState && !play.on && st.tour && st.i < st.steps.length - 1) ui.playState.textContent = "Auto-play: " + play.delay + " s a step";
  }
  const setDelayFrom = (input, final) => {
    play.delay = delayOf(input.value); store.set(STORE_DELAY, play.delay);
    syncDelays(final ? null : input);              // while typing, leave the box being edited alone
  };
  document.addEventListener("input", e => { if (e.target.matches && e.target.matches(".gt-delay input")) setDelayFrom(e.target, false); });
  document.addEventListener("change", e => { if (e.target.matches && e.target.matches(".gt-delay input")) setDelayFrom(e.target, true); });
  // Enter in the delay box presses its Auto-play button: type the seconds, then go
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" || !e.target.matches || !e.target.matches(".gt-ap .gt-delay input")) return;
    e.preventDefault(); e.stopPropagation();
    setDelayFrom(e.target, true);
    const b = e.target.closest(".gt-ap").querySelector("button");
    if (b && !b.disabled && b.getAttribute("aria-pressed") !== "true") b.click();
  }, true);
  const stepsOf = t => t.steps.filter(s => !s.skip && !(STANDALONE && s.pageOnly));
  const available = t => !(STANDALONE && t.pageOnly);

  function build() {
    if (ui.root) return;
    const r = document.createElement("div");
    r.className = "gt-root"; r.hidden = true;
    r.innerHTML = `
      <div class="gt-dim" data-d="t"></div><div class="gt-dim" data-d="b"></div>
      <div class="gt-dim" data-d="l"></div><div class="gt-dim" data-d="r"></div>
      <div class="gt-ring" hidden></div>
      <div class="gt-card" role="dialog" aria-modal="false" aria-labelledby="gtTitle" aria-describedby="gtText" tabindex="-1">
        <div class="gt-bar" aria-hidden="true"><span></span></div>
        <div class="gt-head"><span class="gt-eyebrow"></span><span class="gt-count"></span>
          <button type="button" class="gt-x" aria-label="Close the tour" title="Close (Esc)"><i class="bi bi-x-lg"></i></button></div>
        <div class="gt-body" aria-live="polite">
          <h2 class="gt-title" id="gtTitle"></h2>
          <div class="gt-text" id="gtText"></div>
          <div class="gt-tipbox"></div>
          <div class="gt-taskbox"></div>
          <p class="gt-msg" role="alert"></p>
        </div>
        <!-- Compact card (3 Dec 2026): the controls sit together in one tinted bar at the bottom: Back, Auto-play, Next.
             Under them, the Auto-play settings: performs every remaining step in turn, waiting "Delay" seconds before and after each -->
        <div class="gt-foot">
          <button type="button" class="gt-btn ghost" data-a="back" title="Previous step (←)" aria-label="Back"><i class="bi bi-arrow-left"></i><span>Back</span></button>
          ${autoPlayGroup(`<button type="button" class="gt-btn play" data-a="play" aria-pressed="false"
                  title="Run the rest of the tour automatically, step by step, to the end"><i class="bi bi-play-circle"></i><span>Auto-play</span></button>`)}
          <span class="gt-sp"></span>
          <span class="gt-extra"></span>
          <button type="button" class="gt-btn primary" data-a="next" title="Next step (→)"><span>Next</span><i class="bi bi-arrow-right"></i></button>
        </div>
        <div class="gt-play" hidden>
          <label class="gt-dlopt" title="Also save the JPEG map and the exported image while auto-playing"><input type="checkbox">Include downloads</label>
          <span class="gt-play-state" aria-live="polite"></span>
        </div>
      </div>`;
    document.body.appendChild(r);
    ui.root = r;
    ui.dims = [...r.querySelectorAll(".gt-dim")];
    ui.ring = r.querySelector(".gt-ring");
    ui.card = r.querySelector(".gt-card");
    ui.bar = r.querySelector(".gt-bar span");
    ui.eyebrow = r.querySelector(".gt-eyebrow");
    ui.count = r.querySelector(".gt-count");
    ui.title = r.querySelector(".gt-title");
    ui.text = r.querySelector(".gt-text");
    ui.tip = r.querySelector(".gt-tipbox");
    ui.task = r.querySelector(".gt-taskbox");
    ui.msg = r.querySelector(".gt-msg");
    ui.extra = r.querySelector(".gt-extra");
    ui.back = r.querySelector('[data-a="back"]');
    ui.next = r.querySelector('[data-a="next"]');
    ui.playBox = r.querySelector(".gt-play");
    ui.play = r.querySelector('[data-a="play"]');
    ui.delay = r.querySelector(".gt-delay input");
    ui.dl = r.querySelector(".gt-dlopt input");
    ui.playState = r.querySelector(".gt-play-state");
    syncDelays();
    ui.dl.checked = play.dl;
    r.querySelector(".gt-x").addEventListener("click", () => stop(false));
    // Any button the viewer presses pauses Auto-play
    ui.back.addEventListener("click", () => { stopPlay(); go(st.i - 1); });
    ui.next.addEventListener("click", () => { stopPlay(); nextStep(); });
    ui.play.addEventListener("click", () => (play.on ? stopPlay() : runPlay()));
    ui.dl.addEventListener("change", () => { play.dl = ui.dl.checked; store.set(STORE_DL, play.dl); });
    // A click on the dimmed page: a gentle shake of the card, the tour stays
    ui.dims.forEach(d => d.addEventListener("click", () => {
      ui.card.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], { duration: 260 });
    }));
  }

  function onKey(e) {
    if (!st.tour) return;
    if (e.key === "Escape") { e.preventDefault(); stop(false); return; }
    const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName));
    if (typing) return;
    if (e.key === "ArrowRight" && ui.card.contains(document.activeElement)) { e.preventDefault(); ui.next.click(); }
    if (e.key === "ArrowLeft" && ui.card.contains(document.activeElement) && st.i > 0) { e.preventDefault(); ui.back.click(); }
  }
  let keyDoc = null;
  function bindFrameKeys() {
    const d = mapDoc();
    if (!d || d === document || d === keyDoc) return;
    keyDoc = d;
    d.addEventListener("keydown", e => { if (st.tour && e.key === "Escape" && !st.menuOpen) stop(false); });
    // Escape in an open menu closes the menu only, not the tour
    d.addEventListener("keydown", e => { st.menuOpen = e.key === "Escape" && !!d.querySelector(":popover-open"); }, true);
  }

  /* Rectangle of a step's target, in this page's coordinates (frame offset added) */
  function resolveTargets(step) {
    if (!step.target) return [];
    const onMap = step.where === "map";
    const d = onMap ? mapDoc() : document;
    if (!d) return [];
    let t = step.target;
    if (typeof t === "function") { try { t = t(ctx); } catch (e) { t = null; } }
    const list = (Array.isArray(t) ? t : [t]).flatMap(x => (typeof x === "string" ? [d.querySelector(x)] : [x])).filter(Boolean);
    return list.filter(el => {
      if (el.closest("[hidden]")) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
  }
  function rectOf(els, onMap) {
    if (!els.length) return null;
    let L = Infinity, T = Infinity, R = -Infinity, B = -Infinity;
    els.forEach(el => { const r = el.getBoundingClientRect(); L = Math.min(L, r.left); T = Math.min(T, r.top); R = Math.max(R, r.right); B = Math.max(B, r.bottom); });
    if (onMap && !STANDALONE) {
      const f = frameEl(), fr = f.getBoundingClientRect();
      const ox = fr.left + f.clientLeft, oy = fr.top + f.clientTop;
      L = Math.max(L + ox, fr.left); R = Math.min(R + ox, fr.right);
      T = Math.max(T + oy, fr.top); B = Math.min(B + oy, fr.bottom);
      if (R <= L || B <= T) return null;
    }
    const pad = 6;
    return { left: L - pad, top: T - pad, right: R + pad, bottom: B + pad, width: R - L + 2 * pad, height: B - T + 2 * pad };
  }

  function layout() {
    const step = st.steps[st.i];
    if (!step) return;
    const W = window.innerWidth, H = window.innerHeight;
    const els = resolveTargets(step);
    const r = rectOf(els, step.where === "map");
    const key = r ? [r.left, r.top, r.width, r.height].map(Math.round).join(",") + "|" + W + "x" + H + "|" + ui.card.offsetHeight : "none|" + W + "x" + H + "|" + ui.card.offsetHeight;
    if (key === st.last) return;
    st.last = key;
    const [dt, db, dl, dr] = ui.dims;
    const set = (el, x, y, w, h) => Object.assign(el.style, { left: x + "px", top: y + "px", width: Math.max(0, w) + "px", height: Math.max(0, h) + "px" });
    const cw = ui.card.offsetWidth, ch = ui.card.offsetHeight, m = 14;
    let x, y;
    if (!r) {
      set(dt, 0, 0, W, H); set(db, 0, 0, 0, 0); set(dl, 0, 0, 0, 0); set(dr, 0, 0, 0, 0);
      ui.ring.hidden = true;
      ui.card.classList.add("center");
      x = (W - ui.card.offsetWidth) / 2; y = Math.max(m, (H - ch) / 2);
    } else {
      ui.card.classList.remove("center");
      const top = Math.max(0, r.top), bot = Math.min(H, r.bottom), lft = Math.max(0, r.left), rgt = Math.min(W, r.right);
      set(dt, 0, 0, W, top); set(db, 0, bot, W, H - bot);
      set(dl, 0, top, lft, bot - top); set(dr, rgt, top, W - rgt, bot - top);
      ui.ring.hidden = false;
      set(ui.ring, r.left, r.top, r.width, r.height);
      // Card: the preferred side, then the others, else over the bottom of the screen
      const fits = {
        right: W - r.right - m >= cw, left: r.left - m >= cw,
        bottom: H - r.bottom - m >= ch, top: r.top - m >= ch
      };
      const pref = typeof step.place === "function" ? step.place() : step.place;
      const order = [pref || "right", "right", "left", "bottom", "top"];
      const side = order.find(s => fits[s]);
      const clampY = v => Math.min(Math.max(m, v), H - ch - m);
      const clampX = v => Math.min(Math.max(m, v), W - cw - m);
      if (side === "right") { x = r.right + m; y = clampY(r.top + r.height / 2 - ch / 2); }
      else if (side === "left") { x = r.left - m - cw; y = clampY(r.top + r.height / 2 - ch / 2); }
      else if (side === "bottom") { x = clampX(r.left + r.width / 2 - cw / 2); y = r.bottom + m; }
      else if (side === "top") { x = clampX(r.left + r.width / 2 - cw / 2); y = r.top - m - ch; }
      else { x = clampX(W - cw - m); y = clampY(H - ch - m); }
    }
    ui.card.style.left = Math.round(x) + "px";
    ui.card.style.top = Math.round(y) + "px";
  }

  function tick(ts) {
    if (!st.tour) return;
    layout();
    if (ts - st.lastCheck > 300) { st.lastCheck = ts; watchTs(); checkDone(); bindFrameKeys(); }
    st.raf = requestAnimationFrame(tick);
  }

  function checkDone() {
    const step = st.steps[st.i];
    if (!step || !step.task) return;
    let ok = false;
    if (step.done) { try { ok = !!step.done(ctx); } catch (e) { ok = false; } }
    if (ok === st.doneNow) return;
    st.doneNow = ok;
    renderTask(step, ok);
  }
  function renderTask(step, ok) {
    if (!step.task) { ui.task.innerHTML = ""; ui.next.classList.remove("ready"); return; }
    const hint = ok ? "" : willAuto(step) ? `<small>Or press <b>Next</b>: the tour does it for you, then moves on.</small>`
      : step.noReplay ? `<small>Next moves on without saving a file.</small>` : "";
    ui.task.innerHTML = `<div class="gt-task${ok ? " ok" : ""}"><i class="bi ${ok ? "bi-check-circle-fill" : "bi-hand-index"}" aria-hidden="true"></i><span>${ok ? "Done. Press Next to continue." : esc(step.task)}${hint}</span></div>`;
    ui.next.classList.toggle("ready", ok);
  }

  function render() {
    const step = st.steps[st.i], n = st.steps.length;
    ui.eyebrow.textContent = st.tour.eyebrow + " · " + step.phase;
    ui.count.textContent = (st.i + 1) + " / " + n;
    ui.bar.style.width = (100 * (st.i + 1) / n) + "%";
    ui.title.innerHTML = step.title;
    ui.text.innerHTML = step.text || "";
    ui.tip.innerHTML = (step.tip ? `<div class="gt-tip"><i class="bi bi-lightbulb" aria-hidden="true"></i><span>${step.tip}</span></div>` : "") +
                       (step.warn ? `<div class="gt-tip warn"><i class="bi bi-exclamation-triangle" aria-hidden="true"></i><span>${step.warn}</span></div>` : "");
    ui.msg.textContent = ""; ui.msg.classList.remove("info");
    ui.back.hidden = st.i === 0;
    const last = st.i === n - 1;
    ui.next.innerHTML = nextLabel();
    ui.next.classList.remove("ready");
    ui.extra.innerHTML = "";
    (step.finish || []).forEach(a => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "gt-btn " + (a.primary ? "auto" : "ghost");
      b.innerHTML = `<i class="bi ${a.icon}"></i><span>${esc(a.label)}</span>`;
      b.addEventListener("click", () => { stop(true); a.run(); });
      ui.extra.appendChild(b);
    });
    if (last && st.tour.steps.some(s => s.auto)) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "gt-btn ghost";
      b.innerHTML = `<i class="bi bi-arrow-counterclockwise"></i><span>Restart</span>`;
      b.addEventListener("click", () => go(0));
      ui.extra.prepend(b);
    }
    st.doneNow = false;
    renderTask(step, false);
    // Auto-play bar: for tours whose steps can be performed; hidden on the last step
    ui.playBox.hidden = !st.tour.steps.some(s => s.auto) || last;
    ui.play.hidden = ui.playBox.hidden;
    ui.play.parentElement.hidden = ui.play.hidden;                        // Auto-play and its delay: one control, on every step
    syncDelays();
    ui.dl.parentElement.hidden = !st.tour.steps.some(s => s.noReplay);   // "Include downloads" only where a step downloads
    syncPlay();
    st.last = "";
  }

  function setBusy(on, label) {
    st.busy = on;
    ui.next.disabled = on; ui.back.disabled = on;
    ui.next.innerHTML = on ? `<span class="spin" aria-hidden="true"></span><span>${esc(label || "Working…")}</span>` : nextLabel();
  }
  function nextLabel() {
    const n = st.steps.length;
    return st.i === 0 ? `<span>Start the tour</span><i class="bi bi-arrow-right"></i>`
      : st.i === n - 1 ? `<i class="bi bi-check2"></i><span>Finish</span>` : `<span>Next</span><i class="bi bi-arrow-right"></i>`;
  }

  // Tours of one analysis (requireTs, or requireMode: "compare" | "aq"): switch it back on if it was closed
  // (true when it had to be). A step with noKeep (the step that switches it on) is left alone.
  const MODE_TAB = { ts: "#msTabTs", compare: "#msTabCompare", aq: "#msAirQuality" };
  const MODE_NAME = { ts: "Time series", compare: "Compare", aq: "The Air Quality view" };
  const tourMode = () => (st.tour ? (st.tour.requireTs ? "ts" : st.tour.requireMode) : null);
  async function keepTsOn(step) {
    const mode = tourMode();
    if (!mode || step.noKeep || step.where !== "map" || !mapDoc() || ctx.pressed(MODE_TAB[mode])) return false;
    const tab = ctx.q(MODE_TAB[mode]);
    if (!tab || tab.disabled) return false;
    await tap(tab); await sleep(350);
    return true;
  }
  let tsFixing = false;
  async function watchTs() {
    const step = st.steps[st.i];
    if (tsFixing || st.busy || !step) return;
    tsFixing = true;
    try {
      if (await keepTsOn(step)) {
        ui.msg.classList.add("info");
        ui.msg.textContent = tourMode() === "aq"
          ? "The Air Quality view was closed. The tour has opened it again, as the next steps need it."
          : `${MODE_NAME[tourMode()]} was switched off, which closes its panel. The tour has switched it back on, as the next steps need it.`;
        st.last = "";
      }
    } finally { tsFixing = false; }
  }

  async function prepareStep(step) {
    if (step.where === "map") { await ensureMapping(); await keepTsOn(step); }
    else if (step.where === "page" && step.tab === "trend") await ensureTrend();
    else if (step.where === "page" && step.tab) await openTab(step.tab);
    if (step.prepare) await step.prepare(ctx);
    const els = resolveTargets(step);
    if (els[0]) revealEl(els[0]);
  }

  /* Bring a control into view by scrolling only its own scroll box (e.g. the map's left panel).
     scrollIntoView would also scroll the dashboard around the frame, down to its footer. */
  function revealEl(el) {
    const W = el.ownerDocument.defaultView;
    let box = el.parentElement;
    while (box && box !== el.ownerDocument.body) {
      const oy = W.getComputedStyle(box).overflowY;
      if (/(auto|scroll)/.test(oy) && box.scrollHeight > box.clientHeight + 2) break;
      box = box.parentElement;
    }
    const r = el.getBoundingClientRect();
    if (box && box !== el.ownerDocument.body) {
      const b = box.getBoundingClientRect();
      if (r.top < b.top + 8 || r.bottom > b.bottom - 8) {
        const want = box.scrollTop + (r.top - b.top) - Math.max(8, (b.height - Math.min(r.height, b.height)) / 2);
        box.scrollTo({ top: Math.max(0, want), behavior: "smooth" });
      }
    } else if (el.ownerDocument === document && (r.top < 0 || r.bottom > W.innerHeight)) {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  // one frame, or 80 ms where frames are paused (a hidden tab), so a card is never left invisible
  const frame = () => new Promise(r => { requestAnimationFrame(() => r()); setTimeout(r, 80); });
  async function go(i) {
    if (!st.tour || st.busy) return;
    i = Math.max(0, Math.min(st.steps.length - 1, i));
    const gen = ++st.gen;
    const calm = calmMotion(), slow = play.on;
    // fade the current card out before its text changes
    if (calm && st.shown) {
      st.busy = true; ui.next.disabled = true; ui.back.disabled = true;
      ui.root.classList.toggle("gt-slow", slow);
      ui.card.classList.add("gt-swap");
      await sleep(slow ? SWAP.playOut : SWAP.out);
      st.busy = false;
      if (gen !== st.gen || !st.tour) return;
    } else if (calm) ui.card.classList.add("gt-swap");
    st.i = i; st.failedAt = -1;
    store.set(STORE_POS, Object.assign(store.get(STORE_POS, {}), { [st.id]: i }));
    const step = st.steps[i];
    render();
    setBusy(true, "Preparing…");
    // the new card fades in once the step is ready (and placed), or after maxHidden if preparing takes longer
    let shown = false;
    const reveal = async () => {
      if (shown || gen !== st.gen) return;
      shown = true;
      st.last = ""; await frame(); await frame();          // let layout() place the card first
      if (gen !== st.gen) return;
      ui.card.classList.remove("gt-swap"); st.shown = true;
    };
    const early = calm ? sleep(SWAP.maxHidden).then(reveal) : null;
    try { await prepareStep(step); }
    catch (e) { if (gen === st.gen) { ui.msg.classList.remove("info"); ui.msg.textContent = e.message || String(e); } }
    if (gen !== st.gen) return;
    if (calm) { await reveal(); await sleep(slow ? SWAP.playIn : SWAP.in); if (gen !== st.gen) return; }
    else st.shown = true;
    void early;
    setBusy(false);
    st.doneNow = null; checkDone();
    st.last = "";
    ui.next.focus({ preventScroll: true });
  }

  // Perform one step's action; false when it failed (the message is shown)
  async function runAuto(step, label) {
    setBusy(true, label);
    ui.msg.textContent = ""; ui.msg.classList.remove("info");
    let ok = true;
    // show the presses of the step's action (the frame of Spatial Mapping too, once it is there)
    const watch = setInterval(() => { try { fxListen(mapDoc()); } catch (e) { /* no frame */ } }, 200);
    fx.on = true;
    try {
      await prepareStep(step);
      try { fxListen(mapDoc()); } catch (e) { /* no frame */ }
      await step.auto(ctx);
      await sleep(250);
    } catch (e) { ok = false; ui.msg.classList.remove("info"); ui.msg.textContent = e.message || String(e); }
    finally { fx.on = false; clearInterval(watch); }
    setBusy(false);
    st.doneNow = null; checkDone();
    return ok;
  }
  // A step with opensPage: true (it opens a new browser tab) is performed only when the viewer presses Next:
  // never by Auto-play, nor when a tour is started part-way through.
  // Would Next perform this step? When it has an action and its task is not done yet.
  // Downloads (noReplay) are left to the viewer: Next does not save files.
  function willAuto(step) {
    if (!step || !step.auto || step.noReplay || st.failedAt === st.i) return false;
    try { return step.done ? !step.done(ctx) : true; } catch (e) { return true; }
  }
  // Next: the steps build on each other, so a step not done by the viewer is performed first
  async function nextStep() {
    if (!st.tour || st.busy) return;
    const step = st.steps[st.i], at = st.i;
    if (willAuto(step)) {
      if (!await runAuto(step, "Doing this step…")) {
        st.failedAt = at;                                  // pressing Next again moves on without it
        ui.msg.textContent += " Press Next again to continue without this step.";
        ui.next.focus({ preventScroll: true });
        return;
      }
      setBusy(true);                                       // let the result be seen; no second press meanwhile
      ui.next.innerHTML = `<i class="bi bi-check2"></i><span>Done</span>`;
      await sleep(450);
      setBusy(false);
      if (!st.tour || st.i !== at) return;
    }
    st.i >= st.steps.length - 1 ? stop(true) : go(st.i + 1);
  }

  /* ---------- Auto-play: every remaining step in turn, to the end ----------
     For each step: show it for "Delay" seconds, perform it if it has an action and is not done yet
     (downloads only with "Include downloads"), show the result for "Delay" seconds, then move on.
     Any button the viewer presses, Esc or an error pauses it. */
  // waits, showing a quiet count in whole seconds (it changes once a second, not every tenth)
  async function playWait(ms, t, what) {
    const end = Date.now() + ms;
    let shownSecs = -1;
    while (Date.now() < end) {
      if (!play.on || t !== play.token || !st.tour) return false;
      const secs = Math.ceil((end - Date.now()) / 1000);
      if (secs !== shownSecs) { shownSecs = secs; ui.playState.textContent = (what || "Next step") + " in " + secs + " s"; }
      await sleep(200);
    }
    return play.on && t === play.token && !!st.tour;
  }
  async function runPlay() {
    if (play.on || !st.tour || st.i >= st.steps.length - 1) return;
    play.on = true;
    const t = ++play.token;
    syncPlay();
    try {
      while (play.on && t === play.token && st.tour) {
        if (!await waitFor(() => !st.busy, 30000)) break;
        const step = st.steps[st.i];
        let done = false;
        try { done = step.done ? !!step.done(ctx) : false; } catch (e) { done = false; }
        const acts = step.auto && !done && !step.opensPage && (!step.noReplay || play.dl);
        // the Delay first, then the step's action, then the Delay again to see the result
        if (!await playWait(play.delay * 1000, t, acts ? "Next action" : "Next step")) break;
        if (acts) {
          ui.playState.textContent = "Performing this step…";
          if (!await runAuto(step)) break;                 // an error stops Auto-play; its message stays
          if (!await playWait(play.delay * 1000, t, "Next step")) break;
        }
        if (st.i >= st.steps.length - 1) break;
        ui.playState.textContent = "Moving to the next step…";
        await go(st.i + 1);
        if (ui.msg.textContent && !ui.msg.classList.contains("info")) break;   // the next step could not be prepared
      }
    } finally {
      if (t === play.token) { play.on = false; syncPlay(); }
    }
  }
  function stopPlay() {
    if (!play.on) return;
    play.on = false; play.token++;
    syncPlay();
  }
  function syncPlay() {
    if (!ui.play) return;
    const last = !st.tour || st.i >= st.steps.length - 1;
    ui.play.setAttribute("aria-pressed", String(play.on));
    ui.play.innerHTML = play.on ? `<i class="bi bi-pause-circle"></i><span>Pause</span>`
      : `<i class="bi bi-play-circle"></i><span>Auto-play</span>`;            // short, so Back · Auto-play · Next fit on one line
    ui.play.disabled = last && !play.on;
    ui.card.classList.toggle("playing", play.on);
    ui.root.classList.toggle("gt-slow", play.on);
    if (!play.on) ui.playState.textContent = last ? "" : "Auto-play: " + play.delay + " s a step";
  }

  // Starting part-way through: perform the earlier steps so the workspace is ready
  async function fastForward(to) {
    for (let j = 0; j < to; j++) {
      const s = st.steps[j];
      if (!s.auto || s.noReplay || s.opensPage) continue;
      let ok = false; try { ok = s.done ? !!s.done(ctx) : false; } catch (e) { ok = false; }
      if (ok) continue;
      fx.ff = true;
      ui.title.textContent = "Preparing the workspace…";
      ui.text.innerHTML = `<p>Setting up the earlier steps for you: <b>${s.title}</b></p>`;
      try { await prepareStep(s); await s.auto(ctx); } finally { fx.ff = false; }
      await sleep(200);
    }
  }

  async function start(id, from, opts) {
    const tour = TOURS[id];
    if (!tour || !available(tour)) return;
    build();
    closePicker(); hideNudge();
    if (st.tour) stop(false, true);
    st.tour = tour; st.id = id; st.steps = stepsOf(tour); st.i = 0; st.busy = false;
    store.set(STORE_LAST, id);
    ui.root.hidden = false;
    document.addEventListener("keydown", onKey, true);
    root.classList.add("gt-on");
    syncFab();
    st.raf = requestAnimationFrame(tick);
    from = Math.max(0, Math.min(st.steps.length - 1, from | 0));
    if (from > 1) {
      st.i = from; render(); setBusy(true, "Preparing…");
      try { await fastForward(from); } catch (e) { { ui.msg.classList.remove("info"); ui.msg.textContent = e.message || String(e); } }
      setBusy(false);
    }
    await go(from);
    if (opts && opts.autoplay) runPlay();
  }

  function stop(completed, silent) {
    if (!st.tour) return;
    stopPlay();
    if (completed) {
      const done = store.get(STORE_DONE, []);
      if (!done.includes(st.id)) done.push(st.id);
      store.set(STORE_DONE, done);
      const pos = store.get(STORE_POS, {}); delete pos[st.id]; store.set(STORE_POS, pos);
    }
    cancelAnimationFrame(st.raf);
    st.tour = null; st.gen++; st.busy = false; st.shown = false;
    ui.root.hidden = true;
    ui.card.classList.remove("gt-swap");
    document.removeEventListener("keydown", onKey, true);
    root.classList.remove("gt-on");
    if (!silent) { syncFab(); renderOutlines(); }
  }

  /* ---------- Tour picker (Guided tours): one page per section ----------
     PICKER_PAGES are the pages, in order; PICKER_TOURS places each tour on a page (and, when a page
     holds several, under a sub-tab). A tour's title, summary, icon, minutes and step count come from
     TOURS itself, so they always match the tour. To add a tour: define it in TOURS, then add one line
     to PICKER_TOURS (a new page: one line in PICKER_PAGES too). A tour listed nowhere goes on the last page. */
  const PICKER_PAGES = [
    { id: "dashboard", label: "Dashboard", short: "Dashboard", icon: "bi-compass" },
    { id: "trend", label: "Trend Analysis", short: "Trend", icon: "bi-activity" },
    { id: "mapping", label: "Spatial Mapping", short: "Mapping", icon: "bi-map" }
  ];
  const PICKER_TOURS = [
    { tour: "dashboard", page: "dashboard" },
    { tour: "trend", page: "trend" },
    { tour: "mapping-timeseries", page: "mapping", subsection: "Build a time series" },
    { tour: "mapping-compare", page: "mapping", subsection: "Compare two maps" },
    { tour: "mapping-airquality", page: "mapping", subsection: "Air Quality" }
  ];
  const STORE_PK_SUB = "inpact.tour.pickerSub";          // last sub-tab chosen, per page
  const pkTours = pageId => {
    const listed = PICKER_TOURS.filter(e => e.page === pageId && TOURS[e.tour] && available(TOURS[e.tour]));
    if (pageId === PICKER_PAGES[PICKER_PAGES.length - 1].id)     // a tour not listed anywhere: last page
      Object.keys(TOURS).forEach(id => { if (!PICKER_TOURS.some(e => e.tour === id) && available(TOURS[id])) listed.push({ tour: id, page: pageId, subsection: TOURS[id].title }); });
    return listed;
  };
  // Saved progress of a tour: "done", "progress" (with the step reached) or "new"
  function tourState(id) {
    const n = stepsOf(TOURS[id]).length, at = store.get(STORE_POS, {})[id], done = store.get(STORE_DONE, []).includes(id);
    if (at > 0 && at < n - 1) return { kind: "progress", at, n, done };
    return { kind: done ? "done" : "new", at: 0, n, done };
  }
  const pk = { page: 0 };

  function tourCard(id) {
    const t = TOURS[id], s = tourState(id);
    const pct = s.kind === "done" ? 100 : s.kind === "progress" ? Math.round(s.at / s.n * 100) : 0;
    const badge = s.kind === "done" ? `<span class="gt-badge done"><i class="bi bi-check-circle-fill"></i>Completed</span>`
      : s.kind === "progress" ? `<span class="gt-badge prog"><i class="bi bi-hourglass-split"></i>In progress: step ${s.at + 1} of ${s.n}</span>`
      : `<span class="gt-badge new"><i class="bi bi-circle"></i>Not started</span>`;
    const progTxt = s.kind === "done" ? `All ${s.n} steps completed` : s.kind === "progress" ? `${s.at} of ${s.n} steps completed` : `0 of ${s.n} steps completed`;
    const main = s.kind === "progress"
      ? `<button type="button" class="gt-btn primary" data-tour-start="${id}" data-tour-step="${s.at}"><i class="bi bi-play-fill"></i>Resume (step ${s.at + 1})</button>
         <button type="button" class="gt-btn ghost" data-tour-start="${id}"><i class="bi bi-arrow-counterclockwise"></i>Start over</button>`
      : `<button type="button" class="gt-btn primary" data-tour-start="${id}"><i class="bi bi-${s.done ? "arrow-repeat" : "play-fill"}"></i>${s.done ? "Take again" : "Start"}</button>`;
    const auto = t.steps.some(x => x.auto)
      ? `<button type="button" class="gt-btn auto" data-tour-start="${id}" data-tour-autoplay title="Watch every step being performed for you, one after another"><i class="bi bi-play-circle"></i>Auto-play</button>` : "";
    const autoG = auto ? autoPlayGroup(auto) : "";
    return `<article class="gt-tc is-${s.kind}" aria-labelledby="gtTc-${id}">
        <div class="gt-tc-top">
          <span class="gt-pk-ic"><i class="bi ${t.icon}" aria-hidden="true"></i></span>
          <div class="gt-tc-txt"><h3 id="gtTc-${id}">${esc(t.title)}</h3><p>${esc(t.summary)}</p></div>
        </div>
        <div class="gt-tc-meta"><span><i class="bi bi-clock"></i>About ${t.minutes} min</span><span><i class="bi bi-list-ol"></i>${s.n} steps</span>${badge}</div>
        <div class="gt-tc-prog"${s.kind === "new" ? " hidden" : ""}><div class="gt-tc-bar" role="progressbar" aria-label="Progress of this tour" aria-valuemin="0" aria-valuemax="${s.n}"
             aria-valuenow="${s.kind === "done" ? s.n : s.at}" aria-valuetext="${progTxt}"><span class="${s.kind}" style="width:${pct}%"></span></div>
          <span class="gt-tc-prog-lbl">${progTxt}</span></div>
        <div class="gt-tc-btns">${main}${autoG}</div>
      </article>`;
  }

  function renderPkPage(i, focusTab) {
    const p = ui.picker, n = PICKER_PAGES.length;
    pk.page = (i + n) % n;
    const page = PICKER_PAGES[pk.page];
    p.querySelectorAll(".gt-pk-tab").forEach((tb, k) => {
      const on = k === pk.page;
      tb.setAttribute("aria-selected", String(on)); tb.tabIndex = on ? 0 : -1;
      if (on && focusTab) tb.focus();
    });
    p.querySelectorAll(".gt-pk-dot").forEach((d, k) => { d.setAttribute("aria-current", k === pk.page ? "step" : "false"); });
    p.querySelector(".gt-pk-count").textContent = `Page ${pk.page + 1} of ${n}`;
    p.querySelector(".gt-pk-prev").disabled = pk.page === 0;
    p.querySelector(".gt-pk-next").disabled = pk.page === n - 1;
    const panel = p.querySelector(".gt-pk-panel");
    panel.setAttribute("aria-labelledby", "gtPkTab-" + page.id);
    const entries = pkTours(page.id);
    const subs = store.get(STORE_PK_SUB, {});
    let sel = entries.find(e => e.tour === subs[page.id]) || entries[0];
    const subBar = entries.length > 1 ? `<div class="gt-pk-subs" role="tablist" aria-label="${esc(page.label)} tours">${entries.map(e =>
        `<button type="button" role="tab" class="gt-pk-sub" id="gtPkSub-${e.tour}" aria-controls="gtPkCard" data-sub="${e.tour}"
           aria-selected="${e === sel}" tabindex="${e === sel ? 0 : -1}"><i class="bi ${TOURS[e.tour].icon}" aria-hidden="true"></i>${esc(e.subsection || TOURS[e.tour].title)}</button>`).join("")}</div>` : "";
    panel.innerHTML = `${page.lead ? `<p class="gt-pk-lead">${esc(page.lead)}</p>` : ""}${subBar}
      <div id="gtPkCard" ${entries.length > 1 ? `role="tabpanel" aria-labelledby="gtPkSub-${sel.tour}"` : ""}>${sel ? tourCard(sel.tour) : '<p class="gt-pk-lead">No tour on this page yet.</p>'}</div>`;
    panel.scrollTop = 0;
    panel.classList.remove("gt-pk-in"); void panel.offsetWidth; panel.classList.add("gt-pk-in");   // subtle fade / slide
  }
  function selectPkSub(id, focus) {
    const page = PICKER_PAGES[pk.page], subs = store.get(STORE_PK_SUB, {});
    subs[page.id] = id; store.set(STORE_PK_SUB, subs);
    const box = ui.picker.querySelector("#gtPkCard");
    ui.picker.querySelectorAll(".gt-pk-sub").forEach(b => { const on = b.dataset.sub === id; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
    box.setAttribute("aria-labelledby", "gtPkSub-" + id);
    box.innerHTML = tourCard(id);
    box.classList.remove("gt-pk-in"); void box.offsetWidth; box.classList.add("gt-pk-in");
  }
  // Arrow keys / Home / End move along a tab list (roving tabindex); returns the new index or -1
  function tabKey(e, count, cur) {
    const k = { ArrowRight: cur + 1, ArrowDown: cur + 1, ArrowLeft: cur - 1, ArrowUp: cur - 1, Home: 0, End: count - 1 }[e.key];
    if (k === undefined) return -1;
    e.preventDefault();
    return (k + count) % count;
  }

  // welcome: true opens it as the welcome window shown on the Explorer Dashboard (title, "Don't show this again")
  function openPicker(welcome) {
    welcome = welcome === true;
    if (!ui.picker) {
      const p = document.createElement("div");
      p.className = "gt-picker"; p.hidden = true;
      p.innerHTML = `<div class="gt-pk" role="dialog" aria-modal="true" aria-labelledby="gtPkTitle">
          <div class="gt-pk-head"><div style="flex:1">
            <h2 id="gtPkTitle">Guided tours</h2>
            <p class="gt-pk-intro"></p></div>
            <button type="button" class="gt-x" aria-label="Close"><i class="bi bi-x-lg"></i></button></div>
          <div class="gt-pk-nav" role="tablist" aria-label="Tour sections">${PICKER_PAGES.map((pg, k) =>
            `<button type="button" role="tab" class="gt-pk-tab" id="gtPkTab-${pg.id}" aria-controls="gtPkPanel" aria-label="${k + 1}. ${esc(pg.label)}" aria-selected="false" tabindex="-1" data-page="${k}">
               <span class="n">${k + 1}</span><i class="bi ${pg.icon}" aria-hidden="true"></i><span class="l">${esc(pg.label)}</span><span class="s">${esc(pg.short || pg.label)}</span></button>`).join("")}</div>
          <div class="gt-pk-panel" id="gtPkPanel" role="tabpanel" tabindex="0"></div>
          <div class="gt-pk-pager">
            <button type="button" class="gt-btn ghost gt-pk-prev"><i class="bi bi-chevron-left"></i><span>Previous</span></button>
            <div class="gt-pk-dots"><span class="gt-pk-dotrow">${PICKER_PAGES.map((pg, k) =>
              `<button type="button" class="gt-pk-dot" data-page="${k}" aria-label="Page ${k + 1}: ${esc(pg.label)}"></button>`).join("")}</span>
              <span class="gt-pk-count" aria-live="polite"></span></div>
            <button type="button" class="gt-btn ghost gt-pk-next"><span>Next</span><i class="bi bi-chevron-right"></i></button>
          </div>
          <div class="gt-pk-foot">
            <button type="button" class="gt-pk-guide"><i class="bi bi-book" aria-hidden="true"></i>Open the User Guide</button>
            <span class="gt-pk-wel">
              <label class="gt-pk-never"><input type="checkbox"> Don&rsquo;t show this again</label>
              <button type="button" class="gt-btn ghost gt-pk-later">Not now</button></span>
          </div></div>`;
      document.body.appendChild(p);
      p.addEventListener("click", e => {
        if (e.target === p || e.target.closest(".gt-x") || e.target.closest(".gt-pk-later")) { closePicker(); return; }
        if (e.target.closest(".gt-pk-guide")) {                 // the User Guide: chapters, videos, worked examples
          closePicker();
          if (!STANDALONE && typeof window.activateTab === "function") { window.activateTab("guide"); window.scrollTo({ top: 0 }); }
          else location.href = "/#guide";
          return;
        }
        const go = e.target.closest(".gt-pk-tab, .gt-pk-dot");
        if (go) { renderPkPage(+go.dataset.page); return; }
        if (e.target.closest(".gt-pk-prev")) { renderPkPage(pk.page - 1); return; }
        if (e.target.closest(".gt-pk-next")) { renderPkPage(pk.page + 1); return; }
        const sub = e.target.closest(".gt-pk-sub");
        if (sub) selectPkSub(sub.dataset.sub);
      });
      p.addEventListener("keydown", e => {
        if (e.key === "Escape") { closePicker(); return; }
        if (e.target.closest(".gt-pk-tab")) {
          const k = tabKey(e, PICKER_PAGES.length, pk.page);
          if (k >= 0) renderPkPage(k, true);
        } else if (e.target.closest(".gt-pk-sub")) {
          const subs = [...p.querySelectorAll(".gt-pk-sub")], cur = subs.indexOf(e.target.closest(".gt-pk-sub"));
          const k = tabKey(e, subs.length, cur);
          if (k >= 0) selectPkSub(subs[k].dataset.sub, true);
        }
      });
      ui.picker = p;
    }
    ui.picker.dataset.welcome = welcome ? "1" : "";
    ui.picker.querySelector("#gtPkTitle").textContent = welcome ? "Welcome to the INPACT Explorer" : "Guided tours";
    // Compact picker (13 Dec 2026): no intro for Guided tours; one short sentence in the welcome window
    const intro = ui.picker.querySelector(".gt-pk-intro");
    intro.textContent = welcome ? "Take a guided tour of the dashboard; reopen the tours anytime from Guided tours at the top right." : "";
    intro.hidden = !welcome;
    ui.picker.querySelector(".gt-pk-wel").hidden = !welcome;
    ui.picker.querySelector(".gt-pk-never input").checked = false;
    // First page: the one holding the tour in progress (the one started last if several), else page 1
    let page = 0;
    const last = store.get(STORE_LAST, null);
    const open = PICKER_TOURS.filter(e => TOURS[e.tour] && tourState(e.tour).kind === "progress");
    const cur = open.find(e => e.tour === last) || open[0];
    if (cur) {
      page = Math.max(0, PICKER_PAGES.findIndex(pg => pg.id === cur.page));
      if (cur.subsection) { const subs = store.get(STORE_PK_SUB, {}); subs[cur.page] = cur.tour; store.set(STORE_PK_SUB, subs); }
    }
    renderPkPage(page);
    ui.picker.hidden = false;
    const tab = ui.picker.querySelector('.gt-pk-tab[aria-selected="true"]'); if (tab) tab.focus();
  }
  function closePicker() {
    if (!ui.picker || ui.picker.hidden) return;
    if (ui.picker.dataset.welcome) {                           // remember the welcome window was seen
      const never = ui.picker.querySelector(".gt-pk-never input").checked;
      store.set(STORE_WELCOME, { last: Date.now(), never: never || !!store.get(STORE_WELCOME, {}).never });
      ui.picker.dataset.welcome = "";
    }
    ui.picker.hidden = true;
  }

  /* ---------- Welcome window: the guided tours, on the Explorer Dashboard ----------
     Shown on the first visit, then at most once every WELCOME_EVERY_DAYS days, unless the viewer
     ticked "Don't show this again". Not shown when the page opens on another section (a link). */
  function maybeWelcome() {
    if (STANDALONE || root.classList.contains("hdr-shrinkable")) return;
    if (location.hash && location.hash !== "#") return;
    const w = store.get(STORE_WELCOME, {});
    if (w.never) return;
    if (w.last && Date.now() - w.last < WELCOME_EVERY_DAYS * 864e5) return;
    setTimeout(() => {
      if (st.tour || root.classList.contains("hdr-shrinkable") || (ui.picker && !ui.picker.hidden)) return;
      openPicker(true);
    }, 1200);
  }

  /* ---------- Spatial Mapping: floating help button and first-visit prompt ---------- */
  function syncFab() {
    if (!ui.fab) return;
    const show = !st.tour && (STANDALONE || tabActive("mapping"));
    ui.fab.classList.toggle("on", show);
  }
  function hideNudge() { if (ui.nudge) ui.nudge.hidden = true; }
  function setupMappingHelp() {
    const fab = document.createElement("button");
    fab.type = "button"; fab.className = "gt-fab";
    fab.innerHTML = `<i class="bi bi-signpost-split"></i><span>Guided tour: time series</span>`;
    fab.title = "Start the step-by-step walkthrough of a Spatial Mapping time series";
    // The tour of the view or analysis now on: Air Quality in its view, Compare when its tab shows ON, otherwise Time series
    const fabTour = () => (!mapDoc() ? "mapping-timeseries" : ctx.pressed("#msAirQuality") ? "mapping-airquality"
      : ctx.pressed("#msTabCompare") ? "mapping-compare" : "mapping-timeseries");
    const FAB_NAME = { "mapping-airquality": "air quality", "mapping-compare": "compare", "mapping-timeseries": "time series" };
    const fabLabel = () => { const t = FAB_NAME[fabTour()]; const s = fab.querySelector("span"); if (s && s.textContent !== "Guided tour: " + t) s.textContent = "Guided tour: " + t; };
    setInterval(() => { if (fab.classList.contains("on")) fabLabel(); }, 1500);
    fab.addEventListener("click", () => { const id = fabTour(); start(id, resumeAt(id)); });
    document.body.appendChild(fab);
    ui.fab = fab;
    const pane = document.getElementById("tab-mapping");
    const onShow = () => {
      syncFab();
      if (st.tour || store.get(STORE_NUDGE, false) || !(STANDALONE || tabActive("mapping"))) return;
      store.set(STORE_NUDGE, true);
      setTimeout(() => {
        if (st.tour || !(STANDALONE || tabActive("mapping"))) return;
        const n = document.createElement("div");
        n.className = "gt-nudge"; n.setAttribute("role", "status");
        n.innerHTML = `<b>New to Spatial Mapping?</b><p>Take a short guided tour: it shows you, step by step, how to build an emission time series, style the map and export the results.</p>
          <div class="row"><button type="button" class="gt-btn primary" data-go="1"><i class="bi bi-play-fill"></i>Start the tour</button>
          <button type="button" class="gt-btn ghost" data-no="1">Not now</button></div>`;
        n.querySelector("[data-go]").addEventListener("click", () => { n.remove(); start("mapping-timeseries"); });
        n.querySelector("[data-no]").addEventListener("click", () => n.remove());
        document.body.appendChild(n);
        ui.nudge = n;
        setTimeout(() => n.isConnected && n.remove(), 20000);
      }, 2500);
    };
    if (pane) new MutationObserver(onShow).observe(pane, { attributes: true, attributeFilter: ["class"] });
    onShow();
  }
  const resumeAt = id => { const at = store.get(STORE_POS, {})[id] || 0; const n = TOURS[id] ? stepsOf(TOURS[id]).length : 0; return at > 0 && at < n - 1 ? at : 0; };

  /* ---------- User Guide: a tour's steps as text, with "Start here" links ---------- */
  function renderOutlines() {
    document.querySelectorAll("[data-tour-outline]").forEach(box => {
      const id = box.dataset.tourOutline, t = TOURS[id];
      if (!t) return;
      const steps = stepsOf(t);
      box.innerHTML = `<ol class="gt-ol">` + steps.map((s, i) => {
        if (s.id === "intro" || s.id === "finish") return "";
        const tmp = document.createElement("div"); tmp.innerHTML = s.text || "";
        const first = s.summary || (tmp.querySelector("p") || tmp).textContent.trim();
        return `<li><span><span class="ph">${esc(s.phase)}</span><b>${s.title}</b><span class="s">${esc(first)}</span></span>
          <button type="button" class="gt-link" data-tour-start="${id}" data-tour-step="${i}" title="Start the walkthrough at this step">Show me <i class="bi bi-arrow-right-short"></i></button></li>`;
      }).join("") + `</ol>`;
    });
  }

  /* ---------- Launchers ---------- */
  document.addEventListener("click", e => {
    const s = e.target.closest("[data-tour-start]");
    if (s) { e.preventDefault(); closePicker(); start(s.dataset.tourStart, +s.dataset.tourStep || 0, { autoplay: s.hasAttribute("data-tour-autoplay") }); return; }
    const p = e.target.closest("[data-tour-picker]");
    if (p) { e.preventDefault(); openPicker(); }
  });
  window.addEventListener("resize", () => { st.last = ""; });

  const api = { start, stop: () => stop(false), openPicker, tours: TOURS };
  window.inpactTour = api;

  function init() {
    syncDelays();                                  // the User Guide's Delay boxes show the saved value
    renderOutlines();
    setupMappingHelp();
    maybeWelcome();
    // Deep link: #tour/<id>
    const m = location.hash.match(/^#tour\/([\w-]+)/);
    if (m && TOURS[m[1]]) setTimeout(() => start(m[1]), 600);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
