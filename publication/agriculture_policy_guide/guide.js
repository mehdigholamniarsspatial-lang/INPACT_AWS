"use strict";
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const num = (v, d = 0) => (v < 0 && Number(v.toFixed(d)) !== 0 ? "−" : "") + Math.abs(v).toLocaleString("en-IE", {minimumFractionDigits: d, maximumFractionDigits: d});
const signed = (v, d = 0) => (Number(v.toFixed(d)) > 0 ? "+" : "") + num(v, d);
const BLUE = "#2a78d6", ORANGE = "#eb6834", AQUA = "#1baf7a", YELLOW = "#eda100", VIOLET = "#6250d6", RED = "#c4383a", INK = "#0b0b0b";
// Short everyday names; the official names are in the records
const SHORT = {P01: "Payments per animal", P02: "Milk quota increases", P03: "Nitrates derogation", P04: "End of milk quotas", P05: "Dairy equipment grants (TAMS)",
  M01: "REPS environment scheme", M02: "Nitrates Action Programme", M03: "Farm waste storage grants", M04: "AEOS environment scheme", M05: "Carbon Navigator and advice",
  M06: "Dairy assurance scheme", M07: "GLAS environment scheme", M08: "Suckler cow programmes", M09: "Chemical nitrogen limits", M10: "ACRES environment scheme",
  M11: "Beef and lamb assurance scheme", G01: "Food Harvest 2020", G02: "Food Wise 2025", G03: "Food Vision 2030", T01: "National emissions target"};
const GROUPS = [["P", "Policies that encourage growth", ORANGE], ["M", "Policies that can limit emissions", BLUE], ["G", "Growth strategies (no duty on farms)", "#a65a2e"], ["T", "Emissions target (no duty on farms)", "#5b6b78"]];
let D, items = {};

/* ---------- graphs ---------- */
function ticks(lo, hi, n = 5) {
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(10));
  return out;
}
/* Frame of every graph: title, unit, optional switch, legend, drawing, table of the numbers.
   views: {name: {title, unit, legend:[[name,color,type]], head:[...], rows:[[...]], draw(w) -> {svg, height, stops:[{x, y, html}]}}} */
