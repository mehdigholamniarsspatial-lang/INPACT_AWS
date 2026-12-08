"""Step 6 – discussion, policy implications, limitations and next steps."""
from dash import html

from ..components import page_header, section, card, callout, kpi, kpi_row, details
from ..data_store import KEY, DATA

ROB = {r["variant"]: r for r in DATA["robust"]}

REFS = [
    'Abadie, A. (2021). Using synthetic controls: Feasibility, data requirements, and methodological aspects. Journal of Economic Literature, 59(2), 391–425. https://doi.org/10.1257/jel.20191450',
    "Abadie, A., Diamond, A., & Hainmueller, J. (2010). Synthetic control methods for comparative case studies: Estimating the effect of California's tobacco control program. Journal of the American Statistical Association, 105(490) , 493–505.",
    'Andersson, J. J. (2019). Carbon taxes and CO₂ emissions: Sweden as a case study. American Economic Journal: Economic Policy, 11(4), 1–30. https://doi.org/10.1257/pol.20170144',
    'Ang, B. W. (2015). LMDI decomposition approach: A guide for implementation. Energy Policy, 86, 233–238.',
    'Ang, B. W., & Liu, F. L. (2001). A new energy decomposition method: Perfect in decomposition and consistent in aggregation. Energy, 26(6), 537–548.',
    'Augustenborg, C. A., Lentz, P., & Pender, A. (2026). Barriers to environmental policy implementation: Stakeholder perceptions in the context of Ireland. Journal of Environmental Policy & Planning, 28(3), 531–553. https://doi.org/10.1080/1523908X.2025.2585944',
    'Bai, J., & Perron, P. (2003). Computation and analysis of multiple structural change models. Journal of Applied Econometrics, 18(1), 1–22.',
    'Balaine, L., Dillon, E. J., Läpple, D., & Lynch, J. (2020). Can technology help achieve sustainable intensification? Evidence from milk recording on Irish dairy farms. Land Use Policy, 92, Article 104437. https://doi.org/10.1016/j.landusepol.2019.104437',
    'Balaine, L., Läpple, D., Buckley, C., & Dillon, E. (2022). Reconciling socio-economic and environmental sustainability in agri-food development. EuroChoices, 21(2), 52–57.',
    'Batáry, P., Dicks, L. V., Kleijn, D., & Sutherland, W. J. (2015). The role of agri-environment schemes in conservation and environmental management. Conservation Biology, 29(4), 1006–1016. https://doi.org/10.1111/cobi.12536',
    'Bloom, H. S. (1995). Minimum detectable effects: A simple way to report the statistical power of experimental designs. Evaluation Review, 19(5), 547–556.',
    "Callaway, B., Goodman-Bacon, A., & Sant'Anna, P. H. C. (2024). Difference-in-differences with a continuous treatment (NBER Working Paper No. 32117). National Bureau of Economic Research.",
    'Cameron, A. C., Gelbach, J. B., & Miller, D. L. (2008). Bootstrap-based improvements for inference with clustered errors. Review of Economics and Statistics, 90(3), 414–427.',
    'Candel, J. J. L., & Biesbroek, R. (2016). Toward a processual understanding of policy integration. Policy Sciences . https://doi.org/10.1007/s11077-016-9248-y',
    'Card, D. (1992). Using regional variation in wages to measure the effects of the federal minimum wage. ILR Review, 46(1), 22–37.',
    'Climate Action and Low Carbon Development (Amendment) Act 2021, No. 32 of 2021 (Ireland). https://www.irishstatutebook.ie/eli/2021/act/32/',
    'Climate Change Advisory Council. (2025). Annual review 2025: Summary for all. https://www.climatecouncil.ie/councilpublications/annualreviewandreport/CCAC-AR-2025-SfA-final.pdf',
    'Cohen, J. (1968). Weighted kappa: Nominal scale agreement with provision for scaled disagreement or partial credit. Psychological Bulletin, 70(4), 213–220.',
    'Crippa, M., Solazzo, E., Guizzardi, D., Monforti-Ferrario, F., Tubiello, F. N., & Leip, A. (2021). Food systems are responsible for a third of global anthropogenic GHG emissions. Nature Food, 2(3), 198–209. https://doi.org/10.1038/s43016-021-00225-9',
    "Cullen, P., Hynes, S., Ryan, M., & O'Donoghue, C. (2021). More than two decades of agri-environment schemes: Has the profile of participating farms changed? Journal of Environmental Management, 292, Article 112826. https://doi.org/10.1016/j.jenvman.2021.112826",
    "Dai, X.-W., Sun, Z., & Müller, D. (2021). Driving factors of direct greenhouse gas emissions from China's pig industry from 1976 to 2016. Journal of Integrative Agriculture . https://doi.org/10.1016/S2095-3119(20)63425-6",
    "Daugbjerg, C., & Swinbank, A. (2016). Three decades of policy layering and politically sustainable reform in the European Union's agricultural policy. Governance [AUTHOR INPUT REQUIRED: volume, issue and pages]. https://doi.org/10.1111/gove.12171",
    'Davidson, R., & MacKinnon, J. G. (2000). Bootstrap tests: How many bootstraps? Econometric Reviews, 19(1), 55–68.',
    'DeBoe, G., Deconinck, K., Henderson, B., & Lankoski, J. (2020). Reforming agricultural policies will help to improve environmental performance. EuroChoices, 19(1), 30–35. https://doi.org/10.1111/1746-692X.12247',
    'Department of Agriculture, Fisheries and Food. (2010). Food Harvest 2020: A vision for Irish agri-food and fisheries.',
    'Department of Agriculture, Food and the Marine. (2015). Food Wise 2025. https://www.gov.ie/en/department-of-agriculture-food-and-the-marine/publications/food-wise-2025/',
    'Department of Agriculture, Food and the Marine. (2021a). Food Vision 2030: A world leader in sustainable food systems.',
    'Department of Agriculture, Food and the Marine. (2021b, August 3). Launch of "Food Vision 2030—A world leader in sustainable food systems". https://www.gov.ie/en/department-of-agriculture-food-and-the-marine/press-releases/launch-of-food-vision-2030-a-world-leader-in-sustainable-food-systems/',
    'Department of the Taoiseach. (2022, July 28). Government announces sectoral emissions ceilings, setting Ireland on a pathway to turn the tide on climate change. https://www.gov.ie/en/department-of-the-taoiseach/press-releases/government-announces-sectoral-emissions-ceilings-setting-ireland-on-a-pathway-to-turn-the-tide-on-climate-change/',
    'Diebold, F. X., & Chen, C. (1996). Testing structural stability with endogenous breakpoint: A size comparison of analytic and bootstrap procedures. Journal of Econometrics, 70(1), 221–241.',
    'Donnellan, T., Hanrahan, K., Breen, J. P., & Gillespie, P. (2013). Climate change and agricultural policy coherence: Agricultural growth and GHG emissions in Ireland [Conference paper]. Agricultural Economics Society Annual Conference, Warwick, United Kingdom.',
    'Ellerman, A. D., & Wing, I. S. (2003). Absolute versus intensity-based emission caps. Climate Policy, 3(Suppl. 2), S7–S20. https://doi.org/10.1016/j.clipol.2003.09.013',
    "Environmental Protection Agency. (2026a). Ireland's provisional greenhouse gas emissions 1990–2025 [Data workbook]. Environmental Protection Agency.",
    "Environmental Protection Agency. (2026b). Ireland's final greenhouse gas emissions 1990–2024. https://www.epa.ie/publications/monitoring--assessment/climate-change/air-emissions/EPA-Final-GHG-Emissions-Report-1990-2024.pdf",
    'Eskander, S. M. S. U., & Fankhauser, S. (2020). Reduction in greenhouse gas emissions from national climate legislation. Nature Climate Change, 10, 750–756.',
    'European Commission. (2022). Commission Implementing Decision (EU) 2022/696 of 29 April 2022 granting a derogation requested by Ireland pursuant to Council Directive 91/676/EEC concerning the protection of waters against pollution caused by nitrates from agricultural sources (notified under document C(2022) 2596). Official Journal of the European Union, L 129, 37–45. https://eur-lex.europa.eu/eli/dec_impl/2022/696/oj/eng',
    'European Court of Auditors. (2021). Common Agricultural Policy and climate: Half of EU climate spending but farm emissions are not decreasing (Special Report No. 16/2021). Publications Office of the European Union. https://op.europa.eu/webpub/eca/special-reports/cap-and-climate-16-2021/en/',
    'European Environment Agency. (2025, November 6). Greenhouse gas emissions from agriculture in Europe [Indicator]. https://www.eea.europa.eu/en/analysis/indicators/greenhouse-gas-emissions-from-agriculture',
    'European Environment Agency. (2026). Greenhouse gas emissions—Trends and drivers in the EU agricultural sector (EEA Report No. 09/2026). Publications Office of the European Union. https://doi.org/10.2800/9890535',
    'Eurostat. (2016). Handbook on prices and volume measures in national accounts. Publications Office of the European Union.',
    'Fellmann, T., Witzke, P., Weiss, F., Van Doorslaer, B., Drabik, D., Huck, I., Salputra, G., Jansson, T., & Leip, A. (2018). Major challenges of integrating agriculture into climate change mitigation policy frameworks. Mitigation and Adaptation Strategies for Global Change, 23(3), 451–468. https://doi.org/10.1007/s11027-017-9743-2',
    "Finn, J. A., & Ó hUallacháin, D. (2012). A review of evidence on the environmental impact of Ireland's Rural Environment Protection Scheme (REPS). Biology and Environment: Proceedings of the Royal Irish Academy, 112B, 1–24. https://doi.org/10.3318/BIOE.2011.19",
    'Fisher, R. A. (1935). The design of experiments. Oliver & Boyd.',
    'Gelman, A., & Carlin, J. (2014). Beyond power calculations: Assessing Type S (sign) and Type M (magnitude) errors. Perspectives on Psychological Science, 9(6), 641–651.',
    'Gerber, P., Vellinga, T., Opio, C., & Steinfeld, H. (2011). Productivity gains and greenhouse gas emissions intensity in dairy systems. Livestock Science, 139(1–2) [AUTHOR INPUT REQUIRED: confirm issue], 100–108. [AUTHOR INPUT REQUIRED: add DOI]',
    'Goldsmith-Pinkham, P., Sorkin, I., & Swift, H. (2020). Bartik instruments: What, when, why, and how. American Economic Review, 110(8), 2586–2624.',
    'Greening, L. A., Greene, D. L., & Difiglio, C. (2000). Energy efficiency and consumption—The rebound effect—A survey. Energy Policy, 28(6–7), 389–401.',
    'Hall, P., Horowitz, J. L., & Jing, B.-Y. (1995). On blocking rules for the bootstrap with dependent data. Biometrika, 82(3), 561–574.',
    'Hamed, K. H., & Rao, A. R. (1998). A modified Mann–Kendall trend test for autocorrelated data. Journal of Hydrology, 204(1–4), 182–196.',
    'Hasler, B., Termansen, M., Nielsen, H. Ø., Daugbjerg, C., Wunder, S., & Latacz-Lohmann, U. (2022). European agri-environmental policy: Evolution, effectiveness, and challenges. Review of Environmental Economics and Policy, 16(1), 105–125. https://doi.org/10.1086/718212',
    'Henderson, B., & Lankoski, J. (2021). Assessing the environmental impacts of agricultural policies. Applied Economic Perspectives and Policy, 43(4), 1487–1502. https://doi.org/10.1002/aepp.13081',
    'Herrero, M., Henderson, B., Havlík, P., Thornton, P. K., Conant, R. T., Smith, P., Wirsenius, S., Hristov, A. N., Gerber, P., Gill, M., Butterbach-Bahl, K., Valin, H., Garnett, T., & Stehfest, E. (2016). Greenhouse gas mitigation potentials in the livestock sector. Nature Climate Change, 6(5), 452–461. https://doi.org/10.1038/nclimate2925',
    'Hertel, T. W., Ramankutty, N., & Baldos, U. L. C. (2014). Global market integration increases likelihood that a future African Green Revolution could increase crop land use and CO₂ emissions. Proceedings of the National Academy of Sciences of the United States of America . https://doi.org/10.1073/pnas.1403543111',
    'Himics, M., Fellmann, T., Barreiro-Hurlé, J., Witzke, H.-P., Pérez Domínguez, I., Jansson, T., & Weiss, F. (2018). Does the current trade liberalization agenda contribute to greenhouse gas emission mitigation in agriculture? Food Policy, 76, 120–129. https://doi.org/10.1016/j.foodpol.2018.01.011',
    'Holm, S. (1979). A simple sequentially rejective multiple test procedure. Scandinavian Journal of Statistics, 6(2), 65–70.',
    'Howlett, M., & del Río, P. (2015). The parameters of policy portfolios: Verticality and horizontality in design spaces and their consequences for policy mix formulation. Environment and Planning C: Government and Policy, 33(5), 1233–1245. https://doi.org/10.1177/0263774X15610059',
    'Howlett, M., & Rayner, J. (2013). Patching vs packaging in policy formulation: Assessing policy portfolio design. Politics and Governance, 1(2), 170–182.',
    'Huitema, D., Jordan, A., Massey, E., Rayner, T., van Asselt, H., Haug, C., Hildingsson, R., Monni, S., & Stripple, J. (2011). The evaluation of climate policy: Theory and emerging practice in Europe. Policy Sciences, 44(2), 179–198. https://doi.org/10.1007/s11077-011-9125-7',
    'Intergovernmental Panel on Climate Change. (2022). Climate change 2022: Mitigation of climate change. Contribution of Working Group III to the Sixth Assessment Report of the Intergovernmental Panel on Climate Change (P. R. Shukla, J. Skea, R. Slade, A. Al Khourdajie, R. van Diemen, D. McCollum, M. Pathak, S. Some, P. Vyas, R. Fradera, M. Belkacemi, A. Hasija, G. Lisboa, S. Luz, & J. Malley, Eds.). Cambridge University Press. https://doi.org/10.1017/9781009157926',
    'Jansson, T., Nordin, I., Wilhelmsson, F., Witzke, P., Manevska-Tasevska, G., Weiss, F., & Gocht, A. (2021). Coupled agricultural subsidies in the EU undermine climate efforts. Applied Economic Perspectives and Policy, 43(4), 1503–1519. https://doi.org/10.1002/aepp.13092',
    'Jongeneel, R., & Gonzalez-Martinez, A. R. (2022). The role of market drivers in explaining the EU milk supply after the milk quota abolition. Economic Analysis and Policy, 73, 194–209. https://doi.org/10.1016/j.eap.2021.11.020',
    'Kiefer, N. M., & Vogelsang, T. J. (2005). A new asymptotic theory for heteroskedasticity-autocorrelation robust tests. Econometric Theory, 21(6), 1130–1164.',
    'Koch, N., Naumann, L., Pretis, F., Ritter, N., & Schwarz, M. (2022). Attributing agnostically detected large reductions in road CO₂ emissions to policy mixes. Nature Energy, 7, 844–853. https://doi.org/10.1038/s41560-022-01095-6',
    "Lanigan, G., Black, K., Donnellan, T., Crosson, P., Beausang, C., Hanrahan, K., Buckley, C., Lahart, B., Herron, J., Redmond, J., Shalloo, L., Krol, D., Forrestal, P., Farrelly, N., O'Brien, D., Lenehan, J. J., Hennessy, M., O'Donovan, M., Wall, D., … Richards, K. (2023). MACC 2023: An updated analysis of the greenhouse gas abatement potential of the Irish agriculture and land-use sectors between 2021 and 2030. Teagasc. https://teagasc.ie/wp-content/uploads/media/website/environment/climate-action/climate-centre/MACC-2023.pdf",
    'Lawlor, D. A., Tilling, K., & Davey Smith, G. (2016). Triangulation in aetiological epidemiology. International Journal of Epidemiology, 45(6), 1866–1886.',
    'Leahy, S., Clark, H., & Reisinger, A. (2020). Challenges and prospects for agricultural greenhouse gas mitigation pathways consistent with the Paris Agreement. Frontiers in Sustainable Food Systems, 4, Article 69. https://doi.org/10.3389/fsufs.2020.00069',
    'Li, H., & Maddala, G. S. (1996). Bootstrapping time series models. Econometric Reviews, 15(2), 115–158.',
    'Lopez Bernal, J., Cummins, S., & Gasparrini, A. (2017). Interrupted time series regression for the evaluation of public health interventions: A tutorial. International Journal of Epidemiology, 46(1), 348–355. https://doi.org/10.1093/ije/dyw098',
    'Läpple, D., Carter, C. A., & Buckley, C. (2022). EU milk quota abolition, dairy expansion, and greenhouse gas emissions. Agricultural Economics, 53(1), 125–142. https://doi.org/10.1111/agec.12666',
    'Marsh, D., & McConnell, A. (2010). Towards a framework for establishing policy success. Public Administration, 88(2), 564–583. https://doi.org/10.1111/j.1467-9299.2009.01803.x',
    'Munafò, M. R., & Davey Smith, G. (2018). Robust research needs many lines of evidence. Nature, 553, 399–401.',
    'Myhre, G., Shindell, D., Bréon, F.-M., Collins, W., Fuglestvedt, J., Huang, J., Koch, D., Lamarque, J.-F., Lee, D., Mendoza, B., Nakajima, T., Robock, A., Stephens, G., Takemura, T., & Zhang, H. (2013). Anthropogenic and natural radiative forcing. In T. F. Stocker, D. Qin, G.-K. Plattner, M. Tignor, S. K. Allen, J. Boschung, A. Nauels, Y. Xia, V. Bex, & P. M. Midgley (Eds.), Climate change 2013: The physical science basis. Contribution of Working Group I to the Fifth Assessment Report of the Intergovernmental Panel on Climate Change (pp. 659–740). Cambridge University Press.',
    'Nabuurs, G.-J., Mrabet, R., Abu Hatab, A., Bustamante, M., Clark, H., Havlík, P., House, J., Mbow, C., Ninan, K. N., Popp, A., Roe, S., Sohngen, B., & Towprayoon, S. (2022). Agriculture, forestry and other land uses (AFOLU). In P. R. Shukla, J. Skea, R. Slade, A. Al Khourdajie, R. van Diemen, D. McCollum, M. Pathak, S. Some, P. Vyas, R. Fradera, M. Belkacemi, A. Hasija, G. Lisboa, S. Luz, & J. Malley (Eds.), Climate change 2022: Mitigation of climate change. Contribution of Working Group III to the Sixth Assessment Report of the Intergovernmental Panel on Climate Change . Cambridge University Press. https://doi.org/10.1017/9781009157926.009',
    'Narayan, P. K. (2005). The saving and investment nexus for China: Evidence from cointegration tests. Applied Economics, 37(17), 1979–1990. https://doi.org/10.1080/00036840500278103',
    'Newey, W. K., & West, K. D. (1987). A simple, positive semi-definite, heteroskedasticity and autocorrelation consistent covariance matrix. Econometrica, 55(3), 703–708.',
    'Nilsson, M., Zamparutti, T., Petersen, J. E., Nykvist, B., Rudberg, P., & McGuinn, J. (2012). Understanding policy coherence: Analytical framework and examples of sector–environment policy interactions in the EU. Environmental Policy and Governance, 22(6), 395–423.',
    "O'Brien, D., Brennan, P., Humphreys, J., Ruane, E., & Shalloo, L. (2014). An appraisal of carbon footprint of milk from commercial grass-based dairy farms in Ireland according to a certified life cycle assessment methodology. The International Journal of Life Cycle Assessment, 19(7), 1469–1481. https://doi.org/10.1007/s11367-014-0755-9",
    'OECD, European Commission, & Joint Research Centre. (2008). Handbook on constructing composite indicators: Methodology and user guide. OECD Publishing.',
    'Organisation for Economic Co-operation and Development. (2019). Enhancing climate change mitigation through agriculture. OECD Publishing. https://doi.org/10.1787/e9a79226-en',
    'Organisation for Economic Co-operation and Development. (2022). Agricultural policy monitoring and evaluation 2022: Reforming agricultural policies for climate change mitigation. OECD Publishing. https://doi.org/10.1787/7f4542bf-en',
    "Pe'er, G., Bonn, A., Bruelheide, H., Dieker, P., Eisenhauer, N., Feindt, P. H., Hagedorn, G., Hansjürgens, B., Herzon, I., Lomba, Â., Marquard, E., Moreira, F., Nitsch, H., Oppermann, R., Perino, A., Röder, N., Schleyer, C., Schindler, S., Wolf, C., … Lakner, S. (2020). Action needed for the EU Common Agricultural Policy to address sustainability challenges. People and Nature, 2(2), 305–316. https://doi.org/10.1002/pan3.10080",
    'Pesaran, M. H., Shin, Y., & Smith, R. J. (2001). Bounds testing approaches to the analysis of level relationships. Journal of Applied Econometrics, 16(3), 289–326. https://doi.org/10.1002/jae.616',
    'Pfeiffer, L., & Lin, C.-Y. C. (2014). Does efficient irrigation technology lead to reduced groundwater extraction? Empirical evidence. Journal of Environmental Economics and Management, 67(2), 189–208. https://doi.org/10.1016/j.jeem.2013.12.002',
    'Pretis, F. (2022). Does a carbon tax reduce CO₂ emissions? Evidence from British Columbia. Environmental and Resource Economics, 83(1), 115–144. https://doi.org/10.1007/s10640-022-00679-w',
    'Rambachan, A., & Roth, J. (2023). A more credible approach to parallel trends. Review of Economic Studies, 90(5), 2555–2591.',
    'Regina, K., Budiman, A., Greve, M. H., Grønlund, A., Kasimir, Å., Lehtonen, H., Petersen, S. O., Smith, P., & Wösten, H. (2016). GHG mitigation of agricultural peatlands requires coherent policies. Climate Policy, 16(4), 522–541. https://doi.org/10.1080/14693062.2015.1022854',
    'Rogge, K. S., & Reichardt, K. (2016). Policy mixes for sustainability transitions: An extended concept and framework for analysis. Research Policy, 45(8), 1620–1635.',
    'Schoenefeld, J., & Jordan, A. (2017). Governing policy evaluation? Towards a new typology. Evaluation, 23(3), 274–293. https://doi.org/10.1177/1356389017715366',
    'Smith, M. A., Cain, M., & Allen, M. R. (2021). Further improvement of warming-equivalent emissions calculation. npj Climate and Atmospheric Science, 4, Article 19.',
    "Sorrell, S. (2009). Jevons' paradox revisited: The evidence for backfire from improved energy efficiency. Energy Policy, 37(4), 1456–1469.",
    'Stechemesser, A., Koch, N., Mark, E., Dilger, E., Klösel, P., Menicacci, L., Nachtigall, D., Pretis, F., Ritter, N., Schwarz, M., Vossen, H., & Wenzel, A. (2024). Climate policies that achieved major emission reductions: Global evidence from two decades. Science, 385(6711), 884–892.',
    'Stock, J. H., & Watson, M. W. (2020). Introduction to econometrics (4th ed.). Pearson.',
    "Torney, D., & O'Gorman, R. (2019). A laggard in good times and bad? The limited impact of EU membership on Ireland's climate change and environmental policy. Irish Political Studies, 34(4), 575–594.",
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
    mde_pct = -R["T08"]["MDE_M_pct_over_observed_change"]
    holm_ok = T01["P"]["p_one_sided"] < 0.10 and T01["P"]["p_holm"] < 0.10
    return html.Div([
        page_header("Step 6 · Conclusions", "Both portfolios grew; the national data cannot say which explanation holds",
                    "Production-oriented and mitigation-related instruments accumulated over the same decade. Emissions rose and fell mainly with "
                    "activity. Coded production pressure is positively associated with emissions, but the size of the association is not pinned down; "
                    "coded mitigation exposure shows no detectable association with total emissions. The design cannot distinguish ineffective "
                    "mitigation from mitigation offset by expansion."),
        kpi_row(kpi(f"{io:.2f}", "intensity offset after quota abolition", f"{io_lo:.2f}–{io_hi:.2f} across emission-factor ratios", tone="tone-orange"),
                kpi(f"θ_P = {T01['P']['theta']:.2f}", "model-implied pressure multiplier",
                    f"one-sided p = {T01['P']['p_one_sided']:.3f}; Holm p = {T01['P']['p_holm']:.3f}"),
                kpi(f"{100 * R['T08']['M02_share_2024']:.0f}%", "of the mitigation index in 2024 is a water-quality regulation", tone="tone-blue"),
                kpi(f"≈ {mde_pct:.0f}%", "smallest mitigation association the design could detect",
                    "as a share of emissions over the observed rise in M", tone="tone-red")),
        section("Discussion",
                html.Div(className="grid-3", children=[
                    card(html.H3("Timing of the upturn"),
                         html.P(f"The trend change is estimated at 2012, with an interval of {k['breaks']['ci90'][1][0]}–{k['breaks']['ci90'][1][1]}. "
                                "Known-date tests reject stability at both 2010 and 2015, and the slope scan does not single out a policy date. Emissions "
                                "began to rise after the quota increases had started and Food Harvest 2020 had been published, and before abolition; the "
                                "regional series diverge from about 2005. This is consistent with the farm-level evidence of Läpple et al. (2022) and with the "
                                "EU-wide finding that post-quota milk supply was price-inelastic (Jongeneel & Gonzalez-Martinez, 2022), but the timing evidence "
                                "does not separate the growth strategy from the quota increases, the announced abolition date or market expectations.")),
                    card(html.H3("Scale outpaced intensity"),
                         html.P("After abolition, lower emissions per unit offset between one fifth and one third of the growth associated with scale and "
                                "yield, and in the phases in which emissions fell they fell mainly because herds and fertiliser use contracted. This matches the "
                                "farm-level finding that productivity growth lowered intensity while total farm emissions rose (Läpple et al., 2022) and the "
                                "general result that intensity and absolute targets coincide only when output is known (Ellerman & Wing, 2003). The "
                                "decomposition is an accounting statement: it shows how the rise was composed, not why.")),
                    card(html.H3("Mitigation exposure and total emissions"),
                         html.P("The national model detects no association between the mitigation index and lower total emissions, in a design with low "
                                f"power. Half of M in 2024 is a water-quality regulation scored as a constant from 2006; climate-objective instruments are a "
                                "small part of it and date from 2013; and the information instruments have no direct inventory channel. The design could "
                                f"detect only effects equivalent to about {mde_pct:.0f}% of emissions over the observed rise in M. The result is sensitive to the "
                                "treatment of the Nitrates Action Programme, and the inventory series cannot establish whether individual instruments achieved "
                                "their own objectives (Hasler et al., 2022; Cullen et al., 2021).")),
                ]),
                card(html.H3("How firm is the pressure association?"),
                     html.P(f"θ_P is positive in every estimable specification, but its size varies widely, and under the pre-set family-wise rule H3b is "
                            f"{'supported' if holm_ok else 'not supported'} (Holm-adjusted p = {T01['P']['p_holm']:.3f}). Step series without policy content "
                            f"give an association at least as large in about {100 * plc:.0f}% of random placements, and with regime trends θ_P falls to "
                            f"{rt['theta_P']:.2f}. If the association reflects a causal link, meeting the 2030 ceiling will depend on how production-oriented "
                            "policy is designed, and not only on adding mitigation instruments; the national series cannot establish that link.")),
                callout("read", "Policy success and implementation barriers",
                        "In the terms of Marsh and McConnell (2010), the mitigation-related portfolio shows process success, in that instruments were "
                        "implemented and their coded coverage grew, and no detectable association with total emissions. Of the barriers identified by "
                        "Augustenborg et al. (2026), policy incoherence is the one these data speak to: the co-accumulation of both portfolios over "
                        "2005–2022 is documented, matching the layering described by Howlett & Rayner (2013) and Daugbjerg & Swinbank (2016). The data show "
                        "that the two portfolios coexisted; they do not by themselves establish why.")),
        section("Policy implications",
                html.Div(className="grid-2", children=[
                    card(html.H3("1 · Assess the emissions implications of production-oriented measures"),
                         html.P("Appraisals of capital grants, stocking derogations and growth strategies should examine how they could affect herd size, "
                                "nitrogen use and absolute emissions alongside mitigation commitments, in line with the call to evaluate the wider incentive "
                                "structure rather than climate-labelled measures alone (OECD, 2022).")),
                    card(html.H3("2 · Monitor total emissions alongside intensity"),
                         html.P("In 2014–2021, intensity improvements offset between one fifth and one third of the emissions increase associated with "
                                "activity and productivity. Annual reporting should relate efficiency gains and uptake of measures to progress against "
                                "absolute emissions milestones.")),
                    card(html.H3("3 · Do not treat growth in coded mitigation exposure as progress"),
                         html.P("Most coded exposure comes from instruments with other primary objectives, and the index does not track adjusted emissions. "
                                "Progress reports should pair indicators of roll-out with outcome indicators and with the uptake and practice data needed to "
                                "evaluate individual instruments.")),
                    card(html.H3("4 · Plan the 2030 target with composition-explicit pathways"),
                         html.P("Herd composition, nitrogen use and emissions per head move differently, so pathways should be specified by livestock "
                                "category and nitrogen input on the full agriculture-sector boundary, including fuel, with their implications for farm incomes.")),
                    card(html.H3("5 · Publish a regular joint review"),
                         html.P("The documented indices can flag periods when both portfolios strengthen, and the underlying instruments can then be "
                                "examined with data on uptake, output and emissions.")),
                ]),
                callout("caution", "These are interpretations of the evidence, not estimated policy effects.", "")),
        section("Limitations",
                html.Ul(className="refs", children=[
                    html.Li("Construct validity of the indices: M is mostly not climate policy and partly cannot reach the inventory; S rests on an ordinal "
                            "scale treated as cardinal and on two different zero points, and is descriptive only. Under equal instrument force θ_P falls to "
                            f"{ROB['equal instrument force (B = 1)']['theta_P']:.2f}."),
                    html.Li("Policy coding: the indices rest on documentary coding under the written rules of the IAPIC (Supplementary Material S1). "
                            "Several eligibility shares are graded low confidence, four are held constant for want of dated counts, and P01 eligibility is "
                            "an assumed value. No agreement statistics from an independent coding are reported. Version 3.1 corrected the coverage shares "
                            "and rule applications of version 3.0 after the version 3.0 results had been seen; both sets of results are reported."),
                    html.Li(f"Short national series: n = {k['ardl']['n']}; the bounds test does not support a stable relationship in levels, the model "
                            "imposes one trend where the series has three breaks, and identification rests on a few episodes in the index paths. The "
                            "multipliers are model-implied associations, not causal or long-run effects."),
                    html.Li("No untreated comparator: quota abolition and CAP reform applied across the EU, so neither a synthetic control nor a "
                            "cross-country DiD is available; the regional design's parallel-trends assumption fails, and five regions limit inference."),
                    html.Li("Inventory data: the decomposition and regional emissions end in 2023; methodology changes appear as intensity changes, "
                            "and regional emissions are imputed from national implied emission factors."),
                    html.Li("Omitted drivers: no weather control and no cattle price; macroeconomic conditions enter only as a sensitivity control. "
                            "The direction of the resulting bias is unknown."),
                    html.Li("Outcome-based check: exploratory, with a post hoc follow-up; it is not independent of the main analysis."),
                ])),
        section("Next steps",
                html.Div(className="grid-2", children=[
                    card(html.H3("Data"), html.Ul([html.Li("An independent replication of the IAPIC coding (protocol in Supplementary Material S1)"),
                                                   html.Li("Measured paths for the eligibility shares now held constant, from administrative holding and payment counts"),
                                                   html.Li("The next inventory submission, to extend the decomposition and regional emissions to 2024")])),
                    card(html.H3("Design"), html.Ul([html.Li("Instrument-level evaluations matched to the inventory channels the instruments can affect"),
                                                     html.Li("A county-level panel from the Census of Agriculture for a continuous-treatment design "
                                                             "(Callaway et al., 2024)"),
                                                     html.Li("The common-scale approach in other jurisdictions where land-based sectors face growth and "
                                                             "decarbonisation mandates at once")])),
                ])),
        section("References", details(f"Show the {len(REFS)} references cited in the manuscript and on this site",
                                      html.Ol([html.Li(r) for r in REFS], className="refs"))),
        html.Div(className="footer-note", children=[
            html.P(f"All numbers on this site come from the analysis outputs (codebook IAPIC version {k['meta']['codebook_version'].split(' ')[0]}, "
                   f"R = {T01['P']['B']:,} bootstrap replications) and match the manuscript. Data: EPA, Ireland's CRT 2025 submission to the UNFCCC, "
                   "CSO and Eurostat."),
        ]),
    ])
