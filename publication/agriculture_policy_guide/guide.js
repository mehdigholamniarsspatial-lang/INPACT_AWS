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
  let view = views[first || names[0]], drawn, at = -1;
  fig.innerHTML = `<figcaption></figcaption>${names.length > 1 ? `<div class="seg" role="group" aria-label="Change the graph">${names.map(n => `<button type="button" aria-pressed="false">${esc(n)}</button>`).join("")}</div>` : ""}
<p class="unit"></p><ul class="legend"></ul><div class="plot"></div><div class="tip" hidden aria-live="polite"></div><details class="nums"><summary>See the numbers</summary><div class="scroll" tabindex="0"></div></details>`;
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
      let b = 0, best = 1e9; drawn.stops.forEach((s, i) => { const d = drawn.vertical ? Math.abs(s.y - y) : Math.abs(s.x - x); if (d < best) { best = d; b = i; } }); show(b); };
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
    view = views[name]; hide(); cap.textContent = view.title; fig.querySelector(".unit").textContent = view.unit;
    fig.querySelectorAll(".seg button").forEach(b => b.setAttribute("aria-pressed", b.textContent === name));
    fig.querySelector(".legend").innerHTML = view.legend.map(([n, c, t]) => `<li><i class="${t || ""}" style="background:${c}"></i>${esc(n)}</li>`).join("");
    fig.querySelector(".scroll").innerHTML = `<table><thead><tr>${view.head.map(h => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${view.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    draw();
  }
  fig.querySelectorAll(".seg button").forEach(b => b.addEventListener("click", () => set(b.textContent)));
  document.addEventListener("pointerdown", e => { if (!fig.contains(e.target)) hide(); });
  let last = 0; new ResizeObserver(() => { if (plot.clientWidth !== last) { last = plot.clientWidth; hide(); draw(); } }).observe(plot);
  set(first || names[0]);
}
const tipRow = (name, value, color) => `<span><span>${color ? `<i style="background:${color}"></i>` : ""}${esc(name)}</span><strong>${value}</strong></span>`;

/* Lines or stacked areas over years. opt: series [{name,color,values,label}], stacked, dec, max, min, last (last year on the axis), marks, extra(x,y) */
function timeView(opt) {
  const Y = D.years, dec = opt.dec;
  const end = opt.last || 2024, total = opt.total;
  return {title: opt.title, unit: opt.unit, legend: opt.legend || opt.series.map(s => [s.name, s.color, opt.stacked ? "" : "line"]),
    head: ["Year", ...opt.series.map(s => s.name), ...(total ? [total.name] : [])],
    rows: Y.map((y, i) => [y, ...opt.series.map(s => num(s.values[i], dec)), ...(total ? [num(total.values[i], dec)] : [])]),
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
      } else opt.series.forEach(se => { s += `<path d="M${Y.map((yr, i) => `${x(yr)} ${y(se.values[i])}`).join("L")}" fill="none" stroke="${se.color}" stroke-width="${se.width || 2.5}" stroke-linejoin="round"/>`; });
      if (opt.extra) s += opt.extra(x, y, small, w);
      s += `<g class="cursor" visibility="hidden"><path d="M0 ${T}V${h - B}" stroke="${INK}" stroke-width="1"/></g>`;
      return {svg: s, height: h, stops: Y.map((yr, i) => ({x: x(yr), html: `<b>${yr}</b>` + (opt.stacked ? [...opt.series].reverse() : opt.series).map(se => tipRow(se.name, num(se.values[i], dec), se.color)).join("") + (total ? tipRow(total.name, num(total.values[i], dec)) : "")}))};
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
    "Total and trend": timeView({title: "Farm emissions and turning points of the trend", unit: unit + ". The scale starts at 14.", series: [total], dec: 2, min: 14, max: 23,
      marks: D.breaks.map(b => [b, "Turn " + b]), legend: [["All farm emissions", INK, "line"], ["Turning point of the fitted trend", "#898781", "line"]],
      extra: (x, y, small) => [[1990, 2000], [2000, 2012], [2012, 2020], [2020, 2024]].map(([a, b], i) => `<text class="strong" x="${x((a + b) / 2)}" y="${y(14.6)}" text-anchor="middle">${signed(D.slopes[i], small ? 1 : 2)}%${small || b - a < 5 ? "" : " a year"}</text>`).join("")})});
  const obj = Object.entries(D.objectives).map(([name, values], i) => ({name, color: [VIOLET, AQUA, YELLOW, RED][i], values}));
  chart("c-policy", {
    "Two indices": timeView({title: "The growth index and the mitigation index", unit: "Index value (no unit), 1990–2024", dec: 3, tick: 1, max: 0.8, marks,
      series: [{name: "Growth index (P)", color: ORANGE, values: D.P}, {name: "Mitigation index (M)", color: BLUE, values: D.M}]}),
    "Inside the mitigation index": timeView({title: "What the mitigation index is made of, by main aim of each policy", unit: "Index value (no unit), 1990–2024", dec: 3, tick: 1, max: 0.8, stacked: true, series: obj, total: {name: "Mitigation index (M)", values: D.M}})});
  drivers(); link();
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
}
function link() { // same-year coefficients and 90% intervals of Table S4.8, as % per 0.1 of the index
  const pct = b => (Math.exp(b / 10) - 1) * 100;
  const rows = [["Growth index (P)", ORANGE, 0.189, 0.118, 0.308, "Not proven: the test set in advance was not met"], ["Mitigation index (M)", BLUE, 0.054, -0.019, 0.130, "Cannot tell: the range includes zero"]];
  chart("c-link", {a: {title: "How emissions differ when an index is 0.1 higher", unit: "Per cent in the same year, with 90% interval, 1997–2024. A link, not an effect.",
    legend: [["Growth index (P)", ORANGE], ["Mitigation index (M)", BLUE]], head: ["Index", "Estimate (%)", "Low (%)", "High (%)"], rows: rows.map(r => [r[0], ...r.slice(2, 5).map(v => signed(pct(v), 1))]),
    draw(w) {
      const L = 16, R = 16, x = v => L + (v + 1) / 5 * (w - L - R), h = 200;
      let s = [-1, 0, 1, 2, 3, 4].map(t => `<path d="M${x(t)} 8V${h - 28}" stroke="${t ? "#e4e3dc" : INK}"/><text x="${x(t)}" y="${h - 10}" text-anchor="middle">${t ? signed(t) : "0"}%</text>`).join("");
      const stops = rows.map((r, i) => { const y = 58 + i * 76, [m, a, b] = r.slice(2, 5).map(pct);
        s += `<text class="strong" x="${x(a)}" y="${y - 18}">${r[0]}: ${signed(m, 1)}%</text><path d="M${x(a)} ${y}H${x(b)}" stroke="${r[1]}" stroke-width="6" stroke-linecap="round" opacity=".45"/><circle cx="${x(m)}" cy="${y}" r="8" fill="${r[1]}" stroke="#fcfcfb" stroke-width="2"/>`;
        return {x: x(m), y, html: `<b>${r[0]}</b>${tipRow("Estimate", signed(m, 1) + "%")}${tipRow("90% interval", `${signed(a, 1)}% to ${signed(b, 1)}%`)}${r[5]}`}; });
      return {svg: s, height: h, stops, vertical: true};
    }}});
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
const STOPS = [["question", "The question"], ["approach", "The approach"], ["results", "Emissions", 1], ["results", "Policies", 2], ["results", "Ups and downs", 3], ["results", "Cause or not?", 4], ["try", "Try it yourself"], ["explore", "The data"], ["guide", "Guide"]];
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
