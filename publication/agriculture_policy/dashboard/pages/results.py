"""Step 5 – results, each with a plain-language reading."""
import math
import plotly.graph_objects as go
from plotly.subplots import make_subplots
from dash import html, dcc, Input, Output

from ..walkthrough import Walkthrough
from ..components import (page_header, section, card, callout, kpi, kpi_row, table, num, two_col, md, badge, details)
from ..data_store import R4, DATA, KEY, YEARS, COLS, series, value, fmt, pfmt, EVENTS, PHASES, CODEBOOK, phase_label
from ..theme import (base_layout, add_events, empty_fig, PAL, C_M, C_P, C_S, INK, INK2, MUTED, GRID, BLUE, ORANGE, AQUA, YELLOW,
                     MAGENTA, VIOLET, RED, GREEN, FACTOR_COL, FACTOR_LAB, COMP_LAB, REGION_COL, GRAPH_CONFIG)

K = KEY


def sig_word(p):
    """Plain-language significance of a p-value under the study's pre-specified 10% rule."""
    return "significant at the 5% level" if p < 0.05 else ("significant only at the 10% level" if p < 0.10 else "not significant")


P_STEP_NOTE = {2008: "first full year of the derogation; 2% quota increase", 2016: "quota abolition and TAMS II at full scale"}


def pct(x):
    return 100 * (math.exp(x) - 1)


def quant(xs, q):
    s = sorted(x for x in xs if x is not None)
    i = (len(s) - 1) * q
    lo, hi = int(math.floor(i)), int(math.ceil(i))
    return s[lo] + (s[hi] - s[lo]) * (i - lo)


def fig_note(t):
    return html.P(t, className="fig-note")


def reading(shows, how, finding=None):
    kids = [callout("plain", "What this shows", shows), callout("read", "How to read it", how)]
    if finding:
        kids.append(callout("finding", "Finding", finding))
    return html.Div(className="readings", children=kids)


# ------------------------------------------------------------------ scorecard
REV = K["revision"]
T01 = REV["T01"]
B_BOOT = T01["P"]["B"]
IO_LO, IO_HI = min(r["intensity_offset_P4"] for r in DATA["lmdi_sens"]), max(r["intensity_offset_P4"] for r in DATA["lmdi_sens"])
SUB_LABEL = {"mandatory": "regulatory (mandatory)", "incentive": "incentive (voluntary)", "voluntary": "information (voluntary)"}


def rule(ix):
    """Decision rule for H3a/H3b: one-sided bootstrap p and Holm-adjusted p both below 0.10."""
    return T01[ix]["p_one_sided"] < 0.10 and T01[ix]["p_holm"] < 0.10


_br = K["breaks"]
R4_N_MET = (sum(bool(r["H3b_rule_met"]) for r in R4["lag_grid"]) + sum(bool(r["H3b_rule_met"]) for r in R4["block"] if "baseline" not in r["spec"])
            + sum(bool(r["H3b_rule_met"]) for r in R4["index_variants"]["models"] if "baseline structure" in r["spec"]) + int(bool(R4["cattle"]["H3b_rule_met"]))) if R4 else 0
R4_N_SPECS = (len(R4["lag_grid"]) - 1 + len([r for r in R4["block"] if "baseline" not in r["spec"]])
              + len([r for r in R4["index_variants"]["models"] if "baseline structure" in r["spec"]]) + 1) if R4 else 0
VERDICTS = [
    ("H1", "Breaks at 2010 or 2015", "Supported" if _br["H1_supported"] else "Not supported", "yes" if _br["H1_supported"] else "no",
     f"{_br['m']} breaks ({', '.join(map(str, _br['break_years']))}); no estimate within ±1 yr of a policy date, but the 2012 break interval spans "
     f"{_br['ci90'][1][0]}–{_br['ci90'][1][1]} and fixed-date tests indicate instability at 2010 and 2015"),
    ("H2", "Intensity offset < 1 after 2015", "Accounting result", "na",
     f"IO = {K['lmdi']['P4_intensity_offset']:.2f} ({IO_LO:.2f}–{IO_HI:.2f} across EF ratios); near-tautological, reported as description"),
    ("H3a", "Mitigation exposure is associated with lower emissions (θ_M < 0)", "Supported" if rule("M") else "Not supported", "yes" if rule("M") else "no",
     f"θ_M = {T01['M']['theta']:+.2f}; one-sided p = {T01['M']['p_one_sided']:.3f}; Holm p = {T01['M']['p_holm']:.3f}"),
    ("H3b", "Pressure is associated with higher emissions (θ_P > 0)", "Supported" if rule("P") else "Not supported", "yes" if rule("P") else "no",
     f"θ_P = {T01['P']['theta']:+.2f}; one-sided p = {T01['P']['p_one_sided']:.3f} (MC SE {T01['P']['mc_se']:.3f}); Holm p = {T01['P']['p_holm']:.3f}"
     + (f"; the rule is met in {R4_N_MET} of {R4_N_SPECS} sensitivity settings, so the verdict is fragile" if R4 else "")),
    ("H3c", "Offset ratio ≥ 0.5", "Not identifiable", "na", "the model-implied mitigation quantity is positive for every base year, so the offset ratio is undefined"),
    ("H4a", "Mandatory instruments have the strongest negative association", "Not supported", "no",
     f"mandatory θ = {K['subindex']['mandatory']['theta']:+.2f} (p = {K['subindex']['mandatory']['p_boot_one_sided']:.2f}); exploratory"),
    ("H4b", "Exposed regions expanded more after 2015", "Not supported", "no", "significant 2010 placebo: regional divergence began before 2015; descriptive"),
]


def scorecard():
    return html.Div(className="score-grid", children=[
        html.Div(className=f"score-card v-{tone}", children=[
            html.Div(className="score-top", children=[html.Span(h, className="score-h"),
                                                      html.Span(("✓ " if tone == "yes" else "✕ " if tone == "no" else "○ ") + verdict, className="score-v")]),
            html.Div(t, className="score-t"), html.Div(ev, className="score-e")]) for h, t, verdict, tone, ev in VERDICTS])


def evidence_table():
    """Principal results and their evidential status (Table 2 of the manuscript)."""
    t8, rt, l = REV["T08"], REV["T04"][1], K["lmdi"]
    m = R4["impact_intervals"] if R4 else []
    lo, hi = next(((x["theta_lo90"], x["theta_hi90"]) for x in m if x["index"] == "M" and "theta_lo90" in x), (None, None))
    if lo is None:
        base = next(x for x in R4["lag_grid"] if x["spec"] == "ARDL(1,0,0)") if R4 else None
        lo, hi = (base["theta_M_lo90"], base["theta_M_hi90"]) if base else (float("nan"), float("nan"))
    rows = [
        ("RQ1 · Exposure trajectories",
         f"Both portfolios higher in 2016–2022 than in 2005. In 2024, climate-primary instruments supply {t8['M_climate_2024']:.3f} of M = "
         f"{K['policy']['M_2024']:.3f}; the Nitrates Action Programme {t8['M02_share_2024'] * K['policy']['M_2024']:.3f}",
         "Documented measurement; levels depend on coding conventions"),
        ("RQ2 · Emissions trend", f"Breaks at {', '.join(map(str, _br['break_years']))}; upturn dated 2010–2015, depending on the specification",
         "Descriptive; break dates are data-dependent"),
        ("RQ3 · Scale and intensity", f"Intensity offset {l['P4_intensity_offset']:.2f} ({IO_LO:.2f}–{IO_HI:.2f}) in 2014–2021; dairy emissions per cow rose",
         "Accounting identity; no causal attribution"),
        ("RQ4 · Pressure association",
         f"θ_P = {T01['P']['theta']:.2f}; one-sided p = {T01['P']['p_one_sided']:.3f}, Holm p = {T01['P']['p_holm']:.3f}; {rt['theta_P']:.2f} with regime trends",
         "Conditional association; rule not met; fragile"),
        ("RQ4 · Mitigation association",
         f"θ_M = {T01['M']['theta']:.2f} ({lo:.2f} to {hi:.2f}); smallest detectable effect ≈ {-t8['MDE_M_pct_over_observed_change']:.0f}% of emissions".replace("(-", "(−"),
         "Uninformative about realistic effects"),
        ("Instrument types; regions", "No stable ranking of instrument types; regional divergence predates 2015", "Exploratory; pre-trend check fails"),
        ("Decomposition link; outcome check", "Changes in P align in sign with activity; no clear co-movement of S with adjusted emissions", "Diagnostic; low power"),
    ]
    return table([{"q": a, "r": b, "s": c} for a, b, c in rows], [("q", "Question"), ("r", "Principal result"), ("s", "Evidential status")], sort=False)


# ------------------------------------------------------------------ figures
# Primary-objective tag of each mitigation-related instrument (codebook, Supplementary Table S1.9b)
OBJECTIVES = [("Water quality", ["M02", "M03", "M09"], BLUE), ("Biodiversity and landscape", ["M01", "M04", "M07", "M10"], AQUA),
              ("Market assurance", ["M06", "M11"], YELLOW), ("Climate", ["M05", "M08"], VIOLET)]


def objective_fig():
    sc = DATA["scoreM"]
    fig = go.Figure()
    for lab, ids, col in OBJECTIVES:
        fig.add_trace(go.Bar(x=sc["years"], y=[sum(v) for v in zip(*(sc["cols"][i] for i in ids))], name=f"M: {lab.lower()}",
                             marker=dict(color=col, line=dict(color="#fcfcfb", width=0.6)), hovertemplate=f"{lab}: %{{y:.3f}}<extra></extra>"))
    ys, v = series("P")
    fig.add_trace(go.Scatter(x=ys, y=v, name="Production pressure P", mode="lines", line=dict(color=C_P, width=3),
                             hovertemplate="P: %{y:.3f}<extra></extra>"))
    base_layout(fig, height=420, ytitle="index value")
    fig.update_layout(barmode="stack", bargap=0.12)
    return fig


def indices_fig(show):
    fig = go.Figure()
    spec = [("M", "Mitigation exposure M", C_M, "solid"), ("P", "Production pressure P", C_P, "solid"), ("S", "Descriptive balance S = M − P", C_S, "dash"),
            ("G", "Strategy signal G", INK2, "dot"), ("T", "Target signal T", VIOLET, "dot"),
            ("S_exM02", "S without the Nitrates Action Programme", C_S, "dot")]
    for c, lab, col, dash in spec:
        if c not in show:
            continue
        ys, v = series(c)
        fig.add_trace(go.Scatter(x=ys, y=v, name=lab, mode="lines", line=dict(color=col, width=2.5, dash=dash),
                                 hovertemplate=f"{lab}: %{{y:.3f}}<extra></extra>"))
    fig.add_hline(y=0, line=dict(color=AXIS_COL, width=1))
    base_layout(fig, height=420, ytitle="index value")
    add_events(fig, EVENTS)
    return fig


AXIS_COL = "#c3c2b7"


