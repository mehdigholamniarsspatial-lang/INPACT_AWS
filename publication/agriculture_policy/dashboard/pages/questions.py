"""Step 2 – research questions, hypotheses, policy context and conceptual framework."""
import plotly.graph_objects as go
from dash import html, dcc, Input, Output

from ..components import page_header, section, card, callout, maths, two_col, badge
from ..data_store import DATA
from ..theme import base_layout, C_M, C_P, C_S, INK2, MUTED, VIOLET

RQS = [
    ("RQ1", "How did exposure to production-pressure and mitigation-related instruments, as measured by P and M, change over 1990–2024?",
     "The two exposure indices, built from instrument scores", "1990–2024, every year",
     "Descriptive measurement. Levels depend on the coding conventions.", "None: no hypothesis is tested"),
    ("RQ2", "How did the agricultural emissions trend change over that period?",
     "Bai–Perron structural breaks; fixed-date tests at 2010 and 2015 as separate evidence", "1990–2024, n = 35",
     "Dated description. Break dates are chosen from the data.",
     "H1: a break lies within ±1 year of 2010 (Food Harvest 2020) or 2015 (quota abolition)"),
    ("RQ3", "How much did changes in emissions intensity offset changes associated with activity and productivity?",
     "Exact scale–intensity (LMDI) decomposition", "1992–2023, 31 annual changes",
     "Accounting identity. It shows how emissions changed, not why.",
     "H2: the intensity offset is below 1 after 2015 (an accounting criterion)"),
    ("RQ4", "Are P and M associated with emissions in a national time-series model, and how large an association could the design detect?",
     "ARDL regression with restricted block bootstrap; power simulation", "1997–2024, n = 28",
     "Conditional association. It is not read causally.",
     "H3a: θ_M < 0 · H3b: θ_P > 0 (supported only if the one-sided and the Holm-adjusted p are both below 0.10) · "
     "H3c: offset ratio ≥ 0.5 (descriptive)"),
]

# Table 1 of the manuscript
CONTEXT = [
    ("1990–2004", "Coupled suckler-cow, special-beef and ewe premia; Agenda 2000 quota increases", "REPS agri-environment scheme (from 1994)"),
    ("2005–2009", "Decoupling ends coupled premia (2005); nitrates derogation (2007); quota increases 2008–2009",
     "Nitrates Action Programme (2006); Farm Waste Management Scheme"),
    ("2010–2014", "Annual quota increases to 2013; Food Harvest 2020 (strategy signal)",
     "AEOS; Carbon Navigator; Sustainable Dairy Assurance Scheme"),
    ("2015–2021", "Quota abolition (2015); TAMS II dairy equipment grants; Food Wise 2025 (strategy signal)",
     "GLAS; suckler genetics and data programmes; Sustainable Beef and Lamb Assurance Scheme"),
    ("2021–2024", "Derogation renewed, tightened from 2024; TAMS 3 grants; Food Vision 2030 (strategy signal)",
     "Chemical-nitrogen maxima (2022); ACRES; SCEP; emissions-target framework (target signal)"),
]


def parse_impl(s):
    out = {}
    for part in str(s).split(";"):
        if ":" not in part:
            continue
        span, v = part.split(":")
        a, b = (span.split("-") + [span])[:2]
        for y in range(int(a), int(b) + 1):
            out[y] = float(v)
    return out


