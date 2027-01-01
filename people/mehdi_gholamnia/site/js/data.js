/* ------------------------------------------------------------------
   All publication content for the site lives in this file.
   To add a paper: copy one { ... } block, edit it, save, refresh.

   topic : cities | land | climate | signals
   cites : Google Scholar count on the date in CITES_DATE
   fig   : file name inside assets/figures (only figures whose licence
           allows reuse; credit is added automatically)
           .svg = a drawing made for this site, for papers whose figures cannot be reused
   q     : the question, shown in the paper list
   The roadmap on each paper page, in order:
   aim   : research aim        data  : dataset and study area
   steps : method, in order    found : results
   key   : [headline figure, what it means]
   corr  : true when I am a corresponding author
------------------------------------------------------------------- */
const CITES_DATE = "1 January 2027";

const TOPICS = {
  cities: "Cities, energy and air",
  land: "Land, water and hazards",
  climate: "Temperature and climate",
  signals: "Imagery and signal quality"
};

/* Order of the papers where I am first or corresponding author: strongest journals first.
   All other papers follow, most cited first. */
const LEAD = ["dynamic-tariff", "kurdistan-ndvi", "air-from-lst", "zrebar", "green-roof", "air-dtc-method",
  "accessibility-llm", "digital-voting", "green-roof-chapter", "iran-air-dtc", "lst-three-sensors", "dtc-land-types"];

