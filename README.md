# INPACT: Ireland GHG Policy Impact Explorer and Climate Policy Timeline

A Django platform for the **INPACT** project (*Investigating National Policy
Impacts on Atmospheric Climate Targets*, funded by the EPA). It brings three
tools together in one tabbed dashboard:

* the **Ireland Greenhouse Gas Policy Impact Explorer**: emissions, maps,
  policy intelligence and trend analysis;
* the **Ireland Climate Policy Timeline**: a detailed record of 34 core
  mitigation policy families (47 policy–sector series, 2000–2023), built from
  OECD CAPMF and EEA policies-and-measures data;
* project information and a public **feedback** form.

It is built to run locally or on Vercel's zero-configuration Django runtime
(see [Deployment](#deployment) for the size caveats).

---

## Contents

1. [Quick start](#quick-start)
2. [The dashboard at a glance](#the-dashboard-at-a-glance)
3. [Project layout](#project-layout)
4. [Explorer tab](#explorer-tab)
5. [Policy Timeline tab](#policy-timeline-tab)
6. [Trend Analysis tab](#trend-analysis-tab)
7. [Structural Break Analysis tab](#structural-break-analysis-tab)
8. [About INPACT tab](#about-inpact-tab)
9. [Feedback tab](#feedback-tab)
10. [Editing the data](#editing-the-data)
11. [URL and API reference](#url-and-api-reference)
12. [Configuration (environment variables)](#configuration-environment-variables)
13. [Testing](#testing)
14. [Deployment](#deployment)

---

## Quick start

```bash
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py runserver
```

Open http://127.0.0.1:8000.

No database setup is needed. The Policy Timeline ships with a pre-built,
read-only SQLite file, and every other tab reads CSV files directly.

Useful starting links:

| Link | Opens |
|---|---|
| http://127.0.0.1:8000/ | Explorer tab |
| http://127.0.0.1:8000/#policy | Policy Timeline tab, Overview |
| http://127.0.0.1:8000/#policy/timeline/ | Policy Timeline tab, Timeline view |
| http://127.0.0.1:8000/policy/ | The Policy Timeline on its own, with its original header |

---

## The dashboard at a glance

A tab bar sits directly under the INPACT / EPA header:

| Tab | What it is | Where the code lives |
|---|---|---|
| **Explorer Dashboard** | Filters sidebar, emissions time series (inventory and Sector Explorer modes), satellite map with raster overlays, Policy Intelligence Panel, Climate Policy Roadmap, climate-target cards | `explorer/page/index.html`, `explorer/views.py`, `explorer/rasters.py` |
| **Policy Timeline** | The full *Ireland Climate Policy Timeline* dashboard, with all eight sections and every policy profile | `policies/` app, mounted at `/policy/` |
| **Trend Analysis** | Piecewise regression, Mann–Kendall and Sen's slope on sectoral emissions | `explorer/trend_engine.py`, `explorer/trend_views.py` |
| **Structural Break Analysis** | Description of, and launcher for, the companion Streamlit app | `explorer/page/index.html` |
| **Datasets** | Searchable catalogue of every data source, with metadata, files, caveats and citations | `explorer/page/index.html` (section 9c) |
| **About INPACT** | Mission, approach, data sources and team | `explorer/page/index.html`, `explorer/static/img/` |
| **Feedback** | Public-participation form saved to an Excel workbook | `explorer/feedback_store.py` |

### My settings (export / import / reset)

**My settings**, at the right end of the tab bar, opens a dialog for the
settings the dashboard keeps in the viewer's browser (`localStorage`). It is
front end only (`explorer/static/explorer/settings-io.js`): nothing is sent
to or stored on the server.

* **What it covers.** The settings are grouped as follows:
  * Trend Analysis plot style, its preset, and saved styles.
  * The Spatial Mapping colour palette.
  * Air Quality symbology.
  * Map display: text size, panel widths, legend open, pixel values and
    download format.
  * Time-series map options: include map, map image, grid layout and
    statistics table.
  * The Datasets view.

  User Guide progress and every Feedback/survey key are never read or
  written.
* **Export** downloads `inpact-dashboard-settings-<date>.json`. The file
  looks like
  `{ app, kind: "dashboard-settings", version: 1, exported, settings: { key: value } }`.
* **Import** reads such a file, or a Trend `plot-style` file from Advanced
  Plot Settings › Export.
  * Only the listed keys are used, and each value is type-checked.
  * A full settings file replaces all listed settings; keys missing from
    the file go back to the default.
  * The page then reloads, so each section reads its settings again through
    its own loader, which drops anything it does not recognise.
  * Values that were rejected are reported in a notice after the reload.
* **Reset all** clears the listed keys.
* **New dashboard defaults.** To make someone's settings the defaults for
  everyone, take their exported file and copy its values into the defaults
  in the code. For example, `DEFAULTS` in `trend/plot-style.js`,
  `PAL_DEFAULT` for the map palette, and each overlay's `defaults` for Air
  Quality.
* **New settings.** Any new setting kept in `localStorage` should be added
  to `GROUPS` in `settings-io.js`, with its check.

---

## Project layout

```
INPACT_Combined/
├── manage.py
├── requirements.txt
├── README.md
├── data/
│   ├── ghg_inventory.csv          # national emissions by gas (Explorer chart + KPIs)
│   ├── policies.csv               # roadmap policies (Explorer chart markers, roadmap, intelligence panel)
│   ├── sector_inventory/          # Total/CO2/CH4/N2O by sector (Sector Explorer + Trend Analysis)
│   ├── raster_metadata.json       # display names, groups and units of the MapEIre sectors and pollutants
│   ├── MapEIre/                   # MapEIre 1 km grids packed by scripts/build_mapeire_grids.py
│   ├── EDGAR/, InverseModel/      # EDGAR GHG and PARIS inverse-model grids (build_edgar_grids.py, build_inverse_grids.py)
│   ├── EDGAR_AP/                  # EDGAR v8.1 air-pollutant grids (build_edgar_ap_grids.py)
│   └── policy_timeline/           # Policy Timeline release files
│       ├── ireland_core_policy_timeline.csv   # main dataset (policy × sector × year)
│       ├── policy_catalogue.csv, selection_log.csv, overlap_register.csv, …
│       ├── config/ qa/ raw/ reference/        # scoring config, QA evidence, raw OECD/EEA inputs
│       └── policy_timeline.sqlite3            # pre-built read-only database
├── inpact_platform/               # Django project: settings, root URLs, WSGI/ASGI
├── explorer/                      # INPACT Explorer app
│   ├── page/index.html            # the single-page dashboard (all tabs, CSS and JS inline)
│   ├── views.py                   # serves the page, injects CSV data, map + feedback APIs
│   ├── mapeire.py, edgar.py, inverse.py   # the three emission datasets of Spatial Mapping (numpy only)
│   ├── timeseries.py, map_export.py       # map time series; GeoTIFF / JPEG downloads
│   ├── trend_engine.py            # regression / trend statistics
│   ├── trend_views.py             # Trend Analysis JSON API
│   ├── feedback_store.py          # feedback → Excel (local disk or GitHub)
│   ├── static/img/                # logos and team photos
│   └── test_trend_analysis.py
├── policies/                      # Ireland Climate Policy Timeline app (/policy/)
│   ├── models.py                  # PolicySeries, PolicyYear, SelectionCandidate, CAPMF, EEA, …
│   ├── views.py, urls.py          # pages, JSON API, CSV export
│   ├── services.py                # query helpers that build the JSON payloads
│   ├── glossary.py                # plain-language definitions and colours (drives tooltips)
│   ├── editorial.py               # curated text: instrument guide, milestones, literature, …
│   ├── management/commands/load_policy_data.py   # CSV/XLSX → database importer
│   ├── templates/policies/        # page templates (base.html handles the embedded mode)
│   ├── static/policies/           # CSS, page scripts, vendored Plotly and D3
│   └── tests.py
└── scripts/
    ├── build_mapeire_grids.py     # MapEIre multiband GeoTIFFs → data/MapEIre/ (needs rasterio, local only)
    └── build_edgar_grids.py, build_inverse_grids.py, build_overlays.py, build_counties.py
```

---

## Explorer tab

The main analytical dashboard.

* **1A Filters and selections (sidebar):** indicator (Total GHG, CO₂, CH₄, N₂O, …),
  time-series mode (national inventory or **Sector Explorer**, Main Sector →
  Subsector), year range, and **Policy Interventions** checkboxes by
  jurisdiction.
* **1B Time-Series Emissions Analysis:** observed emissions from the CSV data,
  plus a no-policy baseline, a policy-adjusted pathway, a forecast and a 95%
  confidence band. These are computed from the observed values by the model in
  `index.html`. Policy guide-lines are annotated on the chart.
* **2 Spatial Environmental Mapping:** Esri World Imagery satellite base map
  (no API key needed; needs an internet connection). EPA MapEIre gridded
  emission layers are chosen with cascading **Year → Sector → Pollutant**
  dropdowns, with pollutants grouped by type and empty layers marked *no data*.
  The active layer gets a title card (pollutant, sector, year, unit) and a
  colour-bar legend with its unit and source; an opacity slider sits in the
  selector bar. The station markers are illustrative placeholders.
* **3A Policy Intelligence Panel:** details of the selected roadmap policy.
* **3B Climate Policy Roadmap, 1992 → 2050:** click a node to inspect it.

Each panel's title bar (and its framed **Open …** button) opens the matching
section; the main page has no other links into the sections.

### MapEIre layers

MapEIre national gridded emissions (EPA Ireland / Aarhus University): 1 km × 1 km
cells in TM65 / Irish Grid (EPSG:29902) for **2015, 2016 and 2019**, 15 GNFR
source sectors and 33 pollutants. Like EDGAR and the inverse model, every cell
keeps its value: the map shows it on hover, takes any palette and value filter
(step 3), compares two layers (B − A, same pollutant; another year and / or
sector), plots three-sample time series (pixel, region, county or whole grid)
and downloads a GeoTIFF on the native Irish Grid or a JPEG map.

**Source.** One multiband GeoTIFF per year and sector,
`<Year>_<Sector>_1km.tif` (see the dataset's `metadata.md`): int16, one band per
pollutant (band description = pollutant), NoData −32768, and per band
`value = stored × scale_factor + value_offset` from the band tags. LULUCF CO₂
uses a negative offset for removals. The CRS is stored as a `LOCAL_CS`; the
`source_crs` tag (EPSG:29902) is used. Aviation and cruise files have a 50 km
buffer, the others 20 km, on the same 1 km lattice.

**Build** (local machine with rasterio; the site needs numpy only):

```bash
python scripts/build_mapeire_grids.py "C:/.../mapeire/EXTRACTED Zip/rasters_1km"
```

It writes `data/MapEIre/<Year>_<Sector>.npz` (the stored integers of every band on
one 397 × 533 grid, unchanged), `mapeire_grid.npz` (WGS 84 cell centres) and
`mapeire_metadata.json` (grid, tile corners for the web map, per-band scale /
offset, totals, colour scales fixed per sector and pollutant over the years,
labels). It checks every band's GDAL scale / offset against its tags and the
decoded maxima against the recorded original maxima.

**Names and units** come from `data/raster_metadata.json`. The MapEIre report
states units only for CO₂, NOₓ, NH₃ and PM₂.₅ (kt per 1 km cell; the national totals
confirm it), so other pollutants show "unit not stated".

**Drawing.** The page colours one pixel per cell and draws the image in 16 × 16
cell tiles, each placed with an affine transform from its corners' exact WGS 84
positions, so the Irish Grid cells sit correctly on the Web-Mercator basemap at
every zoom.

### EDGAR air-pollutant layers

EDGAR v8.1 Global Air Pollutant Emissions (EC JRC): annual 0.1° gridmaps of NOₓ,
SO₂, NH₃, CO, NMVOC, PM₂.₅, PM₁₀, BC and OC by detailed IPCC sector, **1970–2022**.
They share the EDGAR dataset in Spatial Mapping with the greenhouse gases: the
**Pollutant** list shows *Greenhouse gases*, then *Air pollutants · Gases* and
*Air pollutants · Particulate matter*. Every pollutant starts its **Sector** list
with **All sectors** (its total over every sector). For an air pollutant the list is
grouped under the 8 EDGAR sector names, each with an "All …" total (where the
sector has several sub-sectors) and its sub-sectors with IPCC codes; **Year**
lists only years with emissions in Ireland; **Period** offers months (2000–2022)
for the sector totals and All sectors, which EDGAR publishes monthly for its 8
aggregated sectors; detailed sub-sectors are annual.

**Source.** `EDGAR_v81_AP/edgar_ireland_pipeline.py` clips each downloaded NetCDF
ZIP to the 26 counties (`SHP/AdminLevel6.shp`, cell-centre rule, 962 cells) and
writes one multi-band GeoTIFF per pollutant and sector to
`EDGAR_v81_AP/annual/Geotiff` (with `_GeoTIFF_metadata.csv`).

**Build** (local machine with rasterio):

```bash
python scripts/build_edgar_ap_grids.py
```

It writes `data/EDGAR_AP/<POLLUTANT>_<SECTOR>.npz` (key `annual`, years × cells; the sector
totals and All sectors also `monthly`, 2000–2022 × 12 × cells, from `EDGAR_v81_AP/monthly/Geotiff`)
and `edgar_ap_metadata.json` (grid, pollutants, sectors and groups, years with
emissions per layer, colour scales, national totals, source). Layers that are zero
everywhere in Ireland in every year are dropped (7), as is supersonic aviation.
`explorer/edgar.py` serves both EDGAR families through the same `/api/edgar/`
endpoints; each keeps its own grid.

---

## Policy Timeline tab

The *Ireland Climate Policy Timeline*, formerly the standalone
`irl_policy_dashboard` project, is merged in as the Django app **`policies/`**.
It is mounted at **`/policy/`** and shown inside the **Policy Timeline** tab.
Its structure is preserved: every page, chart, filter, tooltip, quick-view
drawer, policy profile, API and download works as in the original.

### What it contains

The dataset combines the OECD **Climate Actions and Policies Measurement
Framework (CAPMF)** with the **EEA database of national policies and measures
(PaMs)**. It covers 34 core policy families and 5 residual sector bundles,
which make 47 policy–sector series over 2000–2023 (1,128 rows, 67 columns).

| Section | What it shows |
|---|---|
| **Overview** | A "policy river" of all 47 series, how the dataset was built, a clickable sector × mechanism matrix, the four policy layers, policies in force over time, and where implementation values come from. |
| **Timeline** | The main view. An **intensity grid** (intensity, implementation, OECD stringency or equal-weight index) or a **lifespan** view. Group by sector, mechanism, layer or source, with filters, search and sorting. A year slider with play, and hatching for assumed-timing years. Click a row for a quick-view drawer. |
| **Categories** | Sunburst or treemap across four hierarchies, a guide to every mechanism and sector, the coverage and bindingness scoring ladders, a scope-vs-bindingness scatter, and a "try the formula" widget. |
| **Instruments** | A guide to each policy mechanism: definition, economic rationale, use in Ireland, strengths, limitations, how it is measured, its policies and key literature. |
| **Policies** | A searchable, sortable table of all series with sparklines (CSV export of the filtered rows on the standalone site only). |
| **Policy profile** | For each series: description, a year-by-year chart with status bands and OECD-vs-assumed markers, an intensity breakdown, classification, scores with rationales, OECD link, EEA records, overlaps, data-quality flags and citations. |
| **OECD scores** | A heatmap of all 56 CAPMF level-3 categories (1990–2023), a comparison chart for any level-3 or level-4 indicator, and the eligibility decision for each category. |
| **Methods** | Selection-flow Sankey, the scoring model, all 115 candidates with the five eligibility tests, the 90% materiality rule, an interactive assumed-timing profile, 20 validation checks, key decisions, overlaps, and a searchable data dictionary. |
| **About** | Scope, sources, how they are combined, intended use and limitations, literature, and a suggested citation. |

### Navigating the tab

The tab has two parts:

* **Left: a vertical sub-menu** with one item per section (Overview, Timeline,
  Categories, Instruments, Policies, OECD scores, Methods, About). Click an item,
  or use the arrow keys, to show that section on the right. The selected item is
  highlighted and shows a short description of the section. Above the menu is a
  **quick search** (press <kbd>/</kbd> anywhere in the tab) across sections,
  sectors and all policy series. It can jump to a profile, a sector-filtered
  table, or a full-text search.
* **Right: the selected section**, shown full height, so drawers, tooltips and
  sticky panels behave as in the original. A top bar shows a breadcrumb (e.g.
  *Policy Timeline › Policies › Carbon Tax*), plus **Back / Forward / Reload**
  for pages visited in the tab and **New tab**, which opens the current view on
  its own. A page opened this way keeps the INPACT header (INPACT logo, title,
  subtitle and EPA logo, linked as on the main page), a large **Back to Main
  dashboard** button beside the INPACT logo, and the INPACT
  *Acknowledgements* and *Disclaimer* footer. The Policy Timeline's own section
  menu sits under the header. Header and footer come from
  `policies/templates/policies/_inpact_header.html`, `_inpact_footer.html` and
  `policies/static/policies/css/inpact-frame.css`, and are hidden inside the tab,
  where the main page already shows them.

On narrow screens (under 992 px wide) the sub-menu becomes a horizontal,
scrollable strip above the content.

**No CSV downloads inside the tab.** When the policy pages are shown in the
tab, every CSV download link is hidden: the footer link, the About page button,
*Download filtered CSV* on the Timeline and *Download these rows* on the
Policies table. They still appear on the standalone site at `/policy/`, and the
`/policy/download/dataset/` endpoint is unchanged.

Other features:
* **Shareable deep links:** the address bar follows the current page and its
  filters, e.g. `/#policy/timeline/?group=mechanism&year=2015` or
  `/#policy/policies/<slug>/`. Bookmark or share them.
* **Cross-links from the Explorer:** see [Explorer tab](#explorer-tab).

### How it works (for developers)

* `inpact_platform/urls.py` mounts `policies.urls` at `policy/`. All policy
  templates and scripts build URLs with `{% url %}` or `window.URLS`, so the
  prefix can be changed in one place.
* `policies/templates/policies/base.html` detects when it is framed by a page on
  the same origin. It then adds the `embedded` class (which hides the header and every
  element marked `csv-link`,
  see the end of `policies/static/policies/css/app.css`) and posts
  `{type: "policy-nav", kind: "load" | "state", path, title}` messages to the
  parent.
* `explorer/page/index.html`, section **9a. Policy Timeline tab**, handles those
  messages. It also contains the vertical sub-menu, search, history, deep-link
  (`#policy/...`) handling and frame sizing. The frame loads only when the tab
  is first opened, so the Explorer's start-up is not slowed down.

### Interpreting the policy data responsibly

* Intensity is a relative 0–1 index (implementation × coverage × bindingness).
  It is **not** tonnes of CO₂ avoided.
* Reported savings (kt CO₂e) were used only for selection. They repeat across
  years and sectors, so never sum them.
* Frameworks, portfolios and residual bundles overlap with other rows. Check
  each policy's aggregation role before adding series together.
* Years based on assumed timing are marked throughout.

---

## Trend Analysis tab

The former Streamlit "Piecewise Regression Dashboard", now a native page.

* `explorer/trend_engine.py`: piecewise OLS, Huber and Theil–Sen fits, the
  Mann–Kendall test, Sen's slope and prediction bands (numpy, scipy,
  statsmodels).
* `explorer/trend_views.py`: the JSON API (see the
  [URL and API reference](#url-and-api-reference)).
* The front-end is interactive and **computes everything in the browser**, so
  results update while you drag:
  * `explorer/static/explorer/trend/stats.js`: pure statistics functions with
    no DOM access. They cover OLS, Huber (an exact port of statsmodels' RLM
    loop) and Theil–Sen fits, piecewise splits, Mann–Kendall, Sen's slope,
    confidence and prediction bands, the Chow test, BIC break detection,
    Durbin–Watson, Jarque–Bera, ACF and Q–Q. The Student-t, F and normal
    distributions are implemented here too, so no stats library is needed.
  * `explorer/static/explorer/trend/trend-chart.js`: the Plotly chart and
    interface. It loads `plotly.js-basic-dist-min@2.35.2` from jsDelivr on the
    first visit to the tab, and falls back to `policies/vendor/plotly.min.js`.
  * `explorer/static/explorer/trend/trend.css`: styles for the tab.
* What users can do:
  * The three chart tools (Split the trend, Zoom in, Edit plot) are
    toggles: clicking a tool, or pressing its key, turns it on; doing it
    again turns it off, leaving the chart with no tool (hover values only).
    Only one tool is on at a time.
  * **Split the trend (B, on when the page opens):** click a year to add a
    breakpoint. Drag any dashed breakpoint line to move it, with the piecewise
    fit updating as you drag. **Auto-detect** chooses up to 3 breaks by
    minimum BIC.
  * **Zoom in (Z)** draws a box; **Reset view** zooms back out. Each tool
    button shows a step-by-step guide on hover. Plotly's own toolbar is
    hidden.
  * **Edit plot (E):** the chart becomes selectable, like MATLAB's plot edit
    mode. Hovering outlines and names a part (title, axis titles, axes, plot
    area, figure, observed data, trend segment, band, projection, breakpoint
    or policy line or its label, legend, legend entry); clicking it opens a
    small, draggable box with only that part's settings, applied at once.
    "Reset this part" restores its defaults and "All settings" opens Advanced
    Plot Settings at the matching tab. Zoom, breakpoint clicks, hover labels
    and legend toggling are off in this mode. Parts are found by hit-testing:
    traces carry a `meta` tag (`obs`, `seg:<i>`, `band:<i>`, `pred:<i>`,
    `proj`) and the vertical lines a shape `name` (`bp:<year>`,
    `pol:<key>`), in `trend-chart.js` (`editHit`). The box is built in
    `plot-style.js` (`PARTS`, `editPart`) from the same field definitions and
    handlers as the full panel, so the two always agree.
  * **Policies** (toolbar button): hides or shows every policy line at once.
    The ticks in the Policy overlay panel are kept, and the button shows how
    many lines it affects. Its state is saved in the shareable link.
  * **Clear policies** (next to it): removes every policy line from the
    chart and unticks them in the panel. It is disabled when no policy is
    ticked.
  * **Legend** (under the chart): an HTML legend in three columns (two on
    tablets, one on phones). Each entry has a swatch in the series' line
    style, and a second line with the slope, breakpoint years or policy
    count. Clicking an entry hides or shows that series; policy groups are
    listed by group. The PNG export draws its own three-column legend.
  * **Confidence level** is a slider (80–99%, default 95%; double-click to
    reset). Every band, interval and test updates while you drag it.
  * **Policy overlay panel** (right-hand column; below the controls on
    narrower screens). Tick a policy to draw it as a labelled vertical line
    at its start year: dotted for core policies, dash-dot for sector
    policies. Hover the line for a card with the full description and a link
    to its profile in the Policy Timeline tab. The panel has three tabs:
    * **Most relevant** (the default): the policies for the chart's gas and
      sector, ranked by importance and strength. The pool is the matched
      policy sector plus cross-sectoral laws, keeping only series that affect
      the chart's gas. Score (`scorePolicies` in `trend-chart.js`) = 55% peak
      policy intensity + 30% reported effect (log kt) + 15% key policy
      (anchor or material), each scaled to the best in its policy sector;
      ×0.85 when the gas is covered only through "All", ×0.6 for a
      cross-sectoral law. The top 10 show with a rank, a relevance bar and
      the peak intensity ("Show all" lists the rest); "Top 5 on chart" draws
      the first five. **Changing the gas or sector updates the panel
      automatically**: the sector list returns to "same as the chart", a Core
      tab switches to Most relevant, and the note above the list flashes.
    * **Sort by** (Most relevant and Sector policies tabs): importance and
      strength (default), year newest first, or year oldest first. The tab
      and sort are saved in the shareable link (`t`, `r`) when not default.
    * **Core policies:** the main laws, plans and agreements from
      `data/policies.csv`, grouped as International, EU, National and
      Targets. 6 of them have a Policy Timeline profile, matched in
      `PROFILE_MAP` in `trend-chart.js`; the others link to the timeline view.
    * **Sector policies:** the Policy Timeline's policy–sector series
      (residual aggregates excluded). The list follows the chart's sector
      through `sector_map`, built in `trend_views.policy_sector_for`; for
      example, Road transportation maps to Transport. Rows with no single
      match ("Fugitive emissions", "Other") ask the user to choose a sector.
      Only policies affecting the chart's gas are listed (any gas for Total
      GHG), with a switch to show the rest. Cross-sectoral laws can be added
      with another switch.
    * Each group (International, EU, National, Targets, or a sector) is a
      box in its own colour that opens and closes. Core groups start closed;
      sector groups start open. The header shows how many of the group's
      policies are on the chart. The swatch beside a group's name opens a
      palette (12 presets, a custom colour, or reset). The chosen colour is
      used for the box, its checkboxes and that group's lines on the chart.
    * **Filter policies by start year** (top of the panel, off by default):
      switching it on shows a one-handle year slider covering every policy
      start year and a year box beside "Policies starting in ... or later".
      The slider and the box follow each other; a typed year is applied as
      soon as it is a full year in range (out-of-range values are corrected
      on leaving the box). There is no end year. "Show all years" resets it.
      Both lists then show only policies that started in that year or later,
      the matching groups open, and a note counts what is listed. Lines
      already on the chart are not removed.
    * The panel also has search (which opens the matching groups), "Show
      all / Hide all" per group, and "Remove all policy lines". Ticked
      policies, custom colours and the period filter are saved in the
      shareable link.
  * Display options: confidence band, prediction interval, log scale, and a
    projection of the last segment to a target year with its prediction
    interval.
  * **Advanced Plot Settings** (⚙, collapsed, above Advanced Statistics):
    visual options only, in `explorer/static/explorer/trend/plot-style.js`.
    The module holds one style object; `trend-chart.js` reads it when it
    draws the figure and legend. The data, fits and tests are never changed.
    * Defaults (`DEFAULTS`, set 26 Nov 2026 from the project's exported
      plot-style file):
      * Look: Segoe UI 14 px, plot box, chart title shown, a thick dark
        observed line with red square markers, dashed MATLAB-palette trend
        lines, a blue breakpoint line with vertical bold years, dash-dot and
        dotted policy lines with blue labels, and bold axis titles and ticks.
      * Not taken from that file: texts (titles, labels), per-policy
        overrides and hidden legend entries. These depend on the series
        shown, so the title stays automatic (gas: sector).
      * Presets other than "INPACT default" start from the original plain
        look (`PRESET_BASE`).
      * Viewers who already have a saved style keep it until they press
        "Reset to default".
    * Sections: Observed data (line and markers: show, colour, width,
      style, opacity, symbol, size, edge) · Trends & intervals (segment
      palette, width, style, opacity; band, prediction interval and
      projection fills) · Breakpoints (line style; year label font,
      position and rotation; each breakpoint's line and label on or off) ·
      Policy overlays (core and sector line styles, width, opacity;
      annotation font, weight, style, colour, orientation, position,
      alignment, offset and length; per policy: line, label, colour and
      label text) · X axis and Y axis (title text and font; tick font,
      rotation, direction, length, interval, custom positions, minor ticks;
      limits; linear or log scale for Y; axis line; major and minor
      gridlines) · Legend (show, position: below, above, right or one of
      four inside corners; columns, spacing, font, background, border;
      custom label and visibility per entry) · Figure (title, plot and
      figure backgrounds, height, margins, plot border, font family and base
      size).
    * Toolbar: presets (INPACT default, Scientific publication, MATLAB
      style, Minimal, High contrast). Presets change the overall look but
      keep per-item choices (policy overrides, legend labels, hidden
      breakpoints). Also Live preview (switch it off to stage edits and
      press Apply), Reset to default, Save / Load / Delete named
      configurations (kept in the browser), and Export / Import JSON.
    * The current style is remembered in the viewer's browser
      (localStorage) and is used by the PNG export. The Display switches in
      the sidebar and their copies in the panel stay in step. Plotly draws
      ticks on one side only, so tick direction is outside, inside or none.
  * Advanced Statistics: a full segment table, Chow tests, BIC candidates,
    per-segment Mann–Kendall, and four residual plots (over time, histogram,
    Q–Q, ACF).
  * Exports: CSV of all statistics, PNG of the chart, and a shareable link.
    The URL hash `#trend/<state>` stores the series, model, breakpoints,
    policy lines and options. Agreement with the server engine is checked by
    `stats.selftest.html` (see [Testing](#testing)).
* Flat segments (all values equal) return slope 0, with R², SE and p
  undefined. A Huber fit whose robust scale collapses returns an undefined SE.
  Both engines apply the same rules.

It reads the same `data/sector_inventory/*.csv` files as the Explorer's Sector
Explorer, so both always show the same data.

---

## Structural Break Analysis tab

Explains the companion **Structural Break Analysis** app and links to it. That
app runs separately on Streamlit Community Cloud and opens in a new browser tab
(https://inpact-epa-structural-break-analysis.streamlit.app/). Nothing done
there changes this dashboard's data.

**Hidden since 26 Nov 2026** and due to be removed: its Main Menu button carries
`hidden`, and the User Guide no longer mentions it. Chapter 4 of the User Guide
is now **Trend Analysis** (`data-chapter="trend"`; old `#guide/breaks` links
redirect to it), a 10-step guide to the Trend Analysis tab: series, method,
manual and automatic breakpoints (with the BIC method), the Policy overlay
panel and policy cards, display options, Advanced Plot Settings, Advanced
Statistics and exports.

---

## Datasets tab

A catalogue of the 13 data sources behind the platform, in three groups:
**GHG emissions time series (EPA)**, **spatial emission maps** (MapEIre, EDGAR,
PARIS inverse models, plus county boundaries and the basemap) and **GHG policy
information and timelines** (Policy Timeline, OECD CAPMF, EEA PaMs, the roadmap,
official verification sources and the QA registers).

* Full-text search (press <kbd>/</kbd>), category cards, gas and data-type
  filters, sorting, and a card or table layout.
* A temporal-coverage chart and a side-by-side comparison of the three mapping
  sources.
* Click a dataset for a drawer with *Overview*, *Metadata*, *Files & fields* and
  *Cite & links*, a copy-citation button and a button that opens the tab where
  the data is used.
* Deep links: `/#data` and `/#data/<dataset-id>` (e.g. `/#data/edgar`).

The catalogue entries are the `DATA` array in section **9c** of
`explorer/page/index.html`. Update an entry there when a source, its version or
its files change.

---

## About INPACT tab

Describes the project: mission, what it does, why it matters, data sources, the
team (photos in `explorer/static/img/team/`) and a closing statement. The text
follows the project's *About INPACT* document.

---

## Feedback tab

Submissions `POST` to `/api/feedback/` and are added as rows to an Excel
workbook, `data/feedback.xlsx`.

* **Local development:** leave `GITHUB_TOKEN` unset. The workbook is written to
  local disk.
* **Production (Vercel):** Vercel's filesystem is read-only, so the workbook is
  committed back to the GitHub repository through the GitHub Contents API. Create
  a fine-grained Personal Access Token with **Contents: Read and write** on the
  repo and set it as `GITHUB_TOKEN`.

The **Download .xlsx** button on the tab, or `/api/feedback/download/`, returns
the current workbook.

> ⚠️ Never commit your `GITHUB_TOKEN`. Keep it in environment variables only.

---

## Editing the data

| To change… | Edit | Then |
|---|---|---|
| National emissions (Explorer chart, KPIs) | `data/ghg_inventory.csv` | Reload the page |
| Sectoral emissions (Sector Explorer, Trend Analysis) | `data/sector_inventory/{Total,CO2,CH4,N2O}.csv` | Reload the page |
| Roadmap policies (Explorer markers, roadmap, intelligence panel) | `data/policies.csv` | Reload the page |
| MapEIre layers | the `rasters_1km/*.tif` source folder | Run `scripts/build_mapeire_grids.py <folder>` and commit `data/MapEIre/` |
| Policy Timeline dataset | files in `data/policy_timeline/` | Run `python manage.py load_policy_data` |
| Policy Timeline wording (instrument guide, milestones, literature, …) | `policies/editorial.py`, `policies/glossary.py` | Reload the page |

**`data/ghg_inventory.csv`** is in wide format. The first column is `year`, and
each other column is one gas in **kt CO₂-equivalent**. Headers must match the
page's indicator keys (`All greenhouse gases`, `CO2`, `CH4 - (CO2 equivalent)`,
…). A blank cell means no data, and the chart shows a gap. Add a row (e.g.
`2025`) to extend the timeline.

**`data/sector_inventory/*.csv`** has one file per gas. The first column is the
sector or subsector name and the other columns are years. All four files must
have the same year columns.

**`data/policies.csv`** has the columns `year, name, level, agency, sector, type,
instrument, description, direction, outcome`. `level` is `International`, `EU`,
`National` or `Target`. It sets the colour (navy, teal, emerald or amber) and
which sidebar checkbox controls the row. Target rows are always shown.

**Policy Timeline database.** The loader reads `data/policy_timeline/` (override
with `POLICY_DATA_DIR`) and rebuilds `policy_timeline.sqlite3`. It is safe to run
more than once, and it turns internal build notes into publication wording. The
release files themselves are kept unchanged for provenance.

```bash
python manage.py load_policy_data
python manage.py load_policy_data --data-dir /path/to/ireland_core_policy_release
```

---

## URL and API reference

**INPACT Explorer**

| Route | Purpose |
|---|---|
| `GET /` | The dashboard (all tabs) |
| `GET /api/mapeire/` | MapEIre grid, tile corners, years, sectors, pollutants (names, groups, units), colour scales, per-layer totals and credits |
| `GET /api/mapeire/layer/?year=&sector=&pollutant=` | Stored cell integers of one layer with its scale / offset, unit, total and colour scale |
| `GET /api/edgar/`, `/api/edgar/layer/`, `/api/inverse/`, `/api/inverse/layer/` | The EDGAR and inverse-model layers |
| `GET /api/map/timeseries/?dataset=mapeire\|edgar\|inverse&…` | Time series of a pixel, region, county or the whole grid |
| `GET /api/map/export/<geotiff\|jpeg\|zip\|grid>/?dataset=…` | Downloads of the map layer (or B − A). `grid`: one map per time step in `rows` × `cols` panels; with `stats=1` one more panel after the last map holds a table of each map's year, max, mean, min, median and std (`map_export.map_stats`, over the map's cells with a value, or the region's), values scaled by one power of ten (multiple of 3) stated with the unit under the table. The Time series "Include map" → Time Series Grid builds this from the plot layer chosen in **Map series** (default: the one matching the map) |
| `GET /api/map/export/steps/?dataset=…` | The time steps of a grid (count, labels), for the panel-layout choices |
| `GET /api/trend/catalog/` | Gases, sectors and year axis for Trend Analysis |
| `GET /api/trend/series/?gas=&sector=` | Raw series |
| `GET /api/trend/bundle/` | Every gas and sector series in one response (used by the in-browser engine) |
| `GET /api/trend/policies/` | Core and sector policies for the overlay panel (sector series carry `peak`, `i2023`, `binding`, `coverage`, `major` for the Most relevant ranking), with the inventory-sector → policy-sector map |
| `POST /api/trend/fit/` | Fit, statistics and diagnostics. Optional `start` / `end` years restrict the fit to a window. At most 10 breakpoints. |
| `POST /api/feedback/` | Record a feedback submission |
| `GET /api/feedback/download/` | Download the feedback workbook |

**Policy Timeline** (all under `/policy/`)

| Route | Deep link in the dashboard | Purpose |
|---|---|---|
| `/policy/` | `/#policy` | Overview |
| `/policy/timeline/` | `/#policy/timeline/` | Timeline |
| `/policy/categories/` | `/#policy/categories/` | Categories |
| `/policy/instruments/` | `/#policy/instruments/` | Instruments |
| `/policy/policies/` | `/#policy/policies/?sector=Transport` | Policies table |
| `/policy/policies/<slug>/` | `/#policy/policies/<slug>/` | Policy profile |
| `/policy/oecd-scores/` | `/#policy/oecd-scores/` | OECD scores |
| `/policy/method/` | `/#policy/method/` | Methods |
| `/policy/about/` | `/#policy/about/` | About and citation |
| `/policy/api/series/` | | All 47 series with attributes and 24-year arrays |
| `/policy/api/capmf/?level=3` | | CAPMF stringency series (levels 1–4) |
| `/policy/api/selection/` | | The 115 selection candidates and decisions |
| `/policy/api/year/<year>/` | | Snapshot of every series in one year (2000–2023) |
| `/policy/download/dataset/` | | Dataset CSV. Optional repeatable filters: `sector`, `layer`, `mechanism`, `policy_id`, `source`, `from`, `to` |

---

## Configuration (environment variables)

| Variable | Used by | Default |
|---|---|---|
| `SECRET_KEY` | Django (set a long random string in production) | dev-only key |
| `DEBUG` | Django (`1` to enable) | `0` |
| `GITHUB_TOKEN` | Feedback: commit the workbook to GitHub | unset (local disk) |
| `GITHUB_REPO` | Feedback: `owner/name` | `MehdiGalway/INPACT_V2` |
| `GITHUB_BRANCH` | Feedback: branch | `main` |
| `FEEDBACK_PATH` | Feedback: workbook path in the repo | `data/feedback.xlsx` |
| `POLICY_DATA_DIR` | Policy Timeline: release-files folder | `data/policy_timeline` |
| `SITE_PROJECT` | Policy Timeline: About page and citation | `INPACT` |
| `SITE_AUTHORS`, `SITE_INSTITUTION`, `SITE_CONTACT`, `SITE_URL` | Policy Timeline: attribution in the About page and citation | empty (set these before publishing) |
| `SITE_DATA_VERSION` | Policy Timeline: dataset version label | `25 September 2026` |

---

## Testing

```bash
python manage.py test policies explorer
```

* `policies` tests check the dataset's shape, the intensity formula, that every
  page and API responds, and that no internal build wording (file names, notes)
  appears in any public page, API response or download.
* `explorer` tests cover the Trend Analysis engine. They check it against
  `numpy.polyfit`, closed-form OLS and SciPy's Theil–Sen, and test edge cases
  and the API's input validation (`explorer/test_trend_stats.py`,
  `explorer/test_trend_analysis.py`).
* Browser engine: with the site running, open
  `/static/explorer/trend/stats.selftest.html`. It checks `stats.js` against
  SciPy reference values, then fits every gas, sector and method in the
  browser and on the server and compares the results.

---

## Deployment

**Vercel.** Vercel detects `manage.py`, reads `WSGI_APPLICATION` and runs
`collectstatic`. No `vercel.json` is needed. Set `SECRET_KEY`, and optionally the
feedback and attribution variables above.

* The Policy Timeline's SQLite file is only read, never written, so it works on
  Vercel's read-only filesystem. Commit `data/policy_timeline/` together with the
  `.sqlite3` file.
* The map layers (`data/MapEIre`, `data/EDGAR`, `data/InverseModel`) need numpy
  only; `rasterio` is used only by the local build scripts.
* **Bundle size:** `scipy` and `statsmodels` (Trend Analysis) and `pandas`
  (Policy Timeline export and Methods page) are large, and together they can
  exceed Vercel's serverless size limit. If they do, either host the site on a
  VM or a platform with full Python support (EC2, PythonAnywhere, Railway, …),
  or remove the Trend Analysis dependencies. Without them the Trend Analysis
  tab shows an API error, but the rest of the site works.

**Any WSGI host.** Run `python manage.py collectstatic`, then serve with, for
example, `gunicorn inpact_platform.wsgi`. WhiteNoise already serves the static
files, including the Policy Timeline's vendored Plotly and D3. Pages load fonts
and some libraries (Bootstrap, Leaflet, Chart.js, and Plotly for Trend Analysis, which has a local fallback) from CDNs, so the Explorer
needs an internet connection. The Policy Timeline's charts work offline.