def timeline_fig(which="both"):
    rows = [r for r in DATA["codebook"] if r["policy_set"] != "event" and (which == "both" or r["policy_set"] == which)]
    rows = sorted(rows, key=lambda r: ("PGMT".index(r["policy_set"]), -int(r["start"])))
    fig = go.Figure()
    shown = set()
    for r in rows:
        impl = parse_impl(r["implementation"])
        yrs = sorted(impl)
        runs, cur = [], None
        for y in yrs:
            if cur and y == cur[1] + 1 and impl[y] == cur[2]:
                cur[1] = y
            else:
                if cur: runs.append(cur)
                cur = [y, y, impl[y]]
        if cur: runs.append(cur)
        col = {"P": C_P, "G": C_S, "M": C_M, "T": VIOLET}[r["policy_set"]]
        setname = {"P": "Production pressure (P)", "G": "Strategy signal (G)", "M": "Mitigation (M)", "T": "Target signal (T)"}[r["policy_set"]]
        lab = f"{r['policy_id']} · {r['name'][:38]}{'…' if len(r['name']) > 38 else ''}"
        for a, b, v in runs:
            fig.add_trace(go.Bar(
                y=[lab], x=[b - a + 1], base=[a - 0.45], orientation="h", width=0.7,
                marker=dict(color=col, opacity=0.25 + 0.75 * v, line=dict(width=0)),
                name=setname, legendgroup=setname, showlegend=setname not in shown,
                customdata=[[r["name"], a, b, v, r["bindingness"], r["instrument_type"], r["coverage_key"], r["eligibility"]]],
                hovertemplate="<b>%{customdata[0]}</b><br>%{customdata[1]}–%{customdata[2]} · implementation I = %{customdata[3]}"
                              "<br>instrument force B = %{customdata[4]} (%{customdata[5]})<br>coverage key: %{customdata[6]}, eligible share e = %{customdata[7]}<extra></extra>"))
            shown.add(setname)
    base_layout(fig, height=max(320, 30 * len(rows) + 90), hover="closest")
    fig.update_layout(barmode="overlay", margin=dict(l=330, r=20, t=40, b=40))
    fig.update_xaxes(range=[1989.5, 2024.9], dtick=5, showgrid=True, gridcolor="#efeee9")
    fig.update_yaxes(showgrid=False, tickfont=dict(size=12))
    for y in (2005, 2015):
        fig.add_vline(x=y - 0.5, line=dict(color=MUTED, dash="dot", width=1))
    return fig


def framework():
    box = lambda t, s, cls="": html.Div(className=f"fw-box {cls}", children=[html.Div(t, className="fw-t"), html.Div(s, className="fw-s")])
    return html.Div(className="fw", children=[
        html.Div(className="fw-col", children=[
            box("Production pressure  P", "coupled premia · quota increases & abolition · derogation · dairy equipment grants", "fw-p"),
            box("Mitigation exposure  M", "nitrates rules · agri-environment schemes · assurance · genetics · advisory", "fw-m")]),
        html.Div(className="fw-col fw-arrows", children=[html.Div("raises (+) →", className="fw-arrow up"),
                                                          html.Div("lowers (−) →", className="fw-arrow down")]),
        html.Div(className="fw-col", children=[
            box("Scale", "herd size, N use, milk yield"),
            box("Intensity", "emissions per litre, per head, per kg N")]),
        html.Div(className="fw-col fw-arrows", children=[html.Div("×", className="fw-times")]),
        html.Div(className="fw-col", children=[box("CRF3 emissions", "E = Scale × Intensity", "fw-e")]),
    ])