const PAPERS = [
  {
    id: "accessibility-llm", corr: true, year: 2025, topic: "cities", cites: 5, type: "Journal article",
    title: "Leveraging large language models for citizen-centric urban accessibility analysis: a case study using Airbnb reviews in Dublin",
    authors: "M. Gholamnia, N. Eslamirad, P. Sajadi, Z. Zarin, F. Pilla",
    venue: "Spatial Information Research", ref: "33, 43", doi: "10.1007/s41324-025-00646-9",
    q: "Can ordinary guest reviews tell planners how easy it is to get around a city?",
    aim: "Find out whether ordinary guest reviews can tell planners how easy it is to get around a city.",
    data: ["Airbnb reviews and listings", "Bus, Luas and rail network maps", "Study area: Dublin, Ireland"],
    steps: ["Guide the FLAN-T5 language model to read each review", "Extract travel times and sentiment about transport and the city centre", "Test on 100 synthetic reviews and compare with guests' location ratings"],
    found: ["84% accuracy for public transport times and 86% for city centre times on a test set of 100 synthetic reviews.", "Longer inferred travel times go with lower location ratings (r = −0.91 for transport, −0.95 for the centre)."],
    key: ["86%", "accuracy for city centre travel times"],
    methods: ["Large language models", "Text analysis", "GIS"],
    fig: "airbnb-map.webp", figno: "Fig. 1", lic: "CC BY 4.0",
    cap: "Airbnb listings, bus routes and Luas and rail lines in the Dublin study area."
  },
  {
    id: "dynamic-tariff", corr: true, year: 2025, topic: "cities", cites: 11, type: "Journal article",
    title: "Dynamic electricity pricing model with hourly and monthly adjustments: A time series-based approach",
    authors: "M. Gholamnia, N. Eslamirad, P. Sajadi, S. Masoumi, H. Shahabi, F. Pilla",
    venue: "Energy Reports", ref: "13, 5238–5251", doi: "10.1016/j.egyr.2025.04.058",
    q: "What would a fair electricity price look like if it followed how homes really use power?",
    aim: "Design an electricity price that follows how homes really use power, hour by hour and month by month.",
    data: ["Half-hourly smart meter records", "Household questionnaire survey", "Study area: more than 3,600 homes across Ireland"],
    steps: ["Describe daily and seasonal demand with time series analysis", "Fit the demand curve with harmonic modelling", "Adjust prices step by step until the error is smallest", "Train on one year and test on the next six months"],
    found: ["Prices derived from one year of data matched those from the following six months, with an error of only 0.25 c/kWh.", "The modelled price runs from 8.34 c/kWh (June, 4 am) to 55.01 c/kWh (December, 6 pm)."],
    key: ["8.3 to 55 c/kWh", "modelled price, from a June night to a December evening"],
    methods: ["Time series", "Harmonic analysis", "Energy data"],
    fig: "tariff-heatmap.webp", figno: "Fig. 10", lic: "CC BY 4.0",
    cap: "Modelled price for each hour and month, in cent per kWh."
  },
  {
    id: "building-energy-ml", year: 2025, topic: "cities", cites: 11, type: "Journal article",
    title: "Leveraging machine learning for data-driven building energy rate prediction",
    authors: "N. Eslamirad, M. Gholamnia, P. Sajadi, F. Pilla",
    venue: "Results in Engineering", ref: "26, 104931", doi: "10.1016/j.rineng.2025.104931",
    q: "Can we predict a building's energy rating from the building and its surroundings?",
    aim: "Predict a building's energy rating from the building itself and its surroundings, without a site visit.",
    data: ["Building Energy Rating (BER) records", "Building geometry and neighbourhood features", "Study area: Dublin, Ireland"],
    steps: ["Join building and neighbourhood data in GIS", "Tune four classifiers: Decision Tree, Random Forest, KNN and SVM", "Compare them with ROC curves, precision and recall"],
    found: ["Random Forest performed best, with AUC between 0.77 and 0.83.", "It was strongest at finding the highest-consuming homes, rated G."],
    key: ["0.77–0.83", "AUC with Random Forest, the best model"],
    methods: ["Random Forest", "SVM", "GIS"],
    fig: "ber-roc.webp", figno: "Fig. 10", lic: "CC BY 4.0",
    cap: "ROC curves for the four models across energy rating classes."
  },
  {
    id: "digital-voting", year: 2025, topic: "cities", cites: 4, type: "Book chapter",
    title: "Enhancing citizen engagement in transportation decision-making planning through digital voting using artificial intelligence",
    authors: "M. Gholamnia, S. Moslem, F. Pilla",
    venue: "Reliable Decision-Making for Sustainable Transportation", ref: "237–253", doi: "10.1016/B978-0-443-33740-6.00018-9",
    q: "How can citizens get a real vote in transport planning?",
    aim: "Explore how digital voting supported by artificial intelligence can bring citizens into transport planning decisions.",
    data: ["Interviews in two project phases, 84 people in the second", "Two pilots with Dublin City Council", "Study area: Dublin, Ireland"],
    steps: ["Find needs through interviews", "Design and build the voting platform", "Try it on a bus stop location and on parking"],
    found: ["The platform was built and used in two pilots with Dublin City Council.", "It is the only one of six compared platforms that analyses the answers spatially.", "Stakeholders valued how easy it is to use and the real-time results."],
    key: ["2 pilots", "with Dublin City Council, on a bus stop and on parking"],
    methods: ["Digital voting", "Interviews", "Spatial analysis", "Sentiment analysis", "Multicriteria decision making"],
    fig: "digital-voting.svg"
  },
  {
    id: "drimnagh-flooding", year: 2025, topic: "land", cites: 0, type: "Conference abstract",
    title: "Role of Nature-Based Solutions in Mitigating Urban Flooding: A Case Study of Driminagh Neighbourhood in Dublin, Ireland",
    authors: "S. Khan, M. Gholamnia, F. E. O’Loughlin, P. Sajadi",
    venue: "12th International Conference on Urban Climate (ICUC12)", ref: "ICUC12-441", doi: "10.5194/icuc12-441",
    q: "Can ordinary home gardens reduce city flooding?",
    aim: "Measure how much domestic gardens and green roofs can reduce flooding in a dense neighbourhood.",
    data: ["Extreme rainfall event of 20 June 2023", "Garden vegetation, paved and unpaved yards, and roofs", "Study area: Drimnagh, Dublin (69 hectares, 260 residential buildings)"],
    steps: ["Set up a hydrodynamic flood model", "Run four scenarios, from fully paved to fully greened", "Compare flood depth, extent, flow and infiltration"],
    found: ["Improved surfaces cut flood extent by up to 30%.", "Mean flood depth fell by 8.3% and the flood peak by 5.6%.", "The best case let up to 1,650 m³ more water soak into the ground than the worst case."],
    key: ["30%", "smaller flood extent, at best"],
    methods: ["Hydrodynamic modelling", "Scenario analysis"],
    fig: "drimnagh-flooding.svg"
  },
  {
    id: "green-roof-chapter", corr: true, year: 2026, topic: "land", cites: 0, type: "Book chapter",
    title: "Green Roof System and Assessing Key Parameters for Runoff Reduction and Water Retention",
    authors: "S. Khan, M. Gholamnia, P. Sajadi, S. Sannigrahi, S. Krishnan V., F. Pilla",
    venue: "Climate Adaptation in Coastal Ecosystems", ref: "190–204", doi: "10.4324/9781003483977-15",
    q: "How can any city measure whether a green roof works?",
    aim: "Define the key parameters that show how a green roof reduces runoff and retains water, and measure them with affordable sensors.",
    data: ["Four green roof units and one reference unit with connected sensors", "Literature on large cities in the Global South", "Cities discussed: Karachi, São Paulo, Jakarta, Mumbai and Dhaka"],
    steps: ["Read each storm as a rainfall curve and a runoff curve", "Extract rainfall and runoff parameters", "Turn them into performance indices"],
    found: ["Five rainfall and four runoff parameters describe how a green roof handles a storm.", "Four indices show the water retained, the later runoff, the later peak and the lower peak.", "Affordable connected sensors can supply the data, also where budgets are small."],
    key: ["4 indices", "to judge a green roof in any climate"],
    methods: ["Hydrograph analysis", "Internet of Things sensors", "Performance indices"],
    fig: "green-roof-chapter.svg"
  },
  {
    id: "green-roof", corr: true, year: 2024, topic: "land", cites: 8, type: "Journal article",
    title: "Assessment and Modeling of Green Roof System Hydrological Effectiveness in Runoff Control: A Case Study in Dublin",
    authors: "M. Gholamnia, P. Sajadi, S. Khan, S. Sannigrahi, S. Ghaffarian, H. Shahabi, F. Pilla",
    venue: "IEEE Access", ref: "12, 189689–189709", doi: "10.1109/ACCESS.2024.3516313",
    q: "How much rain does a green roof really hold back in Dublin's weather?",
    aim: "Measure how much rain a green roof holds back in Dublin's weather, and predict its runoff.",
    data: ["Weather and runoff sensors on four green roof plots and a bare reference", "46 rainfall events over seven months", "Study area: University College Dublin campus"],
    steps: ["Turn sensor records into rainfall and runoff curves", "Find the best combination of input variables", "Model runoff with SVR, XGBoost and Random Forest"],
    found: ["The roofs retained 55.69% of rainfall across the studied events.", "Small storms below 1.5 mm were held best, with 74.9% of the rain retained.", "Total rainfall and peak intensity matter most for the prediction."],
    key: ["55.69%", "of rainfall retained"],
    methods: ["Field sensors", "XGBoost", "Random Forest", "SVM"],
    fig: "green-roof-pilot.webp", figno: "Fig. 1", lic: "CC BY 4.0",
    cap: "The instrumented green roof pilot in Dublin."
  },
  {
    id: "dublin-sealing", year: 2024, topic: "land", cites: 10, type: "Journal article",
    title: "Automated Pixel Purification for Delineating Pervious and Impervious Surfaces in a City Using Advanced Hyperspectral Imagery Techniques",
    authors: "P. Sajadi, M. Gholamnia, S. Bonafoni, G. Mills, Y.-F. Sang, Z. Li, S. Khan, J. Han, F. Pilla",
    venue: "IEEE Access", ref: "12, 82560–82583", doi: "10.1109/ACCESS.2024.3408805",
    q: "How quickly is Dublin losing the ground that can absorb rain?",
    aim: "Map how quickly Dublin is losing the ground that can absorb rain.",
    data: ["PRISMA satellite: 30 m hyperspectral and 5 m panchromatic images", "Images from 2021 and 2022", "Study area: Dublin City"],
    steps: ["Fuse the two image types to reach 5 m detail (CNMF)", "Remove mixed pixels from the training data automatically", "Classify land cover with Random Forest", "Compare the two years"],
    found: ["Overall accuracy for 2021 rose from 94.04% to 96.69% after purification.", "The share of pervious ground fell from 29.4% in 2021 to 25.3% in 2022."],
    key: ["96.69%", "mapping accuracy, up from 94.04%"],
    methods: ["Hyperspectral", "Image fusion", "Random Forest"],
    fig: "dublin-land-cover.webp", figno: "Fig. 9", lic: "CC BY-NC-ND 4.0",
    cap: "Dublin land cover after pixel purification, 2021 (a) and 2022 (b)."
  },
  {
    id: "dublin-air", year: 2024, topic: "cities", cites: 28, type: "Journal article",
    title: "Evaluating the impact of urban traffic patterns on air pollution emissions in Dublin: a regression model using google project air view data and traffic data",
    authors: "P. Tafidis, M. Gholamnia, P. Sajadi, S. Krishnan Vijayakrishnan, F. Pilla",
    venue: "European Transport Research Review", ref: "16, 47", doi: "10.1186/s12544-024-00671-z",
    q: "How closely does street-level air pollution follow traffic?",
    aim: "Test how closely street-level air pollution follows traffic.",
    data: ["Google Project Air View street measurements", "Dublin City traffic counts (SCATS) and weather", "Study area: Dublin streets, May 2021 to April 2022"],
    steps: ["Match pollution, traffic and weather in space and time", "Train Gaussian Process and Support Vector Regression", "Compare results at different distances from the centre"],
    found: ["Gaussian Process Regression mostly beat Support Vector Regression, and the best averaging distance was different for each pollutant.", "The direct link with traffic was weaker than expected, so policy should also address other sources."],
    key: ["No significant link", "between traffic volume alone and pollution"],
    methods: ["Gaussian Process Regression", "SVM", "Mobile sensing"],
    fig: "dublin-co2.webp", figno: "Fig. 5", lic: "CC BY 4.0",
    cap: "Average CO₂ along monitored streets in the Dublin study area."
  },
  {
    id: "zrebar", corr: true, year: 2024, topic: "land", cites: 4, type: "Journal article",
    title: "Developing a Semi-Supervised Strategy in Time Series Mapping of Wetland Covers: A Case Study of Zrebar Wetland, Iran",
    authors: "H. Shahabi, M. Gholamnia, J. Mohammadi, S. Paryani, A. Neshat, A. Shirzadi, S. Shahid, R. Ghanbari, F. Malakyar, J. J. Clague",
    venue: "Earth Systems and Environment", ref: "8, 815–830", doi: "10.1007/s41748-024-00437-6",
    q: "How has a protected wetland changed over four decades?",
    aim: "Follow how a wetland has changed over four decades with one consistent mapping method.",
    data: ["One Landsat image a year, 1984 to 2022", "Study area: Zrebar Wetland, Iran"],
    steps: ["Collect initial training pixels for three land covers", "Purify them by removing unreliable pixels", "Classify all 39 years with a Support Vector Machine", "Compare accuracy with and without purification"],
    found: ["Overall accuracy rose from 0.86 to 0.94 with purified training data.", "The open-water core stayed stable while reed, soil and farmland shifted around it, mainly in the north and southeast."],
    key: ["0.94", "overall accuracy, up from 0.86"],
    methods: ["Landsat", "SVM", "Time series"],
    fig: "zrebar-maps.webp", figno: "Fig. 8", lic: "CC BY 4.0",
    cap: "Classified maps of Zrebar Wetland for every year from 1984 to 2022."
  },
  {
    id: "building-data", year: 2024, topic: "cities", cites: 1, type: "Data article",
    title: "Statistical processing of building and neighborhood data considering energy ratings in Dublin, Ireland",
    authors: "N. Eslamirad, M. Gholamnia, P. Sajadi, F. Pilla",
    venue: "Data in Brief", ref: "57, 110954", doi: "10.1016/j.dib.2024.110954",
    q: "What data do you need to study energy use building by building?",
    aim: "Provide open data for studying energy use building by building.",
    data: ["GeoDirectory energy rating (BER) data", "National mapping data (Tailte Éireann PRIME2) and a landscape map", "Study area: Dublin, Ireland"],
    steps: ["Join energy ratings with building geometry", "Describe the surroundings within 100 m of each building", "Process and summarise the data in Python and MATLAB"],
    found: ["An open dataset at building and neighbourhood scale, ready for energy modelling and planning studies."],
    key: ["100 m", "of surroundings described for every building"],
    methods: ["GIS", "Python", "Energy data"],
    fig: "dublin-building-data.webp", figno: "Fig. 2", lic: "CC BY 4.0",
    cap: "How each building and its neighbourhood are described."
  },
  {
    id: "marivan-drought", year: 2023, topic: "land", cites: 1, type: "Journal article",
    title: "Evaluation of remote sensing-based drought monitoring indexes using support vector regression and random forest models (Case study: Marivan city)",
    authors: "J. Seyedi Ghaldareh, S. Ahmadi, M. Gholamnia",
    venue: "Engineering Journal of Geospatial Information Technology", ref: "10(3), 121–141", doi: "10.52547/jgit.10.3.121",
    q: "Which satellite indicators track drought best in Marivan?",
    aim: "Evaluate satellite indicators for monitoring drought, and map where and how severely it occurs.",
    data: ["Six drought indicators from MODIS and TRMM", "Rainfall from five weather stations", "February to November, 2001 to 2017", "Study area: Marivan, Iran"],
    steps: ["Derive drought indicators in Google Earth Engine", "Model drought with Random Forest and Support Vector Regression", "Map its distribution in space and time"],
    found: ["Random Forest (R² 0.909) is more accurate than Support Vector Regression (R² 0.88).", "Satellite rainfall is the most useful indicator, followed by evapotranspiration, EVI and NDVI.", "2008 was the driest year."],
    key: ["R² 0.909", "Random Forest against the station drought index"],
    methods: ["Google Earth Engine", "Random Forest", "SVM"],
    fig: "marivan-drought.webp", figno: "Fig. 9", lic: "CC BY-NC",
    cap: "Greenness (NDVI) in Marivan in May 2008, a drought year."
  },
  {
    id: "hamadan-phenology", year: 2023, topic: "land", cites: 0, type: "Journal article",
    title: "Analysis of the effect of drought on the phenology parameters of vegetation indexes from the time series of MODIS sensor images (case study: Hamadan province)",
    authors: "V. Sharifi, S. Ahmadi, M. Gholamnia",
    venue: "Journal of Geomatics Science and Technology", ref: "12(2), 152–166", doi: "10.52547/jgst.12.2.152",
    q: "How does drought change the yearly rhythm of vegetation?",
    aim: "Understand how drought affects the seasonal cycle of vegetation.",
    data: ["MODIS vegetation images, 2001 to 2020", "CHIRPS monthly rainfall, elevation and land cover", "Study area: Hamadan province, Iran"],
    steps: ["Extract seasonal parameters with TIMESAT", "Calculate the annual drought index (SPI)", "Compare both with elevation and land cover"],
    found: ["Peak greenness and its seasonal range fell in 2008 and were highest in 2019.", "Base greenness is strongly linked to elevation (correlation 0.925)."],
    key: ["0.925", "correlation between base greenness and elevation"],
    methods: ["MODIS", "TIMESAT", "Time series"],
    fig: "hamadan-drought.webp", figno: "Fig. 3", lic: "CC BY-NC",
    cap: "Land cover in Hamadan Province."
  },
  {
    id: "prisma-destriping", year: 2022, topic: "signals", cites: 5, type: "Journal article",
    title: "Spectral-based regression model for destriping of abnormal pixel values in PRISMA hyperspectral image",
    authors: "P. Sajadi, M. Gholamnia, S. Bonafoni, F. Pilla",
    venue: "European Journal of Remote Sensing", ref: "55(1), 622–643", doi: "10.1080/22797254.2022.2141659",
    q: "Can faulty stripes in satellite images be repaired without inventing data?",
    aim: "Repair faulty stripes in satellite images without inventing data.",
    data: ["PRISMA hyperspectral satellite imagery"],
    steps: ["Find the damaged columns in each band", "Model them from the neighbouring left band, right band or both", "Compare rebuilt and original values"],
    found: ["Seven of the nine striped bands were rebuilt with a relative error below 4%.", "Using both neighbouring bands worked better than using one."],
    key: ["< 4% error", "in seven of the nine repaired bands"],
    methods: ["Hyperspectral", "Regression", "Image restoration"],
    fig: "prisma-destriping.webp", figno: "Fig. 7", lic: "CC BY 4.0",
    cap: "A damaged column before (a) and after (b) reconstruction."
  },
  {
    id: "tibet-landslides", year: 2022, topic: "land", cites: 86, type: "Journal article",
    title: "Evaluation of the landslide susceptibility and its spatial difference in the whole Qinghai-Tibetan Plateau region by five learning algorithms",
    authors: "P. Sajadi, Y.-F. Sang, M. Gholamnia, S. Bonafoni, S. Mukherjee",
    venue: "Geoscience Letters", ref: "9, 9", doi: "10.1186/s40562-022-00218-x",
    q: "Where are landslides most likely across the whole Qinghai-Tibetan Plateau?",
    aim: "Map where landslides are most likely across the whole plateau, not only in local areas.",
    data: ["671 recorded landslides", "13 terrain, climate and geology factors", "Study area: the whole Qinghai-Tibetan Plateau"],
    steps: ["Check the 13 factors for overlap and importance", "Train five models: deep neural network, logistic regression, Naïve Bayes, Random Forest and SVM", "Map and validate landslide susceptibility"],
    found: ["Random Forest was the most accurate (accuracy 0.924, AUC 0.980).", "Rainfall, elevation and rock type are the strongest controls.", "Less than 32% of the region, in the north-northwest and south-southeast, is at higher risk."],
    key: ["0.980", "AUC with Random Forest, the best model"],
    methods: ["Deep learning", "Random Forest", "SVM", "GIS"],
    fig: "landslide-susceptibility.webp", figno: "Fig. 8", lic: "CC BY 4.0",
    cap: "Susceptibility maps from the five models: DNN (A), LR (B), NB (C), RF (D), SVM (E)."
  },
  {
    id: "soil-moisture-review", year: 2022, topic: "climate", cites: 14, type: "Review",
    title: "Assimilation of Satellite-Derived Soil Moisture and Brightness Temperature in Land Surface Models: A Review",
    authors: "R. Khandan, J.-P. Wigneron, S. Bonafoni, A. P. Biazar, M. Gholamnia",
    venue: "Remote Sensing", ref: "14(3), 770", doi: "10.3390/rs14030770",
    q: "How much do satellite observations improve modelled soil moisture?",
    aim: "Summarise how much satellite observations improve modelled soil moisture.",
    data: ["Published studies using satellite soil moisture and brightness temperature", "Scope: land surface models"],
    steps: ["Compare satellite sensors", "Compare bias correction, calibration and assimilation methods", "Summarise the reported improvements"],
    found: ["Mean correlation with ground stations rose from 0.64 to 0.69 at the surface.", "Mean surface error (RMSE) fell from 0.069 to 0.058 m³/m³.", "The root zone improved less than the surface."],
    key: ["0.64 to 0.69", "mean correlation with ground stations, after adding satellite data"],
    methods: ["Microwave sensing", "Data assimilation"],
    fig: "soil-moisture-review.webp", figno: "Fig. 2", lic: "CC BY 4.0",
    cap: "Approaches for calibration and assimilation."
  },
  {
    id: "dtc-land-types", year: 2022, topic: "climate", cites: 1, type: "Journal article",
    title: "Diurnal Temperature Cycle Analysis in Various Land types and Comparison with MODIS Land Surface Temperature",
    authors: "M. Gholamnia, M. Ghadimi, M. Moghbel, R. Khandan",
    venue: "Journal of Geomatics Science and Technology", ref: "11(3), 125–132", url: "https://jgst.issgeac.ir/browse.php?a_id=1011&slc_lang=en&sid=1&printcase=1&hbnr=1&hmb=1",
    q: "How differently do city materials heat up and cool down in a day?",
    aim: "Describe the daily temperature cycle of common urban surfaces and compare it with satellite measurements.",
    data: ["Precise temperature sensors at a weather station", "MODIS land surface temperature", "Study area: Tehran, Iran"],
    steps: ["Measure vegetation, stone, water, cement, asphalt and soil", "Fit a daily temperature cycle model to each material", "Compare the results with MODIS by day and night"],
    found: ["Soil and asphalt became the hottest, near 73 and 72 °C.", "Water changed least and reached its maximum later.", "The daytime Terra image followed the daily maximum best (R² 0.948 for soil)."],
    key: ["R² 0.948", "satellite against measured daily maximum, for soil"],
    methods: ["MODIS", "Field sensors", "Temperature modelling"],
    fig: "dtc-land-types.webp", figno: "Fig. 3", lic: "CC BY-NC",
    cap: "Daily temperature of six surfaces on nine days of 2013."
  },
  {
    id: "wheat", year: 2022, topic: "land", cites: 0, type: "Journal article",
    title: "Evaluating Capability of Reflectance Spectrometry for Estimating the Wheat Chlorophyll and Nitrogen",
    authors: "A. Sadeghi, S. Mirzaei, S. Chakherlou, M. Gholamnia, H. A. Bahrami",
    venue: "Iranian Journal of Remote Sensing & GIS", ref: "14(4), 119–134", doi: "10.52547/gisj.14.4.119",
    q: "Can reflected light show how healthy a wheat crop is?",
    aim: "Estimate chlorophyll and nitrogen in wheat from reflected light.",
    data: ["Spectral measurements of the wheat canopy", "Chlorophyll and nitrogen content of the crop"],
    steps: ["Calculate vegetation indices from the spectra", "Measure the area and depth of the 430–760 nm absorption feature", "Relate both to chlorophyll and nitrogen"],
    found: ["Absorption area was the best indicator for chlorophyll, and absorption depth for nitrogen.", "Among the indices, SAVI2 related better to chlorophyll and NDVI to nitrogen."],
    key: ["430–760 nm", "the most informative part of the spectrum"],
    methods: ["Spectroscopy", "Vegetation indices"],
    fig: "wheat.svg"
  },
  {
    id: "sentinel-landsat", year: 2021, topic: "land", cites: 217, type: "Journal article",
    title: "Performance Evaluation of Sentinel-2 and Landsat 8 OLI Data for Land Cover/Use Classification Using a Comparison between Machine Learning Algorithms",
    authors: "L. Ghayour, A. Neshat, S. Paryani, H. Shahabi, A. Shirzadi, W. Chen, N. Al-Ansari, M. Geertsema, M. Pourmehdi Amiri, M. Gholamnia, J. Dou, A. Ahmad",
    venue: "Remote Sensing", ref: "13(7), 1349", doi: "10.3390/rs13071349",
    q: "Which free satellite and which algorithm make the best land cover map?",
    aim: "Find which free satellite and which algorithm make the best land cover map.",
    data: ["Sentinel-2 and Landsat 8 images", "Training points from Google Earth and GPS", "Study area: 1,250 km² around Saqqez, Iran"],
    steps: ["Prepare both satellite images", "Classify with SVM, neural network, maximum likelihood, minimum distance and Mahalanobis", "Tune the settings of the SVM and neural network", "Validate with independent points"],
    found: ["A tuned Support Vector Machine was best for both satellites, reaching 94% overall accuracy.", "Sentinel-2 was slightly more accurate than Landsat 8 for these scenes."],
    key: ["94%", "overall accuracy with a tuned SVM"],
    methods: ["Sentinel-2", "Landsat", "SVM", "Neural networks"],
    fig: "saqqez-land-cover.webp", figno: "Fig. 5 (panels a–d)", lic: "CC BY 4.0",
    cap: "Four of the land cover maps compared in the study."
  },
  {
    id: "tibet-ndvi", year: 2021, topic: "signals", cites: 45, type: "Journal article",
    title: "Performance Evaluation of Long NDVI Timeseries from AVHRR, MODIS and Landsat Sensors over Landslide-Prone Locations in Qinghai-Tibetan Plateau",
    authors: "P. Sajadi, Y.-F. Sang, M. Gholamnia, S. Bonafoni, L. Brocca, B. Pradhan, A. Singh",
    venue: "Remote Sensing", ref: "13(16), 3172", doi: "10.3390/rs13163172",
    q: "Which satellite gives the most trustworthy vegetation record in landslide country?",
    aim: "Find which satellite gives the most trustworthy vegetation record in landslide country.",
    data: ["Five vegetation index records from AVHRR, MODIS and Landsat", "618 landslide-prone locations", "Study area: Qinghai-Tibetan Plateau"],
    steps: ["Fill gaps with harmonic analysis", "Remove noise with wavelets", "Compare each cleaned record with its original"],
    found: ["Landsat 8 OLI slightly outperformed the other sensors (correlation 0.973, RMSE 0.022).", "AVHRR came close, while the MODIS series scored lower."],
    key: ["0.973", "correlation for Landsat 8 OLI, the best record"],
    methods: ["Wavelets", "Harmonic analysis", "Time series"],
    fig: "tibet-landslides.webp", figno: "Fig. 1", lic: "CC BY 4.0",
    cap: "The 618 landslide locations and their land cover classes."
  },
  {
    id: "lst-three-sensors", year: 2020, topic: "climate", cites: 0, type: "Journal article",
    title: "Comparison of MODIS, SEVIRI and INSAT-3D Land Surface Temperature (LST)",
    authors: "M. Gholamnia, S. Ahmadi, R. Khandan, S. K. Alavipanah, A. Darvishi Boloorani, S. Hamzeh",
    venue: "Journal of Radar and Optical Remote Sensing", ref: "3(2), 7–22", url: "https://sanad.iau.ir/Journal/jrors/Article/932640",
    q: "Do weather satellites agree on ground temperature?",
    aim: "Check two geostationary satellites against MODIS as the reference.",
    data: ["Surface temperature from MODIS, SEVIRI and INSAT-3D", "March to September 2015", "Four main land covers and five elevation classes"],
    steps: ["Match the three products", "Compare them by land cover and elevation", "Model the differences from slope, aspect and viewing angle"],
    found: ["INSAT-3D reads lower than MODIS in the early afternoon and higher at night.", "SEVIRI reads lower than MODIS by day and night over low land.", "The difference is easiest to model over bare land."],
    key: ["3", "satellite sensors compared over Iran"],
    methods: ["MODIS", "Geostationary satellites", "Regression"],
    fig: "lst-three-sensors.svg"
  },
  {
    id: "kurdistan-ndvi", corr: true, year: 2019, topic: "land", cites: 37, type: "Journal article",
    title: "Spatiotemporal Analysis of MODIS NDVI in the Semi-Arid Region of Kurdistan (Iran)",
    authors: "M. Gholamnia, R. Khandan, S. Bonafoni, A. Sadeghi",
    venue: "Remote Sensing", ref: "11(14), 1723", doi: "10.3390/rs11141723",
    q: "When and where does vegetation in a semi-arid region break from its normal rhythm?",
    aim: "Detect when and where vegetation in a semi-arid region breaks from its normal rhythm.",
    data: ["MODIS vegetation index, 2000 to 2016", "Rainfall records and land cover", "Study area: Kurdistan province, Iran"],
    steps: ["Extract seasonal behaviour with TIMESAT", "Detect abrupt changes with BFAST", "Relate peak greenness to rainfall in the months before"],
    found: ["Both methods single out 2008 and 2010 as the extreme years.", "Rain one month before the peak is most closely linked to peak greenness.", "The northwest and west are more exposed to drought."],
    key: ["2008 and 2010", "the two extreme years, confirmed by both methods"],
    methods: ["MODIS", "TIMESAT", "BFAST", "Time series"],
    fig: "kurdistan-drought.webp", figno: "Fig. 13", lic: "CC BY 4.0",
    cap: "Wet and dry conditions in Kurdistan from 2006 (A) to 2011 (F), with extreme drought in 2008 (C)."
  },
  {
    id: "zagros-snowline", year: 2019, topic: "climate", cites: 11, type: "Journal article",
    title: "Snow line elevation variability under the effect of climate variations in the Zagros Mountains: case study of Oshtorankooh",
    authors: "M. Ghadimi, M. Moghbel, M. Gholamnia, P. Pellikka",
    venue: "Environmental Earth Sciences", ref: "78, 348", doi: "10.1007/s12665-019-8348-3",
    q: "Is the snow line retreating in one of Iran's key water sources?",
    aim: "Find out whether the snow line is retreating in one of Iran's key water sources.",
    data: ["MODIS snow and surface temperature, 2000 to 2016", "Climate records from weather stations", "Study area: Oshtorankooh, Zagros Mountains, Iran"],
    steps: ["Map the temporary snow line for December to February", "Follow its elevation on four mountain aspects", "Test climate records for trends (Mann–Kendall)"],
    found: ["The temporary snow line moved upward on all four mountain aspects.", "Surface temperature rose by 0.52 to 1.12 °C over the same period, depending on the sensor."],
    key: ["+0.52 to 1.12 °C", "rise in surface temperature"],
    methods: ["MODIS", "Trend analysis"],
    fig: "zagros-snowline.svg"
  },
  {
    id: "air-dtc-method", year: 2018, topic: "climate", cites: 10, type: "Journal article",
    title: "A new method to model diurnal air temperature cycle",
    authors: "M. Gholamnia, S. K. Alavipanah, A. Darvishi Boloorani, S. Hamzeh, M. Kiavarz",
    venue: "Theoretical and Applied Climatology", ref: "137, 229–238", doi: "10.1007/s00704-018-2587-1",
    q: "Can the daily rise and fall of air temperature be described more simply and accurately?",
    aim: "Describe the daily rise and fall of air temperature more simply and accurately.",
    data: ["Daily records from 93 weather stations", "One year, 2013 to 2014"],
    steps: ["Propose a two-part function for the daily cycle", "Estimate the best constants for each station statistically", "Compare the errors with earlier methods"],
    found: ["Average absolute error of 0.9 °C, comparing well with earlier methods."],
    key: ["0.9 °C", "mean RMSE over 93 weather stations"],
    methods: ["Temperature modelling", "Statistics"],
    fig: "air-dtc-method.svg"
  },
  {
    id: "iran-max-lst", year: 2018, topic: "climate", cites: 16, type: "Journal article",
    title: "Characterization of maximum land surface temperatures in 16 years from MODIS in Iran",
    authors: "R. Khandan, M. Gholamnia, S.-B. Duan, M. Ghadimi, S. K. Alavipanah",
    venue: "Environmental Earth Sciences", ref: "77, 450", doi: "10.1007/s12665-018-7623-z",
    q: "Where does the ground get hottest in Iran, and why?",
    aim: "Find where the ground gets hottest in Iran, and why.",
    data: ["Daily MODIS surface temperature, 2002 to 2016", "Elevation, slope, aspect, latitude, vegetation and soil type", "Study area: Iran"],
    steps: ["Find the maximum temperature of each pixel", "Relate it to the environment with correlation and Random Forest", "Model the daily cycle at the hottest site"],
    found: ["The highest value, 80 °C, was in the south of the Lut Desert.", "Vegetation and elevation show the strongest correlations with maximum temperature."],
    key: ["80 °C", "the highest value, in the Lut Desert"],
    methods: ["MODIS", "Random Forest", "Temperature modelling"],
    fig: "iran-max-lst.svg"
  },
  {
    id: "iran-air-dtc", year: 2018, topic: "climate", cites: 3, type: "Journal article",
    title: "Spatio-temporal analysis of diurnal air temperature parameterization in Weather Stations over Iran",
    authors: "M. Gholamnia, R. Khandan, A. Darvishi Boloorani, S. Hamzeh, M. Gharaylou, S.-B. Duan, S. K. Alavipanah",
    venue: "Desert", ref: "23, 107–121", doi: "10.22059/jdesert.2018.66366",
    q: "What shapes the daily temperature curve across Iran?",
    aim: "Understand the key parameter that shapes the daily air temperature curve across the country.",
    data: ["105 weather stations, 2013 to 2014", "Humidity, pressure, wind speed and daily temperature range", "Study area: Iran"],
    steps: ["Model the daily temperature cycle at each station", "Estimate the key parameter by month and by year", "Relate it to weather conditions"],
    found: ["Monthly and annual values perform almost equally (RMSE 2.1 and 2.2 °C).", "Humidity, pressure and wind all influence the parameter."],
    key: ["2.1 °C", "RMSE with monthly values"],
    methods: ["Temperature modelling", "Statistics"],
    fig: "iran-air-dtc.svg"
  },
  {
    id: "agu-2018", year: 2018, topic: "climate", cites: 0, type: "Conference abstract",
    title: "The Investigation of the Land Surface Temperature Properties by the Sensors and Air Temperature Modeling",
    authors: "S. K. Alavipanah, M. Gholamnia, R. Khandan, S. Alavipanah",
    venue: "AGU Fall Meeting Abstracts", ref: "B33I-2794",
    aim: "Present how surface temperature from different sensors behaves, and how it can be used to model air temperature.",
    fig: "agu-2018.svg"
  },
  {
    id: "air-from-lst", year: 2017, topic: "climate", cites: 38, type: "Journal article",
    title: "Diurnal Air Temperature Modeling Based on the Land Surface Temperature",
    authors: "M. Gholamnia, S. K. Alavipanah, A. Darvishi Boloorani, S. Hamzeh, M. Kiavarz",
    venue: "Remote Sensing", ref: "9(9), 915", doi: "10.3390/rs9090915",
    q: "Can a satellite that sees the ground tell us the air temperature all day long?",
    aim: "Estimate air temperature all day long from a satellite that sees only the ground.",
    data: ["Surface temperature from the INSAT-3D satellite", "Air temperature from weather stations", "Study area: Iran, March 2015 to May 2017"],
    steps: ["Model the daily cycle of ground temperature", "Model the daily cycle of air temperature", "Link the two sets of parameters by regression", "Check errors by land cover and elevation"],
    found: ["95% of mean absolute errors were below 2.9 °C.", "The model was not strongly affected by land cover or elevation."],
    key: ["< 2.9 °C", "for 95% of mean absolute errors"],
    methods: ["Geostationary satellites", "Regression", "Temperature modelling"],
    fig: "temperature-curves.webp", figno: "Fig. 6", lic: "CC BY 4.0",
    cap: "Surface temperature (turquoise) and air temperature, observed (green) and estimated (black), at six stations."
  },
  {
    id: "desert-lst", year: 2017, topic: "climate", cites: 10, type: "Journal article",
    title: "An Analysis of the Discrepancies between MODIS and INSAT-3D LSTs in High Temperatures",
    authors: "S. K. Alavipanah, Q. Weng, M. Gholamnia, R. Khandan",
    venue: "Remote Sensing", ref: "9(4), 347", doi: "10.3390/rs9040347",
    q: "Do two satellites agree about the hottest places on Earth?",
    aim: "Test whether two satellites agree about the hottest places on Earth.",
    data: ["Surface temperature from MODIS and INSAT-3D", "March 2015 to August 2016", "Study area: six sand deserts in the Middle East"],
    steps: ["Match the images in time, space and viewing angle", "Calculate the differences between the sensors", "Compare their daily temperature cycles"],
    found: ["The gap between the sensors grows with temperature, up to 15.5 K.", "Differences in the retrieval algorithms are the likely cause."],
    key: ["15.5 K", "largest gap, at the highest temperatures"],
    methods: ["MODIS", "Geostationary satellites", "Validation"],
    fig: "desert-sites.webp", figno: "Fig. 1", lic: "CC BY 4.0",
    cap: "The six desert sites used for the comparison."
  },
  {
    id: "markazi-drought", year: 2017, topic: "land", cites: 34, type: "Journal article",
    title: "Spatio-temporal monitoring of agricultural drought using remotely sensed data (Case study of Markazi province of Iran)",
    authors: "S. Hamzeh, Z. Farahani, S. Mahdavi, O. Chatrobgoun, M. Gholamnia",
    venue: "Journal of Spatial Analysis Environmental Hazards", ref: "4(3), 53–70", url: "https://www.sid.ir/paper/264741/en#downloadbottom",
    q: "Which satellite index follows farm drought most closely?",
    aim: "Map agricultural drought in space and time and find the best satellite index for it.",
    data: ["MODIS satellite data, 2000 to 2013", "Weather station data and the SPI drought index", "Study area: Markazi province, Iran"],
    steps: ["Derive five indices: NDVI, VCI, TCI, TVDI and SWI", "Calculate them by season, half-year and year", "Compare each with the SPI"],
    found: ["The seasonal Vegetation Condition Index (VCI) followed the rainfall best.", "2000 and 2008 were drought years; 2009 and 2010 were wet.", "Indices based on surface temperature did not work well."],
    key: ["VCI", "the best drought index for the region"],
    methods: ["MODIS", "Vegetation indices", "Time series"],
    fig: "markazi-drought.svg"
  },
  {
    id: "gps-wavelets", year: 2014, topic: "signals", cites: 3, type: "Journal article",
    title: "Effect of using different types of threshold schemes (in wavelet space) on noise reduction over GPS times series",
    authors: "K. Moghtased-Azar, M. Gholamnia",
    venue: "Journal of Geomatics Science and Technology", ref: "4(1), 51–66", doi: "10.13140/RG.2.1.1979.3765",
    q: "What is the best way to clean noise from GPS position records?",
    aim: "Find the best way to clean noise from GPS position records.",
    data: ["Ten years of daily GPS solutions, 2001 to 2011", "264 permanent stations (SOPAC)"],
    steps: ["Build three models of noise", "Apply six wavelet threshold methods", "Compare how each reduces small and large noise"],
    found: ["The Birgé-Massart strategy and the universal threshold reduced both low and high amplitudes of white and coloured noise."],
    key: ["6", "denoising methods tested"],
    methods: ["Wavelets", "GPS", "Time series"],
    fig: "gps-wavelets.svg"
  }
];

