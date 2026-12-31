"""Step 1 – defining the problem."""
import plotly.graph_objects as go
from dash import html, dcc, Input, Output

from ..components import page_header, section, card, kpi, kpi_row, callout, graph, two_col, md
from ..paths import url
from ..data_store import series, value, KEY, EVENTS, VERIFICATION, N_CHECKS
from ..theme import base_layout, add_events, PAL, INK, INK2, MUTED, ORANGE, AQUA, BLUE, YELLOW, MAGENTA, RED


def emissions_fig(mode="total"):
    ys, e = series("crf3_kt")
    fig = go.Figure()
    if mode == "total":
        fig.add_trace(go.Scatter(x=ys, y=[v / 1e3 for v in e], name="CRF3 emissions", mode="lines+markers",
                                 line=dict(color=BLUE, width=2.5), marker=dict(size=6),
                                 hovertemplate="%{x}: <b>%{y:.2f} Mt CO₂e</b><extra></extra>"))
    else:
        cats = [("enteric_kt", "Enteric fermentation", BLUE), ("soils_kt", "Agricultural soils", ORANGE),
                ("manure_kt", "Manure management", AQUA), ("urea_kt", "Urea", YELLOW), ("liming_kt", "Liming", MAGENTA)]
        for c, lab, col in cats:
            yy, v = series(c)
            fig.add_trace(go.Scatter(x=yy, y=[x / 1e3 for x in v], name=lab, stackgroup="one", mode="lines",
                                     line=dict(color=col, width=0.5), fillcolor=col,
                                     hovertemplate=f"{lab}: %{{y:.2f}} Mt<extra></extra>"))
    tgt = KEY["ceiling_2030"]["target_2030"] / 1e3
    e24, e18 = value("crf3_kt", 2024) / 1e3, value("crf3_kt", 2018) / 1e3
    fig.add_trace(go.Scatter(x=[2024, 2030], y=[e24, tgt], name="Illustrative benchmark: 75% of 2018 CRF3 emissions", mode="lines+markers",
                             line=dict(color=RED, width=2, dash="dash"), marker=dict(size=[0, 10], symbol="star"),
                             hovertemplate="%{x}: %{y:.2f} Mt<extra>required</extra>"))
    fig.add_annotation(x=2030, y=tgt, text=f"Illustrative 2030 benchmark<br><b>{tgt:.1f} Mt</b> (75% of 2018)", showarrow=False,
                       xanchor="right", yanchor="top", yshift=-10, font=dict(color=RED, size=12))
    fig.add_annotation(x=2018, y=e18, text=f"2018 baseline {e18:.1f} Mt", showarrow=True, arrowhead=0, ax=-60, ay=-30,
                       font=dict(size=11, color=INK2), arrowcolor=MUTED)
    base_layout(fig, height=430, ytitle="Mt CO₂e (AR5 GWP100)")
    fig.update_xaxes(range=[1989, 2031])
    fig.update_yaxes(rangemode="tozero" if mode != "total" else None, range=None if mode != "total" else [14, 22.5])
    add_events(fig, EVENTS)
    return fig


