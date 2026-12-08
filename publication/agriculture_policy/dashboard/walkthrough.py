"""Guided step-by-step walkthrough, shared by "Implementation & methods" and "Results".

A walkthrough replaces a plain tab strip with:
  * a "How to follow" box,
  * a map of the steps grouped into colour-coded stages (A, B, C, D),
  * a panel with a sticky header (step n of N, stage, progress, Previous / Next),
    the step's content and footer buttons naming the neighbouring steps,
  * a sub-menu of the steps in the sidebar (app.route adds it under the active page),
  * visited ticks and #<anchor>-<id> deep links.

The content still lives in a dcc.Tabs (its tab strip hidden), so a page's existing callbacks are untouched.
Styles: the .wk-* rules in assets/style.css. Component ids all start with the walkthrough's prefix.
"""
import json

from dash import html, dcc, Input, Output, State, ALL


class Walkthrough:
    def __init__(self, prefix, tabs_id, steps, stages, hints, live=(), *, noun="Step", anchor="step",
                 live_label="Live", live_title="Includes a live calculator", live_desc="have a live calculator", howto=None):
        """steps: [(value, title, content_fn)]; stages: [(letter, name, sub, [values])]; hints: {value: one line}."""
        self.p, self.tabs_id, self.steps, self.stages = prefix, tabs_id, steps, stages
        self.hints, self.live, self.noun, self.anchor = hints, set(live), noun, anchor
        self.live_label, self.live_title, self.live_desc = live_label, live_title, live_desc
        self.order = [v for v, _, _ in steps]
        self.title = {v: t for v, t, _ in steps}
        assert sorted(self.order) == sorted(v for st in stages for v in st[3]), "every step must sit in exactly one stage"
        self.howto = howto

    # ------------------------------------------------------------------ layout
    def _card(self, v):
        n = self.order.index(v) + 1
        return html.Button(
            id={"type": f"{self.p}-step", "index": v}, n_clicks=0, className="wk-card", title=f"Open {self.noun.lower()} {n}: {self.title[v]}",
            children=[html.Span(str(n), className="wk-num"),
                      html.Span(className="wk-text", children=[html.Span(self.title[v], className="wk-title"),
                                                               html.Span(self.hints.get(v, ""), className="wk-hint")]),
                      html.Span(self.live_label, className="wk-live", title=self.live_title) if v in self.live else None])

    def layout(self):
        p = self.p
        stages = [html.Div(className=f"wk-stage wk-stage-{k.lower()}", children=[
            html.Div(className="wk-stage-head", children=[
                html.Span(k, className="wk-stage-letter"),
                html.Div([html.Div(f"Stage {k}", className="wk-stage-eyebrow"), html.Div(name, className="wk-stage-name"),
                          html.Div(sub, className="wk-stage-sub")])]),
            html.Div(className="wk-stage-steps", children=[self._card(v) for v in vs]),
        ]) for k, name, sub, vs in self.stages]
        noun = self.noun.lower()
        howto = self.howto or [
            html.Li([html.B(f"Pick a {noun}"), f" on the map below. The {noun}s run in order, in {len(self.stages)} stages "
                     f"({self.stages[0][0]} → {self.stages[-1][0]})."]),
            html.Li([html.B("Read it"), " in the panel underneath."]),
            html.Li([html.B("Continue"), " with ", html.Span(f"Next {noun} →", className="wk-kbd"), f" or jump to any {noun} at any time."]),
        ]
        if self.live:
            howto = howto + [html.Li([html.Span(self.live_label, className="wk-live wk-live-inline"), f" marks {noun}s that {self.live_desc}."])]
        return html.Div(className="wk", children=[
            html.Div(className="wk-howto", children=[
                html.Div(className="wk-howto-icon", children="➜"),
                html.Div([html.Div("How to follow this walkthrough", className="wk-howto-title"),
                          html.Ol(className="wk-howto-list", children=howto)]),
            ]),
            html.Div(className="wk-map", children=stages),
            html.Div(id=f"{p}-panel", className="wk-panel", children=[
                html.Div(className="wk-panel-head", children=[
                    html.Div(className="wk-panel-id", children=[html.Div(id=f"{p}-eyebrow", className="wk-eyebrow"),
                                                                html.H3(id=f"{p}-heading", className="wk-heading")]),
                    html.Div(className="wk-panel-nav", children=[
                        html.Button("← Previous", id=f"{p}-prev", n_clicks=0, className="wk-btn wk-btn-ghost"),
                        html.Button(f"Next {noun} →", id=f"{p}-next", n_clicks=0, className="wk-btn")]),
                    html.Div(className="wk-progress", children=html.Div(id=f"{p}-bar", className="wk-bar")),
                ]),
                dcc.Tabs(id=self.tabs_id, value=self.order[0], className="wk-tabs-hidden", parent_className="wk-tabs-parent", children=[
                    dcc.Tab(label=t, value=v, children=html.Div(fn(), className="step-body")) for v, t, fn in self.steps]),
                html.Div(className="wk-panel-foot", children=[
                    html.Button(id=f"{p}-prev2", n_clicks=0, className="wk-foot wk-foot-prev"),
                    html.Button(id=f"{p}-next2", n_clicks=0, className="wk-foot wk-foot-next")]),
            ]),
        ])

    def sidebar(self):
        """Sub-menu shown under the page's link in the sidebar (built by app.route)."""
        return html.Div(className="nav-sub", children=[
            html.Button(id={"type": f"{self.p}-side", "index": v}, n_clicks=0, className="nav-sub-link", title=self.title[v],
                        children=[html.Span(str(i + 1), className="nav-sub-num"), html.Span(self.title[v])])
            for i, v in enumerate(self.order)])

    # ------------------------------------------------------------------ callbacks
    def register(self, app):
        p, order = self.p, self.order
        cfg = json.dumps({"p": p, "order": order, "title": self.title, "anchor": self.anchor, "noun": self.noun,
                          "next": f"Next {self.noun.lower()} →", "prev": f"← Previous {self.noun.lower()}",
                          "stage": {v: [k, name] for k, name, _, vs in self.stages for v in vs}})

        # Choose the step: map cards, sidebar sub-menu, Previous / Next, or the #<anchor>-<id> deep link on load
        app.clientside_callback(
            """function(cards, sides, p1, n1, p2, n2, cur) {
                const C = %s;
                const cc = window.dash_clientside.callback_context;
                // A real click has n_clicks > 0; on first render Dash reports inputs with 0 / null clicks
                const hit = (cc.triggered || []).find(t => t && t.value);
                const trig = hit ? hit.prop_id : ".";
                const S = window.__wk = window.__wk || {}; const st = S[C.p] = S[C.p] || {seen: {}};
                let v = cur || C.order[0];
                if (trig === ".") {
                    const m = (window.location.hash || "").match(new RegExp("^#" + C.anchor + "-([a-z0-9]+)$"));
                    if (m && C.order.includes(m[1])) { v = m[1]; st.move = true; st.deep = true; }
                    // otherwise keep the current step, but return it so the display callback runs
                } else if (trig.charAt(0) === "{") {
                    v = JSON.parse(trig.slice(0, trig.lastIndexOf("."))).index; st.move = true;
                } else {
                    const i = C.order.indexOf(v);
                    if (trig.indexOf(C.p + "-prev") === 0) { v = C.order[Math.max(0, i - 1)]; }
                    else if (trig.indexOf(C.p + "-next") === 0) { v = C.order[Math.min(C.order.length - 1, i + 1)]; }
                    st.move = true;
                }
                return v;
            }""" % cfg,
            Output(self.tabs_id, "value"),
            Input({"type": f"{p}-step", "index": ALL}, "n_clicks"), Input({"type": f"{p}-side", "index": ALL}, "n_clicks"),
            Input(f"{p}-prev", "n_clicks"), Input(f"{p}-next", "n_clicks"), Input(f"{p}-prev2", "n_clicks"), Input(f"{p}-next2", "n_clicks"),
            State(self.tabs_id, "value"),
        )

        # Show it: highlight card and sidebar item, fill the panel header, progress and Previous / Next
        app.clientside_callback(
            """function(v, cardIds, sideIds) {
                const C = %s;
                const order = C.order, n = order.length, i = Math.max(0, order.indexOf(v));
                const S = window.__wk = window.__wk || {}; const st = S[C.p] = S[C.p] || {seen: {}};
                st.seen[v] = true;
                const cls = (base, id) => base + (id.index === v ? " active" : (st.seen[id.index] ? " seen" : ""));
                const prev = i > 0 ? order[i - 1] : null, next = i < n - 1 ? order[i + 1] : null;
                const panelId = C.p + "-panel";
                if (st.move) {
                    st.move = false;
                    try { history.replaceState(history.state, "", "#" + C.anchor + "-" + v); } catch (e) {}
                    const nav = document.getElementById("nav-wrap"); if (nav) { nav.className = "nav-wrap"; }
                    setTimeout(function () {
                        const p = document.getElementById(panelId);
                        if (!p) { return; }
                        const r = p.getBoundingClientRect();
                        if (r.top < 0 || r.top > window.innerHeight * 0.45) { p.scrollIntoView({behavior: "smooth", block: "start"}); }
                        window.dispatchEvent(new Event("resize"));
                    }, 60);
                    if (st.deep) {
                        // deep link on page load: charts and equations above keep growing for a moment, so re-align
                        st.deep = false;
                        [500, 1200, 2200].forEach(function (ms) { setTimeout(function () {
                            const p = document.getElementById(panelId);
                            if (p && Math.abs(p.getBoundingClientRect().top) > 30) { p.scrollIntoView({block: "start"}); }
                        }, ms); });
                    }
                }
                const span = (t, c) => ({namespace: "dash_html_components", type: "Span", props: {children: t, className: c}});
                const foot = (dir, k) => k ? [span(dir, "wk-foot-dir"), span(C.title[k], "wk-foot-title")] : "";
                const sg = C.stage[v];
                return [
                    cardIds.map(id => cls("wk-card", id)),
                    sideIds.map(id => cls("nav-sub-link", id)),
                    C.noun + " " + (i + 1) + " of " + n + "  ·  Stage " + sg[0] + ": " + sg[1],
                    C.title[v],
                    {width: (100 * (i + 1) / n) + "%%"},
                    prev === null, next === null,
                    foot(C.prev, prev), foot(C.next, next),
                    {visibility: prev ? "visible" : "hidden"}, {visibility: next ? "visible" : "hidden"},
                ];
            }""" % cfg,
            Output({"type": f"{p}-step", "index": ALL}, "className"), Output({"type": f"{p}-side", "index": ALL}, "className"),
            Output(f"{p}-eyebrow", "children"), Output(f"{p}-heading", "children"), Output(f"{p}-bar", "style"),
            Output(f"{p}-prev", "disabled"), Output(f"{p}-next", "disabled"),
            Output(f"{p}-prev2", "children"), Output(f"{p}-next2", "children"),
            Output(f"{p}-prev2", "style"), Output(f"{p}-next2", "style"),
            Input(self.tabs_id, "value"),
            State({"type": f"{p}-step", "index": ALL}, "id"), State({"type": f"{p}-side", "index": ALL}, "id"),
        )
