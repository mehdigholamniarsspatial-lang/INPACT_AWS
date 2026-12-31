"""Step 6 – discussion, policy implications, limitations and next steps."""
from dash import html

from ..components import page_header, section, card, callout, kpi, kpi_row, details
from ..data_store import KEY, DATA

ROB = {r["variant"]: r for r in DATA["robust"]}

REFS = [
    'Ang, B. W. (2015). LMDI decomposition approach: A guide for implementation. Energy Policy, 86, 233–238.',
    'Ang, B. W., & Liu, F. L. (2001). A new energy decomposition method: Perfect in decomposition and consistent in aggregation. Energy, 26(6), 537–548.',
    'Augustenborg, C. A., Lentz, P., & Pender, A. (2026). Barriers to environmental policy implementation: Stakeholder perceptions in the context of Ireland. Journal of Environmental Policy & Planning, 28(3), 531–553. https://doi.org/10.1080/1523908X.2025.2585944',
    'Bai, J., & Perron, P. (2003). Computation and analysis of multiple structural change models. Journal of Applied Econometrics, 18(1), 1–22.',
    'Balaine, L., Läpple, D., Buckley, C., & Dillon, E. (2022). Reconciling socio-economic and environmental sustainability in agri-food development. EuroChoices, 21(2), 52–57.',
    'Bloom, H. S. (1995). Minimum detectable effects: A simple way to report the statistical power of experimental designs. Evaluation Review, 19(5), 547–556.',
    'Cameron, A. C., Gelbach, J. B., & Miller, D. L. (2008). Bootstrap-based improvements for inference with clustered errors. Review of Economics and Statistics, 90(3), 414–427.',
    'Card, D. (1992). Using regional variation in wages to measure the effects of the federal minimum wage. ILR Review, 46(1), 22–37.',
    'Climate Action and Low Carbon Development (Amendment) Act 2021 (No. 32 of 2021). https://www.irishstatutebook.ie/eli/2021/act/32/',
    'Climate Change Advisory Council. (2025). Annual review 2025: Summary for all. https://www.climatecouncil.ie/councilpublications/annualreviewandreport/CCAC-AR-2025-SfA-final.pdf',
    'Cohen, J. (1968). Weighted kappa: Nominal scale agreement with provision for scaled disagreement or partial credit. Psychological Bulletin, 70(4), 213–220.',
    "Cullen, P., Hynes, S., Ryan, M., & O'Donoghue, C. (2021). More than two decades of agri-environment schemes: Has the profile of participating farms changed? Journal of Environmental Management, 292, Article 112826. https://doi.org/10.1016/j.jenvman.2021.112826",
    "Daugbjerg, C., & Swinbank, A. (2016). Three decades of policy layering and politically sustainable reform in the European Union's agricultural policy. Governance, 29(2), 265–280. https://doi.org/10.1111/gove.12171",
    'Davidson, R., & MacKinnon, J. G. (2000). Bootstrap tests: How many bootstraps? Econometric Reviews, 19(1), 55–68.',
    'DeBoe, G., Deconinck, K., Henderson, B., & Lankoski, J. (2020). Reforming agricultural policies will help to improve environmental performance. EuroChoices, 19(1), 30–35. https://doi.org/10.1111/1746-692X.12247',
    "Dekker, S., & Torney, D. (2021). Evaluating Ireland's climate policy performance (EPA Research Report No. 362). Environmental Protection Agency. https://www.epa.ie/publications/research/climate-change/Research_Report_362.pdf",
    'Department of Agriculture, Fisheries and Food. (2010). Food Harvest 2020: A vision for Irish agri-food and fisheries.',
    'Department of the Taoiseach. (2022, July 28). Government announces sectoral emissions ceilings, setting Ireland on a pathway to turn the tide on climate change. https://www.gov.ie/en/department-of-the-taoiseach/press-releases/government-announces-sectoral-emissions-ceilings-setting-ireland-on-a-pathway-to-turn-the-tide-on-climate-change/',
    'Diebold, F. X., & Chen, C. (1996). Testing structural stability with endogenous breakpoint: A size comparison of analytic and bootstrap procedures. Journal of Econometrics, 70(1), 221–241.',
    'Donnellan, T., Hanrahan, K., Breen, J. P., & Gillespie, P. (2013). Climate change and agricultural policy coherence: Agricultural growth and GHG emissions in Ireland [Conference paper]. Agricultural Economics Society Annual Conference, Warwick, United Kingdom.',
    'Ellerman, A. D., & Wing, I. S. (2003). Absolute versus intensity-based emission caps. Climate Policy, 3(Suppl. 2), S7–S20. https://doi.org/10.1016/j.clipol.2003.09.013',
    "Environmental Protection Agency. (2026a). Ireland's provisional greenhouse gas emissions 1990–2025 [Data workbook]. Environmental Protection Agency.",
    "Environmental Protection Agency. (2026b). Ireland's final greenhouse gas emissions 1990–2024. https://www.epa.ie/publications/monitoring–assessment/climate-change/air-emissions/EPA-Final-GHG-Emissions-Report-1990-2024.pdf",
    'European Court of Auditors. (2021). Common Agricultural Policy and climate: Half of EU climate spending but farm emissions are not decreasing (Special Report No. 16/2021). Publications Office of the European Union. https://op.europa.eu/webpub/eca/special-reports/cap-and-climate-16-2021/en/',
    'European Environment Agency. (2026). Greenhouse gas emissions—Trends and drivers in the EU agricultural sector (EEA Report No. 09/2026). Publications Office of the European Union. https://doi.org/10.2800/9890535',
    'Eurostat. (2016). Handbook on prices and volume measures in national accounts. Publications Office of the European Union.',
    'Fisher, R. A. (1935). The design of experiments. Oliver & Boyd.',
    'Gelman, A., & Carlin, J. (2014). Beyond power calculations: Assessing Type S (sign) and Type M (magnitude) errors. Perspectives on Psychological Science, 9(6), 641–651.',
    'Gerber, P., Vellinga, T., Opio, C., & Steinfeld, H. (2011). Productivity gains and greenhouse gas emissions intensity in dairy systems. Livestock Science, 139(1–2), 100–108. https://doi.org/10.1016/j.livsci.2011.03.012',
    'Goldsmith-Pinkham, P., Sorkin, I., & Swift, H. (2020). Bartik instruments: What, when, why, and how. American Economic Review, 110(8), 2586–2624.',
    'Hall, P., Horowitz, J. L., & Jing, B.-Y. (1995). On blocking rules for the bootstrap with dependent data. Biometrika, 82(3), 561–574.',
    'Hamed, K. H., & Rao, A. R. (1998). A modified Mann–Kendall trend test for autocorrelated data. Journal of Hydrology, 204(1–4), 182–196.',
    'Hasler, B., Termansen, M., Nielsen, H. Ø., Daugbjerg, C., Wunder, S., & Latacz-Lohmann, U. (2022). European agri-environmental policy: Evolution, effectiveness, and challenges. Review of Environmental Economics and Policy, 16(1), 105–125. https://doi.org/10.1086/718212',
    'Henderson, B., & Lankoski, J. (2021). Assessing the environmental impacts of agricultural policies. Applied Economic Perspectives and Policy, 43(4), 1487–1502. https://doi.org/10.1002/aepp.13081',
    'Herrero, M., Henderson, B., Havlík, P., Thornton, P. K., Conant, R. T., Smith, P., Wirsenius, S., Hristov, A. N., Gerber, P., Gill, M., Butterbach-Bahl, K., Valin, H., Garnett, T., & Stehfest, E. (2016). Greenhouse gas mitigation potentials in the livestock sector. Nature Climate Change, 6(5), 452–461. https://doi.org/10.1038/nclimate2925',
    'Holm, S. (1979). A simple sequentially rejective multiple test procedure. Scandinavian Journal of Statistics, 6(2), 65–70.',
    'Howlett, M., & Rayner, J. (2013). Patching vs packaging in policy formulation: Assessing policy portfolio design. Politics and Governance, 1(2), 170–182.',
    'Jongeneel, R., & Gonzalez-Martinez, A. R. (2022). The role of market drivers in explaining the EU milk supply after the milk quota abolition. Economic Analysis and Policy, 73, 194–209. https://doi.org/10.1016/j.eap.2021.11.020',
    'Kiefer, N. M., & Vogelsang, T. J. (2005). A new asymptotic theory for heteroskedasticity-autocorrelation robust tests. Econometric Theory, 21(6), 1130–1164.',
    'Knill, C., Schulze, K., & Tosun, J. (2012). Regulatory policy outputs and impacts: Exploring a complex relationship. Regulation & Governance, 6(4), 427–444. https://doi.org/10.1111/j.1748-5991.2012.01150.x',
    "Lanigan, G., Black, K., Donnellan, T., Crosson, P., Beausang, C., Hanrahan, K., Buckley, C., Lahart, B., Herron, J., Redmond, J., Shalloo, L., Krol, D., Forrestal, P., Farrelly, N., O'Brien, D., Lenehan, J. J., Hennessy, M., O'Donovan, M., Wall, D., ... Richards, K. (2023). MACC 2023: An updated analysis of the greenhouse gas abatement potential of the Irish agriculture and land-use sectors between 2021 and 2030. Teagasc.",
    'Läpple, D., Carter, C. A., & Buckley, C. (2022). EU milk quota abolition, dairy expansion, and greenhouse gas emissions. Agricultural Economics, 53(1), 125–142. https://doi.org/10.1111/agec.12666',
    'Lawlor, D. A., Tilling, K., & Davey Smith, G. (2016). Triangulation in aetiological epidemiology. International Journal of Epidemiology, 45(6), 1866–1886.',
    'Leahy, S., Clark, H., & Reisinger, A. (2020). Challenges and prospects for agricultural greenhouse gas mitigation pathways consistent with the Paris Agreement. Frontiers in Sustainable Food Systems, 4, Article 69. https://doi.org/10.3389/fsufs.2020.00069',
    'Li, H., & Maddala, G. S. (1996). Bootstrapping time series models. Econometric Reviews, 15(2), 115–158.',
    'Lopez Bernal, J., Cummins, S., & Gasparrini, A. (2017). Interrupted time series regression for the evaluation of public health interventions: A tutorial. International Journal of Epidemiology, 46(1), 348–355. https://doi.org/10.1093/ije/dyw098',
    'Martinez Cillero, M., & Tovar Reaños, M. (2023). Farm technical and environmental efficiency and subsidy redistribution in Ireland: A simulation approach of possible performance and equity effects. Journal of Agricultural Economics, 74(2), 394–412. https://doi.org/10.1111/1477-9552.12509',
    'Munafò, M. R., & Davey Smith, G. (2018). Robust research needs many lines of evidence. Nature, 553, 399–401.',
    'Myhre, G., Shindell, D., Bréon, F.-M., Collins, W., Fuglestvedt, J., Huang, J., Koch, D., Lamarque, J.-F., Lee, D., Mendoza, B., Nakajima, T., Robock, A., Stephens, G., Takemura, T., & Zhang, H. (2013). Anthropogenic and natural radiative forcing. In T. F. Stocker, D. Qin, G.-K. Plattner, M. Tignor, S. K. Allen, J. Boschung, A. Nauels, Y. Xia, V. Bex, & P. M. Midgley (Eds.), Climate change 2013: The physical science basis. Contribution of Working Group I to the Fifth Assessment Report of the Intergovernmental Panel on Climate Change (pp. 659–740). Cambridge University Press.',
    'Nabuurs, G.-J., Mrabet, R., Abu Hatab, A., Bustamante, M., Clark, H., Havlík, P., House, J., Mbow, C., Ninan, K. N., Popp, A., Roe, S., Sohngen, B., & Towprayoon, S. (2022). Agriculture, forestry and other land uses (AFOLU). In P. R. Shukla, J. Skea, R. Slade, A. Al Khourdajie, R. van Diemen, D. McCollum, M. Pathak, S. Some, P. Vyas, R. Fradera, M. Belkacemi, A. Hasija, G. Lisboa, S. Luz, & J. Malley (Eds.), Climate change 2022: Mitigation of climate change. Contribution of Working Group III to the Sixth Assessment Report of the Intergovernmental Panel on Climate Change (pp. 747–860). Cambridge University Press. https://doi.org/10.1017/9781009157926.009',
    "Nachtigall, D., Lutz, L., Cárdenas Rodríguez, M., Haščič, I., & Pizarro, R. (2024). The climate actions and policies measurement framework: A database to monitor and assess countries' mitigation action. Environmental and Resource Economics, 87, 191–217. https://doi.org/10.1007/s10640-023-00821-2",
    'Narayan, P. K. (2005). The saving and investment nexus for China: Evidence from cointegration tests. Applied Economics, 37(17), 1979–1990. https://doi.org/10.1080/00036840500278103',
    'Newey, W. K., & West, K. D. (1987). A simple, positive semi-definite, heteroskedasticity and autocorrelation consistent covariance matrix. Econometrica, 55(3), 703–708.',
    'Nilsson, M., Zamparutti, T., Petersen, J. E., Nykvist, B., Rudberg, P., & McGuinn, J. (2012). Understanding policy coherence: Analytical framework and examples of sector–environment policy interactions in the EU. Environmental Policy and Governance, 22(6), 395–423.',
    "O'Brien, D., Brennan, P., Humphreys, J., Ruane, E., & Shalloo, L. (2014). An appraisal of carbon footprint of milk from commercial grass-based dairy farms in Ireland according to a certified life cycle assessment methodology. The International Journal of Life Cycle Assessment, 19(7), 1469–1481. https://doi.org/10.1007/s11367-014-0755-9",
    'OECD, European Commission, & Joint Research Centre. (2008). Handbook on constructing composite indicators: Methodology and user guide. OECD Publishing.',
    'Organisation for Economic Co-operation and Development. (2022). Agricultural policy monitoring and evaluation 2022: Reforming agricultural policies for climate change mitigation. OECD Publishing. https://doi.org/10.1787/7f4542bf-en',
    "Pender, A., Kelleher, L., & O'Neill, E. (2024). Policy coherence barriers and drivers: Perspectives from policy-makers and policy-takers in Ireland's bioeconomy. EFB Bioeconomy Journal, 4, Article 100062.",
    'Pesaran, M. H., Shin, Y., & Smith, R. J. (2001). Bounds testing approaches to the analysis of level relationships. Journal of Applied Econometrics, 16(3), 289–326. https://doi.org/10.1002/jae.616',
    'Politis, D. N., & Romano, J. P. (1994). The stationary bootstrap. Journal of the American Statistical Association, 89(428), 1303–1313. https://doi.org/10.1080/01621459.1994.10476870',
    'Rambachan, A., & Roth, J. (2023). A more credible approach to parallel trends. Review of Economic Studies, 90(5), 2555–2591.',
    "Regulation (EU) 2021/1119 of the European Parliament and of the Council of 30 June 2021 establishing the framework for achieving climate neutrality ('European Climate Law'). Official Journal of the European Union, L 243, 1–17.",
    'Regulation (EU) 2023/857 of the European Parliament and of the Council of 19 April 2023 amending Regulation (EU) 2018/842 on binding annual greenhouse gas emission reductions by Member States from 2021 to 2030. Official Journal of the European Union, L 111, 1–14.',
    'Schaffrin, A., Sewerin, S., & Seubert, S. (2015). Toward a comparative measure of climate policy output. Policy Studies Journal, 43(2), 257–282. https://doi.org/10.1111/psj.12095',
    'Smith, M. A., Cain, M., & Allen, M. R. (2021). Further improvement of warming-equivalent emissions calculation. npj Climate and Atmospheric Science, 4, Article 19.',
    'Stock, J. H., & Watson, M. W. (2020). Introduction to econometrics (4th ed.). Pearson.',
    'Velthof, G. L., Lesschen, J. P., Webb, J., Pietrzak, S., Miatkowski, Z., Pinto, M., Kros, J., & Oenema, O. (2014). The impact of the Nitrates Directive on nitrogen emissions from agriculture in the EU-27 during 2000–2008. Science of the Total Environment, 468–469, 1225–1233. https://doi.org/10.1016/j.scitotenv.2013.04.058',
    'von Lüpke, H., Azevedo-Ramos, C., Laraswati, D., Maryudi, A., Ayu, C., Wijaya, N., Sopaheluwakan, R., Kübler, D., & Fischer, R. (2026). Coherence between climate and land use policies of the European Union, Brazil, and Indonesia: A primer to analyze potential GHG leakage. Environmental Policy and Governance, 36(4), 871–886. https://doi.org/10.1002/eet.70084',
    'Webb, M. D. (2023). Reworking wild bootstrap-based inference for clustered errors. Canadian Journal of Economics, 56(3), 839–858.',
    'Young, A. (2019). Channeling Fisher: Randomization tests and the statistical insignificance of seemingly significant experimental results. Quarterly Journal of Economics, 134(2), 557–598.',
    'Yue, S., Pilon, P., Phinney, B., & Cavadias, G. (2002). The influence of autocorrelation on the ability to detect trend in hydrological series. Hydrological Processes, 16(9), 1807–1829.',
]