/* Share of each class (%) per year, counted from the pixels of Fig. 8 in the Zrebar paper: water, reed, soil and farmland */
const ZREBAR = [[35.4,52.0,12.5],[35.3,56.9,7.7],[35.3,61.8,2.9],[35.7,54.6,9.7],[35.6,53.6,10.8],[35.5,49.8,14.6],[35.5,50.8,13.7],[35.8,50.8,13.4],[35.4,53.2,11.4],[35.6,55.3,9.1],[35.6,53.3,11.0],[35.6,55.0,9.3],[40.3,57.0,2.7],[48.6,50.1,1.2],[57.6,42.2,0.2],[47.1,47.8,5.1],[36.6,42.5,20.9],[35.5,39.2,25.3],[39.7,52.3,8.0],[49.3,48.2,2.5],[50.0,49.7,0.2],[49.6,49.0,1.4],[50.8,48.5,0.7],[49.5,47.4,3.1],[45.2,44.9,10.0],[40.7,33.9,25.4],[40.4,53.7,5.9],[40.4,52.5,7.1],[44.8,53.1,2.1],[39.1,59.3,1.6],[39.2,56.6,4.2],[38.6,57.4,4.0],[40.6,58.9,0.5],[41.7,58.0,0.3],[41.1,58.5,0.4],[40.9,58.9,0.2],[40.7,58.6,0.8],[41.3,50.6,8.1],[38.7,52.8,8.5]];

