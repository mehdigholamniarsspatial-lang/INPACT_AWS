/* Irish symbols for the policy city (city.js).
   App.CityShapes.mech: one symbol per policy type. Its top is always exactly at the height h it is given.
   App.CityShapes.sector: one small landmark per sector. Decoration only: its size carries no data. */
(function () {
  const WHITE = [255, 255, 255], BLACK = [6, 24, 30], CREAM = [250, 240, 214];
  const mix = (a, b, t) => a.map((c, i) => Math.round(c + (b[i] - c) * t));
  const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  /* env: { ctx, pr(x, y, z) -> [px, py, depth], view() -> { cy, sy, s }, wind() -> blade angle } */
  App.CityShapes = function ({ ctx, pr: project, view, wind }) {
    let big = null;                     // { x, y, k }: draws a landmark k times larger around its centre
    const pr = (x, y, z) => (big ? project(big.x + (x - big.x) * big.k, big.y + (y - big.y) * big.k, z * big.k) : project(x, y, z));
    let sink = null, lift = 0;          // faces kept for the mouse; extra light when hovered
    const area2 = (q) => q.reduce((t, p, i) => { const n = q[(i + 1) % q.length]; return t + p[0] * n[1] - n[0] * p[1]; }, 0);
    const path = (q) => { ctx.beginPath(); q.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
    const fill = (q, c, a) => { path(q); ctx.fillStyle = css(c, a); ctx.fill(); };
    const line = (pts, c, w, a) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.strokeStyle = css(c, a); ctx.lineWidth = w; ctx.stroke(); };
    const px = (k) => k * view().s * (big ? big.k : 1);     // a length in plots, in pixels

    /* a solid between two outlines (counter-clockwise from above); deco(at, i, len) paints on each visible side */
    function solid(lo, hi, z0, z1, col, o = {}) {
      const v = view(), n = lo.length, a = lo.map((p) => pr(p[0], p[1], z0)), b = hi.map((p) => pr(p[0], p[1], z1));
      const c0 = lift ? mix(col, WHITE, lift) : col;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, q = [a[i], a[j], b[j], b[i]];
        if (area2(q) >= 0) continue;    // facing away
        const dx = lo[j][0] - lo[i][0], dy = lo[j][1] - lo[i][1], len = Math.hypot(dx, dy) || 1, nx = dy / len, ny = -dx / len;
        // light from the front left of the viewer, so nothing goes black while the city turns
        const lam = -0.62 * (nx * v.cy - ny * v.sy) - 0.78 * (nx * v.sy + ny * v.cy);
        fill(q, lam > 0.5 ? mix(c0, WHITE, (lam - 0.5) * 0.3) : mix(c0, BLACK, (0.5 - lam) * 0.5));
        if (sink) sink.push(q);
        if (o.deco) o.deco((u, w) => {
          const x0 = lo[i][0] + dx * u, y0 = lo[i][1] + dy * u, x1 = hi[i][0] + (hi[j][0] - hi[i][0]) * u, y1 = hi[i][1] + (hi[j][1] - hi[i][1]) * u;
          return pr(x0 + (x1 - x0) * w, y0 + (y1 - y0) * w, z0 + (z1 - z0) * w);
        }, i, len);
      }
      if (o.top !== null) { fill(b, o.top || mix(c0, WHITE, 0.32)); if (sink) sink.push(b); }
    }
    const sq = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const box = (x, y, hx, hy, z0, z1, col, o) => { const r = sq(x - hx, x + hx, y - hy, y + hy); solid(r, r, z0, z1, col, o); };
    const ring = (x, y, r, n, rot = 0) => Array.from({ length: n }, (_, i) => { const t = rot + (i / n) * Math.PI * 2; return [x + r * Math.cos(t), y + r * Math.sin(t)]; });
    const drum = (x, y, r0, r1, z0, z1, col, o = {}) => solid(ring(x, y, r0, o.n || 14, o.rot), ring(x, y, Math.max(r1, 0.004), o.n || 14, o.rot), z0, z1, col, o);
    const pane = (at, u0, u1, w0, w1, c, a) => fill([at(u0, w0), at(u1, w0), at(u1, w1), at(u0, w1)], c, a);
    /* draw in a 100 x 100 square laid on a surface: o = top left, u = top right, v = bottom left */
    function decal(o, u, v, fn) {
      ctx.save(); ctx.transform((u[0] - o[0]) / 100, (u[1] - o[1]) / 100, (v[0] - o[0]) / 100, (v[1] - o[1]) / 100, o[0], o[1]); fn(); ctx.restore();
    }
    const euro = (c, size = 92) => { ctx.fillStyle = css(c); ctx.font = `700 ${size}px "Public Sans", "Segoe UI", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("€", 50, 54); };
    function harp(c, w) {               // a plain harp in a 100 x 100 square
      ctx.strokeStyle = css(c); ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.lineWidth = w * 0.35; ctx.beginPath();
      for (let k = 0; k < 7; k++) { const x = 30 + k * 7.5; ctx.moveTo(x, 20 + Math.abs(k - 3) * 1.5); ctx.lineTo(x, 83 - k * 7.5); }
      ctx.stroke();
      ctx.lineWidth = w; ctx.beginPath();
      ctx.moveTo(22, 10); ctx.bezierCurveTo(16, 40, 18, 66, 28, 94);                 // pillar
      ctx.lineTo(84, 32);                                                            // sound box
      ctx.bezierCurveTo(82, 6, 62, 30, 46, 16); ctx.bezierCurveTo(38, 8, 28, 6, 22, 10); // neck
      ctx.stroke();
    }
    /* parts that stand beside each other: far ones first */
    const parts = (list) => list.map((p) => [pr(p[0], p[1], 0)[2], p[2]]).sort((a, b) => b[0] - a[0]).forEach((p) => p[1]());
    const jit = (i, k) => (((i * 7919 + k * 104729) % 97) / 97 - 0.5);
    const layers = (h, t) => { const n = Math.max(1, Math.round(h / t)); return Array.from({ length: n }, (_, i) => [(h * i) / n, (h * (i + 1)) / n, i, i === n - 1]); };

    /* ------------------------------------------------------------ policy types */
    const mech = {
      // bundles of euro notes
      pricing(x, y, h, c) {
        layers(h, 0.27).forEach(([z0, z1, i, last]) => {
          const ox = x + jit(i, 1) * 0.06, oy = y + jit(i, 2) * 0.06, hx = 0.4, hy = 0.25;
          box(ox, oy, hx, hy, z0, z1, c, { top: mix(c, WHITE, 0.3), deco: (at, s) => {
            const long = s % 2 === 0;
            [0.25, 0.5, 0.75].forEach((w) => line([at(0, w), at(1, w)], mix(c, WHITE, 0.55), 0.7, 0.55));
            line([at(0, 0.02), at(1, 0.02)], mix(c, BLACK, 0.6), 1, 0.8);
            if (!long) return;
            pane(at, 0.34, 0.66, 0, 1, CREAM);
            if (px(z1 - z0) > 6) decal(at(0.38, 1), at(0.62, 1), at(0.38, 0), () => euro(mix(c, BLACK, 0.45), 88));
          } });
          if (last) {
            const q = (u, v) => pr(ox - hx + 2 * hx * u, oy + hy - 2 * hy * v, h);
            const f = [[0.05, 0.08], [0.95, 0.08], [0.95, 0.92], [0.05, 0.92]].map((p) => q(...p)); path(f); ctx.strokeStyle = css(mix(c, BLACK, 0.25)); ctx.lineWidth = 1; ctx.stroke();
            fill([q(0.34, 0), q(0.66, 0), q(0.66, 1), q(0.34, 1)], CREAM);
            decal(q(0.34, 0.1), q(0.66, 0.1), q(0.34, 0.9), () => euro(mix(c, BLACK, 0.45), 100));
          }
        });
      },
      // stacked euro coins; the Irish side carries a harp
      subsidies_finance(x, y, h, c) {
        layers(h, 0.13).forEach(([z0, z1, i, last]) => {
          const ox = x + jit(i, 3) * 0.05, oy = y + jit(i, 4) * 0.05, k = i % 2 ? mix(c, WHITE, 0.16) : mix(c, BLACK, 0.08);
          drum(ox, oy, 0.35, 0.35, z0, z1, k, { n: 16, top: last ? mix(c, WHITE, 0.25) : mix(k, BLACK, 0.12) });
          if (last) {
            fill(ring(ox, oy, 0.27, 18).map((p) => pr(p[0], p[1], h)), mix(c, WHITE, 0.62));
            decal(pr(ox - 0.22, oy + 0.22, h), pr(ox + 0.22, oy + 0.22, h), pr(ox - 0.22, oy - 0.22, h), () => harp(mix(c, BLACK, 0.45), 9));
          }
        });
      },
      // domed courthouse, after the Four Courts in Dublin
      framework(x, y, h, c) {
        const cap = Math.min(0.62, h * 0.4), body = h - cap, stone = mix(c, WHITE, 0.3), copper = [126, 190, 168];
        const base = Math.min(0.14, body * 0.25);
        box(x, y, 0.4, 0.4, 0, base, mix(c, WHITE, 0.12));
        const n = Math.max(1, Math.round((body - base) / 0.95)), t = (body - base) / n;
        for (let i = 0; i < n; i++) {
          const z = base + i * t, r = 0.34;
          drum(x, y, r, r, z, z + t * 0.86, mix(c, BLACK, 0.12), { n: 12, top: null, deco: (at) => pane(at, 0.28, 0.72, 0.03, 0.97, stone) });
          drum(x, y, r + 0.045, r + 0.045, z + t * 0.86, z + t, stone, { n: 12 });
        }
        [[0.31, 0.29, 0, 0.3], [0.29, 0.2, 0.3, 0.62], [0.2, 0.07, 0.62, 0.8], [0.06, 0.05, 0.8, 0.93], [0.05, 0, 0.93, 1]].forEach(([a, b, p, q]) => drum(x, y, a, b, body + cap * p, body + cap * q, copper, { n: 12 }));
      },
      // Georgian townhouse with a painted door
      standards(x, y, h, c, id) {
        const roof = Math.min(0.2, h * 0.22), body = h - roof, door = [[196, 62, 52], [236, 188, 60], [46, 138, 92], [240, 240, 236]][id % 4];
        const n = Math.max(1, Math.round(body / 0.36));
        box(x, y, 0.36, 0.32, 0, body, c, { top: mix(c, BLACK, 0.25), deco: (at, s, len) => {
          for (let i = 0; i < n; i++) {
            const w0 = i / n, dw = 1 / n;
            for (let k = 0; k < 3; k++) {
              const u = 0.1 + k * 0.3;
              if (i === 0 && k === 1) {
                pane(at, u - 0.03, u + 0.23, 0, dw * 0.82, CREAM); pane(at, u, u + 0.2, 0, dw * 0.6, door);
                fill([0, 0.25, 0.5, 0.75, 1].map((q) => at(u + 0.2 * q, dw * (0.63 + 0.15 * Math.sin(Math.PI * q)))), [255, 226, 150]);
              } else {
                pane(at, u, u + 0.2, w0 + dw * 0.22, w0 + dw * 0.8, [255, 236, 186], 0.9);
                line([at(u, w0 + dw * 0.51), at(u + 0.2, w0 + dw * 0.51)], mix(c, BLACK, 0.3), 0.8);
              }
            }
          }
          line([at(0, 0.995), at(1, 0.995)], CREAM, Math.max(1, px(0.03)));
        } });
        parts([-1, 1].map((k) => [x + k * 0.24, y, () => {
          box(x + k * 0.24, y, 0.09, 0.16, body, body + roof * 0.7, mix(c, BLACK, 0.1));
          parts([-1, 1].map((m) => [x + k * 0.24, y + m * 0.08, () => drum(x + k * 0.24, y + m * 0.08, 0.04, 0.035, body + roof * 0.7, h, [214, 120, 84], { n: 7 })]));
        }]));
      },
      // ogham stone: the oldest Irish inscriptions, cut along the edge of a standing stone
      obligations(x, y, h, c) {
        const k = Math.min(0.22, h * 0.25), lo = [[-0.3, -0.24], [0.32, -0.27], [0.28, 0.25], [-0.27, 0.27]], up = lo.map((p) => [p[0] * 0.78, p[1] * 0.8]);
        const at0 = (p) => p.map((q) => [x + q[0], y + q[1]]), tip = up.map((p) => [p[0] * 0.45 - 0.04, p[1] * 0.45]);
        const cut = mix(c, WHITE, 0.72), n = Math.max(1, Math.floor((h - k) / 0.085));
        solid(at0(lo), at0(up), 0, h - k, c, { deco: (at, s) => {
          for (let i = 1; i < n; i++) {
            if (i % 5 === 4) continue;  // letters are groups of strokes
            const w = i / n, L = [0.3, 0.16, 0.3, 0.22][Math.floor(i / 5) % 4];
            if (s === 0) line([at(1, w), at(1 - L, w + 0.012)], cut, Math.max(1, px(0.022)));
            if (s === 1) line([at(0, w), at(L * 0.8, w + 0.012)], cut, Math.max(1, px(0.022)));
            if (s === 2) line([at(1, w), at(1 - L, w + 0.012)], cut, Math.max(1, px(0.022)));
            if (s === 3) line([at(0, w), at(L * 0.8, w + 0.012)], cut, Math.max(1, px(0.022)));
          }
        } });
        solid(at0(up), at0(tip), h - k, h, c);
      },
      // stack of cut turf
      practice_regulation(x, y, h, c) {
        layers(h, 0.15).forEach(([z0, z1, i]) => {
          const k = 0.38 - Math.min(0.1, i * 0.012);
          parts([-1, 0, 1].map((m) => {
            const o = m * k * 0.67, along = i % 2, col = mix(c, m + jit(i, m + 5) > 0 ? WHITE : BLACK, 0.06 + Math.abs(jit(i, m + 9)) * 0.22);
            const cx = x + (along ? o : 0), cy = y + (along ? 0 : o);
            return [cx, cy, () => box(cx, cy, along ? k * 0.29 : k, along ? k : k * 0.29, z0, z1 - 0.012, col)];
          }));
        });
      },
      // wind turbine: the highest point the blades reach is h
      deployment_support(x, y, h, c) {
        const R = Math.min(0.55, h * 0.42), hub = h - R, w = Math.min(0.09, h * 0.1);
        drum(x, y, 0.3, 0.26, 0, Math.min(0.06, h * 0.1), mix(c, BLACK, 0.2));
        drum(x, y, w, w * 0.5, Math.min(0.06, h * 0.1), hub, mix(c, WHITE, 0.12), { n: 10 });
        const o = pr(x, y, hub), u = pr(x, y, hub + R), r = Math.hypot(u[0] - o[0], u[1] - o[1]);
        for (let k = 0; k < 3; k++) {
          const t = wind() + (k * Math.PI * 2) / 3, d = [Math.sin(t), -Math.cos(t)], e = [-d[1], d[0]];
          const p = (m, s) => [o[0] + d[0] * r * m + e[0] * r * s, o[1] + d[1] * r * m + e[1] * r * s];
          fill([p(0, 0.05), p(0.25, 0.13), p(1, 0.015), p(1, -0.015), p(0, -0.05)], mix(c, WHITE, 0.72));
        }
        ctx.beginPath(); ctx.arc(o[0], o[1], Math.max(1.5, r * 0.11), 0, 7); ctx.fillStyle = css(mix(c, WHITE, 0.3)); ctx.fill();
        if (sink) { const a = pr(x, y, 0), g = r * 0.75; sink.push([[a[0] - g, a[1]], [a[0] + g, a[1]], [a[0] + g, u[1]], [a[0] - g, u[1]]]); }
      },
      // fingerpost road sign
      information_voluntary(x, y, h, c) {
        const p = 0.045, n = Math.max(1, Math.min(4, Math.floor(h / 0.3))), t = Math.min(0.2, h * 0.34);
        drum(x, y, 0.14, 0.12, 0, Math.min(0.06, h * 0.12), mix(c, BLACK, 0.3), { n: 10 });
        const m = Math.max(2, Math.round(h / 0.16));
        for (let i = 0; i < m; i++) drum(x, y, p, p, (h * i) / m, (h * (i + 1)) / m, i % 2 ? [244, 244, 240] : mix(c, BLACK, 0.35), { n: 8 });
        for (let i = n - 1; i >= 0; i--) {
          const z1 = h - 0.04 * Math.min(1, h) - i * t * 1.25, z0 = z1 - t, dir = [1, 0, -1, 0][i], dy = [0, -1, 0, 1][i], L = 0.44, q = 0.03;
          if (z0 < 0.02) continue;
          const o = dir ? (dir > 0 ? sq(x, x + L, y - q, y + q) : sq(x - L, x, y - q, y + q)) : (dy > 0 ? sq(x - q, x + q, y, y + L) : sq(x - q, x + q, y - L, y));
          solid(o, o, z0, z1, mix(c, WHITE, 0.1), { deco: (at, s, len) => { if (len > 0.2) { pane(at, 0.04, 0.96, 0.1, 0.9, [248, 246, 240]); pane(at, 0.14, 0.82, 0.55, 0.72, mix(c, BLACK, 0.2)); pane(at, 0.14, 0.62, 0.26, 0.4, mix(c, BLACK, 0.05)); } } });
        }
        if (sink) { const a = pr(x, y, 0), u = pr(x, y, h), g = px(0.3); sink.push([[a[0] - g, a[1]], [a[0] + g, a[1]], [a[0] + g, u[1]], [a[0] - g, u[1]]]); }
      },
      // cairn: many small measures piled together
      mixed(x, y, h, c) {
        layers(h, 0.17).forEach(([z0, z1, i], _, all) => {
          const f = 1 - (i / all.length) * 0.55, r = 0.37 * f;
          drum(x + jit(i, 6) * 0.06, y + jit(i, 7) * 0.06, r, r * 0.84, z0, z1, mix(c, jit(i, 8) > 0 ? WHITE : BLACK, Math.abs(jit(i, 9)) * 0.45), { n: 7, rot: i });
        });
      },
    };

    /* ------------------------------------------------------------ sector landmarks: (centre x, centre y, width free) */
    function tram(x, y) {               // Luas
      const silver = [206, 208, 220], L = 0.3;
      [-0.1, 0.1].forEach((d) => line([pr(x - 1.05, y + d, 0), pr(x + 1.05, y + d, 0)], [190, 200, 205], 1.4, 0.8));
      parts([-1, 0, 1].map((k) => { const cx = x + k * (L * 2 + 0.03); return [cx, y, () => {
        box(cx, y, L, 0.15, 0.04, 0.42, silver, { deco: (at, s, len) => {
          pane(at, len < 0.4 ? 0.1 : 0.03, len < 0.4 ? 0.9 : 0.97, 0.45, 0.86, [34, 40, 62]);
          pane(at, 0, 1, 0.26, 0.36, [246, 196, 40]); pane(at, 0, 1, 0, 0.12, [92, 62, 128]);
          if (len > 0.4) [0.33, 0.66].forEach((u) => line([at(u, 0.05), at(u, 0.9)], [235, 236, 244], 1.2));
        } });
        if (!k) line([pr(cx - 0.12, y, 0.42), pr(cx, y, 0.52), pr(cx - 0.12, y, 0.6), pr(cx + 0.06, y, 0.6)], [220, 226, 230], 1.3);
      }]; }));
    }
    function bus(x, y) {                // double-decker
      box(x, y, 0.33, 0.13, 0.05, 0.62, [250, 200, 40], { deco: (at, s, len) => {
        const a = len < 0.4 ? 0.1 : 0.05;
        pane(at, a, 1 - a, 0.64, 0.88, [34, 48, 70]); pane(at, a, 1 - a, 0.28, 0.5, [34, 48, 70]); pane(at, 0, 1, 0, 0.16, [28, 84, 140]);
        if (len > 0.4) [0.2, 0.8].forEach((u) => { const p = at(u, 0.02); ctx.beginPath(); ctx.arc(p[0], p[1], px(0.055), 0, 7); ctx.fillStyle = "#14181C"; ctx.fill(); });
      } });
    }
    function cottage(x, y) {            // thatched cottage
      box(x, y, 0.5, 0.2, 0, 0.28, [248, 246, 238], { deco: (at, s) => {
        if (s % 2) return;
        pane(at, 0.44, 0.56, 0, 0.8, [190, 48, 44]); [0.16, 0.74].forEach((u) => { pane(at, u, u + 0.12, 0.32, 0.74, [70, 110, 140]); });
      } });
      const lo = sq(x - 0.56, x + 0.56, y - 0.26, y + 0.26), hi = [[x - 0.5, y], [x + 0.5, y], [x + 0.5, y], [x - 0.5, y]];
      solid(lo, hi, 0.27, 0.56, [214, 176, 96], { top: null, deco: (at, s) => { if (s % 2 === 0) for (let u = 0.06; u < 1; u += 0.08) line([at(u, 0.04), at(u, 0.96)], [150, 114, 54], 0.8, 0.6); } });
      parts([-1, 1].map((k) => [x + k * 0.42, y, () => box(x + k * 0.42, y, 0.06, 0.06, 0.5, 0.68, [240, 236, 226])]));
    }
    function chimneys(x, y) {           // the Poolbeg chimneys
      parts([-1, 1].map((k) => [x + k * 0.26, y + k * 0.1, () => {
        const cx = x + k * 0.26, cy = y + k * 0.1, H0 = 1.25, r = (z) => 0.1 - 0.035 * (z / H0);
        drum(cx, cy, r(0), r(0.75), 0, 0.75, [214, 206, 196], { n: 12 });
        for (let i = 0; i < 5; i++) drum(cx, cy, r(0.75 + i * 0.1), r(0.85 + i * 0.1), 0.75 + i * 0.1, 0.85 + i * 0.1, i % 2 ? [244, 242, 238] : [206, 52, 44], { n: 12 });
      }]).concat([[x, y - 0.2, () => box(x, y - 0.2, 0.42, 0.1, 0, 0.2, [150, 160, 166], { deco: (at) => pane(at, 0.08, 0.92, 0.45, 0.75, [255, 232, 170]) })]]));
    }
    function still(x, y) {              // copper pot still of a whiskey distillery
      const cu = [206, 122, 66];
      box(x, y, 0.24, 0.2, 0, 0.12, [146, 78, 62]);
      [[0.21, 0.24, 0.12, 0.24], [0.24, 0.17, 0.24, 0.36], [0.17, 0.06, 0.36, 0.46], [0.06, 0.045, 0.46, 0.76]].forEach(([a, b, p, q]) => drum(x, y, a, b, p, q, cu, { n: 14 }));
      line([pr(x, y, 0.75), pr(x + 0.14, y, 0.82), pr(x + 0.36, y, 0.6), pr(x + 0.38, y, 0.1)], cu, Math.max(2, px(0.05)));
    }
    function cow(x, y, d) {
      const w = [244, 242, 236], k = [34, 34, 38];
      parts([[-0.14, -0.05], [-0.14, 0.05], [0.14, -0.05], [0.14, 0.05]].map(([a, b]) => [x + a, y + b, () => box(x + a, y + b, 0.022, 0.022, 0, 0.16, w)]));
      const body = () => box(x, y, 0.19, 0.085, 0.14, 0.32, w, { top: k, deco: (at, s, len) => { if (len > 0.25) { pane(at, 0.08, 0.42, 0.3, 1, k); pane(at, 0.62, 0.9, 0.45, 1, k); } } });
      const head = () => { box(x + d * 0.25, y, 0.06, 0.05, 0.24, 0.38, k, { deco: (at, s, len) => { if (len < 0.11) pane(at, 0.35, 0.65, 0, 1, w); } }); };
      parts([[x, y, body], [x + d * 0.25, y, head]]);
    }
    function sheep(x, y) {
      box(x, y, 0.1, 0.065, 0.07, 0.2, [246, 242, 230]); box(x, y, 0.07, 0.045, 0.2, 0.225, [250, 247, 238]);
      box(x - 0.12, y, 0.035, 0.035, 0.12, 0.21, [40, 38, 40]);
    }
    function oak(x, y, k = 1) {
      drum(x, y, 0.055 * k, 0.035 * k, 0, 0.3 * k, [122, 84, 54], { n: 8 });
      [[0.12, 0.25, 0.24, 0.38], [0.25, 0.24, 0.38, 0.54], [0.24, 0.1, 0.54, 0.7]].forEach(([a, b, p, q], i) => drum(x, y, a * k, b * k, p * k, q * k, [58 + i * 14, 140 + i * 12, 78], { n: 9, rot: i }));
    }
    function bin(x, y, c) {             // wheelie bin
      solid(sq(x - 0.09, x + 0.09, y - 0.09, y + 0.09), sq(x - 0.12, x + 0.12, y - 0.12, y + 0.12), 0.03, 0.36, c);
      box(x, y, 0.13, 0.13, 0.36, 0.41, mix(c, WHITE, 0.14));
    }
    function cone99(x, y) {             // "99" ice cream: refrigeration
      drum(x, y, 0.03, 0.15, 0.02, 0.42, [222, 164, 88], { n: 12, deco: (at) => { line([at(0, 0.1), at(1, 0.9)], [160, 104, 44], 0.8); line([at(1, 0.1), at(0, 0.9)], [160, 104, 44], 0.8); } });
      [[0.17, 0.18, 0.42, 0.52], [0.18, 0.13, 0.52, 0.6], [0.14, 0.09, 0.6, 0.69], [0.09, 0.01, 0.69, 0.82]].forEach(([a, b, p, q]) => drum(x, y, a, b, p, q, [252, 248, 236], { n: 12 }));
      line([pr(x + 0.06, y, 0.58), pr(x + 0.2, y, 0.86)], [98, 58, 36], Math.max(3, px(0.07)));
    }
    function harpStatue(x, y) {
      box(x, y, 0.3, 0.16, 0, 0.1, [196, 200, 204]);
      const o = pr(x, y, 0.1), t = pr(x, y, 0.98), k = o[1] - t[1], w = k * 0.95;
      [[k * 0.03, [150, 104, 30]], [0, [240, 194, 84]]].forEach(([d, c]) => decal([o[0] - w * 0.52 + d, t[1]], [o[0] + w * 0.48 + d, t[1]], [o[0] - w * 0.52 + d, o[1]], () => harp(c, 8)));
    }
    const sector = {
      Transport: (x, y, w) => parts(w > 2.9 ? [[x - 0.45, y, () => tram(x - 0.45, y)], [x + 1.05, y, () => bus(x + 1.05, y)]] : [[x, y, () => tram(x, y)]]),
      Electricity: chimneys,
      Buildings: (x, y, w) => parts(w > 3 ? [[x - 0.8, y, () => cottage(x - 0.8, y)], [x + 0.8, y, () => cottage(x + 0.8, y)]] : [[x, y, () => cottage(x, y)]]),
      Industry: (x, y, w) => parts((w > 2 ? [-0.55, 0.45] : [0]).map((d) => [x + d, y, () => still(x + d, y)])),
      Agriculture: (x, y, w) => parts([[x - 0.3, y + 0.05, () => cow(x - 0.3, y + 0.05, -1)]].concat(w > 1.5 ? [[x + 0.35, y - 0.1, () => cow(x + 0.35, y - 0.1, 1)], [x + 0.05, y - 0.26, () => sheep(x + 0.05, y - 0.26)]] : [])),
      LULUCF: (x, y) => parts([[x - 0.2, y + 0.08, () => oak(x - 0.2, y + 0.08)], [x + 0.22, y - 0.1, () => oak(x + 0.22, y - 0.1, 0.8)]]),
      Waste: (x, y) => parts([[-0.29, [48, 140, 84]], [0, [134, 90, 56]], [0.29, [74, 82, 90]]].map(([d, c]) => [x + d, y, () => bin(x + d, y, c)])),
      "F-gases": cone99,
      "Cross-sectoral": harpStatue,
    };

    return {
      /* draws one policy symbol and returns its faces for the mouse */
      policy(m, x, y, h, c, o = {}) {
        sink = []; lift = o.hot ? 0.22 : 0; ctx.globalAlpha = o.alpha || 1;
        if (o.slab || h < 0.14 || !mech[m]) box(x, y, 0.36, 0.36, 0, h, c); else mech[m](x, y, h, c, o.id || 0);
        ctx.globalAlpha = 1; lift = 0; const f = sink; sink = null; return f;
      },
      has: (k) => !!sector[k],
      landmark(k, x, y, w) { big = { x, y, k: w < 1.5 ? 1.2 : 1.35 }; sector[k](x, y, w); big = null; },
    };
  };
  App.CityShapes.NAMES = {
    framework: "domed courthouse", pricing: "euro notes", standards: "Georgian house", obligations: "ogham stone", practice_regulation: "turf stack",
    deployment_support: "wind turbine", subsidies_finance: "euro coins", information_voluntary: "fingerpost sign", mixed: "stone cairn",
  };
})();