def breaks_fig(show_ci=True):
    ys, e = series("crf3_kt")
    fig = go.Figure()
    br = K["breaks"]
    if show_ci:
        for (a, b) in br["ci90"]:
            fig.add_vrect(x0=a - 1, x1=b, fillcolor="rgba(235,104,52,0.10)", line_width=0)
    fig.add_trace(go.Scatter(x=ys, y=[v / 1e3 for v in e], name="CRF3 emissions (observed)", mode="lines+markers",
                             line=dict(color=BLUE, width=2), marker=dict(size=6), hovertemplate="%{x}: %{y:.2f} Mt<extra></extra>"))
    fit = DATA["fit_m"]
    edges = [1990] + br["break_years"] + [2025]
    slopes = br["segment_slopes_pct"]
    for j in range(len(edges) - 1):
        seg = [(y, f) for y, f in zip(ys, fit) if edges[j] <= y < edges[j + 1]]
        fig.add_trace(go.Scatter(x=[s[0] for s in seg], y=[s[1] / 1e3 for s in seg], mode="lines", line=dict(color=ORANGE, width=3),
                                 name="Bai–Perron segmented trend" if j == 0 else None, showlegend=j == 0,
                                 hovertemplate=f"segment {edges[j]}–{edges[j + 1] - 1}: {slopes[j]:+.2f}%/yr<extra></extra>"))
        mid = seg[len(seg) // 2]
        fig.add_annotation(x=mid[0], y=mid[1] / 1e3, text=f"<b>{slopes[j]:+.2f}%/yr</b>".replace("-", "−"), showarrow=False, yshift=-22,
                           font=dict(color=ORANGE, size=12))
    for b in br["break_years"]:
        fig.add_vline(x=b - 0.5, line=dict(color=ORANGE, width=1.2, dash="dash"))
    add_events(fig, EVENTS)
    base_layout(fig, height=440, ytitle="Mt CO₂e")
    return fig


def lmdi_phase_fig():
    rows = DATA["lmdi_phase"]
    fig = go.Figure()
    labs = [f"{phase_label(r['phase']).split(' ')[0]}<br>{r['years']}" for r in rows]
    for f in ["activity", "productivity", "intensity", "other"]:
        fig.add_trace(go.Bar(x=labs, y=[r[f] for r in rows], name=FACTOR_LAB[f], marker=dict(color=FACTOR_COL[f], cornerradius=3),
                             hovertemplate=f"{FACTOR_LAB[f]}: %{{y:+,.0f}} kt<extra></extra>"))
    fig.add_trace(go.Scatter(x=labs, y=[r["net_change"] for r in rows], name="Net change", mode="markers+text",
                             marker=dict(symbol="diamond", size=12, color=INK, line=dict(color="white", width=1.5)),
                             text=[f"{r['net_change']:+,.0f}".replace("-", "−") for r in rows], textposition="top center",
                             hovertemplate="Net: %{y:+,.0f} kt<extra></extra>"))
    fig.add_hline(y=0, line=dict(color=AXIS_COL))
    base_layout(fig, height=440, ytitle="kt CO₂e, cumulative within phase")
    fig.update_layout(barmode="group", bargap=0.25, bargroupgap=0.06)
    return fig


def lmdi_component_fig(phase_code):
    ph = next(p for p in PHASES if p[0] == phase_code)
    rows = [r for r in DATA["lmdi_annual"] if ph[2] < r["year"] <= ph[3]] if phase_code != "A" else \
           [r for r in DATA["lmdi_annual"] if 1992 < r["year"] <= 2004]
    agg = {}
    for r in rows:
        agg.setdefault(r["component"], {}).setdefault(r["factor"], 0)
        agg[r["component"]][r["factor"]] += r["effect"]
    comps = ["dairy", "other_cattle", "sheep", "soils_fert", "soils_manureN", "other"]
    fig = go.Figure()
    for f in ["activity", "productivity", "intensity", "other"]:
        fig.add_trace(go.Bar(y=[COMP_LAB[c] for c in comps], x=[agg.get(c, {}).get(f, 0) for c in comps], orientation="h",
                             name=FACTOR_LAB[f], marker=dict(color=FACTOR_COL[f], line=dict(color="#fcfcfb", width=1)),
                             hovertemplate=f"%{{y}} · {FACTOR_LAB[f]}: %{{x:+,.0f}} kt<extra></extra>"))
    fig.add_vline(x=0, line=dict(color=INK2, width=1))
    base_layout(fig, height=380, xtitle="kt CO₂e", hover="closest", title=f"{ph[0]} {ph[1]} ({ph[2]}–{ph[3]}): which component moved")
    fig.update_layout(barmode="relative", margin=dict(l=170))
    fig.update_yaxes(autorange="reversed")
    return fig


def lmdi_annual_fig():
    by = {}
    for r in DATA["lmdi_annual"]:
        by.setdefault(r["year"], {}).setdefault(r["factor"], 0)
        by[r["year"]][r["factor"]] += r["effect"]
    yrs = sorted(by)
    fig = go.Figure()
    for f in ["activity", "productivity", "intensity", "other"]:
        fig.add_trace(go.Bar(x=yrs, y=[by[y].get(f, 0) for y in yrs], name=FACTOR_LAB[f], marker=dict(color=FACTOR_COL[f], line=dict(color="#fcfcfb", width=0.8)),
                             hovertemplate=f"{FACTOR_LAB[f]}: %{{y:+,.0f}} kt<extra></extra>"))
    fig.add_trace(go.Scatter(x=yrs, y=[sum(by[y].values()) for y in yrs], name="Annual change in CRF3", mode="markers",
                             marker=dict(color=INK, size=7, symbol="diamond"), hovertemplate="ΔCRF3: %{y:+,.0f} kt<extra></extra>"))
    for p in PHASES[1:]:
        fig.add_vline(x=p[2] + 0.5, line=dict(color=MUTED, dash="dot", width=1))
    base_layout(fig, height=400, ytitle="kt CO₂e, year-on-year")
    fig.update_layout(barmode="relative")
    return fig


def forest_fig():
    bd = DATA["boot_draws"]
    rows = []
    for v, col, lab in [("P", C_P, "θ_P · production pressure"), ("M", C_M, "θ_M · mitigation")]:
        draws = [r[f"theta_{v}"] for r in bd]
        rows.append((lab, K["ardl"][f"theta_{v}"], quant(draws, 0.05), quant(draws, 0.95), col, K["ardl"][f"p_boot_{v}"]))
    fig = go.Figure()
    for lab, t, lo, hi, col, p in rows:
        fig.add_trace(go.Scatter(x=[t], y=[lab], mode="markers", marker=dict(size=14, color=col, line=dict(color="white", width=2)),
                                 error_x=dict(type="data", symmetric=False, array=[hi - t], arrayminus=[t - lo], color=col, thickness=3, width=8),
                                 name=lab, showlegend=False,
                                 hovertemplate=f"{lab}<br>estimate {t:.3f}<br>90% bootstrap interval [{lo:.3f}, {hi:.3f}]<br>one-sided p = {p:.3f}<extra></extra>"))
        fig.add_annotation(x=hi, y=lab, text=f"  {t:.2f} [{lo:.2f}, {hi:.2f}]", showarrow=False, xanchor="left", font=dict(color=INK2))
    fig.add_vline(x=0, line=dict(color=INK2, width=1.2))
    fig.add_annotation(x=0, y=1.08, yref="paper", text="← lower emissions   |   higher emissions →", showarrow=False, font=dict(size=11, color=MUTED))
    base_layout(fig, height=260, legend=False, xtitle="steady-state multiplier θ implied by the fitted model (log points per index unit)", hover="closest")
    fig.update_xaxes(range=[-0.6, 1.6], showgrid=True, gridcolor=GRID)
    fig.update_layout(margin=dict(l=200, t=40))
    return fig


def boot_scatter_fig():
    bd = DATA["boot_draws"]
    fig = go.Figure(go.Scatter(x=[r["theta_M"] for r in bd], y=[r["theta_P"] for r in bd], mode="markers",
                               marker=dict(size=6, color=VIOLET, opacity=0.35), name="bootstrap draw",
                               hovertemplate="θ_M %{x:.2f}, θ_P %{y:.2f}<extra></extra>"))
    fig.add_trace(go.Scatter(x=[K["ardl"]["theta_M"]], y=[K["ardl"]["theta_P"]], mode="markers", name="estimate",
                             marker=dict(size=14, color=INK, symbol="x")))
    fig.add_vline(x=0, line=dict(color=INK2)); fig.add_hline(y=0, line=dict(color=INK2))
    fig.add_annotation(x=-0.3, y=1.25, text="'offsetting' quadrant<br>(θ_M < 0, θ_P > 0)", showarrow=False,
                       font=dict(size=11, color=MUTED))
    base_layout(fig, height=360, xtitle="θ_M (mitigation)", ytitle="θ_P (pressure)", hover="closest",
                title=f"{len(bd):,} unrestricted bootstrap draws of (θ_M, θ_P)")
    return fig


def cf_paths_fig(show):
    rows = DATA["paths"]
    yrs = [r["Year"] for r in rows]
    fig = go.Figure()
    spec = [("observed_kt", "Observed", INK, "solid", 3), ("no_pressure_change_kt", "P frozen at 2000", C_P, "dash", 2.5),
            ("no_mitigation_change_kt", "M frozen at 2000", C_M, "dash", 2.5), ("neither_kt", "Both frozen at 2000", AQUA, "dot", 2.5)]
    for c, lab, col, dash, w in spec:
        if c != "observed_kt" and c not in show:
            continue
        fig.add_trace(go.Scatter(x=yrs, y=[r[c] / 1e3 for r in rows], name=lab, mode="lines", line=dict(color=col, dash=dash, width=w),
                                 hovertemplate=f"{lab}: %{{y:.2f}} Mt<extra></extra>"))
        fig.add_annotation(x=2024, y=rows[-1][c] / 1e3, text=f" {lab}", showarrow=False, xanchor="left", font=dict(size=11, color=col))
    base_layout(fig, height=430, ytitle="Mt CO₂e")
    fig.update_xaxes(range=[1999.5, 2029])
    return fig


def effect_hist_fig(which):
    bd = DATA["boot_draws"]
    xs = [pct(r["dP" if which == "P" else "dM"]) for r in bd]
    est = K["offset"]["pressure_effect_pct" if which == "P" else "mitigation_effect_pct"]
    lo, hi = quant(xs, 0.05), quant(xs, 0.95)
    col = C_P if which == "P" else C_M
    fig = go.Figure(go.Histogram(x=xs, nbinsx=45, marker=dict(color=col, opacity=0.5, line=dict(color="#fcfcfb", width=1)),
                                 hovertemplate="%{x:.1f}%: %{y} draws<extra></extra>"))
    fig.add_vrect(x0=lo, x1=hi, fillcolor="rgba(0,0,0,0.04)", line_width=0)
    fig.add_vline(x=est, line=dict(color=INK, width=2)); fig.add_vline(x=0, line=dict(color=RED, width=1.5, dash="dot"))
    fig.add_annotation(x=est, y=1, yref="paper", text=f"estimate {est:+.1f}%<br>90%: [{lo:+.1f}, {hi:+.1f}]", showarrow=False, xanchor="left",
                       yanchor="top", xshift=6)
    base_layout(fig, height=320, legend=False, hover="closest", ytitle="draws",
                xtitle=f"effect of the {'pressure' if which == 'P' else 'mitigation'} change since 2000 on 2024 emissions, %")
    return fig


def robust_fig(param):
    rows = [r for r in DATA["robust"] if r.get(f"theta_{param}") is not None]
    rows = sorted(rows, key=lambda r: (not r["variant"].startswith("leave"), r[f"theta_{param}"]))
    pk = f"p_boot_{param}"
    col = C_P if param == "P" else C_M
    sig = [r.get(pk) is not None and r[pk] < 0.10 for r in rows]
    fig = go.Figure(go.Scatter(
        x=[r[f"theta_{param}"] for r in rows], y=[r["variant"] for r in rows], mode="markers",
        marker=dict(size=12, color=[col if s else "white" for s in sig], line=dict(color=col, width=2), symbol="circle"),
        customdata=[[r.get(pk), r.get("n")] for r in rows],
        hovertemplate="%{y}<br>θ = %{x:.3f}<br>one-sided p = %{customdata[0]:.3f} · n = %{customdata[1]}<extra></extra>"))
    fig.add_vline(x=0, line=dict(color=INK2))
    base_val = K["ardl"][f"theta_{param}"]
    fig.add_vline(x=base_val, line=dict(color=col, dash="dot"))
    base_layout(fig, height=34 * len(rows) + 80, legend=False, hover="closest", xtitle=f"θ_{param}")
    fig.update_layout(margin=dict(l=330, t=20))
    fig.update_xaxes(showgrid=True, gridcolor=GRID)
    return fig


def power_fig():
    fig = go.Figure()
    for v, col in [("M", C_M), ("P", C_P)]:
        rows = [r for r in DATA["power"] if r["index"] == v]
        fig.add_trace(go.Scatter(x=[r["theta_abs"] for r in rows], y=[r["power_size_adjusted"] for r in rows], name=f"θ_{v}",
                                 mode="lines+markers", line=dict(color=col, width=2.5), marker=dict(size=8),
                                 hovertemplate=f"θ_{v}: |θ| = %{{x}} → power %{{y:.2f}}<extra></extra>"))
    fig.add_hline(y=0.8, line=dict(color=MUTED, dash="dot"))
    fig.add_annotation(x=1.5, y=0.8, text="80% power", showarrow=False, xanchor="right", yanchor="bottom", font=dict(color=INK2, size=11))
    fig.add_vline(x=K["power"]["MDE_P"], line=dict(color=MUTED, dash="dot"))
    fig.add_annotation(x=K["power"]["MDE_P"], y=0.05, text=f" MDE ≈ {K['power']['MDE_P']:.2f}", showarrow=False, xanchor="left", font=dict(color=INK2, size=11))
    base_layout(fig, height=340, xtitle="true |θ| (log points per index unit)", ytitle="size-adjusted power", hover="x unified")
    fig.update_yaxes(range=[0, 1.02])
    return fig


def its_fig():
    rows = [r for r in DATA["its"]]
    fig = go.Figure()
    for out, col in [("CRF3 emissions", BLUE), ("Dairy cows", ORANGE)]:
        rr = [r for r in rows if r["outcome"] == out]
        fig.add_trace(go.Bar(x=[str(r["event"]) for r in rr], y=[r["slope_change_pct_per_yr"] for r in rr], name=out,
                             marker=dict(color=col, cornerradius=3),
                             text=[f"p {pfmt(r['p_slope'])}" for r in rr], textposition="outside", cliponaxis=False,
                             hovertemplate=f"{out} %{{x}}: slope change %{{y:+.2f}} pp/yr<extra></extra>"))
    fig.add_hline(y=0, line=dict(color=INK2))
    base_layout(fig, height=360, ytitle="change in trend, percentage points per year", xtitle="pre-specified event", hover="closest")
    fig.update_layout(barmode="group")
    fig.add_annotation(x="2022", y=-7.5, text="descriptive only (3 post-years)", showarrow=False, font=dict(size=11, color=MUTED), yshift=-14)
    return fig


def event_fig(outcome):
    rows = [r for r in DATA["event"] if r["outcome"] == outcome]
    yrs = [r["year"] for r in rows]
    b = [100 * r["beta"] for r in rows]
    lo = [100 * (r["beta"] - 1.645 * r["se"]) for r in rows]
    hi = [100 * (r["beta"] + 1.645 * r["se"]) for r in rows]
    fig = go.Figure()
    fig.add_trace(go.Scatter(x=yrs + yrs[::-1], y=hi + lo[::-1], fill="toself", fillcolor="rgba(42,120,214,0.15)", line=dict(width=0),
                             hoverinfo="skip", name="90% band (5 clusters, indicative)"))
    fig.add_trace(go.Scatter(x=yrs, y=b, mode="lines+markers", line=dict(color=BLUE, width=2.5), marker=dict(size=7), name="event-study coefficient",
                             hovertemplate="%{x}: %{y:+.2f}% per 10 pp exposure<extra></extra>"))
    fig.add_hline(y=0, line=dict(color=INK2)); fig.add_vline(x=2014.5, line=dict(color=MUTED, dash="dot"))
    fig.add_annotation(x=2014.5, y=1, yref="paper", text=" quota abolition", showarrow=False, xanchor="left", yanchor="top", font=dict(color=INK2, size=11))
    base_layout(fig, height=380, ytitle="% difference per 10 pp more pre-2015 dairy exposure (2014 = 0)")
    return fig


def mech_fig():
    rows = DATA["mech"]
    outs = ["activity effect (kt)", "dairy-herd activity effect (kt)", "intensity effect (kt)"]
    fig = go.Figure()
    for pol, col in [("P", C_P), ("M", C_M)]:
        rr = {r["outcome"]: r for r in rows if r["policy"] == pol}
        fig.add_trace(go.Bar(x=[o.replace(" (kt)", "") for o in outs], y=[rr[o]["kt_per_0p1"] for o in outs], name=f"Δ{pol} (per +0.1)",
                             marker=dict(color=col, cornerradius=3), text=[f"p = {rr[o]['p_two_sided']:.2f}" for o in outs],
                             textposition="outside", cliponaxis=False,
                             error_y=dict(type="data", array=[0.1 * 1.645 * rr[o]["se"] for o in outs], color=INK2, thickness=1.2, width=5),
                             hovertemplate=f"Δ{pol}: %{{y:+.1f}} kt per 0.1<extra></extra>"))
    fig.add_hline(y=0, line=dict(color=INK2))
    base_layout(fig, height=400, ytitle="kt CO₂e per +0.1 index units (±90% CI)", hover="closest")
    fig.update_layout(barmode="group")
    return fig


def ceiling_fig(user_g=None):
    rows = DATA["ceiling"]
    labels = ["Trend +0.37%/yr", "−1%/yr", "−2%/yr", "−3%/yr"]
    vals = [r["required_LU_change_vs_2024_pct"] for r in rows]
    cols = [RED, ORANGE, YELLOW, AQUA]
    if user_g is not None:
        labels.append(f"Yours {user_g:+.1f}%/yr".replace("-", "−"))
        vals.append(required_lu(user_g)[1]); cols.append(VIOLET)
    fig = go.Figure(go.Bar(x=labels, y=vals, marker=dict(color=cols, cornerradius=4),
                           text=[f"{v:+.1f}%".replace("-", "−") for v in vals], textposition="outside", cliponaxis=False,
                           hovertemplate="%{x}: livestock units must change by %{y:.1f}% (2024→2030)<extra></extra>"))
    fig.add_hline(y=0, line=dict(color=INK2))
    base_layout(fig, height=360, legend=False, ytitle="required LU change 2024→30, %",
                xtitle="assumed change in emissions per livestock unit", hover="closest")
    fig.update_yaxes(range=[min(vals) - 6, max(3, max(vals) + 5)])
    return fig


def required_lu(g_pct):
    c = K["ceiling_2030"]
    lu24 = value("livestock_units", 2024)
    I24 = c["crf3_2024"] / lu24
    I30 = I24 * (1 + g_pct / 100) ** 6
    lu30 = c["target_2030"] / I30
    return lu30, 100 * (lu30 / lu24 - 1), lu24


def gwp_fig():
    rows = DATA["gwpstar"]
    yrs = [r["Year"] for r in rows]
    fig = go.Figure()
    fig.add_trace(go.Scatter(x=yrs, y=[r["ch4_gwp100_kt"] / 1e3 for r in rows], name="CH₄ in GWP100 (kt CO₂e)", line=dict(color=BLUE, width=2.5)))
    fig.add_trace(go.Scatter(x=yrs, y=[r["ch4_gwpstar_kt"] / 1e3 for r in rows], name="CH₄ in GWP* (CO₂-warming-equivalent)", line=dict(color=ORANGE, width=2.5)))
    fig.add_hline(y=0, line=dict(color=INK2))
    base_layout(fig, height=360, ytitle="Mt CO₂e / CO₂-we")
    return fig


# ------------------------------------------------------------------ tabs
def t_indices():
    p = K["policy"]
    t8 = REV["T08"]
    return html.Div([
        kpi_row(kpi(f"{p['M_2000']:.2f} → {p['M_2024']:.2f}", "Mitigation exposure M, 2000 → 2024", tone="tone-blue"),
                kpi(f"{p['P_2000']:.2f} → {p['P_2024']:.2f}", "Production pressure P, 2000 → 2024", tone="tone-orange"),
                kpi(f"{100 * t8['M02_share_2024']:.0f}%", "of M in 2024 is the Nitrates Action Programme", "water-quality regulation, constant from 2006"),
                kpi(f"{t8['M_climate_2024']:.3f}", f"of M ({p['M_2024']:.3f}) from climate-primary instruments, 2024",
                    f"{t8['M_climate_incl_2024']:.3f} with GLAS and ACRES", tone="tone-aqua")),
        card(dcc.Checklist(id="rs-ix-show", value=["M", "P", "S"], inline=True, className="chk",
                           options=[{"label": " M", "value": "M"}, {"label": " P", "value": "P"}, {"label": " S", "value": "S"},
                                    {"label": " G (strategies)", "value": "G"}, {"label": " T (targets)", "value": "T"},
                                    {"label": " S without the Nitrates Action Programme", "value": "S_exM02"}]),
             dcc.Graph(id="rs-ix-fig", figure=indices_fig(["M", "P", "S"]), config=GRAPH_CONFIG, className="graph")),
        card(html.H3("What the mitigation index is made of: primary objective of each instrument"),
             dcc.Graph(figure=objective_fig(), config=GRAPH_CONFIG, className="graph"),
             fig_note("Water quality: Nitrates Action Programme, Farm Waste Management Scheme, chemical-nitrogen maxima. Biodiversity and landscape: "
                      "REPS, AEOS, GLAS, ACRES (GLAS and ACRES include climate objectives). Market assurance: the two assurance schemes. Climate: "
                      "advisory programmes and suckler programmes.")),
        reading("Annual indices of coded exposure to the 11 mitigation-related instruments (M) and the 5 production-pressure instruments (P) of the "
                "Irish Agricultural Policy Instrument Codebook (IAPIC), and their difference S. National growth strategies (G) and the "
                "emissions-target framework (T) are shown separately and are not part of P, M or S.",
                "M measures coded exposure to instruments with a potential mitigation co-benefit, weighted by implementation, emissions coverage, "
                "eligibility and instrument force; it is not a measure of climate-policy effort. S = M − P is a descriptive balance of the two "
                "indices: its zero point has no substantive meaning, because it depends on where each scale starts. Levels depend on the coding "
                "conventions: with every force value set to 1, M in 2024 would be 1.31 and P 0.37; with overlapping instruments counted once, 0.60 and 0.22.",
                f"P was {value('P', 1995):.3f} in 1990–1999 and {value('P', 2002):.3f} in 2001–2004, while the coupled premia were in force. It fell to "
                f"{value('P', 2005):.2f} at decoupling in 2005 and was rebuilt through the "
                f"derogation, the quota increases, quota abolition and the dairy equipment grants to {p['P_2016_2022'][0]:.3f} in 2016–2022 and "
                f"{p['P_2024']:.3f} in 2024. The largest one-year rise in P (+{p['largest_P_step']:.3f}) was in {p['largest_P_step_year']}. "
                "M rose in three steps: the Nitrates Action Programme and Farm Waste Management Scheme (2006); GLAS, the suckler programmes and "
                "the assurance schemes (2015–2018); and the chemical-nitrogen maxima and ACRES (2022–2024). Both indices were higher in 2016–2022 "
                f"than in 2005, although they rose in the same year in only {p['n_years_both_rose']} of the {p['n_years_either_rose']} years in "
                f"which either rose: the two portfolios accumulated over the same decade rather than in the same years. No instrument in M limits animal numbers. The Nitrates Action Programme supplies "
                f"{100 * t8['M02_share_2024']:.0f}% of M in 2024; climate-primary instruments supply about one tenth "
                f"({t8['M_climate_2024']:.3f}), and instruments with no direct inventory channel {t8['M_none_channel_2024']:.3f}. Without the "
                f"Nitrates Action Programme, S is negative in every year from {p['years_S_exM02_negative_after_2004'][0]} to "
                f"{p['years_S_exM02_negative_after_2004'][-1]} (tick the dotted line above), which is one more reason to read S descriptively."),
    ])


def t_breaks():
    b = K["breaks"]
    t10 = REV["T10"]
    its = {(r["outcome"], r["event"]): r for r in DATA["its"]}
    seg_rows = []
    edges = [1990] + b["break_years"] + [2025]
    for j, s in enumerate(b["segment_slopes_pct"]):
        seg_rows.append({"segment": f"{edges[j]}–{edges[j + 1] - 1}", "slope": s,
                         "ti": (_m(f"{R4['regimes']['table'][j]['boot_lo90_pct']:+.2f} to {R4['regimes']['table'][j]['boot_hi90_pct']:+.2f}") if R4 else "–"),
                         "ci": "–" if j == 0 else f"{b['ci90'][j - 1][0]}–{b['ci90'][j - 1][1]}"})
    sl = b["segment_slopes_pct"]
    seg_txt = "; ".join(f"{'rose' if s > 0 else 'fell'} {abs(s):.2f}%/yr in {edges[j]}–{edges[j + 1] - 1 if j < len(sl) - 1 else 2024}"
                        for j, s in enumerate(sl))
    ch10, ch15 = t10["chow"]["2010"], t10["chow"]["2015"]
    return html.Div([
        kpi_row(kpi(f"{K['trend']['sen_pct']:+.2f}%/yr".replace("-", "−"), "Theil–Sen slope 1990–2024", f"Hamed–Rao p = {K['trend']['p_hamed_rao']:.2f}: no monotonic trend"),
                kpi(f"{b['UDmax']:.1f}", "UDmax statistic", f"bootstrap p = {b['p_UDmax']:.3f}: one trend rejected", tone="tone-orange"),
                kpi(str(b["m"]), "breaks selected by BIC", ", ".join(map(str, b["break_years"]))),
                kpi("2010–2015", "date of the upturn, depending on the specification", "no break estimate within ±1 yr of 2010 or 2015", tone="tone-red")),
        card(dcc.Checklist(id="rs-br-ci", value=["ci"], inline=True, className="chk", options=[{"label": " Show 90% break-date intervals", "value": "ci"}]),
             dcc.Graph(id="rs-br-fig", figure=breaks_fig(), config=GRAPH_CONFIG, className="graph"),
             fig_note("Orange segments: the Bai–Perron model with three breaks; dashed lines: first year of each new regime; "
                      "shaded: 90% bootstrap intervals for the break dates, conditional on three breaks; dotted grey: policy dates.")),
        two_col(table(seg_rows, [("segment", "Regime"), ("slope", "Trend, % per year", num(2)), ("ti", "90% interval of trend"), ("ci", "90% interval of break date")], sort=False),
                table([{"test": r["test"], "S": r["S"], "z": r["z"], "p": r["p"], "sen": r["sen_slope_pct_per_yr"]} for r in DATA["trend"]],
                      [("test", "Mann–Kendall test"), ("z", "z", num(2)), ("p", "p", num(3)), ("sen", "Sen %/yr", num(2))], sort=False)),
        reading("Whether the emission path is one trend or several regimes, and where the regime changes fall.",
                "A flat full-period slope can hide large opposite movements. The orange segments are the best-fitting piecewise trend; "
                "the % per year labels show each regime's growth rate.",
                f"Emissions {seg_txt}. No break estimate lies within a year of 2010 or 2015, so H1 is not supported. "
                f"Known-date Chow tests reject stability at both 2010 (F = {ch10['F']:.1f}) and 2015 (F = {ch15['F']:.1f}); with three breaks in "
                "the series neither test can single out one date. In the interrupted time-series model the emissions slope steepened by "
                f"{its[('CRF3 emissions', 2010)]['slope_change_pct_per_yr']:.1f} points a year after 2010 (p {pfmt(its[('CRF3 emissions', 2010)]['p_slope'])}) "
                f"and changed by {its[('CRF3 emissions', 2015)]['slope_change_pct_per_yr']:+.1f} points at 2015 (p = {its[('CRF3 emissions', 2015)]['p_slope']:.2f}); "
                f"when only one slope change is allowed over 2006–2016, the best-fitting date is {t10['best_date_ssr']}. The upturn is therefore "
                f"dated between 2010 and 2015, depending on the specification (the 2012 break has an interval of {b['ci90'][1][0]}–{b['ci90'][1][1]}): after the "
                "quota increases had begun and Food Harvest 2020 had been published, and no later than abolition. These data do not separate the growth "
                "strategy, the quota increases, the announced abolition and market expectations; they do not attribute it to any policy.".replace(" -", " −").replace("(-", "(−").replace("[-", "[−")),
    ])


def t_lmdi():
    rows = DATA["lmdi_phase"]
    l = K["lmdi"]
    t9 = REV["T09"]
    return html.Div([
        kpi_row(kpi(f"+{l['P4_activity_plus_productivity']:,.0f} kt", "Phase D (2014–21): activity + productivity", tone="tone-orange"),
                kpi(f"−{-l['P4_intensity']:,.0f} kt", "Phase D: intensity effect", tone="tone-aqua"),
                kpi(f"{l['P4_intensity_offset']:.2f}", "intensity offset IO, 2014–2021",
                    f"{IO_LO:.2f}–{IO_HI:.2f} across methane ratios", tone="tone-red"),
                kpi(f"{l['dairy_herd_P4_range'][0] / 1e3:.2f}–{l['dairy_herd_P4_range'][1] / 1e3:.2f} Mt", "added by dairy-herd growth, 2014–21",
                    f"central estimate {t9['dairy_two_factor_herd_P4']:,.0f} kt; emissions per cow added {t9['dairy_two_factor_per_cow_P4']:,.0f} kt")),
        card(dcc.Graph(figure=lmdi_phase_fig(), config=GRAPH_CONFIG, className="graph"),
             fig_note("Bars: cumulative LMDI factor effects within each phase; diamonds: net change in CRF3. Phase B includes the 2004–05 "
                      "classification break (dairy activity −340 kt, partly offset by +191 kt productivity). Phase E ends in 2023.")),
        table([{"phase": phase_label(r["phase"]), "years": r["years"], "activity": r["activity"], "productivity": r["productivity"], "intensity": r["intensity"],
                "other": r["other"], "net": r["net_change"], "io": r["intensity_offset"]} for r in rows],
              [("phase", "Phase"), ("years", "Years"), ("activity", "Activity", num(0)), ("productivity", "Productivity", num(0)),
               ("intensity", "Intensity", num(0)), ("other", "Other", num(0)), ("net", "Net change", num(0)), ("io", "Intensity offset", num(2))], sort=False),
        section("Drill down: which component moved in each phase",
                card(dcc.RadioItems(id="rs-lm-ph", value="D", inline=True, className="seg",
                                    options=[{"label": f"{p[0]} {p[1]}", "value": p[0]} for p in PHASES]),
                     dcc.Graph(id="rs-lm-comp", figure=lmdi_component_fig("D"), config=GRAPH_CONFIG, className="graph"))),
        section("Year by year", card(dcc.Graph(figure=lmdi_annual_fig(), config=GRAPH_CONFIG, className="graph"),
                                     fig_note("Chained annual LMDI effects 1993–2023; dotted lines separate the phases."))),
        details("Sensitivity to the dairy-to-non-dairy methane ratio per head",
                table([{"r": r["ef_ratio"], "d": r["dairy_herd_effect_P4"], "io": r["intensity_offset_P4"]} for r in DATA["lmdi_sens"]],
                      [("r", "Methane ratio", num(1)), ("d", "Phase D dairy-herd effect, kt", num(0)), ("io", "Phase D intensity offset", num(2))], sort=False)),
        reading("An exact split of the change in emissions into scale (animals, N), yield (milk per cow) and intensity (emissions per unit).",
                "Bars above zero pushed emissions up. The intensity offset IO compares the intensity bar with the activity + productivity bars: "
                "IO = 1 would mean lower emissions per unit fully cancelled growth. Because IO < 1 is close to equivalent to emissions having "
                "risen, the offset describes how the rise was composed, not why it occurred (H2 is an accounting result).",
                f"In 2014–2021, larger herds, more nitrogen and higher yields added {l['P4_activity_plus_productivity']:,.0f} kt and lower emissions per "
                f"unit removed {-l['P4_intensity']:,.0f} kt: IO = {l['P4_intensity_offset']:.2f} ({IO_LO:.2f}–{IO_HI:.2f} across dairy-to-non-dairy methane "
                f"ratios), so between one fifth and one third of the increase was cancelled. The offset depends on the period: across the {t9['n_windows']} windows of "
                f"at least three annual changes within 2012–2023 its median is {t9['IO_median']:.2f} (range {t9['IO_min']:.2f} to {t9['IO_max']:.2f}; undefined in "
                f"three windows without scale growth). For dairy, a two-factor split gives a herd effect of +{t9['dairy_two_factor_herd_P4']:,.0f} kt and an "
                f"emissions-per-cow effect of +{t9['dairy_two_factor_per_cow_P4']:,.0f} kt: each cow produced more milk, and the fall in emissions per litre was too "
                f"small to offset it. In 2009–2014 emissions per unit rose rather than fell ({rows[2]['intensity']:+,.0f} kt). When total emissions fell "
                "(1992–2009 and 2021–2023), the largest contribution came from smaller herds and lower fertiliser use, not from intensity.".replace(" -", " −").replace("(-", "(−").replace("[-", "[−")),
    ])


_imp = {r["index"]: r for r in R4["impact_intervals"]} if R4 else {}
IMPACT_NOTE = {ix: (f"90% interval {_imp[ix]['impact_lo90']:.3f} to {_imp[ix]['impact_hi90']:.3f}".replace(" -", " −") if _imp else "primary estimate")
               for ix in ("P", "M")}


def t_ardl():
    a = K["ardl"]
    lr = {r["index"]: r for r in DATA["long_run"]}
    cv = {r["level"]: r for r in REV["T15"]["cv"]}["10%"]
    vP = "✓" if rule("P") else "✕"
    vM = "✓" if rule("M") else "✕"
    return html.Div([
        kpi_row(kpi(f"γ₀ = {T01['P']['coef_L0']:.3f}", "impact coefficient of P (same year)", IMPACT_NOTE["P"], tone="tone-orange"),
                kpi(f"θ_P = {a['theta_P']:.2f}", "steady-state multiplier of P implied by the model",
                    f"one-sided p = {T01['P']['p_one_sided']:.3f}; Holm p = {T01['P']['p_holm']:.3f} → H3b {vP}", tone="tone-orange"),
                kpi(f"θ_M = {a['theta_M']:+.2f}", "steady-state multiplier of M implied by the model",
                    f"one-sided p (θ_M<0) = {T01['M']['p_one_sided']:.3f} → H3a {vM}", tone="tone-blue"),
                kpi(f"F = {a['bounds_F']:.2f}", "bounds test", f"below the simulated lower bound ({cv['F_I0']:.2f} at 10%)", tone="tone-red")),
        card(html.H3("Steady-state multipliers with 90% bootstrap intervals"), dcc.Graph(figure=forest_fig(), config=GRAPH_CONFIG, className="graph")),
        two_col(card(dcc.Graph(figure=boot_scatter_fig(), config=GRAPH_CONFIG, className="graph")),
                html.Div([
                    table([{"ix": "M" if r["index"] == "M" else "P", "theta": r["theta"], "se": r["se_delta_HAC"], "phac": r["p_HAC_one_sided"],
                            "pb": r["p_boot_one_sided"], "p01": r["pct_per_0p1"], "psd": r["pct_per_sd"]} for r in DATA["long_run"]],
                          [("ix", "Index"), ("theta", "θ", num(3)), ("se", "SE (delta, HAC)", num(3)), ("phac", "HAC p", num(3)),
                           ("pb", "bootstrap p", num(3)), ("p01", "% per +0.1", num(1)), ("psd", "% per 1 SD", num(1))], sort=False),
                    callout("caution", "Model checks",
                            f"ARDL({a['model']['p']},{a['model']['qM']},{a['model']['qP']}) on {a['years'].replace('-', '–')} (n = {a['n']}); "
                            f"restricted block bootstrap with R = {B_BOOT:,} replications. Every residual diagnostic passes at 10% "
                            "(" + ", ".join(f"{r['test'].split(' (')[0]} p = {r['p']:.2f}" for r in DATA["diag"]) + "). "
                            f"The bounds statistic lies below the lower critical bound simulated for this sample, and the t statistic on lagged emissions "
                            f"({REV['T15']['t_bounds']:.2f}) lies inside the lower bound ({cv['t_I0']:.2f}): there is no evidence of a stable relationship in "
                            f"levels. Equal-and-opposite per-unit effects are rejected (p = {a['p_equal_opposite']:.3f}).".replace(" -", " −").replace("(-", "(−").replace("[-", "[−")),
                ]), ratio="1-1"),
        reading(f"How emissions co-move with each policy index in a short dynamic regression, with uncertainty from {B_BOOT:,} bootstrap replications.",
                "The impact coefficient, the same-year association, is the primary estimate. θ is the steady-state multiplier implied by the fitted "
                "model: the log-point change in emissions per 1-unit change in an index if the model's dynamics held. Because the bounds test finds no "
                "stable relationship in levels, θ is a property of the model and not a long-run or causal effect.",
                f"Production pressure is positively associated with emissions: a 0.1-unit rise in P goes with about "
                f"{pct(0.1 * T01['P']['coef_L0']):.1f}% higher emissions in the same year (impact coefficient {T01['P']['coef_L0']:.3f}; θ_P = {a['theta_P']:.2f}, "
                f"one-sided bootstrap p = {T01['P']['p_one_sided']:.3f}, {T01['P']['p_holm']:.3f} after Holm adjustment for two tests), so under the "
                f"decision rule H3b is {'supported' if rule('P') else 'not supported'}. The sign is robust and the size is not (see the next three "
                f"results). For mitigation, the impact coefficient is {T01['M']['coef_L0']:.3f} ({IMPACT_NOTE['M']}) and θ_M is {a['theta_M']:+.2f} "
                f"(p = {T01['M']['p_one_sided']:.3f}), so H3a is not supported. The positive estimate is not plausible as a causal effect: the dominant "
                "component of M is a constant step from 2006, and schemes expanded in the same years as output.".replace(" -", " −").replace("(-", "(−").replace("[-", "[−")),
    ])


def t_cf():
    o = K["offset"]
    cb = REV["T15"]["counterfactual_base_years"]
    lo_b, hi_b = min(cb, key=lambda r: r["pressure_effect_2024_pct"]), max(cb, key=lambda r: r["pressure_effect_2024_pct"])
    return html.Div([
        callout("caution", "Illustration, not an estimate",
                "These paths simulate the fitted model with an index frozen at a base year. They inherit every limitation of the model (no stable "
                "level relationship, a single trend where the series has three breaks), and they depend strongly on the base year. They are shown "
                "to make the model's implications visible, not as estimates of policy effects."),
        kpi_row(kpi(f"{lo_b['pressure_effect_2024_pct']:+.1f}% to {hi_b['pressure_effect_2024_pct']:+.1f}%",
                    "model-implied pressure 'effect' on 2024 emissions", f"base years {lo_b['base_year']} and {hi_b['base_year']}", tone="tone-orange"),
                kpi(f"{o['pressure_effect_pct']:+.1f}%", "with P frozen at its 2000 level",
                    f"90% interval [{o['pressure_lo']:.1f}, {o['pressure_hi']:.1f}]", tone="tone-orange"),
                kpi(f"{o['mitigation_effect_pct']:+.1f}%", "with M frozen at its 2000 level", f"90% interval [{o['mitigation_lo']:.1f}, {o['mitigation_hi']:.1f}]".replace(" -", " −").replace("(-", "(−").replace("[-", "[−"), tone="tone-blue"),
                kpi("H3c", "not identifiable", "the mitigation association is not negative", tone="tone-red")),
        card(dcc.Checklist(id="rs-cf-show", value=["no_pressure_change_kt", "no_mitigation_change_kt"], inline=True, className="chk",
                           options=[{"label": " P frozen at 2000", "value": "no_pressure_change_kt"},
                                    {"label": " M frozen at 2000", "value": "no_mitigation_change_kt"},
                                    {"label": " Both frozen", "value": "neither_kt"}]),
             dcc.Graph(id="rs-cf-fig", figure=cf_paths_fig(["no_pressure_change_kt", "no_mitigation_change_kt"]), config=GRAPH_CONFIG, className="graph"),
             fig_note("Paths simulate the fitted ARDL with an index held at its 2000 value.")),
        table([{"b": r["base_year"], "dp": r["P_change"], "pe": r["pressure_effect_2024_pct"], "dm": r["M_change"], "me": r["mitigation_effect_2024_pct"]} for r in cb],
              [("b", "Base year"), ("dp", "ΔP to 2024", num(3)), ("pe", "P 'effect' on 2024, %", num(1)), ("dm", "ΔM to 2024", num(3)),
               ("me", "M 'effect' on 2024, %", num(1))], sort=False),
        card(html.Div(className="control-row", children=[html.Span("Bootstrap distribution of the 2024 value (base 2000):", className="ctl-label"),
                                                          dcc.RadioItems(id="rs-cf-h", value="P", inline=True, className="seg",
                                                                         options=[{"label": "Pressure", "value": "P"}, {"label": "Mitigation", "value": "M"}])]),
             dcc.Graph(id="rs-cf-hist", figure=effect_hist_fig("P"), config=GRAPH_CONFIG, className="graph")),
        reading("What the fitted model implies emissions would have been with an index held at a base-year value.",
                "If the dashed line lies below the observed line, the model attributes part of the observed level to the change in that index.",
                f"The implied pressure contribution to 2024 emissions ranges from {lo_b['pressure_effect_2024_pct']:+.1f}% (base {lo_b['base_year']}) "
                f"to {hi_b['pressure_effect_2024_pct']:+.1f}% (base {hi_b['base_year']}), because P was low in 2005 and high in 2015. Freezing M gives "
                "a positive, not negative, 'effect', so the offset ratio of H3c is undefined: the national series cannot identify an offset between "
                "the two portfolios.".replace(" -", " −").replace("(-", "(−").replace("[-", "[−")),
    ])


def t_robust():
    r = K["robustness"]
    CORE = [x for x in DATA["robust"] if x["estimable"] and not x["variant"].startswith("leave out")]
    allP = [x["theta_P"] for x in DATA["robust"] if x["estimable"] and x.get("theta_P") is not None]
    its = {(x["outcome"], x["event"]): x for x in DATA["its"]}
    sub = {x["sub_index"]: x for x in DATA["subindex"]}
    lag_sign_change = any((x["theta"] > 0) != (x[f"theta_lag{k}"] > 0) for x in DATA["subindex"] for k in (1, 2, 3))
    return html.Div([
        kpi_row(kpi(f"{r['same_sign_P']} / {r['m_estimable']}", "core specifications with θ_P > 0", f"{r['sig_P']} significant at 10% (nominal)", tone="tone-orange"),
                kpi(f"{min(allP):.2f}–{max(allP):.2f}", "range of θ_P across variants and leave-one-out runs", "the sign is stable, the size is not"),
                kpi(str(r["sig_M_negative"]), "specifications with θ_M significantly negative", tone="tone-blue"),
                kpi(f"|θ| ≈ {K['power']['MDE_M']:.2f}", "minimum detectable θ_M (80% power)",
                    f"≈ {-REV['T08']['MDE_M_pct_over_observed_change']:.0f}% of emissions over the observed rise in M")),
        card(html.Div(className="control-row", children=[html.Span("Parameter", className="ctl-label"),
                                                          dcc.RadioItems(id="rs-rb-par", value="P", inline=True, className="seg",
                                                                         options=[{"label": "θ_P (pressure)", "value": "P"}, {"label": "θ_M (mitigation)", "value": "M"}])]),
             dcc.Graph(id="rs-rb-fig", figure=robust_fig("P"), config=GRAPH_CONFIG, className="graph"),
             fig_note(f"Filled circle = one-sided bootstrap p < 0.10 (R = {B_BOOT:,}); hollow = not significant. The dotted line is the baseline estimate. "
                      "Leave-one-out rows drop one pressure instrument from P at a time.")),
        two_col(card(html.H3("Power curves"), dcc.Graph(figure=power_fig(), config=GRAPH_CONFIG, className="graph"),
                     fig_note(f"Nominal 10% HAC tests have true size {K['power']['size_nominal_M']:.2f} (M) and {K['power']['size_nominal_P']:.2f} (P); "
                              "power uses size-adjusted critical values.")),
                card(html.H3("Mitigation sub-indices by instrument type (secondary, exploratory)"),
                     table([{"s": SUB_LABEL.get(r_["sub_index"], r_["sub_index"]), "n": r_["active_years"], "t": r_["theta"], "p": r_["p_boot_one_sided"],
                             "l3": r_["theta_lag3"]} for r_ in DATA["subindex"]],
                           [("s", "Instrument type"), ("n", "active yrs"), ("t", "θ", num(2)), ("p", "boot p (θ<0)", num(3)), ("l3", "θ at 3-yr lag", num(2))], sort=False),
                     callout("finding", "H4a not supported", "The regulatory (mandatory) sub-index, which the hypothesis expected to be strongest, shows no "
                             f"emission-reducing association (θ = {sub['mandatory']['theta']:+.2f}, p = {sub['mandatory']['p_boot_one_sided']:.2f}). The information "
                             f"sub-index has θ = {format(sub['voluntary']['theta'], '+.2f').replace('-', '−')} (p = {sub['voluntary']['p_boot_one_sided']:.2f}) with only "
                             f"{sub['voluntary']['active_years']} active years" + (", and lagged estimates change sign" if lag_sign_change else "") +
                             ". No ranking of instrument types is supported by these data.".replace(" -", " −").replace("(-", "(−").replace("[-", "[−")))),
        section("Timing: interrupted time series at the pre-specified dates",
                card(dcc.Graph(figure=its_fig(), config=GRAPH_CONFIG, className="graph")),
                callout("finding", "Dated description, not attribution",
                        f"Controlling for prices, the emissions trend steepened by {its[('CRF3 emissions', 2010)]['slope_change_pct_per_yr']:.1f} points a year "
                        f"after 2010 (p {pfmt(its[('CRF3 emissions', 2010)]['p_slope'])}) and the dairy-herd trend by "
                        f"{its[('Dairy cows', 2010)]['slope_change_pct_per_yr']:.1f} points; at 2015 the emissions slope changed by "
                        f"{its[('CRF3 emissions', 2015)]['slope_change_pct_per_yr']:+.1f} points (p = {its[('CRF3 emissions', 2015)]['p_slope']:.2f}). "
                        f"A scan of single slope-change dates selects {REV['T10']['best_date_ssr']}, and the timing evidence does not separate the growth "
                        "strategy from the quota increases, the announced abolition date or market expectations.".replace(" -", " −").replace("(-", "(−").replace("[-", "[−"))),
        reading("Whether the headline results survive alternative modelling choices, and how large an effect the data could detect.",
                "Each dot is θ re-estimated under one alternative choice.",
                f"θ_P is positive in all {r['m_estimable']} estimable variants and significant at the nominal 10% level in {r['sig_P']}; it is not "
                "significant in: " + "; ".join(x["variant"] for x in CORE if not x["p_boot_P"] < 0.10) + ". "
                + f"Across variants and leave-one-instrument-out runs it ranges from {min(allP):.2f} to {max(allP):.2f}. "
                + f"θ_M is significantly negative in only {r['sig_M_negative']} variant: "
                + "; ".join(x["variant"] for x in CORE if x["p_boot_M"] is not None and x["p_boot_M"] < 0.10)
                + ". The mitigation result therefore depends on how the Nitrates Action Programme is treated. Mitigation associations smaller than "
                f"|θ| ≈ {K['power']['MDE_M']:.2f}, about {-REV['T08']['MDE_M_pct_over_observed_change']:.0f}% of emissions over the observed rise in M, "
                "could not be detected, so the mitigation null is uninformative about effects of realistic size."),
    ])


def t_diag():
    t2, t3, t4, t6 = REV["T02"], REV["T03"], REV["T04"], REV["T06"]
    rt = t4[1]
    sm = {round(x["true_theta_P"], 2): x for x in REV["T01_typeSM"]}
    v = {x["codebook"]: x for x in REV["v30_vs_v31"]}
    ls = REV["T15"]["longer_sample"]
    rows = [
        {"d": "Bootstrap precision", "r": f"θ_P one-sided p = {T01['P']['p_one_sided']:.3f} (Monte Carlo SE {T01['P']['mc_se']:.3f}); two-sided p = {T01['P']['p_two_sided']:.3f}; Holm p = {T01['P']['p_holm']:.3f}"},
        {"d": "Design analysis", "r": f"if the true θ_P were 0.25, a significant estimate would exaggerate it by a factor of about {sm[0.25]['exaggeration_ratio']:.1f}"},
        {"d": "Leave one year out", "r": f"θ_P {t2['loyo_theta_P_min']:.2f} (without {t2['loyo_min_year']}) to {t2['loyo_theta_P_max']:.2f} (without {t2['loyo_max_year']}); without 2005–06 {t2['drop0506_theta_P']:.2f}"},
        {"d": "Lead terms", "r": f"lead of P {t2['coef_P_lead']:+.3f} (p = {t2['p_P_lead']:.3f}); lead of M {t2['coef_M_lead']:+.2f} (p = {t2['p_M_lead']:.3f})"},
        {"d": "Placebo steps", "r": f"random step series give θ_P at least as large in {100 * t3['P']['p_random_steps']:.0f}% of {t3['P']['n_random']:,} placements; circular shifts {100 * t3['P']['p_circular']:.0f}%"},
        {"d": "Regime trends", "r": f"with slope changes at 2000, 2012 and 2020, θ_P = {rt['theta_P']:.2f} (one-sided p = {rt['p_P']:.3f}); residual breaks: UDmax p = {t4[0]['p_UDmax']:.2f}"},
        {"d": "Coding uncertainty", "r": f"over 1,000 codebook draws θ_P > 0 in {100 * t6['combined']['share_theta_P_pos']:.0f}% and meets the one-sided criterion in {100 * t6['combined']['share_P_rule']:.0f}% (combined design)"},
        {"d": "Initial vs final coding", "r": f"θ_P {v['v3.0']['theta_P']:.3f} (p = {v['v3.0']['p_P']:.3f}) under the initial coding and {v['v3.1']['theta_P']:.3f} (p = {v['v3.1']['p_P']:.3f}) under the final coding; θ_M {v['v3.0']['theta_M']:.3f} and {v['v3.1']['theta_M']:.3f}"},
        {"d": "Sample from 1995", "r": f"θ_P = {ls['theta_P']:.3f} (p = {ls['p_P']:.3f}), n = {ls['n']}"},
    ]
    t5 = REV["T05"]
    return html.Div([
        callout("caution", "Diagnostic and exploratory",
                "These analyses were added after the main results and are reported in full, whatever they show. They are not confirmatory tests."),
        table([{k: (x[k].replace(" -", " −").replace("(-", "(−").replace("[-", "[−") if isinstance(x[k], str) else x[k]) for k in x} for x in rows], [("d", "Diagnostic"), ("r", "Result")], sort=False),
        section("Component-matched models",
                table([{"s": x["sub_index"].replace("P_dairy (P02-P05)", "Dairy pressure (P02–P05)"), "o": x["outcome"].replace("CH4", "CH₄"),
                        "t": x["type"], "e": x["expected_sign"].replace("-", "−"), "th": x["theta"],
                        "p": x["p_one_sided"]} for x in t5],
                      [("s", "Sub-index"), ("o", "Outcome"), ("t", "Type"), ("e", "Expected sign"), ("th", "θ", num(2)), ("p", "one-sided p", num(3))], sort=False)),
        reading("How firm the pressure association is, and whether the matched sub-indices behave as their channels predict.",
                "A result that is specific to policy would be larger than most placebo step series, survive regime trends, and appear in matched "
                "outcomes but not in negative controls.",
                f"The sign of θ_P is stable; its size is not. Step series without policy content give an association at least as large in about "
                f"{100 * t3['P']['p_random_steps']:.0f}% of placements, so the association is not specific to the dates at which the pressure instruments "
                f"changed, and with regime trends θ_P falls to {rt['theta_P']:.2f}: most of the baseline association is shared with the broken emissions "
                f"trend. The lead of P is null, but the lead of M is positive (p = {t2['p_M_lead']:.3f}), consistent with mitigation-related schemes "
                "expanding in years of rising output. The dairy pressure instruments are associated with dairy cow numbers and dairy methane, but also "
                "with sheep methane, a negative control they cannot plausibly affect, so those associations reflect common timing rather than the "
                "instruments' channel.".replace(" -", " −").replace("(-", "(−").replace("[-", "[−")),
    ])


def t_regional():
    did = DATA["did"]
    main = did[4]
    t11 = {(x["exposure"], x["outcome"], x["specification"]): x for x in REV["T11"]}
    hc = t11[("2010-14 exposure (baseline)", "dairy cows, thousand head", "two-way FE")]
    lg = t11[("2010-14 exposure (baseline)", "log dairy cows", "two-way FE")]
    return html.Div([
        callout("caution", "Descriptive comparison",
                "This secondary analysis shows where expansion occurred. With five constant-boundary regions and a failed pre-trend check, it does not "
                "estimate an effect of quota abolition. Randomisation inference over "
                "all 120 permutations of exposure has a smallest attainable p of 0.008."),
        kpi_row(kpi("16% → 74%", "pre-2015 dairy exposure: West → South-West"),
                kpi(f"+{main['pct_per_10pp']:.1f}%", "imputed emissions per +10 pp exposure after 2015 (TWFE)",
                    f"p_RI = {main['p_randomisation']:.2f}, p_WCB = {main['p_wild_cluster']:.2f}"),
                kpi(f"{main['placebo_2010_pct']:+.1f}%", "placebo dated 2010 (pre-2015 data only)", f"p_RI = {main['placebo_2010_p_randomisation']:.3f}: pre-trends", tone="tone-red"),
                kpi("45%", "of the 2014–2024 national increase in dairy cows", "came from the Mid-West and South-East", tone="tone-blue")),
        card(html.Div(className="control-row", children=[html.Span("Outcome", className="ctl-label"),
                                                          dcc.RadioItems(id="rs-ev-out", value="log imputed livestock emissions", inline=True, className="seg",
                                                                         options=[{"label": "Imputed emissions", "value": "log imputed livestock emissions"},
                                                                                  {"label": "Dairy cows", "value": "log dairy cows"},
                                                                                  {"label": "Livestock units", "value": "log livestock units"}])]),
             dcc.Graph(id="rs-ev-fig", figure=event_fig("log imputed livestock emissions"), config=GRAPH_CONFIG, className="graph"),
             fig_note("Event-study coefficients relative to 2014, per 10 percentage points of exposure; 90% band from cluster-robust errors with five clusters (indicative only).")),
        table([{"o": r["outcome"], "s": r["specification"], "b": r["pct_per_10pp"], "ri": r["p_randomisation"], "wcb": r["p_wild_cluster"],
                "pl": r["placebo_2010_pct"], "plp": r["placebo_2010_p_randomisation"]} for r in did],
              [("o", "Outcome"), ("s", "Specification"), ("b", "% per +10 pp, post-2015", num(2)), ("ri", "p (randomisation)", num(3)),
               ("wcb", "p (wild cluster)", num(3)), ("pl", "placebo 2010, %", num(2)), ("plp", "placebo p (RI)", num(3))], sort=False),
        reading("Whether regions with more dairy before 2015 grew faster after quota abolition than regions with less.",
                "A line already rising before 2015 means the regions were diverging before abolition, so later differences cannot be read as its effect.",
                "The gap opens steadily from 2005, and the placebo dated to 2010 is almost as large as the main estimate. More exposed regions were "
                f"already diverging before abolition, so H4b is not supported. In logs, the dairy herd grew no faster in more exposed regions "
                f"({lg['pct_per_10pp']:+.1f}% per 10 pp); in head counts, more exposed regions added about {hc['beta_per_10pp']:.0f} thousand more "
                f"cows per 10 pp (p_RI = {hc['p_randomisation']:.2f}). The log and level results differ because growth from large bases is small in "
                "proportional terms; results are similar with exposure measured in 2005–2007.".replace(" -", " −").replace("(-", "(−").replace("[-", "[−")),
    ])


def t_mech():
    mb = {(r["outcome"], r["policy"]): r for r in REV["T15"]["mechanism"] if r["start"] == 1997}
    aP, dP, iM, dM = (mb[("activity effect (kt)", "P")], mb[("dairy-herd activity effect (kt)", "P")],
                      mb[("intensity effect (kt)", "M")], mb[("dairy-herd activity effect (kt)", "M")])
    return html.Div([
        card(dcc.Graph(figure=mech_fig(), config=GRAPH_CONFIG, className="graph"),
             fig_note("Sum of the contemporaneous and one-year-lagged coefficients, scaled to a +0.1 change in the index; Newey–West errors; 1997–2023, n = 27.")),
        table([{"o": r["outcome"], "p": r["policy"], "k": r["kt_per_0p1"], "p1": r["p_boot_one_sided_positive"], "p2": r["p_boot_two_sided"],
                "lo": r["loyo_kt_per_0p1_min"], "hi": r["loyo_kt_per_0p1_max"]} for r in REV["T15"]["mechanism"] if r["start"] == 1997],
              [("o", "LMDI outcome"), ("p", "Policy"), ("k", "kt per +0.1", num(1)), ("p1", "bootstrap p (one-sided, > 0)", num(3)),
               ("p2", "bootstrap p (two-sided)", num(3)), ("lo", "leave-one-year-out min", num(0)), ("hi", "max", num(0))], sort=False),
        reading("Whether year-to-year changes in P and M line up with the activity and intensity parts of the decomposition.",
                f"Bars above zero mean the index moved with that component. p-values in the table come from a restricted residual block bootstrap "
                f"(R = {aP['B']:,}).",
                f"Changes in P are positively associated with the activity effect (+{aP['kt_per_0p1']:.0f} kt per 0.1; one-sided p = "
                f"{aP['p_boot_one_sided_positive']:.3f}; leave-one-year-out {aP['loyo_kt_per_0p1_min']:.0f}–{aP['loyo_kt_per_0p1_max']:.0f} kt). The "
                f"association with the dairy-herd activity effect alone has the expected sign but is weaker (+{dP['kt_per_0p1']:.0f} kt; p = "
                f"{dP['p_boot_one_sided_positive']:.3f}). Changes in M are not associated with lower intensity ({iM['kt_per_0p1']:+.0f} kt; two-sided "
                f"p = {iM['p_boot_two_sided']:.2f}); they are positively associated with the dairy-herd activity effect (+{dM['kt_per_0p1']:.0f} kt; "
                f"two-sided p = {dM['p_boot_two_sided']:.3f}), which fits schemes expanding in the same years as output. The pressure result is "
                "consistent with the framework's activity pathway but is not evidence of a mechanism, and the alignment weakens when the "
                "emissions-based coverage weights are removed.".replace(" -", " −").replace("(-", "(−").replace("[-", "[−")),
        section("Outcome-based check of the descriptive balance S",
                table([{"z": a, "l": b, "c": c, "d": d} for a, b, c, d in [
                    ("Linear: milk price, fertiliser price, GNI*", "0.08 (−0.34 to 0.46)", "0.13 (−0.03 to 0.38)", "12 of 22"),
                    ("Spline: milk price, fertiliser price, GNI*", "0.15 (−0.25 to 0.57)", "0.26 (0.16 to 0.47)", "12 of 22"),
                    ("Linear, prices only", "−0.02 (−0.41 to 0.46)", "0.13 (−0.03 to 0.37)", "13 of 22"),
                    ("Spline, prices only", "−0.02 (−0.37 to 0.50)", "0.24 (0.08 to 0.47)", "13 of 22")]],
                      [("z", "Emissions adjusted for"), ("l", "Correlation with S, levels"), ("c", "Correlation, yearly changes"), ("d", "Years moving the same way")], sort=False),
                fig_note("1995–2024, n = 30; 90% moving-block bootstrap intervals (Supplementary Material S2). Adjusted emissions are sign-reversed, so a positive "
                         "correlation means a higher S goes with lower emissions than prices and income imply. Only the spline versions show a weak positive "
                         "correlation of yearly changes, and no correlation of levels is distinguishable from zero, so there is no clear evidence that S moves "
                         "with adjusted emissions. The check has low power and does not validate S.")),
    ])


def t_ceiling():
    c = K["ceiling_2030"]
    rows = DATA["ceiling"]
    comp = REV["T14_rows"]
    return html.Div([
        callout("caution", "Arithmetic, not a forecast",
                "The benchmark is 75% of 2018 sector 3 emissions. The official ceiling also covers agricultural fuel combustion (739 kt CO₂e in 2024), so "
                "this is an illustration on a narrower boundary and not a measure of progress against the ceiling (Supplementary Material S3)."),
        kpi_row(kpi(f"{c['target_2030'] / 1e3:.1f} Mt", "illustrative 2030 benchmark (75% of 2018)", tone="tone-red"),
                kpi(f"{c['crf3_2024'] / 1e3:.1f} Mt", "CRF3 in 2024", f"{c['gap_pct_2024']:+.1f}% vs 2018".replace(" -", " −").replace("(-", "(−").replace("[-", "[−")),
                kpi(f"{c['intensity_trend_pct']:+.2f}%/yr", "trend in emissions per LU, 2012–24")),
        two_col(card(dcc.Graph(id="rs-ce-fig", figure=ceiling_fig(), config=GRAPH_CONFIG, className="graph")),
                card(html.H3("Try your own intensity path"),
                     html.Label("Annual change in emissions per livestock unit, 2024–2030 (%/yr)", className="ctl-label"),
                     dcc.Slider(id="rs-ce-g", min=-6, max=1.5, step=0.1, value=-1.5, marks={x: f"{x}%" for x in [-6, -4, -2, 0, 1]},
                                tooltip={"placement": "bottom"}),
                     html.Div(id="rs-ce-out", className="calc-out"),
                     html.P("For reference: the fastest five-year fall in intensity since 1992 was about 1.1% a year.", className="fig-note")), ratio="3-2"),
        section("Composition-explicit arithmetic",
                table([{"h": x["per_head"], "n": x["nitrogen"], "d": x["dairy_cows_2030_thousand"], "c": x["dairy_change_vs_2023_pct"]} for x in comp],
                      [("h", "Per-head factors"), ("n", "Mineral N"), ("d", "Dairy cows 2030, thousand", num(0)), ("c", "vs 2023, %", num(1))], sort=False),
                fig_note("Non-dairy cattle and sheep follow their recent trends and the remaining categories are held at 2023; the table reports the dairy "
                         "herd compatible with 75% of 2018 emissions. It places the whole remaining adjustment on one category.")),
        reading("How many livestock units, or dairy cows, are arithmetically compatible with the 2030 benchmark under stated assumptions.",
                "Bars show the required change in livestock units between 2024 and 2030 if emissions per livestock unit follow the stated path; the "
                "composition table instead lets the categories move separately.",
                "The aggregate calculation treats all livestock units as interchangeable, so it understates the adjustment needed when one category "
                f"keeps growing. With intensity falling 1, 2 or 3% a year, livestock units would have to change by "
                f"{rows[1]['required_LU_change_vs_2024_pct']:.0f}%, {rows[2]['required_LU_change_vs_2024_pct']:.0f}% or "
                f"{rows[3]['required_LU_change_vs_2024_pct']:.0f}%. These are arithmetic consequences of the assumptions, not projections.".replace(" -", " −").replace("(-", "(−").replace("[-", "[−")),
    ])


def t_gwp():
    g = K["gwp_star"]
    return html.Div([
        card(dcc.Graph(figure=gwp_fig(), config=GRAPH_CONFIG, className="graph"),
             fig_note("GWP* converts methane into CO₂-warming-equivalents: E* = 4.53·E(t) − 4.25·E(t−20) (Smith et al., 2021).")),
        reading("A supplementary view of methane under the warming-equivalent metric GWP*.",
                "GWP* reflects the change in methane's warming contribution rather than its level; negative values mean methane was lower than 20 years "
                "before. The analysis itself uses GWP100 throughout.",
                f"In 2024 CRF3 methane was {g['ch4_gwp100_2024'] / 1e3:.1f} Mt CO₂e under GWP100 and {g['ch4_gwpstar_2024'] / 1e3:+.1f} Mt CO₂-we under GWP*. "
                "The metric changes the level, not the conclusions about which policies moved emissions."),
    ])



# ------------------------------------------------------------------ sensitivity analyses (data/r4.json)
def _m(x):
    return x.replace(" -", " −").replace("(-", "(−").replace("[-", "[−")


def r4_specs():
    """Every sensitivity specification of the policy-mix model, with % per SD of P and whether the H3b rule is met."""
    if not R4:
        return []
    sdP = R4["index_variants"]["sd_P"]
    sdb = sdP["baseline"]
    rows = []
    for r in R4["lag_grid"]:
        rows.append({**r, "group": "Lag structure", "spec": r["spec"] + (" (selected)" if r["spec"] == "ARDL(1,0,0)" else ""), "sd": sdb})
    for r in R4["block"]:
        if "baseline" not in r["spec"]:
            rows.append({**r, "group": "Bootstrap scheme", "sd": sdb})
    for r in R4["index_variants"]["models"]:
        if "baseline structure" in r["spec"]:
            lab = "overlap counted once" if r["index_spec"].startswith("overlap") else "coverage s = 1"
            rows.append({**r, "group": "Index construction", "spec": lab, "sd": sdP[r["index_spec"]]})
    rows.append({**R4["cattle"], "group": "Additional control", "spec": "+ real cattle price", "sd": sdb})
    for r in rows:
        r["psd"], r["psd_lo"], r["psd_hi"] = pct(r["theta_P"] * r["sd"]), pct(r["theta_P_lo90"] * r["sd"]), pct(r["theta_P_hi90"] * r["sd"])
    return rows


def r4_fig():
    rows = r4_specs()
    fig = go.Figure()
    for met, col, name in [(False, MUTED, "H3b rule not met"), (True, C_P, "H3b rule met (one-sided and Holm p < 0.10)")]:
        sel = [r for r in rows if bool(r["H3b_rule_met"]) == met]
        if not sel:
            continue
        fig.add_trace(go.Scatter(
            x=[r["psd"] for r in sel], y=[f"{r['group']} · {r['spec']}" for r in sel], mode="markers", name=name,
            marker=dict(size=11, color=col, line=dict(color="white", width=1.5)),
            error_x=dict(type="data", symmetric=False, array=[r["psd_hi"] - r["psd"] for r in sel],
                         arrayminus=[r["psd"] - r["psd_lo"] for r in sel], color=col, thickness=2, width=5),
            customdata=[[r["theta_P"], r["p1_P"], r["holm_P"]] for r in sel],
            hovertemplate="%{y}<br>%{x:.1f}% per SD of P<br>θ_P = %{customdata[0]:.2f}; one-sided p = %{customdata[1]:.3f}; "
                          "Holm p = %{customdata[2]:.3f}<extra></extra>"))
    order = [f"{r['group']} · {r['spec']}" for r in rows]
    fig.add_vline(x=0, line=dict(color=INK2, width=1.2))
    base_layout(fig, height=140 + 28 * len(rows), xtitle="pressure association: % change in emissions per 1 SD of P (90% bootstrap interval)", hover="closest")
    fig.update_yaxes(categoryorder="array", categoryarray=order[::-1], showgrid=False)
    fig.update_layout(margin=dict(l=320))
    return fig


def t_r4():
    if not R4:
        return callout("caution", "Not available", "The sensitivity results are not available.")
    rows = r4_specs()
    met = [r for r in rows if r["H3b_rule_met"]]
    vs = R4["vintage"]["summary"]
    lg = R4["lag_grid"]
    cor = R4["collinearity"]["correlations"]
    vif = {(v["design"][:8], v["regressor"]): v["VIF"] for v in R4["collinearity"]["vif"]}
    imp = {r["index"]: r for r in R4["impact_intervals"]}
    au = R4["codebook_audit"]
    share_m = R4["regimes"]["share_m"]
    gap24 = abs(vs["values_2024"]["EPA_CRF3"] / vs["values_2024"]["CRT2026_CRF3"] - 1) * 100
    gap23 = max(abs(x["diff_EPA_minus_CRT2026_pct"]) for x in R4["vintage"]["table"] if x["Year"] <= 2023)
    return html.Div([
        callout("caution", "Sensitivity and diagnostic, not confirmatory",
                f"These settings were not chosen in advance. Every bootstrap uses {R4['bootstrap_draws']:,} draws. The verdicts on record are those of the "
                "baseline model; these results show how firm they are."),
        kpi_row(kpi(f"{len(met)} of {len(rows) - 1}", "sensitivity settings in which the H3b rule is met", "baseline: not met (Holm p = 0.130)", tone="tone-orange"),
                kpi(f"{imp['P']['impact']:.3f}", "impact coefficient of P, 90% interval", _m(f"{imp['P']['impact_lo90']:.3f} to {imp['P']['impact_hi90']:.3f}"), tone="tone-orange"),
                kpi(f"{vif[('baseline', 'M_L0')]:.1f}", "variance inflation factor of M", f"P {vif[('baseline', 'P_L0')]:.1f}; trend {vif[('baseline', 'trend')]:.1f}", tone="tone-blue"),
                kpi(f"{gap23:.3f}%", "largest gap to the final inventory, 1990–2023", f"2024: {gap24:.2f}%", tone="tone-red")),
        card(html.H3("Pressure association across all sensitivity settings"), dcc.Graph(figure=r4_fig(), config=GRAPH_CONFIG, className="graph"),
             fig_note("Effects are expressed per standard deviation of P because the index variants rescale P. Orange points meet the decision rule "
                      "(one-sided bootstrap p and Holm-adjusted p both below 0.10).")),
        reading("Whether the pressure association and the H3b verdict survive other lag structures, bootstrap schemes, index constructions and an extra control.",
                "Points to the right of zero are positive associations. A setting meets the rule only if both the one-sided and the Holm-adjusted p are below 0.10.",
                _m(f"The association is positive in every setting, but the verdict is fragile in both directions: the rule is not met in the baseline or in any "
                   f"of the nine lag structures, and it is met in {len(met)} settings ({', '.join(r['spec'] for r in met)}), each with a Holm-adjusted p just "
                   "below 0.10. Counting overlapping instruments once weakens the association; setting every coverage share to 1 does not.")),
        section("Policy-mix model: nine lag structures",
                table([dict(s=r["spec"], g=r["impact_P"], gi=_m(f"{r['impact_P_lo90']:.3f} to {r['impact_P_hi90']:.3f}"), t=r["theta_P"], p=r["p1_P"], h=r["holm_P"],
                            tm=r["theta_M"], pm=r["p1_M"]) for r in lg],
                      [("s", "Structure"), ("g", "γ₀ (P)", num(3)), ("gi", "90% interval"), ("t", "θ_P", num(2)), ("p", "one-sided p", num(3)),
                       ("h", "Holm p", num(3)), ("tm", "θ_M", num(2)), ("pm", "one-sided p (θ_M<0)", num(3))], sort=False)),
        section("Inventory vintage and data checks",
                callout("finding", "One inventory vintage",
                        _m(f"The EPA workbook used for the outcome agrees with Ireland's final 1990–2024 inventory (2026 CRT submission) within "
                           f"{gap23:.3f}% in 1990–2023 and {gap24:.2f}% in 2024. Coverage shares are identical under both submissions. Replacing the 2024 "
                           f"value by the final one gives θ_P = {R4['vintage']['swap']['theta_P']:.3f} (baseline {R4['vintage']['swap']['theta_P_base']:.3f}). "
                           "CRF3 deducts all of 1.A.4.c: stationary combustion and off-road machinery in agriculture and forestry, and fishing.")),
                callout("read", "Collinearity",
                        _m(f"Correlation of P and M on 1997–2024: {cor['levels']:.2f} in levels, {cor['first_differences']:.2f} in first differences. "
                           f"M rises almost monotonically after 2005, so its coefficient is poorly separated from the trend (VIF {vif[('baseline', 'M_L0')]:.1f})."))),
        section("Intervals for regime trends and regional patterns",
                two_col(table([dict(r=x["regime"].replace("-", "–"), t=x["trend_pct"], i=_m(f"{x['boot_lo90_pct']:+.2f} to {x['boot_hi90_pct']:+.2f}"))
                               for x in R4["regimes"]["table"]],
                              [("r", "Regime"), ("t", "Trend, % per yr", num(2)), ("i", "90% interval (conditional on 3 breaks)")], sort=False),
                        table([dict(o=x["outcome"], s=x["specification"], e=x["pct_per_10pp"], i=_m(f"{x['ri_lo90_pct']:+.2f} to {x['ri_hi90_pct']:+.2f}"))
                               for x in R4["regional"]],
                              [("o", "Regional outcome"), ("s", "Specification"), ("e", "% per +10 pp", num(2)), ("i", "90% interval (randomisation)")], sort=False)),
                fig_note(_m(f"Impact coefficients: P {imp['P']['impact']:.3f} [{imp['P']['impact_lo90']:.3f}, {imp['P']['impact_hi90']:.3f}], "
                            f"M {imp['M']['impact']:.3f} [{imp['M']['impact_lo90']:.3f}, {imp['M']['impact_hi90']:.3f}]. Break-date draws hold the number of "
                            f"breaks at three; the BIC would select three breaks in {100 * float(share_m.get('3', 0)):.0f}% and four in "
                            f"{100 * float(share_m.get('4', 0)):.0f}% of {R4['regimes']['draws']:,} draws. Regional intervals invert the randomisation test over "
                            "120 permutations and describe descriptive associations, not causal effects."))),
        section("Initial and final coding, change by change",
                table([dict(i=c["policy_id"], c=c["change"], a=c["add_to_v30_dtheta_P"], b=c["add_to_v30_dtheta_M"]) for c in au["changes"]],
                      [("i", "Instrument"), ("c", "Change"), ("a", "Δθ_P when added to the initial coding", num(3)), ("b", "Δθ_M when added to the initial coding", num(3))], sort=False),
                fig_note(_m(f"Together the changes move θ_P from {au['summary']['theta_P_v30']:.3f} to {au['summary']['theta_P_v31']:.3f} and θ_M from "
                            f"{au['summary']['theta_M_v30']:.3f} to {au['summary']['theta_M_v31']:.3f}. The final coding was prepared after results under the initial coding "
                            "had been seen, and the changes have not been audited by an independent coder."))),
    ])


TABS = [("indices", "RQ1 · Policy exposure", t_indices), ("trend", "RQ2 · Emissions trend", t_breaks), ("scale", "RQ3 · Scale and intensity", t_lmdi),
        ("assoc", "RQ4 · Association model", t_ardl), ("rob", "Robustness, power & timing", t_robust), ("diag", "Diagnostics", t_diag), ("sens", "Sensitivity", t_r4),
        ("regional", "Regional patterns", t_regional), ("mech", "Decomposition link & outcome check", t_mech), ("cf", "Model-implied paths", t_cf),
        ("ceiling", "2030 arithmetic", t_ceiling), ("gwp", "GWP* supplement", t_gwp)]


# ------------------------------------------------------------------ guided walkthrough
# The twelve results, grouped into four stages (see ..walkthrough).
STAGES = [
    ("A", "How policy exposure changed", "RQ1 · descriptive", ["indices"]),
    ("B", "How emissions changed", "RQ2 and RQ3 · descriptive", ["trend", "scale"]),
    ("C", "Are the two associated?", "RQ4 · association and how firm it is", ["assoc", "rob", "diag", "sens"]),
    ("D", "Secondary analyses", "Exploratory, diagnostic, illustrative", ["regional", "mech", "cf", "ceiling", "gwp"]),
]
HINTS = {
    "indices": "How P and M moved, and what M is made of",
    "trend": "Regimes and break years in the emissions path",
    "scale": "Activity, productivity and intensity effects",
    "assoc": "How emissions relate to P and M",
    "rob": "Variants, detectable effects and timing",
    "diag": "Influence, placebo and component-matched models",
    "sens": "Lag structures, coding and inventory checks",
    "regional": "Dairy-exposed regions against the rest",
    "mech": "Do P and M move with activity and intensity?",
    "cf": "Emissions had P or M stayed at 2000",
    "ceiling": "Herd size and an illustrative 2030 benchmark",
    "gwp": "Methane under the GWP* metric",
}
INTERACTIVE = {"indices", "trend", "scale", "rob", "regional", "cf", "ceiling"}   # tabs with controls (checklists, sliders, menus)

WALK = Walkthrough(
    "rw", "rs-tabs", TABS, STAGES, HINTS, INTERACTIVE,
    noun="Result", anchor="result", live_label="Interactive", live_title="Has interactive controls", live_desc="have interactive controls",
    howto=[
        html.Li([html.B("Pick a result"), " on the map below. The results run in four stages (A → D), from policy exposure to emissions, "
                 "the association between them, and the secondary analyses."]),
        html.Li([html.B("Read it"), " in the panel underneath: what the result shows, how to read it, and the finding in plain language."]),
        html.Li([html.B("Continue"), " with ", html.Span("Next result →", className="wk-kbd"), " or jump to any result at any time."]),
    ])


def sidebar_steps():
    """Sub-menu shown under "Results" in the sidebar (built by app.route)."""
    return WALK.sidebar()


def layout():
    rt = REV["T04"][1]
    return html.Div([
        page_header("Step 5 · Results", "What the analysis found, and how firm each finding is",
                    "Start with the summary table, which gives each principal result next to its evidential status. Then follow the twelve results in "
                    "order; each comes with what it shows, how to read it, and the finding in plain language."),
        html.Nav(className="wk-onpage", children=[
            html.Span("On this page", className="wk-onpage-label"),
            html.A([html.Span("1", className="wk-onpage-num"), "Principal results"], href="#summary", className="wk-onpage-link"),
            html.A([html.Span("2", className="wk-onpage-num"), "Twelve results, step by step", html.Span("Start here →", className="wk-onpage-cta")],
                   href="#results", className="wk-onpage-link wk-onpage-main"),
        ]),
        html.Div(id="summary", className="wk-anchor"),
        section("Principal results and their evidential status", evidence_table(),
                callout("finding", "The headline",
                        f"Growth incentives and mitigation-related instruments were built up over the same period: both indices were higher in 2016–2022 "
                        f"than in 2005. About half of the mitigation index in 2024 is a water-quality regulation, and climate-primary instruments supply about "
                        f"one tenth. Emissions fell by {-K['breaks']['segment_slopes_pct'][1]:.2f}% a year in 2000–2011 and rose by "
                        f"{K['breaks']['segment_slopes_pct'][2]:.1f}% a year in 2012–2019, with the upturn dated between 2010 and 2015. In 2014–2021, lower "
                        "emissions per unit cancelled only one fifth to one third of the increase from larger herds, more nitrogen and higher yields."),
                callout("caution", "What the association model can and cannot say",
                        f"Production pressure is positively but inconclusively associated with emissions: the decision rule is not met in the baseline, the "
                        f"estimate falls to {rt['theta_P']:.2f} with regime trends, "
                        + (f"and the rule is met in {R4_N_MET} of {R4_N_SPECS} sensitivity settings not chosen in advance. " if R4 else "and the verdict is fragile. ") +
                        f"For mitigation, the design could detect only an association of about {-REV['T08']['MDE_M_pct_over_observed_change']:.0f}% of emissions, "
                        "far larger than plausible portfolio effects. The national series cannot say whether mitigation-related instruments were ineffective, "
                        "or worked and were offset by expansion."),
                details("Hypothesis record: the verdict on each hypothesis under its decision rule",
                        html.P("The verdicts apply the rules mechanically. They are a record of those rules and not a summary of the evidence.", className="section-sub"),
                        scorecard())),
        section("Results in detail: a guided walkthrough",
                html.P("Twelve results, each with what it shows, how to read it and the finding in plain language. Seven have interactive "
                       "controls.", className="section-sub"),
                WALK.layout(), id="results"),
    ])


def register_callbacks(app):
    WALK.register(app)

    @app.callback(Output("rs-ix-fig", "figure"), Input("rs-ix-show", "value"))
    def _ix(show):
        return indices_fig(show or [])

    @app.callback(Output("rs-br-fig", "figure"), Input("rs-br-ci", "value"))
    def _br(ci):
        return breaks_fig(bool(ci))

    @app.callback(Output("rs-lm-comp", "figure"), Input("rs-lm-ph", "value"))
    def _lm(ph):
        return lmdi_component_fig(ph)

    @app.callback(Output("rs-cf-fig", "figure"), Input("rs-cf-show", "value"))
    def _cf(show):
        return cf_paths_fig(show or [])

    @app.callback(Output("rs-cf-hist", "figure"), Input("rs-cf-h", "value"))
    def _h(w):
        return effect_hist_fig(w)

    @app.callback(Output("rs-rb-fig", "figure"), Input("rs-rb-par", "value"))
    def _rb(p):
        return robust_fig(p)

    @app.callback(Output("rs-ev-fig", "figure"), Input("rs-ev-out", "value"))
    def _ev(o):
        return event_fig(o)

    @app.callback(Output("rs-ce-fig", "figure"), Output("rs-ce-out", "children"), Input("rs-ce-g", "value"))
    def _ce(g):
        lu30, ch, lu24 = required_lu(g)
        out = [html.Div(f"{ch:+.1f}%".replace("-", "−"), className="calc-big"),
               html.Div(f"required change in livestock units 2024→2030 "
                        f"({lu24 / 1e3:,.2f} → {lu30 / 1e3:,.2f} million LU)"),
               html.Div(f"With intensity changing {g:+.1f}%/yr, emissions per LU in 2030 = {(1 + g / 100) ** 6:.3f} × the 2024 level.".replace("-", "−"),
                        className="small")]
        return ceiling_fig(g), out
