/* Policy city: the third view of the Timeline page (timeline.js calls it).
   Every policy series is an Irish symbol for its type (city-shapes.js), every group (sector,
   mechanism ...) a district with a landmark for its sector, and the
   height is the chosen index in the chosen year, on one linear scale for all years.
   Drawn on a 2D canvas with its own small projection, so it needs no WebGL. The year, caption,
   colour key and height note are drawn on the canvas too, so saved images and videos carry them. */
(function () {
  const HMAX = 6.6;                      // height of the largest value, in plots
  const FOOT = 0.36;                    // half the width of a building
  const STRIP = 1.15;                   // front strip of a sector district, for its landmark
  const GAP = 1.5;                      // street between districts
  const VIEW0 = { yaw: -0.52, pitch: 0.56, zoom: 1 };
  const PLAY_MS = 1500;
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => a.map((c, i) => Math.round(c + (b[i] - c) * t));
  const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const WHITE = [255, 255, 255], BLACK = [6, 24, 30];

  /* api: { font(), onYear(y), onPick(series), tip(series, i), togglePlay(), stop() } */
  App.PolicyCity = function (api) {
    const root = document.createElement("div");
    root.className = "city";
    root.innerHTML = `
      <canvas class="city-cv" tabindex="0" role="img"></canvas>
      <div class="city-bar">
        <button type="button" data-act="play" class="main">▶ Play</button>
        <input type="range" min="2000" max="2023" step="1" aria-label="Year shown in the city">
        <button type="button" data-act="spin" aria-pressed="false" title="Turn the city slowly">Rotate</button>
        <button type="button" data-act="out" aria-label="Zoom out" title="Zoom out">−</button>
        <button type="button" data-act="in" aria-label="Zoom in" title="Zoom in">+</button>
        <button type="button" data-act="reset" title="Back to the first viewpoint">Reset view</button>
        <button type="button" data-act="png" title="Save the current picture as a PNG image">Save image</button>
        <button type="button" data-act="video" title="Record 2000 to 2023 as a video file">Save video</button>
        <button type="button" data-act="full" class="main" title="Full screen, with the city turning slowly. Press Esc to leave.">Present</button>
      </div>`;
    const cv = root.querySelector("canvas"), ctx = cv.getContext("2d");
    const btn = (a) => root.querySelector(`[data-act="${a}"]`), slider = root.querySelector("input");
    const cam = { ...VIEW0 };
    let W = 0, H = 0, blds = [], dists = [], ground = null, metric = null, year = 2015, playing = false;
    let spin = false, hover = null, raf = 0, last = 0, rec = null, maxV = 1;

    /* ------------------------------------------------------------ layout */
    function layout(groups) {
      const old = new Map(blds.map((b) => [b.s.slug, b.h]));
      const boxes = groups.map((g) => {
        const n = g.rows.length, cols = n === 4 ? 2 : Math.min(n, Math.ceil(Math.sqrt(1.4 * n)));
        return { g, cols, rows: Math.ceil(n / cols) + (shapes.has(g.key) ? STRIP : 0) };
      }).sort((a, b) => b.rows - a.rows || b.cols - a.cols);
      const area = boxes.reduce((t, b) => t + (b.cols + GAP) * (b.rows + GAP), 0);
      const target = Math.max(...boxes.map((b) => b.cols), Math.sqrt(area * 1.5));
      const shelves = [];
      boxes.forEach((b) => {
        let sh = shelves[shelves.length - 1];
        if (!sh || sh.w + GAP + b.cols > target) shelves.push((sh = { w: -GAP, items: [] }));
        sh.items.push(b); sh.w += GAP + b.cols;
      });
      // the row with the tallest district stands at the back, so it hides as little as possible
      const tall = (b) => b.g.rows.reduce((t, s) => t + Math.max(...s.years[metric.key].map((v) => v || 0)), 0) / b.g.rows.length;
      shelves.forEach((sh) => (sh.tall = Math.max(...sh.items.map(tall)), sh.deep = Math.max(...sh.items.map((b) => b.rows))));
      shelves.sort((a, b) => b.tall - a.tall);
      const back = shelves[0].items;    // and in the middle of it, clear of the year on the left and the key on the right
      const top = back.reduce((m, b) => (tall(b) > tall(m) ? b : m)); back.splice(back.indexOf(top), 1); back.splice(Math.ceil(back.length / 2), 0, top);
      const width = Math.max(...shelves.map((s) => s.w));
      const depth = shelves.reduce((t, s) => t + s.deep, 0) + GAP * (shelves.length - 1);
      blds = []; dists = [];
      let y = depth / 2;                // back row first
      shelves.forEach((sh) => {
        const gap = sh.items.length > 1 ? GAP + (width - sh.w) / (sh.items.length - 1) : 0;
        let x = sh.items.length > 1 ? -width / 2 : -sh.items[0].cols / 2;
        sh.items.forEach((b) => {
          dists.push({ key: b.g.key, label: b.g.label, color: rgb(b.g.color), x0: x, x1: x + b.cols, y0: y - b.rows, y1: y, mark: shapes.has(b.g.key) });
          b.g.rows.forEach((s, i) => blds.push({
            s, id: i, color: rgb(App.mechColor(s.mechanism)), h: old.get(s.slug) || 0, t: 0,
            x: x + (i % b.cols) + 0.5, y: y - Math.floor(i / b.cols) - 0.5,
          }));
          x += b.cols + gap;
        });
        y -= sh.deep + GAP;
      });
      const m = 0.9;
      ground = { x0: -width / 2 - m, x1: width / 2 + m, y0: -depth / 2 - m, y1: depth / 2 + m };
    }

    const ix = () => year - 2000;
    const status = (b) => b.s.years.status[ix()];
    const value = (b) => b.s.years[metric.key][ix()];
    function targets(snap) {
      blds.forEach((b) => {
        const v = value(b);
        b.t = status(b) === "pre_implementation" ? 0 : Math.max(0.05, ((v || 0) / maxV) * HMAX);
        if (snap || reduced()) b.h = b.t;
      });
    }

    /* ------------------------------------------------------------ projection */
    let P = {};
    function setup() {
      const R = Math.hypot(ground.x1 - ground.x0, ground.y1 - ground.y0) / 2;
      const sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
      const s = Math.min((W < 560 ? W * 0.8 : W * 0.95) / (2 * R), (H * 0.9) / (2 * R * sp + HMAX * cp * 0.8)) * 1.08 * cam.zoom;
      P = { s, sp, cp, cy: Math.cos(cam.yaw), sy: Math.sin(cam.yaw), D: R * 5, ox: W < 560 ? W * 0.54 : W / 2, oy: H * 0.56 + HMAX * cp * s * 0.2 };
    }
    function pr(x, y, z) {
      const a = x * P.cy - y * P.sy, b = x * P.sy + y * P.cy;
      const f = P.D / (P.D + b * P.cp - z * P.sp);
      return [P.ox + a * P.s * f, P.oy - (b * P.sp + z * P.cp) * P.s * f, b];
    }
    let wind = 0.35;
    const shapes = App.CityShapes({ ctx, pr, view: () => P, wind: () => wind });
    const poly = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
    const inside = (q, x, y) => {
      let c = false;
      for (let i = 0, j = q.length - 1; i < q.length; j = i++)
        if ((q[i][1] > y) !== (q[j][1] > y) && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) c = !c;
      return c;
    };
    const rect = (r, z = 0) => [pr(r.x0, r.y0, z), pr(r.x1, r.y0, z), pr(r.x1, r.y1, z), pr(r.x0, r.y1, z)];
    const plot = (b, k = FOOT) => ({ x0: b.x - k, x1: b.x + k, y0: b.y - k, y1: b.y + k });

    /* ------------------------------------------------------------ drawing */
    const isOecd = (b) => b.s.years.src[ix()] === "capmf_derived" && value(b) !== null;
    /* the pad under each symbol: pale = the height comes from an OECD score, gold ring = starts this year */
    function drawPad(b, now) {
      const q = rect(plot(b, 0.46)), on = b.h >= 0.01;
      poly(q);
      if (on) { ctx.fillStyle = isOecd(b) ? "rgba(255,240,196,.92)" : "rgba(8,30,38,.55)"; ctx.fill(); }
      ctx.strokeStyle = on ? "rgba(216,233,234,.35)" : "rgba(216,233,234,.28)"; ctx.lineWidth = 1;
      ctx.setLineDash(on && status(b) !== "post_expiry_residual" ? [] : [3, 3]); ctx.stroke(); ctx.setLineDash([]);
      if (b === hover || (on && b.s.start === year)) {
        ctx.strokeStyle = b === hover ? "#FFD98A" : `rgba(255,205,96,${reduced() ? 1 : 0.65 + 0.35 * Math.sin(now / 260)})`; ctx.lineWidth = 3; ctx.stroke();
      }
      b.faces = [q]; b.top = pr(b.x, b.y, b.h);
    }
    function drawBuilding(b) {
      if (b.h < 0.01) return;           // not started: only the empty plot
      const none = value(b) === null;
      b.faces.push(...shapes.policy(b.s.mechanism, b.x, b.y, b.h, none ? [150, 163, 168] : b.color,
        { slab: none, hot: b === hover, alpha: status(b) === "post_expiry_residual" ? 0.42 : 1, id: b.id }));
    }
    function text(t, x, y, size, o = {}) {
      ctx.font = `${o.w || 500} ${size}px ${o.serif ? '"Newsreader", Georgia, serif' : '"Public Sans", "Segoe UI", sans-serif'}`;
      ctx.textAlign = o.align || "left"; ctx.textBaseline = o.base || "alphabetic";
      ctx.fillStyle = o.color || "#EAF3F3"; ctx.fillText(t, x, y);
      return ctx.measureText(t).width;
    }
    function tag(t, x, y, size, o) {    // label on a dark pill
      ctx.font = `${o.w || 600} ${size}px "Public Sans", "Segoe UI", sans-serif`;
      const w = ctx.measureText(t).width + size * 1.1, h = size * 1.65;
      x = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, x));
      ctx.fillStyle = o.bg; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
      if (o.edge) { ctx.strokeStyle = o.edge; ctx.lineWidth = 1.2; ctx.stroke(); }
      text(t, x, y + 0.5, size, { w: o.w || 600, align: "center", base: "middle", color: o.color });
      return { x: x - w / 2, y: y - h / 2, w, h };
    }
    const fit = (t, max) => { if (ctx.measureText(t).width <= max) return t; while (t.length > 4 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1); return t.trimEnd() + "…"; };

    function draw(now) {
      setup();
      const fs = api.font() * Math.max(1, Math.min(1.7, W / 1150));
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#0A2029"); sky.addColorStop(0.6, "#114451"); sky.addColorStop(1, "#0D2F39");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      poly(rect(ground)); ctx.fillStyle = "#16353E"; ctx.fill(); ctx.strokeStyle = "rgba(216,233,234,.22)"; ctx.lineWidth = 1; ctx.stroke();
      dists.forEach((d) => {
        poly(rect({ x0: d.x0 - 0.12, x1: d.x1 + 0.12, y0: d.y0 - 0.12, y1: d.y1 + 0.12 }));
        ctx.fillStyle = css(mix([32, 72, 82], d.color, 0.28)); ctx.fill(); ctx.strokeStyle = css(mix(d.color, WHITE, 0.25), 0.9); ctx.lineWidth = 1.4; ctx.stroke();
        if (d.mark) { poly(rect({ x0: d.x0, x1: d.x1, y0: d.y0, y1: d.y0 + STRIP - 0.05 })); ctx.fillStyle = "rgba(6,24,30,.28)"; ctx.fill(); }
      });
      scale(fs);
      blds.forEach((b) => drawPad(b, now));
      const order = blds.map((b) => [pr(b.x, b.y, 0)[2], b]).sort((a, b) => b[0] - a[0]).map((e) => e[1]);
      [...order.map((b) => [pr(b.x, b.y, 0)[2], () => drawBuilding(b)]),
        ...dists.filter((d) => d.mark).map((d) => { const x = (d.x0 + d.x1) / 2, y = d.y0 + STRIP / 2; return [pr(x, y, 0)[2], () => shapes.landmark(d.key, x, y, d.x1 - d.x0)]; }),
      ].sort((a, b) => b[0] - a[0]).forEach((e) => e[1]());
      root._order = order;
      // district names, in the street on the viewer's side of each district
      dists.forEach((d) => {
        const cx = (d.x0 + d.x1) / 2, cy = (d.y0 + d.y1) / 2, o = 0.72;
        const p = [pr(cx, d.y0 - o, 0), pr(cx, d.y1 + o, 0), pr(d.x0 - o, cy, 0), pr(d.x1 + o, cy, 0)].sort((a, b) => a[2] - b[2])[0];
        tag(d.label, p[0], p[1], fs * 0.92, { bg: "rgba(8,30,38,.82)", edge: css(mix(d.color, WHITE, 0.25)), color: "#fff" });
      });
      callouts(fs); overlay(fs);
    }
    /* height ruler at the back corner that is furthest left on screen */
    function scale(fs) {
      const c = [[ground.x0, ground.y0], [ground.x1, ground.y0], [ground.x1, ground.y1], [ground.x0, ground.y1]]
        .map((q) => [...q, ...pr(q[0], q[1], 0)]).sort((a, b) => a[2] - b[2])[0];
      const a = pr(c[0], c[1], 0), b = pr(c[0], c[1], HMAX), step = maxV > 5 ? 2 : maxV > 0.6 ? 0.25 : 0.1;
      ctx.strokeStyle = "rgba(234,243,243,.75)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      for (let v = 0; v <= maxV + 1e-9; v += step) {
        const p = pr(c[0], c[1], (v / maxV) * HMAX); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + 7, p[1]);
        text(String(+v.toFixed(2)), p[0] + 11, p[1], fs * 0.82, { base: "middle", color: "rgba(234,243,243,.85)" });
      }
      ctx.stroke();
    }
    function callouts(fs) {
      const list = blds.filter((b) => b === hover || (b.s.start === year && b.h > 0.01)).sort((a, b) => (b === hover) - (a === hover) || b.h - a.h).slice(0, W < 700 ? 2 : 5);
      const used = [];
      list.sort((a, b) => a.top[1] - b.top[1]).forEach((b) => {
        const size = fs * 0.95, h = size * 1.65;
        ctx.font = `600 ${size}px "Public Sans", "Segoe UI", sans-serif`;
        const t = fit(b.s.name, 300), w = ctx.measureText(t).width + size * 1.1;
        let y = b.top[1] - 26;
        const edge = W > 820 && y < fs * 23 ? W - W * 0.018 - fs * 19.8 : W;   // keep off the key
        const x = Math.max(w / 2 + 4, Math.min(edge - w / 2 - 4, b.top[0]));
        const taken = () => used.some((u) => Math.abs(u.x - x) < (u.w + w) / 2 + 4 && Math.abs(u.y - y) < h + 3);
        for (let k = 0; k < 20 && taken(); k++) y -= h + 4;
        if (y < h) for (y = h; taken(); ) y += h + 4;     // no room left above: go down instead
        used.push({ x, y, w });
        ctx.strokeStyle = "rgba(255,217,138,.9)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(b.top[0], b.top[1]); ctx.lineTo(b.top[0], y); ctx.stroke();
        tag(t, x, y, size, { bg: "#FFF6E2", color: "#15252D", edge: "#E0A83F" });
      });
    }
    function overlay(fs) {
      const p = Math.max(14, W * 0.018), big = Math.min(110, Math.max(46, W * 0.075));
      text(String(year), p, p + big * 0.78, big, { serif: true, w: 600, color: "#fff" });
      const n = blds.filter((b) => status(b) === "active").length;
      const y = p + big * 0.78 + fs * 2.3;
      text(`${n} of ${blds.length} policy series active`, p, y, fs * 1.08, { w: 600, color: "#CFE4E5" });
      const st = blds.filter((b) => b.s.start === year).length;   // their names are on the buildings
      if (st) text(`${st} starting this year`, p, y + fs * 1.6, fs, { w: 700, color: "#FFD98A" });
      if (W > 820) {                    // colour key
        const ms = App.G.mechanismOrder.filter((m) => blds.some((b) => b.s.mechanism === m));
        ctx.fillStyle = "rgba(8,30,38,.62)"; ctx.beginPath(); ctx.roundRect(W - p - fs * 19.2, p - fs * 0.6, fs * 19.9, fs * (2.6 + ms.length * 2.05), 8); ctx.fill();
        let ky = p + fs; text("Type of policy", W - p, ky, fs, { w: 700, align: "right", color: "#CFE4E5" });
        ms.forEach((m) => {
          ky += fs * 2.05;
          const main = P;               // the same symbols, drawn small beside their names
          P = { s: fs * 1.55, sp: Math.sin(0.42), cp: Math.cos(0.42), cy: Math.cos(-0.5), sy: Math.sin(-0.5), D: 60, ox: W - p - fs * 0.8, oy: ky + fs * 0.25 };
          shapes.policy(m, 0, 0, 1, rgb(App.mechColor(m)));
          P = main;
          const w = text(App.CityShapes.NAMES[m] || "", W - p - fs * 2.1, ky, fs * 0.85, { align: "right", color: "rgba(234,243,243,.72)" });
          text(App.mechLabel(m), W - p - fs * 2.6 - w, ky, fs * 0.95, { align: "right", w: 600 });
        });
      }
      const note = [`Height: ${metric.label.toLowerCase().replace("oecd", "OECD")}, not emissions reductions.`, metric.key === "capmf" ? "Grey slabs: no matching OECD score. Faded: expired." : "Pale base: height from an OECD score. Dark base: assumed timing. Faded: expired."];
      if (W < 560) note.splice(1, 1, ...note[1].match(/[^.]+\./g).map((t) => t.trim()));   // one sentence per line on phones
      note.forEach((t, i) => text(t, p, H - p - (note.length - 1 - i) * fs * 1.4, fs * 0.92, { color: i ? "rgba(234,243,243,.75)" : "#fff", w: i ? 500 : 600 }));
    }

    /* ------------------------------------------------------------ loop */
    function tick(now) {
      raf = 0;
      if (!root.isConnected || !W) return;
      const dt = Math.min(60, now - (last || now)); last = now;
      let moving = false;
      blds.forEach((b) => { const d = b.t - b.h; if (Math.abs(d) > 0.004) { b.h += d * (1 - Math.exp(-dt / 230)); moving = true; } else b.h = b.t; });
      wind += dt * 0.0012;
      if (spin && !drag) cam.yaw += dt * 0.00009;
      draw(now);
      const pulse = !reduced() && blds.some((b) => b.s.start === year);
      if (moving || spin || pulse || rec) go(); else last = 0;
    }
    function go() { if (!raf) raf = requestAnimationFrame(tick); }

    function resize() {
      if (!root.isConnected) return;
      const r = cv.getBoundingClientRect(), k = Math.min(2, window.devicePixelRatio || 1);
      if (!r.width || rec) return;
      W = r.width; H = r.height; cv.width = Math.round(W * k); cv.height = Math.round(H * k); ctx.setTransform(k, 0, 0, k, 0, 0); go();
    }
    new ResizeObserver(resize).observe(cv);
    if (document.fonts) document.fonts.ready.then(go);

    /* ------------------------------------------------------------ interaction */
    let drag = null;
    const pick = (e) => {
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      return [...(root._order || [])].reverse().find((b) => (b.faces || []).some((q) => inside(q, x, y))) || null;
    };
    cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, moved: false }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", (e) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        if (drag.moved) { cam.yaw = drag.yaw - dx * 0.006; cam.pitch = Math.max(0.2, Math.min(1.35, drag.pitch + dy * 0.005)); App.hideTip(); go(); }
        return;
      }
      const b = pick(e);
      if (b !== hover) { hover = b; cv.style.cursor = b ? "pointer" : "grab"; go(); }
      if (b) App.showTip(api.tip(b.s, ix()), e); else App.hideTip();
    });
    const up = (e) => { const d = drag; drag = null; if (d && !d.moved && e.type === "pointerup") { const b = pick(e); if (b) { App.hideTip(); api.onPick(b.s); } } };
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    cv.addEventListener("pointerleave", () => { if (!drag) { hover = null; App.hideTip(); go(); } });
    const zoom = (f) => { cam.zoom = Math.max(0.6, Math.min(3, cam.zoom * f)); go(); };
    // the wheel scrolls the page as usual; it zooms only in full screen or with Ctrl
    cv.addEventListener("wheel", (e) => { if (!big && !e.ctrlKey) return; e.preventDefault(); zoom(e.deltaY < 0 ? 1.08 : 1 / 1.08); }, { passive: false });
    cv.addEventListener("keydown", (e) => {
      const k = { ArrowLeft: () => (cam.yaw -= 0.08), ArrowRight: () => (cam.yaw += 0.08), ArrowUp: () => (cam.pitch = Math.min(1.35, cam.pitch + 0.05)), ArrowDown: () => (cam.pitch = Math.max(0.2, cam.pitch - 0.05)), "+": () => zoom(1.1), "-": () => zoom(1 / 1.1), " ": () => api.togglePlay(), PageDown: () => api.onYear(year + 1), PageUp: () => api.onYear(year - 1) }[e.key];
      if (k) { e.preventDefault(); k(); go(); }
    });
    slider.addEventListener("input", () => { api.stop(); api.onYear(+slider.value); });
    const setSpin = (v) => { spin = v && !reduced(); btn("spin").setAttribute("aria-pressed", spin); last = 0; go(); };
    const save = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

    /* ------------------------------------------------------------ video: plays 2000-2023 once and saves it */
    const videoType = window.MediaRecorder && cv.captureStream && ["video/mp4;codecs=avc1.640028", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
    function record() {
      if (rec) { rec.cancelled = true; return rec.stop(); }
      api.stop();
      const chunks = [], mr = new MediaRecorder(cv.captureStream(30), { mimeType: videoType, videoBitsPerSecond: 8e6 }), was = spin;
      rec = mr; btn("video").textContent = "■ Stop recording"; api.onYear(2000); blds.forEach((b) => (b.h = 0)); setSpin(true);
      mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      let t = 0;
      mr.onstop = () => {
        clearInterval(t); rec = null; btn("video").textContent = "Save video"; setSpin(was); resize();
        if (!mr.cancelled) save(new Blob(chunks, { type: videoType }), `INPACT_policy_city_2000-2023.${videoType.includes("mp4") ? "mp4" : "webm"}`);
      };
      mr.start(500);
      t = setInterval(() => { if (year >= 2023) { clearInterval(t); setTimeout(() => mr.state !== "inactive" && mr.stop(), 2500); } else api.onYear(year + 1); }, PLAY_MS);
    }
    if (!videoType) btn("video").hidden = true;

    root.querySelector(".city-bar").addEventListener("click", (e) => {
      const a = (e.target.closest("button") || { dataset: {} }).dataset.act;
      if (!a || (rec && a !== "video")) return;
      ({ play: () => api.togglePlay(), spin: () => setSpin(!spin), in: () => zoom(1.15), out: () => zoom(1 / 1.15),
        reset: () => { Object.assign(cam, VIEW0); setSpin(false); go(); },
        png: () => { hover = null; draw(performance.now()); cv.toBlob((b) => save(b, `INPACT_policy_city_${year}.png`), "image/png"); },
        video: record,
        full: present })[a]();
    });
    // the tooltip and the policy panel must sit inside the full-screen element to be seen there
    const guests = ["tip", "drawer"].map((id) => document.getElementById(id)).map((el) => ({ el, home: el.parentNode }));
    let big = false;
    function enlarge(on) {
      if (on === big) return;
      big = on;
      guests.forEach((g) => (on ? root.appendChild(g.el) : g.home.appendChild(g.el)));
      btn("full").textContent = on ? "Exit" : "Present"; setSpin(on); setTimeout(resize, 60);
    }
    const fill = (on) => { root.classList.toggle("fill", on); document.documentElement.style.overflow = on ? "hidden" : ""; enlarge(on); };
    function present() {
      if (document.fullscreenElement === root) return document.exitFullscreen();
      if (big) return fill(false);
      // where full screen is refused or missing (some phones and embedded browsers), fill the page area instead
      if (!document.fullscreenEnabled || !root.requestFullscreen) return fill(true);
      root.requestFullscreen().catch(() => !big && fill(true));
      setTimeout(() => { if (!big) fill(true); }, 1200);   // some embedded browsers never answer the request
    }
    document.addEventListener("fullscreenchange", () => { const on = document.fullscreenElement === root; if (on) root.classList.remove("fill"); enlarge(on); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("fill")) fill(false); });

    return {
      show(el, groups, m, y) {
        if (root.parentNode !== el) { el.innerHTML = ""; el.appendChild(root); }
        const same = metric && metric.key === m.key;
        metric = m; year = y; slider.value = y; maxV = m.scale;
        layout(groups); targets(!same); label(); resize(); go();
      },
      year(y) { year = y; slider.value = y; targets(false); label(); go(); },
      playing(v) { playing = v; btn("play").textContent = v ? "❚❚ Pause" : "▶ Play"; },
      PLAY_MS,
    };
    function label() {
      cv.setAttribute("aria-label", `Policy city in ${year}: ${blds.filter((b) => status(b) === "active").length} of ${blds.length} policy series active, drawn as Irish symbols in ${dists.length} districts. Height shows ${metric.label.toLowerCase()}. The intensity grid gives the same values. Use the arrow keys to turn, the space bar to play.`);
    }
  };
})();