/* Tariff paper, Fig. 10: December prices by hour, and the 6 pm price for each month.
   In the model every month is the same daily shape multiplied by a monthly factor. */
const TARIFF_DEC = [24.15,17.33,14.27,13.05,12.76,13.53,17.07,25.87,31.32,33.00,34.36,35.16,37.69,37.27,34.75,35.81,41.96,52.19,55.01,53.83,52.08,50.85,45.24,35.55];
const TARIFF_6PM = [52.81,43.66,44.26,39.06,38.69,35.94,37.59,39.75,39.57,43.62,46.67,55.01];

/* INPACT: Ireland's greenhouse gas emissions by sector, 1990 to 2025, in kt CO2-equivalent.
   Source: EPA national inventory as published in the INPACT Explorer (https://inpact-epa.ie), read 1 January 2027. 2025 is provisional. */
const INPACT = {
  energy: { name: "Energy industries", v: [11315,11765,12421,12439,12775,13458,14176,14830,15195,15892,16169,17456,16458,16510,15379,15863,15119,14630,14742,13150,13412,12014,12856,11494,11336,11898,12621,11810,10486,9236,8590,10113,9928,7784,7095,6590] },
  transport: { name: "Transport", v: [5143,5323,5751,5725,5974,6264,7306,7680,9020,9740,10779,11302,11496,11698,12417,13126,13807,14396,13667,12448,11534,11226,10838,11063,11346,11839,12350,12202,12396,12424,10484,11193,11883,11931,11782,11608] },
  farming: { name: "Agriculture", v: [20571,20707,20839,21084,21226,21868,22075,22183,22613,22267,21335,21033,20707,20996,20651,20184,19766,19628,19260,18844,18988,18557,18859,19449,19527,19921,20508,21127,21402,21284,21588,21968,21780,20720,20436,20398] },
  homes: { name: "Homes", v: [7570,7474,6678,6676,6579,6407,6768,6518,7096,6841,6944,7300,7317,7557,7725,8164,8043,7882,8668,8545,8859,7630,7147,6940,6246,6641,6889,6331,6824,6546,7192,6709,5621,5230,5486,5212] }
};
const INPACT_POLICY = [[2000, "First strategy", "end"], [2015, "Climate Act", "end"], [2021, "Amended", "start"]];