function chart(id, views, first) {
  const fig = $(id), names = Object.keys(views);
  let view = views[first || names[0]], drawn, at = -1, now;
  fig.innerHTML = `<figcaption></figcaption>${names.length > 1 ? `<div class="seg" role="group" aria-label="Change the graph">${names.map(n => `<button type="button" aria-pressed="false">${esc(n)}</button>`).join("")}</div>` : ""}
<p class="unit"></p><ul class="legend"></ul><div class="plot"></div><div class="tip" hidden aria-live="polite"></div><p class="note say" role="status"></p><details class="nums"><summary>See the numbers</summary><div class="scroll" tabindex="0"></div></details>`;
  const plot = fig.querySelector(".plot"), tip = fig.querySelector(".tip"), cap = fig.querySelector("figcaption");
  const hide = () => { tip.hidden = true; at = -1; plot.querySelector(".cursor")?.setAttribute("visibility", "hidden"); };
  function show(i) {
    const s = drawn.stops[i]; if (!s) return;
    at = i; tip.innerHTML = s.html; tip.hidden = false;
    const c = plot.querySelector(".cursor");
    if (c) { c.setAttribute("visibility", "visible"); c.setAttribute("transform", `translate(${s.x},0)`); }
    const left = plot.offsetLeft + s.x, w = tip.offsetWidth;
    tip.style.left = Math.max(4, Math.min(fig.clientWidth - w - 4, left + (left > fig.clientWidth / 2 ? -w - 12 : 12))) + "px";
    tip.style.top = plot.offsetTop + (s.y ?? 14) + "px";
  }
  function draw() {
    const w = plot.clientWidth; if (!w) return;
    drawn = view.draw(w);
    plot.innerHTML = `<svg viewBox="0 0 ${w} ${drawn.height}" height="${drawn.height}" tabindex="0" role="img" aria-label="${esc(view.title)}. ${esc(view.unit)}. Use the left and right arrow keys to read the values.">${drawn.svg}</svg>`;
    const svg = plot.firstChild;
    const near = e => { const r = svg.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      let b = 0, best = 1e9; drawn.stops.forEach((s, i) => { const d = drawn.grid ? Math.hypot(s.x - x, s.y - y) : drawn.vertical ? Math.abs(s.y - y) : Math.abs(s.x - x); if (d < best) { best = d; b = i; } }); show(b); };
    svg.addEventListener("pointermove", near); svg.addEventListener("pointerdown", near);
    svg.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") hide(); });
    svg.addEventListener("blur", hide);
    svg.addEventListener("keydown", e => {
      const n = drawn.stops.length, k = {ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at < 0 ? n - 1 : at - 1, ArrowUp: at < 0 ? n - 1 : at - 1, Home: 0, End: n - 1}[e.key];
      if (e.key === "Escape") hide(); if (k === undefined) return;
      e.preventDefault(); show(Math.max(0, Math.min(n - 1, k)));
    });
  }
  function set(name) {
    now = name; view = views[name]; hide(); fig.querySelector(".say").textContent = view.say || ""; cap.textContent = view.title; fig.querySelector(".unit").textContent = view.unit;
    fig.querySelectorAll(".seg button").forEach(b => b.setAttribute("aria-pressed", b.textContent === name));
    fig.querySelector(".legend").innerHTML = view.legend.map(([n, c, t]) => `<li><i class="${t || ""}" style="background:${c}"></i>${esc(n)}</li>`).join("");
    fig.querySelector(".scroll").innerHTML = `<table><thead><tr>${view.head.map(h => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${view.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    draw();
  }
  fig.querySelectorAll(".seg button").forEach(b => b.addEventListener("click", () => set(b.textContent)));
  document.addEventListener("pointerdown", e => { if (!fig.contains(e.target)) hide(); });
  let last = 0; new ResizeObserver(() => { if (plot.clientWidth !== last) { last = plot.clientWidth; hide(); draw(); } }).observe(plot);
  set(first || names[0]);
  return next => { views = next; set(now); };
}
const tipRow = (name, value, color) => `<span><span>${color ? `<i style="background:${color}"></i>` : ""}${esc(name)}</span><strong>${value}</strong></span>`;

/* Lines or stacked areas over years. opt: series [{name,color,values,label}], stacked, dec, max, min, last (last year on the axis), marks, extra(x,y) */
function timeView(opt) {
  const Y = D.years, dec = opt.dec;
  const end = opt.last || 2024, total = opt.total, show = v => v == null ? "–" : num(v, dec);
  const line = (se, x, y) => Y.map((yr, i) => se.values[i] == null ? "" : `${i && se.values[i - 1] != null && !(se.gaps || []).includes(yr) ? "L" : "M"}${x(yr)} ${y(se.values[i])}`).join("");
  return {title: opt.title, unit: opt.unit, say: opt.say, legend: opt.legend || opt.series.map(s => [s.name, s.color, opt.stacked ? "" : "line"]),
    head: ["Year", ...opt.series.map(s => s.name), ...(total ? [total.name] : [])],
    rows: Y.map((y, i) => [y, ...opt.series.map(s => show(s.values[i])), ...(total ? [num(total.values[i], dec)] : [])]),
    draw(w) {
      const small = w < 520, h = small ? 270 : 330, L = 42, R = small ? 10 : opt.right || 20, T = 26, B = 28;
      const x = y => L + (y - 1990) / (end - 1990) * (w - L - R), y = v => T + (opt.max - v) / (opt.max - (opt.min || 0)) * (h - T - B);
      let s = ticks(opt.min || 0, opt.max).map(t => `<path d="M${L} ${y(t)}H${w - R}" stroke="#e4e3dc"/><text x="${L - 7}" y="${y(t) + 4}" text-anchor="end">${num(t, opt.tick || 0)}</text>`).join("");
      for (let yr = 1990; yr <= end; yr += small ? 10 : 5) s += `<text x="${x(yr)}" y="${h - 8}" text-anchor="${yr === 1990 ? "start" : yr === end ? "end" : "middle"}">${yr}</text>`;
      (opt.marks || []).forEach(([yr, name]) => { s += `<path d="M${x(yr)} ${T}V${h - B}" stroke="#898781" stroke-dasharray="2 4"/>` + (small ? "" : `<text x="${x(yr)}" y="${T - 9}" text-anchor="middle">${esc(name)}</text>`); });
      if (opt.stacked) {
        const base = Y.map(() => 0);
        opt.series.forEach(se => { const top = se.values.map((v, i) => base[i] + v);
          s += `<path d="M${Y.map((yr, i) => `${x(yr)} ${y(top[i])}`).join("L")}L${Y.map((yr, i) => `${x(yr)} ${y(base[i])}`).reverse().join("L")}Z" fill="${se.color}" stroke="#fcfcfb" stroke-width="1.5"/>`; top.forEach((v, i) => { base[i] = v; }); });
        if (total) s += `<path d="M${Y.map((yr, i) => `${x(yr)} ${y(total.values[i])}`).join("L")}" fill="none" stroke="${INK}" stroke-width="2"/>`;
      } else opt.series.forEach(se => { s += `<path d="${line(se, x, y)}" fill="none" stroke="${se.color}" stroke-width="${se.width || 2.5}" stroke-linejoin="round"${se.dash ? ` stroke-dasharray="${se.dash}"` : ""}/>`; });
      if (opt.extra) s += opt.extra(x, y, small, w);
      s += `<g class="cursor" visibility="hidden"><path d="M0 ${T}V${h - B}" stroke="${INK}" stroke-width="1"/></g>`;
      return {svg: s, height: h, stops: Y.map((yr, i) => ({x: x(yr), html: `<b>${yr}</b>` + (opt.stacked ? [...opt.series].reverse() : opt.series).map(se => tipRow(se.name, show(se.values[i]), se.color)).join("") + (total ? tipRow(total.name, num(total.values[i], dec)) : "")}))};
    }};
}
function graphs() {
  const Y = D.years, mt = D.total.map(v => v / 1000), at = y => mt[Y.indexOf(y)], goal = 0.75 * at(2018);
  const dot = (x, y, yr, v, dy, anchor = "middle") => `<circle cx="${x(yr)}" cy="${y(v)}" r="4.5" fill="${INK}" stroke="#fcfcfb" stroke-width="2"/><text class="strong" x="${x(yr)}" y="${y(v) + dy}" text-anchor="${anchor}">${num(v, 1)}</text>`;
  const goalLine = (x, y, small, w, short) => `<path d="M${x(2024)} ${y(at(2024))}L${x(2030)} ${y(goal)}" stroke="#0f5c4a" stroke-width="2.5" stroke-dasharray="6 5"/><circle cx="${x(2030)}" cy="${y(goal)}" r="5" fill="#0f5c4a"/><text class="strong" x="${x(2030)}" y="${y(goal) + 22}" text-anchor="end">${small || short ? "" : "2030 benchmark "}${num(goal, 1)}</text>`;
  const unit = "Million tonnes of CO₂ equivalent a year, 1990–2024";
  const total = {name: "All farm emissions", color: INK, values: mt};
  chart("c-intro", {a: timeView({title: "Farm emissions in Ireland, with a 2030 benchmark", unit: unit + ". The scale starts at 14.", series: [total], dec: 2, min: 14, max: 23, last: 2030,
    legend: [["Farm emissions", INK, "line"], ["Path to 75% of the 2018 level (illustration)", "#0f5c4a", "line"]],
    extra: (x, y, small) => goalLine(x, y, small) + dot(x, y, 1990, at(1990), -14, "start") + dot(x, y, 2011, at(2011), 24) + dot(x, y, 2021, at(2021), -13) + dot(x, y, 2024, at(2024), 5, "start").replace(`<text class="strong" x="${x(2024)}"`, `<text class="strong" x="${x(2024) + 10}"`)})});
  const src = Object.entries(D.sources).map(([name, v], i) => ({name, color: [BLUE, ORANGE, AQUA, YELLOW][i], values: v.map(a => a / 1000)}));
  const marks = [[2005, "Animal payments end"], [2015, "Milk quotas end"]];
  chart("c-emissions", {
    "By source": timeView({title: "Farm emissions by source", unit, series: src, stacked: true, total, dec: 2, max: 25, marks, last: 2030, extra: (x, y, small, w) => goalLine(x, y, small, w, true), legend: [...src.map(s => [s.name, s.color]), ["All farm emissions", INK, "line"], ["2030 benchmark (illustration)", "#0f5c4a", "line"]]}),
    "By gas": timeView({title: "Farm emissions by gas", unit, series: Object.entries(D.gases).map(([name, v], i) => ({name, color: [BLUE, ORANGE, YELLOW][i], values: v.map(a => a / 1000)})), stacked: true, total, dec: 2, max: 25, marks})});
  const turns = ["None", "One", "Two", "Three", "Four"], best = Math.min(...D.fits.map(f => f.bic));
  chart("c-breaks", Object.fromEntries(D.fits.map((f, i) => { const cut = [1990, ...f.breaks, 2025];
    return [turns[i], timeView({title: `Trend with ${["no turning point", "one turning point", "two turning points", "three turning points", "four turning points"][i]}`, unit: unit + ". The scale starts at 14.", dec: 2, min: 14, max: 23,
      series: [{name: "Farm emissions", color: "#898781", values: mt}, {name: "Fitted trend", color: VIOLET, width: 3.5, values: f.fit.map(v => v / 1000), gaps: f.breaks}], marks: f.breaks.map(b => [b, String(b)]),
      say: `BIC ${num(f.bic, 1)}. ${f.bic === best ? "This is the lowest value, so the study uses this model." : `The model with three turning points is better (${num(best, 1)}; lower is better).`}`,
      extra: (x, y, small) => f.slopes.map((s, k) => small && cut[k + 1] - cut[k] < 6 ? "" : `<text class="strong" x="${x((cut[k] + Math.min(2024, cut[k + 1])) / 2)}" y="${y(14.6)}" text-anchor="middle">${signed(s, small ? 1 : 2)}%${small || cut[k + 1] - cut[k] < 8 ? "" : " a year"}</text>`).join("")})]; })), "Three");
  const obj = Object.entries(D.objectives).map(([name, values], i) => ({name, color: [VIOLET, AQUA, YELLOW, RED][i], values}));
  chart("c-policy", {
    "Two indices": timeView({title: "The growth index and the mitigation index", unit: "Index value (no unit), 1990–2024", dec: 3, tick: 1, max: 0.8, marks,
      series: [{name: "Growth index (P)", color: ORANGE, values: D.P}, {name: "Mitigation index (M)", color: BLUE, values: D.M}]}),
    "Inside the mitigation index": timeView({title: "What the mitigation index is made of, by main aim of each policy", unit: "Index value (no unit), 1990–2024", dec: 3, tick: 1, max: 0.8, stacked: true, series: obj, total: {name: "Mitigation index (M)", values: D.M}}),
    "Inside the growth index": timeView({title: "What the growth index is made of, by policy", unit: "Index value (no unit), 1990–2024", dec: 3, tick: 1, max: 0.4, stacked: true, total: {name: "Growth index (P)", values: D.P},
      series: D.policies.filter(p => p.id[0] === "P").map((p, i) => ({name: SHORT[p.id], color: [ORANGE, YELLOW, AQUA, BLUE, VIOLET][i], values: p.x}))})});
  chart("c-rules", rules());
  drivers(); link(); build();
}
/* The indices again under other scoring rules (Supplementary Table S1.10) */
function rules() {
  const index = (g, f) => D.years.map(y => D.policies.filter(p => p.id[0] === g).reduce((a, p) => a + (p.I[y] ? f(p, p.I[y], p.e[y]) : 0), 0));
  const R = {"Study rules": [(p, I, e) => I * p.s * e * p.B * p.w, "The rules used in the study."], "Equal force": [(p, I, e) => I * p.s * e * p.w, "Every policy gets the same legal force (B = 1)."],
    "Full reach": [(p, I) => I * p.s * p.B * p.w, "Every policy reaches all farms in its scope (e = 1)."], "Without nitrates programme": [(p, I, e) => p.id === "M02" ? 0 : I * p.s * e * p.B * p.w, "The Nitrates Action Programme is left out of M."]};
  return Object.fromEntries(Object.entries(R).map(([name, [f, why]]) => { const P = index("P", f), M = index("M", f);
    return [name, timeView({title: "The two indices: " + name.toLowerCase(), unit: "Index value (no unit), 1990–2024. All views use the same scale.", dec: 3, tick: 1, max: 1.4, say: `${why} In 2024: P = ${num(P[34], 2)}, M = ${num(M[34], 2)}.`,
      series: [{name: "Growth index (P)", color: ORANGE, values: P}, {name: "Mitigation index (M)", color: BLUE, values: M}]})]; }));
}
/* Step 2: a score as five bars, one per question */
function build() {
  const pol = $("b2-policy"), yr = $("b2-year"), find = () => D.policies.find(p => p.id === pol.value);
  pol.innerHTML = opts(D.policies.filter(p => "PM".includes(p.id[0])).map(p => [p.id, `${p.id} ${SHORT[p.id]}`])); pol.value = "P03";
  const years = keep => { const p = find(), ys = Object.keys(p.I).filter(y => p.I[y]); yr.innerHTML = opts(ys.map(y => [y, y])); yr.value = ys.includes(keep) ? keep : ys[ys.length - 1]; };
  const view = () => { const p = find(), y = yr.value, color = p.id[0] === "P" ? ORANGE : BLUE; let v = 1;
    const rows = [["Is it running?", "I", p.I[y]], ["How much of farm emissions does it cover?", "s", p.s], ["How many farms does it reach?", "e", p.e[y]], ["How strong is it?", "B", p.B], ["Content weight", "w", p.w]].map(([q, k, f]) => ({q, k, f, v: v *= f}));
    return {a: {title: `${p.name}, ${y}`, unit: "What is left after each question. 1 would be a full-strength policy that covers all farm emissions.", legend: [], head: ["Question", "Symbol", "Value", "Result so far"], rows: rows.map(r => [r.q, r.k, num(r.f, 3), num(r.v, 3)]),
      say: `Score = ${rows.map(r => num(r.f, 3).replace(/\.?0+$/, "")).join(" × ")} = ${num(v, 3)}.`,
      draw(w) { const T = 4, H = 50, h = T + H * rows.length, W = w - 64;
        const s = rows.map((r, i) => `<text x="0" y="${T + i * H + 14}">${esc(r.q)} <tspan class="strong">${r.k} = ${num(r.f, 3)}</tspan></text><rect x="0" y="${T + i * H + 21}" width="${W}" height="16" rx="4" fill="#efeee8"/><rect x="0" y="${T + i * H + 21}" width="${Math.max(1.5, r.v * W)}" height="16" rx="4" fill="${color}" opacity="${i === rows.length - 1 ? 1 : .55}"/><text class="strong" x="${W + 8}" y="${T + i * H + 34}">${num(r.v, 3)}</text>`).join("");
        return {svg: s, height: h, vertical: true, stops: rows.map((r, i) => ({x: Math.min(W, r.v * W), y: T + i * H + 26, html: `<b>${esc(r.q)}</b>${tipRow("Value", num(r.f, 3))}${tipRow("Result so far", num(r.v, 3))}`}))}; }}}; };
  years("2023"); const update = chart("c-build", view());
  pol.addEventListener("change", () => { years(yr.value); update(view()); }); yr.addEventListener("change", () => update(view()));
}
const FACT = [["activity", "Herd size and nitrogen", BLUE], ["productivity", "Milk yield per cow", ORANGE], ["intensity", "Emissions per unit", AQUA], ["other", "Other", YELLOW]];
function drivers() {
  const make = (title, unit, data, first, label) => ({title, unit, legend: [...FACT.map(f => [f[1], f[2]]), ["Total change", INK, "dia"]],
    head: [first, ...FACT.map(f => f[1]), "Total change"], rows: data.map(d => [d.name, ...FACT.map(f => signed(d[f[0]])), signed(d.net)]),
    draw(w) {
      const small = w < 520, h = 340, L = 52, R = 6, T = 12, B = label ? 44 : 28, n = data.length, bw = (w - L - R) / n;
      const pos = d => FACT.reduce((a, f) => a + Math.max(0, d[f[0]]), 0), neg = d => FACT.reduce((a, f) => a + Math.min(0, d[f[0]]), 0);
      const hi = Math.max(...data.map(pos)) * 1.08, lo = Math.min(...data.map(neg)) * 1.12, y = v => T + (hi - v) / (hi - lo) * (h - T - B);
      let s = ticks(lo, hi).map(t => `<path d="M${L} ${y(t)}H${w - R}" stroke="${t ? "#e4e3dc" : "#898781"}"/><text x="${L - 7}" y="${y(t) + 4}" text-anchor="end">${signed(t)}</text>`).join("");
      data.forEach((d, i) => { const cx = L + bw * (i + .5), b = Math.min(60, bw * .72); let up = 0, dn = 0;
        FACT.forEach(f => { const v = d[f[0]], a = v > 0 ? up : dn, c = a + v; if (v > 0) up = c; else dn = c;
          s += `<rect x="${cx - b / 2}" y="${y(Math.max(a, c))}" width="${b}" height="${Math.max(.5, Math.abs(y(a) - y(c)))}" fill="${f[2]}" stroke="#fcfcfb" stroke-width="${label ? 2 : 1}"/>`; });
        const r = label ? 6 : 4; s += `<path d="M${cx} ${y(d.net) - r}l${r} ${r}l${-r} ${r}l${-r} ${-r}z" fill="${INK}" stroke="#fcfcfb" stroke-width="1.5"/>`;
        if (label) s += `<text class="strong" x="${cx}" y="${h - 25}" text-anchor="middle">${small ? d.name.slice(0, 5) : d.name}</text>${small ? `<text class="strong" x="${cx}" y="${h - 9}" text-anchor="middle">${d.name.slice(5)}</text>` : bw < 135 ? "" : `<text x="${cx}" y="${h - 8}" text-anchor="middle">${esc(d.sub)}</text>`}`;
        else if ((d.year % (small ? 10 : 5)) === 0) s += `<text x="${cx}" y="${h - 8}" text-anchor="middle">${d.year}</text>`; });
      return {svg: s, height: h, stops: data.map((d, i) => ({x: L + bw * (i + .5), html: `<b>${d.name}${d.sub ? "<br>" + esc(d.sub) : ""}</b>` + FACT.map(f => tipRow(f[1], signed(d[f[0]]), f[2])).join("") + tipRow("Total change", signed(d.net))}))};
    }});
  const SUB = {A: "Animal payments", B: "After payments end", C: "Quotas grow", D: "Quotas end", E: "Emissions ceiling"};
  const unit = "Thousand tonnes of CO₂ equivalent. Above zero adds to emissions, below zero cuts them.";
  chart("c-drivers", {"By period": make("What added to or cut farm emissions in each period", unit, D.phases.map(p => ({...p, name: p.years.replace("-", "–"), sub: SUB[p.id], net: p.net_change})), "Period", true),
    "Year by year": make("What added to or cut farm emissions in each year", unit, D.annual.map(a => ({...a, name: String(a.year), net: a.activity + a.productivity + a.intensity + a.other})), "Year", false)});
  // dairy, 1992 = 100
  const at = D.years.indexOf(1992), idx = f => D.years.map((y, i) => i < at || D.herd[i] == null || D.milk[i] == null || f(i) == null ? null : f(i) / f(at) * 100), E = i => D.dairy[i];
  const lines = [["Total dairy methane", INK, E], ["Number of dairy cows", BLUE, i => D.herd[i]], ["Milk per cow", ORANGE, i => D.milk[i] / D.herd[i]], ["Methane per cow", VIOLET, i => E(i) == null ? null : E(i) / D.herd[i]], ["Methane per litre of milk", AQUA, i => E(i) == null ? null : E(i) / D.milk[i]]].map(([name, color, f]) => ({name, color, values: idx(f), width: name[0] === "T" ? 3.5 : 2.5}));
  chart("c-dairy", {a: timeView({title: "Dairy since 1992: cows, milk and methane", unit: "Index, 1992 = 100. The scale starts at 70. Methane figures end in 2023.", dec: 1, min: 70, max: 150, series: lines, marks: [[2005, "New way of counting cows"], [2015, "Milk quotas end"]]})});
  // share cancelled in every window of at least three changes within 2012–2023
  const cells = []; for (let a = 2012; a <= 2020; a++) for (let b = a + 3; b <= 2023; b++) { const s = D.annual.filter(d => d.year > a && d.year <= b), t = k => s.reduce((n, d) => n + d[k], 0), g = t("activity") + t("productivity"); cells.push({a, b, g, i: t("intensity"), io: g > 0 ? -t("intensity") / g : null}); }
  const BIN = [[.25, "#d9ece4", "Below 0.25"], [.5, "#9fd0bc", "0.25 to 0.5"], [1, "#4a9d80", "0.5 to 1"], [1e9, "#0f5c4a", "1 or more"]], bin = v => v == null ? ["", "#e4e3dc"] : BIN.find(x => v < x[0]);
  chart("c-windows", {a: {title: "Share of growth cancelled by efficiency, for every period", unit: "Each square is one period of three years or more between 2012 and 2023. The outlined square is 2014–2021.",
    legend: [...BIN.map(x => [x[2], x[1]]), ["No growth to cancel", "#e4e3dc"]], head: ["From", "To", "Growth (thousand tonnes)", "Change from emissions per unit", "Share cancelled"], rows: cells.map(c => [c.a, c.b, signed(c.g), signed(c.i), c.io == null ? "–" : num(c.io, 2)]),
    draw(w) { const L = 48, T = 22, cw = (Math.min(w, 760) - L) / 9, ch = 32, h = T + ch * 9 + 26, X = c => L + (c.b - 2015) * cw, Y = c => T + (c.a - 2012) * ch;
      let s = `<text x="0" y="12">From</text>`; for (let k = 0; k < 9; k++) s += `<text x="${L - 8}" y="${T + k * ch + 21}" text-anchor="end">${2012 + k}</text><text x="${L + (k + .5) * cw}" y="${h - 8}" text-anchor="middle">${w < 520 ? "’" + String(2015 + k).slice(2) : 2015 + k}</text>`;
      s += `<text x="0" y="${h - 8}">To</text>` + cells.map(c => { const [, f] = bin(c.io), me = c.a === 2014 && c.b === 2021; return `<rect x="${X(c) + 1}" y="${Y(c) + 1}" width="${cw - 2}" height="${ch - 2}" rx="4" fill="${f}"${me ? ` stroke="${INK}" stroke-width="2.5"` : ""}/><text class="strong" x="${X(c) + cw / 2}" y="${Y(c) + 21}" text-anchor="middle"${c.io >= 1 ? ' style="fill:#fff"' : ""}>${c.io == null ? "–" : num(c.io, w < 520 ? 1 : 2)}</text>`; }).join("");
      return {svg: s, height: h, grid: true, stops: cells.map(c => ({x: X(c) + cw / 2, y: Y(c) + ch, html: `<b>${c.a}–${c.b}</b>${tipRow("Growth", signed(c.g))}${tipRow("Emissions per unit", signed(c.i))}${tipRow("Share cancelled", c.io == null ? "not defined" : num(c.io, 2))}`}))}; }}});
}
function link() { // same-year coefficients and 90% intervals of Table S4.8, as % per 0.1 of the index
  const pct = b => (Math.exp(b / 10) - 1) * 100;
  const rows = [["Growth index (P)", ORANGE, 0.189, 0.118, 0.308, "Not proven: the test set in advance was not met"], ["Mitigation index (M)", BLUE, 0.054, -0.019, 0.130, "Cannot tell: the range includes zero"]];
  const RUN = {"baseline": "Study model", "no deterministic trend": "No trend", "fixed lags ARDL(1,1,1)": "More lags", "equal instrument force (B = 1)": "Equal force", "drop Nitrates Action Programme from M": "No nitrates programme", "NAP weighted by climate relevance 0.5": "Half nitrates programme", "strategies added to P (P + G)": "Strategies added to P",
    "quota abolition B = 0.75": "End of quotas: force 0.75", "SDAS B = 0.50": "Dairy scheme: force 0.5", "target signal T assigned to M": "Target added to M", "symmetric signals (G to P and T to M)": "Strategies and target added", "information instruments excluded (M05, M06, M11)": "No information policies", "M08 assigned to P (herd-retention reading)": "Suckler schemes in P",
    "legal-scope eligibility (e = 1)": "Full reach", "extended controls (GNI*, 2018, 2022 dummies)": "More controls", "milk-to-feed price ratio as control": "Milk-to-feed price", "static model (p = 0)": "No last-year emissions", "pre-ceiling sample (to 2021)": "Data to 2021", "CH4-only outcome": "Methane only", "N2O-only outcome": "Nitrous oxide only", "first differences (static)": "Yearly changes"};
  const runs = D.runs.map(([v, p, m]) => ({name: RUN[v] || "Without " + SHORT[v.match(/P0\d/)[0]].replace(" (TAMS)", "").replace(/^\w/, c => c.toLowerCase()), full: v, p, m}));
  const runView = {title: "The same link in 26 versions of the model", unit: "Steady-state multiplier θ. Zero means no link. The top row is the study’s own model.", legend: [["Growth index (P)", ORANGE], ["Mitigation index (M)", BLUE]], say: "The growth link stays above zero in every version, from 0.13 to 1.62, so its direction is stable and its size is not. The mitigation link changes sign.",
    head: ["Version", "Growth index", "Mitigation index"], rows: runs.map(r => [r.name, num(r.p, 2), num(r.m, 2)]),
    draw(w) { const small = w < 520, L = small ? 150 : 210, x = v => L + 8 + (v + 1) / 2.75 * (w - L - 20), H = 21, T = 8, h = T + H * runs.length + 28;
      const s = [-1, -.5, 0, .5, 1, 1.5].map(t => `<path d="M${x(t)} ${T}V${h - 26}" stroke="${t ? "#e4e3dc" : INK}"/><text x="${x(t)}" y="${h - 8}" text-anchor="middle">${t ? num(t, 1) : 0}</text>`).join("") + runs.map((r, i) => { const y = T + H * (i + .5); return `<text x="${L - 6}" y="${y + 4}" text-anchor="end"${i ? "" : ' class="strong"'}${small ? ' style="font-size:11.5px"' : ""}>${esc(r.name)}</text><circle cx="${x(r.m)}" cy="${y}" r="5" fill="${BLUE}" stroke="#fcfcfb" stroke-width="1.5"/><circle cx="${x(r.p)}" cy="${y}" r="5" fill="${ORANGE}" stroke="#fcfcfb" stroke-width="1.5"/>`; }).join("");
      return {svg: s, height: h, vertical: true, stops: runs.map((r, i) => ({x: x(r.p), y: T + H * (i + .5), html: `<b>${esc(r.name)}</b>${tipRow("Growth index (P)", num(r.p, 2), ORANGE)}${tipRow("Mitigation index (M)", num(r.m, 2), BLUE)}`}))}; }};
  const from97 = v => D.years.map(y => { const i = D.model.years.indexOf(y); return i < 0 ? null : v[i] / 1000; });
  const fitView = timeView({title: "Emissions and the model’s estimate for each year", unit: "Million tonnes of CO₂ equivalent, 1997–2024. The scale starts at 17.", dec: 2, min: 17, max: 22, series: [{name: "Farm emissions", color: INK, values: from97(D.model.observed)}, {name: "Model estimate", color: VIOLET, dash: "6 4", values: from97(D.model.fitted)}],
    say: "The model follows emissions closely, mostly because it uses last year’s emissions and prices. A close fit is not proof that policies caused the changes."});
  const pw = D.power.map(([t, p]) => ({t, e: (1 - Math.exp(-t * D.dM)) * 100, p: p * 100})).filter(d => d.t <= .75);
  const powerView = {title: "How large must a mitigation effect be to be noticed?", unit: "Chance of finding the effect, by its true size (cut in emissions over the rise of M from 2000 to 2024)", legend: [["Chance of finding the effect", BLUE, "line"], ["Usual goal: 80%", "#898781", "line"]], say: "An effect that cuts emissions by about 6% would be found in only about one case in four. Only effects of about 21% or more reach the usual goal.",
    head: ["True cut in emissions (%)", "Chance of finding it (%)"], rows: pw.map(d => [num(d.e, 1), num(d.p, 0)]),
    draw(w) { const L = 46, R = 14, T = 12, h = 280, B = 44, x = v => L + v / 42 * (w - L - R), y = v => T + (100 - v) / 100 * (h - T - B);
      const s = [0, 20, 40, 60, 80, 100].map(t => `<path d="M${L} ${y(t)}H${w - R}" stroke="${t === 80 ? "#898781" : "#e4e3dc"}"${t === 80 ? ' stroke-dasharray="5 4" stroke-width="2"' : ""}/><text x="${L - 7}" y="${y(t) + 4}" text-anchor="end">${t}%</text>`).join("") + [0, 10, 20, 30, 40].map(t => `<text x="${x(t)}" y="${h - 26}" text-anchor="middle">${t}%</text>`).join("") + `<text x="${(L + w - R) / 2}" y="${h - 6}" text-anchor="middle">True cut in emissions</text><path d="M${pw.map(d => x(d.e) + " " + y(d.p)).join("L")}" fill="none" stroke="${BLUE}" stroke-width="2.5"/>` + pw.map(d => `<circle cx="${x(d.e)}" cy="${y(d.p)}" r="5" fill="${BLUE}" stroke="#fcfcfb" stroke-width="2"/>`).join("");
      return {svg: s, height: h, stops: pw.map(d => ({x: x(d.e), y: y(d.p), html: `<b>True cut: ${num(d.e, 1)}%</b>${tipRow("Chance of finding it", num(d.p, 0) + "%", BLUE)}`}))}; }};
  chart("c-link", {"Same year": {title: "How emissions differ when an index is 0.1 higher", unit: "Per cent in the same year, with 90% interval, 1997–2024. A link, not an effect.",
    legend: [["Growth index (P)", ORANGE], ["Mitigation index (M)", BLUE]], head: ["Index", "Estimate (%)", "Low (%)", "High (%)"], rows: rows.map(r => [r[0], ...r.slice(2, 5).map(v => signed(pct(v), 1))]),
    draw(w) {
      const L = 16, R = 16, x = v => L + (v + 1) / 5 * (w - L - R), h = 200;
      let s = [-1, 0, 1, 2, 3, 4].map(t => `<path d="M${x(t)} 8V${h - 28}" stroke="${t ? "#e4e3dc" : INK}"/><text x="${x(t)}" y="${h - 10}" text-anchor="middle">${t ? signed(t) : "0"}%</text>`).join("");
      const stops = rows.map((r, i) => { const y = 58 + i * 76, [m, a, b] = r.slice(2, 5).map(pct);
        s += `<text class="strong" x="${x(a)}" y="${y - 18}">${r[0]}: ${signed(m, 1)}%</text><path d="M${x(a)} ${y}H${x(b)}" stroke="${r[1]}" stroke-width="6" stroke-linecap="round" opacity=".45"/><circle cx="${x(m)}" cy="${y}" r="8" fill="${r[1]}" stroke="#fcfcfb" stroke-width="2"/>`;
        return {x: x(m), y, html: `<b>${r[0]}</b>${tipRow("Estimate", signed(m, 1) + "%")}${tipRow("90% interval", `${signed(a, 1)}% to ${signed(b, 1)}%`)}${r[5]}`}; });
      return {svg: s, height: h, stops, vertical: true};
    }}, "26 versions": runView, "Model and data": fitView, "What can be found": powerView});
  $("sure").innerHTML = [["●●●", "Measured", "Emissions in 2024 were 0.7% below 1990 and 5.3% below 2018."], ["●●●", "Accounting", "In 2014–2021, lower emissions per unit cancelled one fifth to one third of the growth."],
    ["●●○", "Depends on the scoring", "Both kinds of policy were stronger in 2016–2022 than in 2005."], ["●●○", "Depends on the method", "The upturn in emissions began between 2010 and 2015."],
    ["●○○", "Not proven", "Growth policies go together with higher emissions."], ["○○○", "Cannot tell", "Whether mitigation policies lowered emissions."]]
    .map(([d, k, t]) => `<div><b data-dots="${d}">${k}</b><span>${t}</span></div>`).join("");
}