def layout():
    return html.Div([
        page_header("Step 2 · Research questions", "Four questions, each matched to what the data can support",
                    "The first three questions are descriptive. The fourth asks about association, and how large an association a short national "
                    "series could detect. The study was not pre-registered."),
        section("Research questions",
                html.Div(className="rq-grid", children=[
                    html.Div(className="rq-card", children=[
                        html.Div(rq, className="rq-tag"), html.H3(q),
                        html.Div([html.Span("Analysis", className="rq-lab"), html.P(t)]),
                        html.Div([html.Span("Sample", className="rq-lab"), html.P(n)]),
                        html.Div([html.Span("What the answer is", className="rq-lab"), html.P(s)]),
                        html.Div([html.Span("Hypothesis on record", className="rq-lab"), html.P(h)]),
                    ]) for rq, q, t, n, s, h in RQS]),
                callout("read", "Secondary analyses",
                        "Exploratory or diagnostic work supports the four questions: mitigation sub-indices by instrument type (H4a: mandatory instruments "
                        "have the largest negative association), regional exposure patterns (H4b: more dairy-exposed regions expanded more after 2015), "
                        "regressions of the decomposition components on index changes, an outcome-based check and identification diagnostics."),
                callout("caution", "About the hypotheses",
                        "The directional hypotheses, one-sided tests at the 10% level and decision rules were set out in a draft written before any results "
                        "existed. The Holm adjustment was added later and can only make a hypothesis harder to support. The verdicts record those "
                        "rules; the estimates, their intervals and their evidential status carry the interpretation.")),
        section("Conceptual framework: emissions = scale × intensity",
                card(framework(),
                     html.P("Arrows are proposed pathways, not estimated effects.", className="fig-note")),
                html.Div(className="grid-2", children=[
                    card(html.H3("Intensity offset"),
                         maths(r"IO=\frac{-\Delta E^{\text{intensity}}}{\Delta E^{\text{activity}}+\Delta E^{\text{productivity}}}"),
                         html.P("The fraction of the emissions increase from larger herds, more nitrogen and higher yields that was cancelled by lower "
                                "emissions per unit. IO = 1 would mean that intensity gains fully cancelled scale growth. It is an accounting "
                                "quantity and identifies no cause.")),
                    card(html.H3("Two exposure indices"),
                         maths(r"P_t=\sum_{q\in\mathcal P}x_{qt},\qquad M_t=\sum_{p\in\mathcal M}x_{pt}"),
                         html.P("Each instrument's annual score x combines implementation, emissions coverage, eligibility and legal force. P and M are "
                                "sums of these scores. They are not shares of emissions covered and do not measure policy effort, stringency or effect.")),
                ]),
                callout("plain", "In plain words",
                        "Production-pressure instruments raise the incentive to expand livestock numbers, output or nitrogen use. Mitigation-related "
                        "instruments have a documented channel to lower emissions per unit or to limit an emissions source, whatever their primary "
                        "objective. When activity grows, total emissions fall only if intensity falls by more.")),
        section("Policy context: two sets of instruments over the same years",
                card(
                    html.Div(className="control-row", children=[
                        html.Span("Show:", className="ctl-label"),
                        dcc.RadioItems(id="q-set", value="both", inline=True, className="seg",
                                       options=[{"label": "All", "value": "both"}, {"label": "Pressure (P)", "value": "P"},
                                                {"label": "Strategies (G)", "value": "G"}, {"label": "Mitigation-related (M)", "value": "M"},
                                                {"label": "Target (T)", "value": "T"}])]),
                    dcc.Graph(id="q-timeline", figure=timeline_fig(), config={"displaylogo": False}, className="graph"),
                    html.P("Each bar shows when an instrument was in force; darker shading = higher implementation level I. "
                           "Hover over a bar to see its force, coverage and eligibility scores.", className="fig-note")),
                html.Div(className="table-like", children=[
                    html.Div(className="tl-row tl-head", children=[html.Div("Period"), html.Div("Production pressure"), html.Div("Mitigation-related instruments")]),
                    *[html.Div(className="tl-row", children=[html.Div(p, className="tl-period"), html.Div(a), html.Div(b)]) for p, a, b in CONTEXT],
                ]),
                html.P("Strategies and the target framework are non-binding signals. They are reported separately and are not part of P or M.",
                       className="fig-note"),
                callout("read", "What to notice",
                        "No instrument in M limits animal numbers. Its largest element, the Nitrates Action Programme, is a water-quality regulation, and "
                        "most of the others are voluntary schemes.")),
    ])


def register_callbacks(app):
    @app.callback(Output("q-timeline", "figure"), Input("q-set", "value"))
    def _t(which):
        return timeline_fig(which)
