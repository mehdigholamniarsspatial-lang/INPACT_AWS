{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const ICONS = {
  research: '<path d="M12 6h17l9 9v27H12z"/><path d="M29 6v9h9M18 23h14M18 29h14M18 35h9"/>',
  aim: '<circle cx="24" cy="24" r="18"/><circle cx="24" cy="24" r="10"/><circle cx="24" cy="24" r="2.5"/>',
  data: '<ellipse cx="24" cy="11" rx="16" ry="6"/><path d="M8 11v26c0 3 7 6 16 6s16-3 16-6V11M8 24c0 3 7 6 16 6s16-3 16-6"/>',
  method: '<path d="M6 6h13v11H6zM29 19h13v11H29zM6 32h13v11H6z"/><path d="M19 11h16v8M35 30v8H19"/>',
  result: '<path d="M12 44V5M12 8h25l-6 8 6 8H12"/>',
  impact: '<path d="M17 34c0-5-6-8-6-16a13 13 0 0 1 26 0c0 8-6 11-6 16zM18 39h12M21 44h6"/>'
};
const STUDIES = ["accessibility-llm", "air-dtc-method", "air-from-lst", "building-data", "building-energy-ml", "desert-lst", "digital-voting", "dtc-land-types", "dublin-air", "dublin-sealing", "dynamic-tariff", "gps-wavelets", "green-roof-chapter", "green-roof", "hamadan-phenology", "iran-max-lst", "kurdistan-ndvi", "lst-three-sensors", "marivan-drought", "markazi-drought", "prisma-destriping", "sentinel-landsat", "soil-moisture-review", "tibet-landslides", "tibet-ndvi", "zagros-snowline", "zrebar"];
/* Papers without a file in js/studies are listed by name and citation only, and have no page. */
const hasPage = p => STUDIES.includes(p.id);
const icon = k => `<svg class="ico" width="48" viewBox="0 0 48 48" aria-hidden="true">${ICONS[k]}</svg>`;

async function copy(text, btn) {
  const old = btn.textContent;
  let ok = true;
  try { await navigator.clipboard.writeText(text); }
  catch {
    const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select();
    ok = document.execCommand("copy"); t.remove();
  }
  btn.textContent = ok ? "Copied" : "Copy failed";
  setTimeout(() => btn.textContent = old, 1600);
}
$("copyMail").onclick = e => copy("mehgholamnia@gmail.com", e.target);

/* ---------- INPACT page: emissions by sector */
if ($("emis")) {
  let sector = "energy";
  const emis = $("emis"), mt = v => (v / 1000).toFixed(1);
  $("sectors").innerHTML = Object.entries(INPACT).map(([k, s]) => `<button data-k="${k}">${s.name}</button>`).join("");
  const draw = () => {
    const { name, v } = INPACT[sector], w = emis.clientWidth, h = 300, L = 30, R = 46, T = 30, B = 26;
    const x = y => L + (y - 1990) / 35 * (w - L - R), y = k => h - B - k / 24000 * (h - T - B);
    const top = v.indexOf(Math.max(...v)), end = v.length - 1, ch = (v[end] / v[0] - 1) * 100;
    if (!w) return;
    emis.setAttribute("viewBox", `0 0 ${w} ${h}`);
    emis.innerHTML =
      [0, 5, 10, 15, 20].map(t => `<path d="M${L} ${y(t * 1000)}H${w - R}" class="grid-l"/><text x="${L - 8}" y="${y(t * 1000) + 5}" text-anchor="end">${t}</text>`).join("") +
      [1990, 2000, 2010, 2020].map(t => `<text x="${x(t)}" y="${h - 5}" text-anchor="middle">${t}</text>`).join("") +
      INPACT_POLICY.map(([t, n, a]) => `<path d="M${x(t)} 18V${h - B}" class="pol"/><text x="${x(t) + (a === "end" ? -4 : 4)}" y="14" text-anchor="${a}">${n}</text>`).join("") +
      `<path d="M${v.map((k, i) => `${x(1990 + i).toFixed(1)} ${y(k).toFixed(1)}`).join("L")}" class="ln"/>` +
      `<circle cx="${x(1990 + top)}" cy="${y(v[top])}" r="5.5" class="pk"/><circle cx="${x(2025)}" cy="${y(v[end])}" r="5.5" class="nw"/>` +
      `<text class="big" x="${x(2025) + 9}" y="${y(v[end]) + 6}">${mt(v[end])}</text>` +
      v.map((k, i) => `<rect x="${x(1990 + i) - (w - L - R) / 70}" y="${T}" width="${(w - L - R) / 35}" height="${h - T - B}" fill="transparent"><title>${1990 + i}: ${mt(k)} Mt</title></rect>`).join("");
    const move = Math.abs(ch) < 2 ? "almost unchanged from" : `${Math.abs(ch).toFixed(0)}% ${ch < 0 ? "below" : "above"}`;
    $("sectorSay").innerHTML = `${name}: <strong>${move} 1990</strong> in 2025, after a peak of ${mt(v[top])} Mt in ${1990 + top}.`;
    document.querySelectorAll("#sectors button").forEach(b => b.setAttribute("aria-pressed", b.dataset.k === sector));
  };
  $("sectors").onclick = e => { const b = e.target.closest("button"); if (b) { sector = b.dataset.k; draw(); } };
  new ResizeObserver(draw).observe(emis);
}

/* ---------- shared by the research list and paper pages */
const me = s => esc(s).replace("M. Gholamnia", "<b>M. Gholamnia</b>");
const isFirst = p => p.authors.startsWith("M. Gholamnia");
const isLead = p => isFirst(p) || p.corr;
const role = p => isFirst(p) ? (p.corr ? "First and corresponding author" : "First author") : p.corr ? "Corresponding author" : "";
const byLead = (a, b) => (LEAD.indexOf(a.id) + 1 || 99) - (LEAD.indexOf(b.id) + 1 || 99) || b.cites - a.cites || b.year - a.year;
const cited = p => p.cites ? `${p.cites} citation${p.cites > 1 ? "s" : ""}` : "";

/* ---------- research page */
if ($("list")) {
  let topic = "";
  const keep = (k, v) => { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v); } catch { return null; } };
  const count = k => PAPERS.filter(p => !k || p.topic === k).length;
  $("topics").innerHTML = [["", "All topics"], ...Object.entries(TOPICS)].map(([k, v]) => `<button data-k="${k}">${v} <small>${count(k)}</small></button>`).join("");
  const list = () => {
    const words = $("q").value.toLowerCase().split(/\s+/).filter(Boolean), s = $("sort").value;
    const rows = PAPERS.filter(p => {
      const hay = [p.title, p.authors, p.venue, p.year, p.type, p.q, p.aim, ...(p.data || []), ...(p.methods || [])].join(" ").toLowerCase();
      return (!topic || p.topic === topic) && (!$("lead").checked || isLead(p)) && words.every(w => hay.includes(w));
    }).sort((a, b) => s === "lead" ? byLead(a, b) : s === "cites" ? b.cites - a.cites : b.year - a.year || b.cites - a.cites);
    $("count").textContent = rows.length ? `Showing ${rows.length} of ${PAPERS.length}. Citations from Google Scholar, ${CITES_DATE}.` : "No papers match. Try a shorter search or another topic.";
    $("list").innerHTML = rows.map((p, i) => `${s === "lead" && (!i || isLead(p) !== isLead(rows[i - 1])) ? `<li class="group">${isLead(p) ? "First or corresponding author" : "Co-author"}</li>` : ""}<li${hasPage(p) ? "" : ' class="plain"'}>
      <span class="thumb">${p.fig ? `<img src="assets/figures/${p.fig}" alt="" loading="lazy">` : icon("research")}</span>
      <div><h2>${hasPage(p) ? `<a href="paper.html?id=${p.id}">${esc(p.q || p.title)}</a>` : esc(p.title)}</h2>
      <p class="full">${hasPage(p) ? esc(p.title) : me(p.authors)}</p>
      <p class="meta">${[p.year, `<i>${esc(p.venue)}</i>${hasPage(p) ? "" : `, ${esc(p.ref)}`}`, role(p) && `<b>${role(p)}</b>`, cited(p)].filter(Boolean).join("<span> | </span>")}</p></div>
      ${p.key && hasPage(p) ? `<p class="key"><b>${esc(p.key[0])}</b>${esc(p.key[1])}</p>` : "<p></p>"}</li>`).join("");
    document.querySelectorAll("#topics button").forEach(b => b.setAttribute("aria-pressed", b.dataset.k === topic));
    keep("papers2", JSON.stringify([topic, $("q").value, s, $("lead").checked]));
  };
  const was = JSON.parse(keep("papers2") || "null");
  if (was) { topic = was[0]; $("q").value = was[1]; $("sort").value = was[2]; $("lead").checked = was[3]; }
  $("topics").onclick = e => { const b = e.target.closest("button"); if (b) { topic = b.dataset.k; list(); } };
  ["q", "sort", "lead"].forEach(i => $(i).oninput = list);
  list();
}