/* ---------- timeline ---------- */
function timeline() {
  const pos = y => (y - 1990) / 35 * 100;
  $("tl-rows").innerHTML = GROUPS.map(([g, name, color]) => `<p class="tl-h">${name}</p>` + D.policies.filter(p => p.id[0] === g).map(p =>
    `<button type="button" class="tl-r" data-id="${p.id}" title="${esc(p.name)}"><span>${SHORT[p.id]}</span><span class="bar"><i style="left:${pos(p.start)}%;width:${pos(p.end + 1) - pos(p.start)}%;background:${color}"></i><u></u></span><span class="skip">${p.start} to ${p.end}</span></button>`).join("")).join("");
  const set = () => { const y = +$("tl-year").value, on = p => p.start <= y && y <= p.end, n = g => D.policies.filter(p => p.id[0] === g && on(p)).length;
    $("tl-out").textContent = y;
    $("tl-text").textContent = `In ${y}: ${n("P")} growth ${n("P") === 1 ? "policy" : "policies"} and ${n("M")} mitigation-related ${n("M") === 1 ? "policy" : "policies"} were running${n("G") ? `, with ${n("G")} growth ${n("G") === 1 ? "strategy" : "strategies"}` : ""}.`;
    document.querySelectorAll(".tl-r").forEach(r => { r.classList.toggle("on", on(D.policies.find(p => p.id === r.dataset.id))); r.querySelector("u").style.left = pos(y + .5) + "%"; }); };
  $("tl-year").addEventListener("input", set); set();
  $("tl-rows").addEventListener("click", e => { const r = e.target.closest(".tl-r"); if (r && items["record-" + r.dataset.id]) openItem("record-" + r.dataset.id); });
}