def layout():
    k = KEY
    R = k["revision"]
    T01 = R["T01"]
    io = k["lmdi"]["P4_intensity_offset"]
    io_lo = min(r["intensity_offset_P4"] for r in DATA["lmdi_sens"])
    io_hi = max(r["intensity_offset_P4"] for r in DATA["lmdi_sens"])
    rt = R["T04"][1]
    plc = R["T03"]["P"]["p_random_steps"]
    t8 = R["T08"]
    mde_pct = -t8["MDE_M_pct_over_observed_change"]
    return html.Div([
        page_header("Step 6 · Conclusions", "Growth incentives and mitigation instruments need to be appraised together",
                    "Irish agricultural emissions in 2024 remained close to their 1990 level. Both policy portfolios grew between 2005 and 2022, and lower "
                    "emissions per unit cancelled only part of the growth in activity and yields. The short national series does not establish that "
                    "either portfolio caused the emissions path."),
        kpi_row(kpi(f"{io:.2f}", "intensity offset, 2014–2021", f"{io_lo:.2f}–{io_hi:.2f} across dairy-to-non-dairy methane ratios", tone="tone-orange"),
                kpi(f"{100 * t8['M02_share_2024']:.0f}%", "of the mitigation index in 2024 is one water-quality regulation",
                    f"climate-primary instruments: {t8['M_climate_2024']:.3f} of {k['policy']['M_2024']:.3f}", tone="tone-blue"),
                kpi("2010–2015", "when the emissions trend turned upward", "the date depends on the specification"),
                kpi(f"≈ {mde_pct:.0f}%", "smallest mitigation association the design could detect",
                    "as a share of emissions over the observed rise in M", tone="tone-red")),
        section("What the study found",
                html.Div(className="grid-3", children=[
                    card(html.Div("RQ1", className="eyebrow"), html.H3("The two portfolios were built up together"),
                         html.P("P rose from 0.04 in 2005, its low point after decoupling, to 0.33 in 2016–2022. That is above its level under the coupled "
                                "premia (0.205–0.244) and came through different instruments. M rose from 0.41 in 2006 to 0.63 in 2018. This agrees "
                                "with qualitative and stakeholder research on layering and incoherence (Howlett & Rayner, 2013; Daugbjerg & Swinbank, 2016; "
                                "Augustenborg et al., 2026; Pender et al., 2024) and adds dates and relative size.")),
                    card(html.Div("RQ1", className="eyebrow"), html.H3("Most of M was not designed as climate policy"),
                         html.P("Its largest element is a water-quality regulation with a modest climate co-benefit (Velthof et al., 2014). Instruments with a "
                                "climate objective arrived late and remain small.")),
                    card(html.Div("RQ2 and RQ3", className="eyebrow"), html.H3("Intensity improved but did not keep pace with scale"),
                         html.P("This extends to the whole sector the farm-level finding that productivity lowered intensity while total farm emissions rose "
                                "(Läpple et al., 2022). It also fits the EU pattern of rising milk output offsetting methane-intensity gains "
                                "(EEA, 2026; Gerber et al., 2011).")),
                ]),
                card(html.Div("RQ4", className="eyebrow"), html.H3("The association results are weaker"),
                     html.P(f"P is positively associated with emissions in every specification, but the association does not meet the pre-specified criterion "
                            f"(θ_P = {T01['P']['theta']:.2f}; one-sided p = {T01['P']['p_one_sided']:.3f}, Holm-adjusted {T01['P']['p_holm']:.3f}). It falls to "
                            f"{rt['theta_P']:.2f} when the trend is allowed to change at the break dates, and step series without policy content do as well in "
                            f"{100 * plc:.0f}% of random placements. The mitigation result is uninformative about effects of realistic size. The national "
                            "series therefore cannot say whether mitigation-related instruments were ineffective, or worked and were offset by expansion.")),
                callout("read", "That limit is itself relevant to policy",
                        "Aggregate emissions monitoring cannot evaluate a portfolio in which growth and mitigation instruments change together.")),
        section("Policy implications",
                html.Div(className="grid-2", children=[
                    card(html.H3("1 · Report absolute emissions alongside intensity"),
                         html.P("Targets framed on intensity can be met while total emissions rise (Ellerman & Wing, 2003). Climate Action Plan progress reports "
                                "and EPA projections should show each intensity indicator, such as emissions per litre of milk, next to the absolute emissions "
                                "of the same source and the activity behind it. The 2030 pathway should be specified by livestock category and nitrogen "
                                "input, on the official boundary that includes fuel.")),
                    card(html.H3("2 · Appraise growth instruments for their emissions"),
                         html.P("Appraisals of the nitrates derogation, dairy capital grants and agri-food strategies should state their expected effect on herd "
                                "size, nitrogen use and absolute emissions alongside their production aims (OECD, 2022). The case rests on the accounting "
                                "result and the mechanism, not on the regression.")),
                    card(html.H3("3 · Separate climate instruments from co-benefit measures"),
                         html.P("Climate reporting should classify instruments by primary objective and by inventory channel, so that water-quality regulation "
                                "and market assurance are not counted as climate effort. A rising count of instruments, or a rising index such as M, is not "
                                "an indicator of progress towards the ceiling.")),
                    card(html.H3("4 · Keep a joint register of the policy mix"),
                         html.P("For each instrument it would record direction, primary objective, inventory channel, eligible share and legal force. Updated with "
                                "each Climate Action Plan, it would show in one place which instruments push activity up, which act on intensity and which "
                                "have no route into the inventory.")),
                    card(html.H3("5 · Build evaluation into instrument design"),
                         html.P(f"A series of {k['ardl']['n']} annual observations could detect a mitigation association only if it were about {mde_pct:.0f}% of "
                                "emissions. Credible evaluation needs administrative data on uptake, outcomes matched to each instrument's emissions channel, "
                                "and untreated or later-treated comparisons, built in at launch (Dekker & Torney, 2021).")),
                ])),
        section("Relevance beyond Ireland",
                html.P("Ireland is not representative of all agricultural systems: its emissions are dominated by grass-based ruminant production for export. "
                       "Three lessons may still transfer to places that combine livestock growth, mitigation targets and overlapping instruments."),
                html.Div(className="grid-3", children=[
                    card(html.H3("The common scale"), html.P("It can be applied wherever instruments can be dated and linked to inventory categories. The codebook "
                                                             "provides a template.")),
                    card(html.H3("Scale–intensity accounting"), html.P("It applies wherever activity grows, and shows how far intensity targets can diverge from "
                                                                       "absolute ones.")),
                    card(html.H3("Composition"), html.P("Instruments counted as mitigation-related may have mainly non-climate objectives: a caution for inventories of "
                                                        "climate policy that include co-benefit measures.")),
                ]),
                html.P("The specific index values and estimates are Irish and do not transfer.", className="fig-note")),
        section("Limitations",
                html.Ul(className="refs", children=[
                    html.Li("The indices measure exposure, not effect. Their values depend on the instruments selected and the coding rules applied. The set comes "
                            "from a documented review whose completeness cannot be demonstrated. The most consequential omissions are low-emission slurry "
                            "spreading (may understate M), and taxation reliefs and public co-funding of processing capacity (may understate P)."),
                    html.Li("A national series cannot discriminate between the two explanations of the emissions path: an absent mitigation effect and one "
                            "cancelled by expansion produce the same national path."),
                    html.Li(f"The association analysis rests on {k['ardl']['n']} annual observations and a single deterministic trend. It has low power, and part "
                            "of any association may be shared with the broken emissions trend."),
                    html.Li("Emissions intensities are derived from the inventory, so a change can reflect a revision of inventory methods as well as a physical "
                            "efficiency change. The sector 3 boundary excludes the fuel combustion included in the official ceiling."),
                    html.Li("The coding has not been independently replicated, and the final coding was prepared after results under an initial coding had been "
                            "seen. Results under both codings are reported."),
                    html.Li("The study was not pre-registered, although its hypotheses and decision rules were set out before any results existed."),
                ])),
        section("Further work",
                html.Div(className="grid-3", children=[
                    card(html.H3("Replicate the coding"), html.P("An independent recoding under the protocol in Supplementary Material S1.")),
                    card(html.H3("Extend the decomposition"), html.P("Add 2024 to the scale–intensity account, which now ends in 2023.")),
                    card(html.H3("Evaluate individual instruments"), html.P("Use uptake data and comparison designs, matched to each instrument's emissions channel.")),
                ])),
        section("References", details(f"Show the {len(REFS)} references cited in the paper, its supplement on methods and results, and this site",
                                      html.Ol([html.Li(r) for r in REFS], className="refs"))),
        html.Div(className="footer-note", children=[
            html.P(f"The numbers on this site come from the analysis outputs (R = {T01['P']['B']:,} bootstrap replications). Data: EPA, Ireland's CRT "
                   "submissions to the UNFCCC, CSO and Eurostat."),
        ]),
    ])