/* ---------- paper page */
if ($("paperPage")) {
  const order = PAPERS.filter(hasPage).sort(byLead);
  const at = order.findIndex(p => p.id === new URLSearchParams(location.search).get("id"));
  const p = order[at];
  const back = `<a class="back" href="research.html">Back to all papers</a>`;
  if (!p) $("paperPage").innerHTML = `<section class="head"><div class="wrap">${back}<h1>Paper not found</h1><p class="lede">Please choose a paper from the list.</p></div></section>`;
  else {
    document.title = `${p.q || p.title} | Mehdi Gholamnia`;
    const url = p.doi ? "https://doi.org/" + p.doi : p.url;
    const go = (q, t) => q ? `<a href="paper.html?id=${q.id}"><small>${t}</small>${esc(q.q || q.title)}</a>` : "<span></span>";
    const draw = S => {
    $("paperPage").innerHTML = `<section class="head"><div class="wrap">${back}
      <h1>${esc(p.q || p.title)}</h1>
      ${p.q ? `<p class="lede">${esc(p.title)}</p>` : ""}
      <p class="by">${me(p.authors)}<br><i>${esc(p.venue)}</i>, ${esc(p.ref)}, ${p.year}. ${esc(p.type)}${p.cites ? `, ${cited(p)}` : ""}${role(p) ? `<br><b>${role(p)}</b>` : ""}</p>
      <p class="actions">${url ? `<a class="btn solid" href="${url}">Read the paper</a>` : ""}<button class="btn" id="cite">Copy citation</button><button class="btn" id="bib">Copy BibTeX</button></p>
    </div></section>
    ${study(p, S)}
    <nav class="pn" aria-label="More papers"><div class="wrap">${go(order[at - 1], "Previous paper")}${go(order[at + 1], "Next paper")}</div></nav>`;
    const kind = {"Book chapter": "incollection", "Conference abstract": "inproceedings"}[p.type] || "article";
    const names = p.authors.split(", ").map(a => { const m = a.match(/^((?:\S+\.\s)+)(.+)$/); return m ? `${m[2]}, ${m[1].trim()}` : a; }).join(" and ");
    $("cite").onclick = e => copy(`${p.authors} (${p.year}). ${p.title}. ${p.venue}, ${p.ref}.${url ? " " + url : ""}`, e.target);
    $("bib").onclick = e => copy(`@${kind}{gholamnia-${p.id},\n  title = {${p.title}},\n  author = {${names}},\n  ${kind === "article" ? "journal" : "booktitle"} = {${p.venue}},\n  year = {${p.year}},\n  note = {${p.ref}}${p.doi ? `,\n  doi = {${p.doi}}` : ""}\n}`, e.target);
    if ($("extra")) ({ zrebar: wetland, "dynamic-tariff": tariff, "tibet-landslides": drivers })[p.id]?.($("extra"));
    road();
    };
    if (STUDIES.includes(p.id)) {
      const s = document.createElement("script");
      s.src = `js/studies/${p.id}.js`;
      s.onload = () => draw(STUDY);
      s.onerror = () => draw();
      document.body.append(s);
    } else draw();
  }
}