def layout():
    k = KEY
    return html.Div([
        page_header("Step 1 · Defining the problem", "Growth incentives and mitigation instruments in Irish agriculture, 1990–2024",
                    "A new measure of policy coherence. Ireland has committed to cutting agricultural emissions by 25% by 2030 relative to 2018, while "
                    "national strategies continue to promote agri-food growth. This study puts both sets of policies on one scale and compares "
                    "them with the path of national emissions."),
        kpi_row(
            kpi("37.9%", "of Ireland's national GHG emissions came from agriculture in 2024", "EPA, 2026b"),
            kpi(f"{k['trend']['change_pct_1990_2024']:+.1f}%".replace("-", "−"), "agricultural (CRF3) emissions, 2024 vs 1990",
                "19.63 vs 19.76 Mt CO₂e", tone="tone-blue"),
            kpi(f"{k['ceiling_2030']['gap_pct_2024']:+.1f}%".replace("-", "−"), "2024 vs 2018",
                "about one fifth of the 25% cut, with half of the period elapsed"),
            kpi("−25%", "sectoral emissions ceiling for 2030", "relative to 2018; the official boundary also includes fuel", tone="tone-red"),
        ),
        section("Key messages",
                html.Div(className="grid-2", children=[
                    card(html.Div("1", className="big-num"), html.H3("Both portfolios grew together"),
                         html.P("Growth incentives and mitigation-related instruments were built up over the same period, not one in place of the "
                                "other. On the common scale, both were higher in 2016–2022 than in 2005.")),
                    card(html.Div("2", className="big-num"), html.H3("Most of the mitigation index is not climate policy"),
                         html.P("It comes mainly from water-quality regulation and assurance schemes. Instruments whose primary objective is climate "
                                "supply about one tenth, so a rising count of mitigation-related instruments is not evidence of rising climate effort.")),
                    card(html.Div("3", className="big-num"), html.H3("Efficiency gains covered a fraction of growth"),
                         html.P("Between 2014 and 2021, lower emissions per unit cancelled only one fifth to one third of the emissions growth from "
                                "larger herds, more nitrogen and higher yields. Intensity should be reported next to absolute emissions.")),
                    card(html.Div("4", className="big-num"), html.H3("National data cannot settle why"),
                         html.P("A national time series cannot show afterwards whether mitigation was ineffective or was offset by expansion. New growth "
                                "instruments should therefore state their expected effect on herds, nitrogen use and absolute emissions in advance.")),
                ])),
        section("The puzzle: 35 years of policy, little net change",
                card(
                    dcc.RadioItems(id="ov-mode", value="total", inline=True, className="seg",
                                   options=[{"label": "Total emissions", "value": "total"},
                                            {"label": "By inventory category", "value": "cat"}]),
                    dcc.Graph(id="ov-fig", figure=emissions_fig(), config={"displaylogo": False}, className="graph"),
                    html.P("CRF3 = inventory sector 3, agriculture. Dotted lines mark payment decoupling (2005), the first nitrates derogation (2007), "
                           "Food Harvest 2020 (2010), milk-quota abolition (2015) and the sectoral ceiling (2022). The dashed line joins 2024 to 75% "
                           "of the 2018 level. Sector 3 excludes agricultural fuel combustion, which the official ceiling includes, so the line is an "
                           "illustrative benchmark and not a measure of progress against the ceiling.", className="fig-note"),
                ),
                two_col(
                    callout("plain", "In plain words",
                            "The small net change hides distinct phases. Emissions fell to 17.78 Mt CO₂e in 2011, rose by about 20% to 21.27 Mt in 2021, "
                            "over years that span the milk-quota increases, Food Harvest 2020 and quota abolition, and have declined since. The reversal "
                            "after 2011 is what this study examines."),
                    callout("finding", "Why it matters",
                            "Total emissions depend on herd size, yields and nitrogen use as well as on emissions per unit of output. An improvement "
                            "per litre or per head can coexist with rising totals whenever output grows faster than emissions per unit fall "
                            "(Ellerman & Wing, 2003; Gerber et al., 2011). Agriculture is projected to exceed its ceiling under existing measures "
                            "(CCAC, 2025)."),
                )),
        section("Two explanations for the emissions path",
                html.Div(className="grid-2", children=[
                    card(html.Div("Explanation A", className="eyebrow"), html.H3("Mitigation instruments delivered little"),
                         html.P("Uptake, farm conditions, costs and trade-offs mean that much technical potential is not realised, and outcome evidence "
                                "for voluntary schemes is limited (CCAC, 2025; European Court of Auditors, 2021; Hasler et al., 2022)."),
                         cls="card-accent-blue"),
                    card(html.Div("Explanation B", className="eyebrow"), html.H3("Their effect was offset by expansion"),
                         html.P("Policies encouraging growth worked against them: a lack of policy coherence (Balaine et al., 2022; Donnellan et al., 2013; "
                                "Läpple et al., 2022). Food Harvest 2020 targeted 50% more milk, quotas were raised from 2008 and abolished in 2015, "
                                "and the dairy herd grew by about 38% between 2010 and 2018."),
                         cls="card-accent-orange"),
                ]),
                callout("read", "What a single national series can and cannot do",
                        "A mitigation effect that is absent, and one that is cancelled by expansion, produce the same national path. The study does "
                        "not try to choose between the two explanations. It shows whether mitigation instruments were added alongside growth incentives "
                        "or in place of them, which emissions sources they reach, and how large each portfolio is relative to the other.")),
        section("What is known — and the gap",
                html.Div(className="grid-3", children=[
                    card(html.H3("Policy and farm emissions"),
                         html.P("More than €100 billion of CAP spending in 2014–2020 was attributed to climate action, yet EU agricultural emissions had not "
                                "fallen since 2010 (European Court of Auditors, 2021). Output- and input-linked support is the most environmentally "
                                "harmful form of farm support (DeBoe et al., 2020; Henderson & Lankoski, 2021), and the climate co-benefit of nitrates "
                                "regulation is modest (Velthof et al., 2014).")),
                    card(html.H3("Why opposing incentives persist"),
                         html.P("Agreement on goals can conceal conflict between instruments (Nilsson et al., 2012; Pender et al., 2024), and new goals are "
                                "often layered on inherited instruments rather than replacing them (Howlett & Rayner, 2013; Daugbjerg & Swinbank, 2016).")),
                    card(html.H3("Evidence for Ireland"),
                         html.P("Emissions per kilogram of milk fell by about 13% between 2000 and 2017 while mean farm emissions rose (Läpple et al., 2022). "
                                "Results of agri-environment payments differ between schemes and farm types (Martinez Cillero & Tovar Reaños, 2023), and "
                                "stakeholders report incoherence, capacity constraints and competing priorities (Augustenborg et al., 2026).")),
                    card(html.H3("Models and evaluations"),
                         html.P("Sector modelling anticipated the conflict between growth targets and emissions commitments and quantifies abatement "
                                "potential to 2030 (Donnellan et al., 2013; Lanigan et al., 2023). Climate policies have been assessed across sectors "
                                "against a results-based framework (Dekker & Torney, 2021).")),
                    card(html.H3("Measuring policy output"),
                         html.P("Coherence studies diagnose conflict qualitatively or from declared priorities (von Lüpke et al., 2026). Composite measures "
                                "of climate-policy output compare countries (Schaffrin et al., 2015; Nachtigall et al., 2024), not the growth and "
                                "mitigation instruments of one agricultural sector.")),
                    card(html.H3("The gap"),
                         html.P("The coexistence of growth incentives and mitigation instruments can be told as a chronology, but the two portfolios cannot be "
                                "compared in timing, composition or strength."),
                         html.P(html.B("The review found no Irish study that has placed these instruments on a common annual scale."))),
                ])),
        section("Contribution of this study",
                html.Div(className="grid-3", children=[
                    card(html.Div("1", className="big-num"), html.H3("A documented annual measure"),
                         html.P("Five production-pressure and eleven mitigation-related instruments are scored each year by fixed, written rules applied to "
                                "their legal records, giving a production-pressure index P and a mitigation-exposure index M. A codebook lets others "
                                "re-estimate them under different coding choices.")),
                    card(html.Div("2", className="big-num"), html.H3("A dated account of emissions"),
                         html.P("The changes in the emissions trend are dated, and an exact accounting separates scale (herds, nitrogen, yields) from "
                                "intensity (emissions per unit).")),
                    card(html.Div("3", className="big-num"), html.H3("The limits of the evidence"),
                         html.P("The study shows which questions a short national series can answer, and how large a policy association it could detect. "
                                "This informs the design of future evaluations.")),
                ]),
                callout("caution", "What the indices are not",
                        "P and M measure exposure: how much of agricultural emissions each instrument reaches, and with what legal force. They do not "
                        "measure the change in emissions an instrument causes. The analysis is descriptive.")),
        section("The study at a glance",
                kpi_row(kpi("35", "years of agricultural emissions", "1990–2024"),
                        kpi("19", "policy instruments scored", "5 pressure · 11 mitigation-related · 3 strategies (+ 1 target framework)"),
                        kpi("4", "research questions", "three descriptive, one on association"),
                        kpi(f"{len(VERIFICATION)} / {N_CHECKS}", "automated verification checks pass")),
                html.Div(className="roadmap", children=[
                    dcc.Link(className="road-step", href=url(h), children=[html.Span(n, className="road-num"), html.Span(t)])
                    for h, n, t in [("/questions", "2", "Research questions & framework"), ("/data", "3", "Explore the dataset"),
                                    ("/methods", "4", "Implementation step by step"), ("/results", "5", "Results"),
                                    ("/conclusions", "6", "Conclusions & policy")]])),
    ])


def register_callbacks(app):
    @app.callback(Output("ov-fig", "figure"), Input("ov-mode", "value"))
    def _upd(mode):
        return emissions_fig(mode)