/* ---------- calculators ---------- */
const val = id => { const t = $(id).value.trim(); return t === "" ? NaN : +t; };
const step = (k, html, cls = "") => `<li><b>${k}</b><div class="${cls}">${html}</div></li>`;
const warns = w => w.map(t => `<p class="warn">${t}</p>`).join("");
const work = (inp, formula, calc, out, mean, w) => `<ol>${step("1. Input", inp)}${step("2. Formula", formula)}${step("3. Calculation", calc)}${step("4. Result", out, "out")}${step("5. What it means", mean)}</ol>${warns(w)}`;
const opts = (list, sel) => list.map(([v, t]) => `<option value="${v}"${String(v) === String(sel) ? " selected" : ""}>${esc(t)}</option>`).join("");
const pol = () => D.policies.find(p => p.id === $("a-policy").value);
function fillA() { const p = pol(), y = $("a-year").value; $("a-I").value = p.I[y]; $("a-s").value = p.s; $("a-e").value = p.e[y]; $("a-B").value = p.B; $("a-w").value = p.w; runA(); }
function yearsA(sel) { const ys = Object.keys(pol().I); $("a-year").innerHTML = opts(ys.map(y => [y, y]), ys.includes(String(sel)) ? sel : ys[Math.floor(ys.length / 2)]); fillA(); }
function runA() {
  const p = pol(), y = $("a-year").value, [I, s, e, B, w] = ["I", "s", "e", "B", "w"].map(k => val("a-" + k)), W = [];
  if ([I, s, e].some(v => !(v >= 0 && v <= 1))) { $("a-work").innerHTML = warns(["The first three values must each be a number between 0 and 1."]); return; }
  const x = I * s * e * B * w, study = p.x[D.years.indexOf(+y)], same = I === p.I[y] && s === p.s && e === p.e[y] && B === p.B && w === p.w;
  if (!same && (s > 0.706 || s < 0.083)) W.push("Coverage is outside the range of the scored growth and mitigation policies (0.083 to 0.706).");
  if (e < 0.05) W.push("Eligibility is below the lowest value used in the study (0.05).");
  if (p.eRange && e !== p.e[y] && (e < p.eRange[0] || e > p.eRange[1])) W.push(`For this policy, the study tested eligibility from ${p.eRange[0].toFixed(2)} to ${p.eRange[1].toFixed(2)}.`);
  if (p.id !== "P02" && ![0, .25, .5, .75, 1].includes(I)) W.push("For this policy, the study used steps of 0.25 for implementation.");
  if (w === .5 && p.id !== "G03") W.push("The study used a content weight of 0.5 only for Food Vision 2030.");
  const refs = [["Your score", x, "you"], ["Nitrates derogation, 2023", D.policies.find(q => q.id === "P03").x[33]], ["End of milk quotas, 2024", D.policies.find(q => q.id === "P04").x[34]], ["Nitrates Action Programme", D.policies.find(q => q.id === "M02").x[34]]], top = Math.max(...refs.map(r => r[1]), .01);
  $("a-work").innerHTML = work(`${SHORT[p.id]} (${p.id}), ${y}: I = ${I}, s = ${s}, e = ${e}, B = ${B}, w = ${w}`, "Score = implementation × coverage × eligibility × force × weight", `${I} × ${s} × ${e} × ${B} × ${w} = ${+x.toFixed(5)}`, x.toFixed(3),
    `${same ? `<p class="match">✓ This is the study's score for ${y} (${study.toFixed(3)}).</p>` : `<p class="match">Your own values. The study's score for ${y} is ${study.toFixed(3)}.</p>`}<p>A higher score means that the policy reaches more of farm emissions, with more force. It does not mean that emissions changed by this amount.</p><div class="bars">${refs.map(r => `<div class="${r[2] || ""}"><span>${r[0]}</span><i style="width:${Math.max(0, r[1] / top * 100)}%"></i><span>${r[1].toFixed(3)}</span></div>`).join("")}</div>`, W);
}
function fillB() {
  const a = +$("b-from").value; let b = +$("b-to").value; if (b <= a) { b = a + 1; $("b-to").value = b; }
  const s = f => D.annual.filter(r => r.year > a && r.year <= b).reduce((t, r) => t + r[f], 0);
  $("b-act").value = s("activity").toFixed(1); $("b-prod").value = s("productivity").toFixed(1); $("b-int").value = s("intensity").toFixed(1); $("b-act").dataset.own = ""; runB();
}
function runB() {
  const a = +$("b-from").value, b = +$("b-to").value, [act, prod, int] = ["act", "prod", "int"].map(k => val("b-" + k)), own = $("b-act").dataset.own === "1", W = [];
  if ([act, prod, int].some(Number.isNaN)) { $("b-work").innerHTML = warns(["Please enter a number in all three boxes."]); return; }
  const g = act + prod, io = -int / g, period = `${a}–${b}`, inp = `${own ? "Your own numbers" : period}: herds and nitrogen ${signed(act, 1)}, milk yield ${signed(prod, 1)}, emissions per unit ${signed(int, 1)} thousand tonnes`;
  const formula = "Share cancelled = cut from lower emissions per unit ÷ (herds and nitrogen + milk yield)";
  if (own) W.push("You are using your own numbers, not the study's.");
  else if (!D.phases.some(p => p.years === `${a}-${b}`) && !(a >= 2012 && b - a >= 3)) W.push(`The study did not report a result for ${period}. It covers its five periods and periods of three or more years within 2012–2023.`);
  if (g <= 0) { $("b-work").innerHTML = work(inp, formula, `${num(act, 1)} + ${num(prod, 1)} = ${num(g, 1)}`, "No result", "Herds, nitrogen and milk yield together did not add to emissions, so there was no growth to cancel. The study leaves these periods blank too.", W); return; }
  if (io > 4.55) W.push("This is above the highest value in the study's 42 valid periods (4.55).");
  const mean = io >= 1 ? "Lower emissions per unit cancelled all of the growth in this period." : io <= 0 ? "Emissions per unit did not fall. Nothing was cancelled." : `Lower emissions per unit cancelled about ${num(io * 100)}% of the growth. The other ${num(100 - Math.round(io * 100))}% was added to emissions.`;
  const std = !own && a === 2014 && b === 2021;
  $("b-work").innerHTML = work(inp, formula, `${num(-int, 1)} ÷ (${num(act, 1)} + ${num(prod, 1)}) = ${num(-int, 1)} ÷ ${num(g, 1)}`, num(io, 2), `${std ? '<p class="match">✓ This is the study\'s result (0.32). With other assumptions about methane per dairy cow it is 0.21 to 0.33.</p>' : ""}<p>${mean}</p><p>This is accounting. It does not show why the numbers changed.</p>`, W);
}
function fillC() { $("c-em").value = (D.total[D.years.indexOf(+$("c-year").value)] / 1000).toFixed(3); $("c-em").dataset.own = ""; runC(); }
function runC() {
  const base = D.total[28] / 1000, goal = base * .75, v = val("c-em"), y = $("c-year").value, own = $("c-em").dataset.own === "1", W = [];
  if (!(v > 0)) { $("c-work").innerHTML = warns(["Please enter emissions above zero."]); return; }
  const ch = (v / base - 1) * 100, lo = Math.min(...D.total) / 1000, hi = Math.max(...D.total) / 1000;
  if (own) W.push("You are using your own number, not the inventory value.");
  if (v < lo - 5e-4 || v > hi + 5e-4) W.push(`This is outside the range seen in 1990–2024 (${num(lo, 1)} to ${num(hi, 1)} million tonnes).`);
  W.push("This is an illustration. The official ceiling also includes farm fuel, so this is not official progress.");
  $("c-work").innerHTML = work(`${own ? "Your number" : y}: ${num(v, 3)} million tonnes. 2018: ${num(base, 3)} million tonnes`, "Change since 2018 = (emissions ÷ 2018 emissions − 1) × 100. Benchmark = 75% of 2018.", `(${num(v, 3)} ÷ ${num(base, 3)} − 1) × 100. Benchmark: 0.75 × ${num(base, 3)} = ${num(goal, 1)}`, signed(ch, 1) + "%",
    `${!own && y === "2024" ? '<p class="match">✓ This is the study\'s result (5.3% below 2018).</p>' : ""}<p>${v <= goal ? "Emissions are at or below the 2030 benchmark." : ch < 0 ? `Emissions are ${num(-ch, 1)}% below 2018. That is ${num(-ch / 25 * 100)}% of a 25% cut. Another ${num(v - goal, 1)} million tonnes would have to go to reach ${num(goal, 1)}.` : `Emissions are not below 2018. ${num(v - goal, 1)} million tonnes would have to go to reach ${num(goal, 1)}.`}</p>`, W);
}
function calculators() {
  $("a-policy").innerHTML = GROUPS.map(([g, n]) => `<optgroup label="${n}">${opts(D.policies.filter(p => p.id[0] === g).map(p => [p.id, `${SHORT[p.id]} (${p.id})`]))}</optgroup>`).join("");
  const range = (a, b) => Array.from({length: b - a + 1}, (_, i) => [a + i, a + i]);
  $("b-from").innerHTML = opts(range(1992, 2022)); $("b-to").innerHTML = opts(range(1993, 2023)); $("c-year").innerHTML = opts(range(2018, 2024));
  const reset = {a: () => { $("a-policy").value = "P03"; yearsA(2023); }, b: () => { $("b-from").value = 2014; $("b-to").value = 2021; fillB(); }, c: () => { $("c-year").value = 2024; fillC(); }};
  $("a-policy").addEventListener("change", () => yearsA($("a-year").value)); $("a-year").addEventListener("change", fillA);
  ["I", "s", "e", "B", "w"].forEach(k => $("a-" + k).addEventListener("input", runA));
  ["from", "to"].forEach(k => $("b-" + k).addEventListener("change", fillB));
  ["act", "prod", "int"].forEach(k => $("b-" + k).addEventListener("input", () => { $("b-act").dataset.own = "1"; runB(); }));
  $("c-year").addEventListener("change", fillC); $("c-em").addEventListener("input", () => { $("c-em").dataset.own = "1"; runC(); });
  const has = D.years.filter((y, i) => D.herd[i] != null && D.dairy[i] != null && y >= 1992);
  $("d-from").innerHTML = opts(has.slice(0, -1).map(y => [y, y])); $("d-to").innerHTML = opts(has.slice(1).map(y => [y, y]));
  const runD = () => { const a = +$("d-from").value, b = +$("d-to").value, i = D.years.indexOf(a), k = D.years.indexOf(b);
    if (b <= a) { $("d-work").innerHTML = warns(["The last year must be after the first year."]); return; }
    let herd = 0, cow = 0; for (let t = i + 1; t <= k; t++) { const e0 = D.dairy[t - 1], e1 = D.dairy[t], h0 = D.herd[t - 1], h1 = D.herd[t], L = Math.abs(e1 - e0) < 1e-9 ? e1 : (e1 - e0) / (Math.log(e1) - Math.log(e0)); herd += L * Math.log(h1 / h0); cow += L * Math.log(e1 / h1 / (e0 / h0)); }
    const d = D.dairy[k] - D.dairy[i], big = Math.abs(herd) >= Math.abs(cow) ? "the number of cows" : "methane per cow";
    $("d-work").innerHTML = work(`${a}: ${num(D.herd[i])} thousand cows, ${num(D.dairy[i])} thousand tonnes<br>${b}: ${num(D.herd[k])} thousand cows, ${num(D.dairy[k])} thousand tonnes`, "Change = part from the number of cows + part from methane per cow",
      `Cows: ${signed(herd)}<br>Methane per cow: ${signed(cow)}<br>Sum over ${k - i} yearly ${k - i === 1 ? "change" : "changes"}: ${signed(herd)} ${cow < 0 ? "−" : "+"} ${num(Math.abs(cow))}`, `${signed(d)} thousand tonnes`,
      `Dairy methane ${d < 0 ? "fell" : "rose"} by ${num(Math.abs(d) / D.dairy[i] * 100, 1)}%. The larger part is ${big}.${a === 2014 && b === 2021 ? " These are the values in the manuscript." : ""}`, a < 2005 && b >= 2005 ? ["In 2005 a new way of counting lowered the recorded number of dairy cows. Part of the change is not real."] : []); };
  ["from", "to"].forEach(k => $("d-" + k).addEventListener("change", runD));
  reset.d = () => { $("d-from").value = 2014; $("d-to").value = 2021; runD(); };
  document.querySelectorAll("[data-calc]").forEach(b => b.addEventListener("click", reset[b.dataset.calc]));
  document.querySelectorAll(".calc form").forEach(f => f.addEventListener("submit", e => e.preventDefault()));
  Object.values(reset).forEach(f => f());
  const tabs = [...document.querySelectorAll("#try [role=tab]")];
  const pick = t => tabs.forEach(o => { const on = o === t; o.setAttribute("aria-selected", on); o.tabIndex = on ? 0 : -1; $(o.getAttribute("aria-controls")).hidden = !on; });
  tabs.forEach((t, i) => { t.addEventListener("click", () => pick(t)); t.addEventListener("keydown", e => { const n = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1}[e.key]; if (n === undefined) return; e.preventDefault(); const o = tabs[(n + tabs.length) % tabs.length]; pick(o); o.focus(); }); });
}