/* ---------- the vertical roadmap of a paper: one step is open at a time */
function source(p) {
  const j = JOURNAL[p.id], book = p.type === "Book chapter";
  return j ? `<div class="abs src"><h2>At the ${book ? "publisher" : "journal"}</h2><div><a href="${j[0]}" target="_blank" rel="noopener"><img src="assets/journal/${p.id}.webp" width="${j[2]}" height="${j[3]}" alt="${j[1] === "web" ? "Journal page" : "First page"} of the paper: ${esc(p.title)}"><span>Open the ${book ? "chapter in" : "paper at"} ${esc(p.venue)}</span></a></div></div>` : "";
}
function study(p, S) {
  const list = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`;
  if (!p.steps) return `<section class="band"><div class="wrap"><h2>What it is about</h2><p class="lede">${esc(p.aim)}</p>${source(p)}</div></section>`;
  const tech = p.methods ? `<p class="tech"><b>Techniques:</b> ${esc(p.methods.join(", "))}</p>` : "";
  const key = `<p class="key"><b>${esc(p.key[0])}</b>${esc(p.key[1])}</p>`;
  const steps = S
    ? [["aim", "Background and aim", p.aim, S.why], ["data", "Study area and data", p.data[0], S.data], ["method", "Methodology", p.methods ? p.methods.join(", ") : p.steps[0], tech + S.method],
       ["result", "Results", p.key.join(" "), key + S.result], ["impact", "Conclusions and impact", "What the study offers, and its limits", S.impact]]
    : [["aim", "Aim", p.aim, `<p>${esc(p.aim)}</p>`], ["data", "Study area and data", p.data[0], list(p.data)], ["method", "Methodology", p.steps[0], tech + `<ol>${p.steps.map(x => `<li>${esc(x)}</li>`).join("")}</ol>`],
       ["result", "Key result", p.key.join(" "), key + list(p.found)]];
  return `<section class="band"><div class="wrap">
    ${S ? `<div class="abs"><h2>In brief</h2><div><p>${S.abstract}</p>${S.contrib ? `<p class="mine"><b>My contribution:</b> ${S.contrib}</p>` : ""}</div></div>` : ""}${source(p)}
    <h2 class="roadh">${S ? "The paper, step by step" : "The study as a roadmap"}</h2><p class="hint">Select a step to open it. The other steps close.</p>
    <div class="road">${steps.map(([k, t, tease, body], i) => `<details name="road" id="${k}"${i ? "" : " open"}><summary><span class="stop">${icon(k)}</span><span class="st"><h3>${t}</h3><span class="tease">${esc(tease)}</span></span></summary>
      <div class="body">${body}${steps[i + 1] ? `<p class="on"><button class="btn" data-next="${steps[i + 1][0]}">Next: ${steps[i + 1][1]}</button></p>` : ""}</div></details>`).join("")}</div>
  </div></section>`;
}
function road() {
  const all = [...document.querySelectorAll(".road details")];
  const open = d => {
    all.forEach(x => x.open = x === d);
    const top = d.getBoundingClientRect().top - (document.querySelector(".top")?.getBoundingClientRect().bottom > 0 && getComputedStyle(document.querySelector(".top")).position === "sticky" ? document.querySelector(".top").offsetHeight : 0);
    if (top < 0 || top > innerHeight * .6) scrollBy({ top: top - 12, behavior: "instant" });
  };
  all.forEach(d => {
    d.firstElementChild.onclick = e => { e.preventDefault(); d.open ? d.open = false : open(d); };
    const next = d.querySelector("[data-next]");
    if (next) next.onclick = () => { const n = $(next.dataset.next); open(n); n.firstElementChild.focus({ preventScroll: true }); };
  });
  const asked = all.find(d => "#" + d.id === location.hash);
  if (asked) open(asked);
}

/* ---------- interactive results on three paper pages */
function wetland(box) {
  box.innerHTML = `<div class="live"><div><h4>Watch the wetland change</h4><p>Drag to choose a year, or play all 39.</p>
    <div class="track"><svg id="strip" viewBox="0 0 38 100" preserveAspectRatio="none" aria-hidden="true"></svg><input id="year" type="range" min="1984" max="2022" value="2009" aria-label="Year"><div class="ends"><span>1984</span><span>2022</span></div></div>
    <p><button id="play" class="btn">Play 39 years</button></p>
    <p class="note">Recoloured from Fig. 8 of the paper, CC BY 4.0. Percentages are counted from the map’s pixels.</p></div>
    <div class="lakemap"><div id="lake" role="img"></div><div><output id="lakeYear" for="year"></output><dl class="leg"><div class="water"><dt>Open water</dt><dd id="s0"></dd></div><div class="reed"><dt>Reed</dt><dd id="s1"></dd></div><div class="soil"><dt>Soil and farmland</dt><dd id="s2"></dd></div></dl></div></div></div>`;
  const year = $("year"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const show = () => {
    const i = year.value - 1984;
    $("lake").style.backgroundPosition = `${i % 13 / 12 * 100}% ${Math.floor(i / 13) / 2 * 100}%`;
    $("lake").setAttribute("aria-label", `Classified satellite map of Zrebar Wetland in ${year.value}`);
    $("lakeYear").textContent = year.value;
    ZREBAR[i].forEach((v, k) => $("s" + k).textContent = v < 1 ? "<1%" : Math.round(v) + "%");
  };
  const area = (from, to) => "M" + ZREBAR.map((r, i) => `${i},${from(r)}`).join("L") + "L" + ZREBAR.map((r, i) => `${i},${to(r)}`).reverse().join("L") + "Z";
  $("strip").innerHTML = `<path fill="#dea054" d="${area(() => 0, r => r[2])}"/><path fill="#48ac54" d="${area(r => r[2], r => 100 - r[0])}"/><path fill="#96d6ff" d="${area(r => 100 - r[0], () => 100)}"/>`;
  let timer = 0;
  const stop = () => { clearInterval(timer); timer = 0; $("play").textContent = "Play 39 years"; };
  year.oninput = () => { stop(); show(); };
  $("play").onclick = () => {
    if (timer) return stop();
    year.value = 1984; show(); $("play").textContent = "Pause";
    timer = setInterval(() => { if (+year.value >= 2022) return stop(); year.value = +year.value + 1; show(); }, still ? 900 : 260);
  };
  show();
}
function tariff(box) {
  const FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const hr = h => h === 0 ? "midnight" : h === 12 ? "noon" : h < 12 ? h + " am" : h - 12 + " pm";
  box.innerHTML = `<div class="live"><div><h4>Try the price model</h4><p>Choose a month to see the modelled price for each hour of the day.</p><p class="say" id="say" aria-live="polite"></p></div>
    <div class="panel"><div class="picks twelve" id="months" role="group" aria-label="Month">${FULL.map((m, i) => `<button data-m="${i}" aria-label="${m}">${m.slice(0, 3)}</button>`).join("")}</div>
    <div class="bars" id="bars" role="img" aria-label="Modelled electricity price for each hour of the day">${TARIFF_DEC.map(() => "<i></i>").join("")}</div>
    <div class="ends"><span>Midnight</span><span>6 am</span><span>Noon</span><span>6 pm</span><span>11 pm</span></div><p class="note">Cent per kWh, redrawn from Fig. 10 of the paper.</p></div></div>`;
  const show = m => {
    const price = TARIFF_DEC.map(v => v * TARIFF_6PM[m] / TARIFF_DEC[18]);
    [...$("bars").children].forEach((b, h) => {
      b.style.height = price[h] / 56 * 100 + "%";
      b.style.background = `color-mix(in srgb, #b4470f ${Math.round(Math.max(0, Math.min(1, (price[h] - 8) / 47)) * 100)}%, #7cc4f5)`;
      b.title = `${hr(h)}: ${price[h].toFixed(1)} c/kWh`;
    });
    const lo = price.indexOf(Math.min(...price)), hi = price.indexOf(Math.max(...price));
    $("say").innerHTML = `In ${FULL[m]}, the price peaks at <strong>${price[hi].toFixed(1)} c at ${hr(hi)}</strong> and drops to <strong>${price[lo].toFixed(1)} c at ${hr(lo)}</strong>.`;
    document.querySelectorAll("#months button").forEach((b, i) => b.setAttribute("aria-pressed", i === m));
  };
  $("months").onclick = e => { const b = e.target.closest("button"); if (b) show(+b.dataset.m); };
  show(11);
}
function drivers(box) {
  const R = [["Rainfall",151.87],["Elevation",112.696],["Rock type",89.14],["Vegetation",22.012],["Distance to streams",16.995],["Profile curvature",10.19]];
  box.innerHTML = `<div class="live"><div><h4>What drives landslide risk?</h4><p>Three factors stand out: rainfall, elevation and rock type.</p><p class="note">Importance in the Random Forest model (mean decrease Gini), top six of 13 factors. Redrawn from Fig. 5.</p></div>
    <div class="rank">${R.map(([n, v]) => `<div><span>${n}</span><i style="width:${v / 151.87 * 100}%"></i><b>${Math.round(v)}</b></div>`).join("")}</div></div>`;
}
}