/* Journal pages. id: [address, web = picture of the journal page or pdf = first page of the paper, width, height]
   Pictures are in assets/journal/<id>.webp */
const JOURNAL = {
  "accessibility-llm": ["https://link.springer.com/article/10.1007/s41324-025-00646-9", "web", 1600, 1069],
  "air-dtc-method": ["https://link.springer.com/article/10.1007/s00704-018-2587-1", "web", 1600, 1069],
  "dublin-air": ["https://link.springer.com/article/10.1186/s12544-024-00671-z", "web", 1600, 1069],
  "iran-max-lst": ["https://link.springer.com/article/10.1007/s12665-018-7623-z", "web", 1600, 1069],
  "tibet-landslides": ["https://link.springer.com/article/10.1186/s40562-022-00218-x", "web", 1600, 1069],
  "zagros-snowline": ["https://link.springer.com/article/10.1007/s12665-019-8348-3", "web", 1600, 1069],
  "zrebar": ["https://link.springer.com/article/10.1007/s41748-024-00437-6", "web", 1600, 1069],
  "green-roof-chapter": ["https://doi.org/10.4324/9781003483977-15", "web", 1600, 950],
  "building-data": ["https://www.sciencedirect.com/science/article/pii/S2352340924009168", "web", 1859, 695],
  "dynamic-tariff": ["https://www.sciencedirect.com/science/article/pii/S2352484725002690", "web", 1832, 696],
  "digital-voting": ["https://www.sciencedirect.com/science/article/pii/B9780443337406000189", "pdf", 1160, 510],
  "building-energy-ml": ["https://www.sciencedirect.com/science/article/pii/S2590123025010072", "pdf", 1300, 690],
  "green-roof": ["https://ieeexplore.ieee.org/document/10794760/", "pdf", 1300, 686],
  "dublin-sealing": ["https://ieeexplore.ieee.org/document/10546927/", "pdf", 1300, 690],
  "air-from-lst": ["https://www.mdpi.com/2072-4292/9/9/915", "pdf", 1300, 506],
  "desert-lst": ["https://www.mdpi.com/2072-4292/9/4/347", "pdf", 1300, 506],
  "kurdistan-ndvi": ["https://www.mdpi.com/2072-4292/11/14/1723", "pdf", 1300, 588],
  "sentinel-landsat": ["https://www.mdpi.com/2072-4292/13/7/1349", "pdf", 1300, 690],
  "tibet-ndvi": ["https://www.mdpi.com/2072-4292/13/16/3172", "pdf", 1300, 690],
  "prisma-destriping": ["https://www.tandfonline.com/doi/full/10.1080/22797254.2022.2141659", "pdf", 1300, 690],
  "marivan-drought": ["https://jgit.kntu.ac.ir/browse.php?a_id=891&sid=1&slc_lang=en", "web", 1300, 595],
  "hamadan-phenology": ["https://jgst.issgeac.ir/article-1-1106-en.html", "pdf", 1300, 301],
  "lst-three-sensors": ["https://sanad.iau.ir/Journal/jrors/Article/932640", "pdf", 1300, 641],
  "dtc-land-types": ["https://jgst.issgeac.ir/browse.php?a_id=1011&slc_lang=en&sid=1&printcase=1&hbnr=1&hmb=1", "pdf", 1300, 277],
  "soil-moisture-review": ["https://www.mdpi.com/2072-4292/14/3/770", "pdf", 1300, 342],
  "markazi-drought": ["https://www.sid.ir/paper/264741/en#downloadbottom", "pdf", 1300, 327]
};
