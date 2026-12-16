/* Air quality section: milestone explorer, summary panel, one profile at a time, analysis tabs.
   Without JavaScript every profile and tab panel stays visible (the page reads as one document). */
(function () {
  const root = document.querySelector(".aq-explorer");
  if (!root) return;
  document.documentElement.classList.add("aq-js");

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const profiles = new Map($$(".aq-profile").map((a) => [a.dataset.profile, a]));
  const previews = new Map($$(".aq-pv").map((d) => [d.dataset.pv, d]));
  const panels = new Map($$(".aq-panel").map((d) => [d.dataset.panel, d]));
  const msText = new Map($$(".aq-tl .aq-text").map((a) => [a.dataset.ms, a.firstChild.textContent.trim()]));
  const msYear = new Map($$(".aq-tl .aq-item").map((li) => [li.dataset.ms, $(".aq-year", li).textContent]));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* Scroll only this page. Element.scrollIntoView would also scroll the dashboard page that
     embeds this one in a frame, pushing the frame's top under the dashboard's header bar. */
  const scrollTo = (el, offset = 8) => {
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? "auto" : "smooth" });
  };
  const scrollNearest = (el) => {
    const r = el.getBoundingClientRect(), h = window.innerHeight;
    if (r.top < 8) window.scrollBy(0, r.top - 8);
    else if (r.bottom > h - 8) window.scrollBy(0, r.bottom - h + 8);
  };

  let current = null;

  /* ---------- selection: summary panel + list highlight ---------- */
  function select(ref, ms) {
    if (!previews.has(ref)) return false;
    previews.forEach((d, k) => { d.hidden = k !== ref; });
    const pv = previews.get(ref);
    const msEl = $(".aq-pv-ms", pv);
    if (msEl) {
      if (ms != null && msText.has(String(ms))) {
        msEl.innerHTML = "<b>" + msYear.get(String(ms)) + "</b> " + msText.get(String(ms)).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
        msEl.hidden = false;
      } else msEl.hidden = true;
    }
    $$(".aq-item", root).forEach((li) => {
      const on = ms != null ? li.dataset.ms === String(ms) : li.dataset.ref === ref;
      li.classList.toggle("sel", on);
      const a = $("a.aq-text, a.aq-pol-link", li); if (a) a.setAttribute("aria-current", on ? "true" : "false");
    });
    current = ref;
    alignPreview();
    return true;
  }

  /* ---------- keep the summary card in view, linked to the selected row ----------
     In two-column layouts the card stays centred in the visible part of the right
     column (kept inside the list's height), and a connector line runs from the
     selected milestone or policy to the card. One-column layouts (narrow screens)
     keep the card in the normal flow above the list, with no connector. */
  const aside = $(".aq-preview", root);
  const listWrap = $(".aq-list-wrap", root);
  const split = aside && aside.parentElement;
  const SVGNS = "http://www.w3.org/2000/svg";
  let link = null;
  if (split) {
    link = document.createElementNS(SVGNS, "svg");
    link.setAttribute("class", "aq-link");
    link.setAttribute("aria-hidden", "true");
    link.innerHTML = '<path class="aq-link-line"/><circle class="aq-link-dot" r="4.5"/><path class="aq-link-head"/>';
    split.appendChild(link);
  }
  /* The part of this page's viewport the reader can actually see. When the page is
     shown in the dashboard's frame, the dashboard itself may scroll the frame partly
     out of view, so clip to the parent window too (same origin only). */
  function visibleBand() {
    let top = 0, bottom = window.innerHeight;
    try {
      const fe = window.frameElement;
      if (fe) {
        const r = fe.getBoundingClientRect();
        top = Math.max(top, -r.top);
        bottom = Math.min(bottom, window.parent.innerHeight - r.top);
      }
    } catch (e) { /* cross-origin parent: use this window only */ }
    return { top, bottom: Math.max(top + 120, bottom) };
  }
  function hideLink() { if (link) link.classList.remove("on"); }
  function alignPreview() {
    if (!aside || !listWrap) return;
    const twoCols = getComputedStyle(aside).position === "relative";
    const li = $$(".aq-list:not([hidden]) .aq-item.sel:not([hidden])", root)[0];
    const card = previews.get(current);
    if (!twoCols || !card || card.hidden) { aside.style.removeProperty("--aq-pv-y"); hideLink(); return; }
    const base = aside.getBoundingClientRect().top;
    const wrap = listWrap.getBoundingClientRect();
    const h = card.offsetHeight;
    const band = visibleBand();
    /* centre the card in the visible band; if it is taller than the band, show its top */
    let target = h <= band.bottom - band.top - 16 ? (band.top + band.bottom) / 2 - h / 2 : band.top + 8;
    const max = Math.max(0, wrap.bottom - base - h);
    const y = Math.round(Math.min(max, Math.max(0, target - base)));
    aside.style.setProperty("--aq-pv-y", y + "px");
    drawLink(li, card, base + y, h);
  }
  function drawLink(li, card, cardTop, cardH) {
    if (!link || !li) { hideLink(); return; }
    const band = visibleBand();
    const row = li.getBoundingClientRect();
    const rowY = row.top + Math.min(row.height / 2, 22);
    if (rowY < band.top + 4 || rowY > band.bottom - 4) { hideLink(); return; }
    const box = split.getBoundingClientRect();
    const x1 = row.right - box.left + 2;
    const x2 = aside.getBoundingClientRect().left - box.left - 1;
    if (x2 - x1 < 6) { hideLink(); return; }
    const y1 = rowY - box.top;
    /* meet the card at the row's height when possible, else at the nearest point on its edge */
    const y2 = Math.min(cardTop + cardH - 28, Math.max(cardTop + 28, rowY)) - box.top;
    const mx = (x1 + x2) / 2;
    $(".aq-link-line", link).setAttribute("d", `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2 - 7},${y2}`);
    $(".aq-link-dot", link).setAttribute("cx", x1); $(".aq-link-dot", link).setAttribute("cy", y1);
    $(".aq-link-head", link).setAttribute("d", `M${x2 - 9},${y2 - 6} L${x2},${y2} L${x2 - 9},${y2 + 6} Z`);
    link.style.setProperty("--c", getComputedStyle(li).getPropertyValue("--c").trim() || getComputedStyle(card).getPropertyValue("--c").trim() || "");
    link.classList.add("on");
  }
  /* A few layout reads per scroll event; cheap enough to run directly */
  const scheduleAlign = () => alignPreview();
  window.addEventListener("resize", scheduleAlign);
  window.addEventListener("scroll", scheduleAlign, { passive: true });
  try {
    if (window.frameElement) {
      window.parent.addEventListener("scroll", scheduleAlign, { passive: true });
      window.parent.addEventListener("resize", scheduleAlign);
    }
  } catch (e) { /* cross-origin parent */ }

  /* ---------- full profile: show one at a time ---------- */
  function openProfile(ref, scroll = true, ms = null) {
    if (!profiles.has(ref)) return false;
    profiles.forEach((a, k) => { a.classList.toggle("is-open", k === ref); });
    if (ms == null && current === ref) {
      /* keep the milestone already selected for this policy */
    } else select(ref, ms);
    if (scroll) scrollTo($("#profiles") || profiles.get(ref));
    return true;
  }

  /* ---------- analysis tabs ---------- */
  function openTab(key, scroll = true) {
    if (!panels.has(key)) return false;
    panels.forEach((p, k) => p.classList.toggle("is-open", k === key));
    $$(".aq-tabs [data-tab]").forEach((b) => {
      const on = b.dataset.tab === key;
      b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (scroll) scrollTo($("#analysis"));
    return true;
  }

  /* Any link or button that points at a profile, a preview or a tab */
  function route(ref, opts = {}) {
    if (profiles.has(ref)) {
      if (opts.preview) return select(ref, opts.ms);
      return openProfile(ref, opts.scroll !== false);
    }
    if (previews.has(ref) && opts.preview) return select(ref, opts.ms);
    if (panels.has(ref)) return openTab(ref, opts.scroll !== false);
    const theme = document.getElementById(ref);
    if (theme && theme.closest(".aq-panel")) { openTab(theme.closest(".aq-panel").dataset.panel, false); scrollTo(theme); return true; }
    return false;
  }

  document.addEventListener("click", (e) => {
    const listLink = e.target.closest(".aq-list a[data-ref]");
    if (listLink) {
      e.preventDefault();
      const ref = listLink.dataset.ref;
      /* Click: show the summary and open the complete description below */
      clearTimeout(hoverTimer);
      route(ref, { preview: true, ms: listLink.dataset.ms });
      if (profiles.has(ref)) openProfile(ref, true, listLink.dataset.ms);
      else if (panels.has(ref)) openTab(ref, true);
      return;
    }
    const open = e.target.closest("[data-open]");
    if (open) { e.preventDefault(); openProfile(open.dataset.open); return; }
    const tabBtn = e.target.closest(".aq-open[data-tab], .aq-tabs [data-tab]");
    if (tabBtn) { e.preventDefault(); openTab(tabBtn.dataset.tab, tabBtn.classList.contains("aq-open")); return; }
    if (e.target.closest(".aq-back")) { e.preventDefault(); scrollTo(root); return; }
    const inner = e.target.closest("a[data-ref]");
    if (inner && route(inner.dataset.ref)) { e.preventDefault(); return; }
    const jump = e.target.closest(".aq-jump a");
    if (jump) { e.preventDefault(); scrollTo(document.getElementById(jump.getAttribute("href").slice(1))); }
  });

  /* Hover (or keyboard focus) on a milestone or policy: update the summary panel only */
  let hoverTimer = null;
  function previewItem(li) {
    if (!li || li.classList.contains("sel")) return;
    const link = $("a.aq-text, a.aq-pol-link", li);
    if (link) route(link.dataset.ref, { preview: true, ms: link.dataset.ms });
  }
  root.addEventListener("mouseover", (e) => {
    const li = e.target.closest(".aq-list .aq-item");
    if (!li) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => previewItem(li), 70);
  });
  root.addEventListener("focusin", (e) => {
    const li = e.target.closest(".aq-list .aq-item");
    if (li) previewItem(li);
  });

  /* Keyboard: arrow keys move through the visible list (preview); Enter opens the full description */
  root.addEventListener("keydown", (e) => {
    if (!["ArrowDown", "ArrowUp"].includes(e.key) || !e.target.closest(".aq-list a")) return;
    const links = $$(".aq-list:not([hidden]) .aq-item:not([hidden]) :is(a.aq-text, a.aq-pol-link)", root).filter((a) => a.offsetParent);
    const i = links.indexOf(e.target);
    const n = links[i + (e.key === "ArrowDown" ? 1 : -1)];
    if (n) { e.preventDefault(); n.focus({ preventScroll: true }); scrollNearest(n); }
  });

  /* ---------- view toggle, theme filter and search ---------- */
  let view = "year", theme = "all", query = "";
  function applyFilter() {
    $$(".aq-list", root).forEach((l) => { l.hidden = l.dataset.list !== view; });
    let shown = 0;
    $$(`.aq-list[data-list="${view}"] .aq-item`, root).forEach((li) => {
      const ok = (theme === "all" || li.dataset.theme === theme) && (!query || li.dataset.search.includes(query));
      li.hidden = !ok; if (ok) shown++;
    });
    $$(".aq-group", root).forEach((g) => { g.hidden = !$$(".aq-item", g).some((li) => !li.hidden); });
    $(".aq-empty", root).hidden = shown > 0;
    const total = $$(`.aq-list[data-list="${view}"] .aq-item`, root).length;
    const noun = view === "year" ? "milestones" : "policies";
    $("#aqCount").textContent = shown === total ? `${total} ${noun} shown.` : `${shown} of ${total} ${noun} shown.`;
    alignPreview();
  }
  function setView(v) {
    view = v;
    $$(".seg [data-view]", root).forEach((x) => x.setAttribute("aria-pressed", x.dataset.view === v ? "true" : "false"));
    applyFilter();
    if (current) select(current);
  }
  $$(".seg [data-view]", root).forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
  const themeSel = $("#aqTheme");
  themeSel.addEventListener("change", () => { theme = themeSel.value; applyFilter(); });
  const search = $("#aqSearch");
  search.addEventListener("input", () => { query = search.value.trim().toLowerCase(); applyFilter(); });
  $("#aqReset").addEventListener("click", () => {
    search.value = ""; query = ""; themeSel.value = "all"; theme = "all"; setView("year");
  });
  applyFilter();

  /* ---------- start state ---------- */
  openTab("why", false);
  const hash = decodeURIComponent((location.hash || "").slice(1));
  const first = $(".aq-tl .aq-item");
  if (hash && route(hash, { scroll: true })) {
    if (profiles.has(hash)) select(hash);
  } else if (first) {
    openProfile(first.dataset.ref, false, first.dataset.ms);
  }
})();