/* ---------- explorer and window ---------- */
const kindOf = i => i.id.startsWith("record-") ? "record" : i.kind;
const fileOf = i => i.kind === "data" ? `data/${i.file}.csv` : i.kind === "figure" ? `item/${i.id}.png?download=1` : `item/${i.id}.csv`;
const fileName = i => i.kind === "figure" ? "Download image (PNG)" : "Download data (CSV)";
let shown = 12;
function explorer() {
  const uniq = k => [...new Set(D.items.map(i => i[k]))].sort((a, b) => a.localeCompare(b, "en", {numeric: true}));
  $("f-topic").innerHTML = opts([["", "All topics"], ...uniq("topic").map(t => [t, t])]); $("f-source").innerHTML = opts([["", "All sources"], ...uniq("source").map(t => [t, t])]);
  const list = () => { const words = $("q").value.toLowerCase().split(/\s+/).filter(Boolean), t = $("f-topic").value, k = $("f-kind").value, s = $("f-source").value;
    const rank = i => i.kind === "data" ? 0 : 1;
    const hits = D.items.filter(i => (!t || i.topic === t) && (!k || kindOf(i) === k) && (!s || i.source === s) && words.every(w => i.hay.includes(w))).sort((a, b) => rank(a) - rank(b));
    $("count").textContent = hits.length ? `${hits.length} of ${D.items.length} items` : "Nothing found. Try a shorter word or clear the filters.";
    $("list").innerHTML = hits.slice(0, shown).map(i => `<li><p class="meta">${esc(i.label)} · ${esc(i.topic)}</p><h3>${esc(i.title)}</h3><p>${esc(i.plain)}</p><p class="acts"><button type="button" class="link" data-open="${i.id}" aria-label="Open ${esc(i.label)}, ${esc(i.title)}">Open</button><a class="link" href="${fileOf(i)}" download aria-label="${fileName(i)}: ${esc(i.label)}, ${esc(i.title)}">${i.kind === "figure" ? "PNG" : "CSV"}</a></p></li>`).join("");
    $("moreitems").hidden = hits.length <= shown; };
  const fresh = () => { shown = 12; list(); };
  $("filters").addEventListener("input", fresh); $("filters").addEventListener("reset", () => setTimeout(fresh)); $("filters").addEventListener("submit", e => e.preventDefault());
  $("moreitems").addEventListener("click", () => { const n = shown; shown += 24; list(); $("list").children[n]?.querySelector("button").focus(); });
  $("list").addEventListener("click", e => { const b = e.target.closest("[data-open]"); if (b) openItem(b.dataset.open); });
  list();
}
function parseCsv(text) {
  const rows = [[]]; let cell = "", q = false; text = text.replace(/^\ufeff/, "");
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += c; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ",") { rows.at(-1).push(cell); cell = ""; } else if (c === "\n") { rows.at(-1).push(cell); cell = ""; rows.push([]); } else if (c !== "\r") cell += c; }
  rows.pop(); return rows;
}
async function openItem(id) {
  const i = items[id], body = $("dlg-body");
  $("dlg-label").textContent = `${i.label} · ${i.source}`; $("dlg-title").textContent = i.title; $("dlg-plain").textContent = i.plain; $("dlg-note").innerHTML = "";
  $("dlg-actions").innerHTML = `<a href="${fileOf(i)}" download>${fileName(i)}</a>`; body.textContent = "Loading…"; body.className = kindOf(i);
  if (!$("dlg").open) $("dlg").showModal(); body.scrollTop = 0;
  try {
    const r = await fetch(i.kind === "data" ? fileOf(i) : `item/${id}.json`); if (r.status === 403) { location.reload(); return; } if (!r.ok) throw 0;
    if (i.kind === "data") { const rows = parseCsv(await r.text()), n = 12;
      body.innerHTML = `<table><thead><tr>${rows[0].map(c => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.slice(1, n + 1).map(x => `<tr>${x.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
      $("dlg-note").textContent = `First ${n} of ${rows.length - 1} rows. Download the file to see all rows.`; return; }
    const d = await r.json(); $("dlg-note").innerHTML = d.note || "";
    body.innerHTML = d.img ? `<img src="item/${id}.png" alt="${esc(i.title)}. ${esc(i.plain)}">` : d.html.join("");
  } catch (_) { body.textContent = "This item could not be opened. Please try again."; }
}
function chips() {
  document.querySelectorAll(".chips").forEach(c => { c.innerHTML = c.dataset.items.split(" ").filter(k => items[k]).map(k => `<button type="button" data-open="${k}">${esc(items[k].label)}: ${esc(items[k].plain.replace(/\..*$/, ""))}</button>`).join("");
    c.addEventListener("click", e => { const b = e.target.closest("[data-open]"); if (b) openItem(b.dataset.open); }); });
}
/* ---------- road map: one stop is open at a time, and each stop has its own address ---------- */
const STOPS = [["question", "The question"], ["approach", "The approach"], ["results", "Emissions", 1], ["results", "Policies", 2], ["results", "Ups and downs", 3], ["results", "Cause or not?", 4], ["results", "What it means", 5], ["try", "Try it yourself"], ["explore", "The data"], ["guide", "Guide"]];
const address = s => "#" + s[0] + (s[2] > 1 ? "-" + s[2] : "");
function road() {
  const stops = [...$("road").querySelectorAll(".stop")], lanes = [...document.querySelectorAll(".lane a")];
  const find = hash => STOPS.findIndex(s => address(s) === (hash === "#results-1" ? "#results" : hash));
  const select = (list, on) => list.forEach(t => { const yes = t === on; t.setAttribute("aria-selected", yes); t.tabIndex = yes ? 0 : -1; $(t.getAttribute("aria-controls")).hidden = !yes; });
  const show = n => {
    const [id, , part] = STOPS[n], i = stops.findIndex(s => s.getAttribute("href") === "#" + id);
    select(stops, stops[i]); if (part) { select(lanes, lanes[part - 1]); lanes[part - 1].classList.add("seen"); }
    stops[i].classList.add("seen");
    $("road").style.setProperty("--left", 100 - (i + .5 + (part ? (part - 1) * .2 : 0)) / 6 * 100 + "%");
    const link = (a, k, text) => { a.hidden = !STOPS[k]; if (STOPS[k]) { a.href = address(STOPS[k]); a.innerHTML = text(STOPS[k][1]); } };
    link($("prev"), n - 1, t => `← Back<span>${t}</span>`);
    if (n === STOPS.length - 1) link($("next"), 0, () => "Back to the start<span>The question</span>"); else link($("next"), n + 1, t => `Next →<span>${t}</span>`);
  };
  const go = (hash, focus) => {
    const n = find(hash); if (n < 0) return false;
    if (location.hash !== hash) history.pushState(null, "", hash);
    show(n);
    if (focus) { const s = STOPS[n], part = s[2] > 1, box = part ? document.querySelector(".lane") : $("road"); $(s[0]).focus({preventScroll: true}); box.scrollIntoView({block: "start", behavior: "instant"}); }
    return true;
  };
  document.addEventListener("click", e => { const a = e.target.closest('a[href^="#"]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || find(a.getAttribute("href")) < 0) return;
    e.preventDefault(); go(a.getAttribute("href"), a.getAttribute("role") !== "tab"); });
  [stops, lanes].forEach(list => list.forEach((t, i) => t.addEventListener("keydown", e => {
    const n = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1, " ": i}[e.key]; if (n === undefined) return;
    e.preventDefault(); const o = list[(n + list.length) % list.length]; go(o.getAttribute("href")); o.focus(); })));
  addEventListener("popstate", () => { const n = find(location.hash || "#question"); if (n >= 0) { show(n); $("road").scrollIntoView({block: "start", behavior: "instant"}); } });
  select(lanes, lanes[0]); show(Math.max(0, find(location.hash)));
  if (location.hash) scrollTo(0, 0);
}
(async () => {
  road();
  $("dlg-close").addEventListener("click", () => $("dlg").close()); $("dlg").addEventListener("click", e => { if (e.target === $("dlg")) $("dlg").close(); });
  try { const r = await fetch("data.json"); if (r.status === 403) { location.reload(); return; } if (!r.ok) throw 0; D = await r.json(); }
  catch (_) { document.querySelectorAll(".chart").forEach(c => { c.innerHTML = '<p class="warn">The data could not be loaded. Please reload the page.</p>'; }); return; }
  D.items.forEach(i => { items[i.id] = i; i.hay = [i.label, i.title, i.plain, i.topic, i.source, i.words || ""].join(" ").toLowerCase(); });
  $("partial").hidden = D.complete;
  graphs(); timeline(); calculators(); explorer(); chips();
})();
