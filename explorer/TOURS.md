# Guided tours: how to edit them

All tours live in **`explorer/static/explorer/tour/tour.js`**, in the `TOURS` object near the top of the file
(`TOURS["mapping-timeseries"]`, `TOURS["dashboard"]` and `TOURS["trend"]`). The "Worked example, step by step"
lists in the User Guide (3.1 for Spatial Mapping, chapter 4 for Trend Analysis) are built from the same steps,
so editing a step here updates both the tour and the guide.

## The "Guided tours" window (pages)

The window (also the welcome window) shows one page per section: `PICKER_PAGES` lists the pages in order
(`id`, `label`, `short` = label on phones, `icon`, `lead` = one line under the tabs) and `PICKER_TOURS` places each
tour on a page, with a `subsection` name when a page holds several tours (they get sub-tabs). The card's title,
summary, icon, minutes and step count come from the tour itself in `TOURS`. To add a tour, define it in `TOURS`,
then add one line to `PICKER_TOURS`; a tour you forget to list still appears, on the last page.

The window is compact: 480 × 490 px on a computer (about half its first size), at most 660 px tall on a phone. Each tour
card shows its **Start** and **Auto-play** buttons on the same line as its minutes and steps, so they are visible without
scrolling; the empty progress bar of a tour not started is hidden. The sizes are in `tour.css` ("Compact window").

The window opens on the page of the tour in progress (the one started last, `inpact.tour.last`, if several are),
otherwise on page 1. The last sub-tab chosen on a page is remembered (`inpact.tour.pickerSub`).

The **Guided tours** button in the top right corner of the landing banner (`.hs-guide`, made in `header/hero.js`; where its
name does not fit beside the funder logo it shows its icon only, `.hs-compact`) opens this
window through `data-tour-picker`. Its moving red halo is pure CSS in `header/hero.css`: change `--halo-color`,
`--halo-intensity`, `--halo-speed`, `--halo-width`, `--halo-blur` and `--halo-spread` there.

## The Spatial Mapping Compare tour (`TOURS["mapping-compare"]`)

20 steps. Example: methane in 2024 from two inverse models, layer A = ELRIS and layer B = InTEM (both FLEXPART,
Posterior). The example values are constants just above the tour: `CMP_A` and `CMP_B` (drop-down id → value),
`CMP_HIDE` (the % of cells hidden by the reverse filter) and `CMP_OPACITY`. The step texts quote this pair's results
(about 666 against 531 Gg, Pearson r about 0.90): check them if you change the example.

`requireMode: "compare"` keeps the Compare analysis on during the map steps, as `requireTs` does for the time
series tour; the step that switches it on has `noKeep: true`. On medium and small screens the results panel sits
below the map, under the map's left panel: the results steps call `c.uncover(el)` to fold the left panel away,
and `c.openStep(...)` opens it again for the left-panel steps. The floating help button in Spatial Mapping starts
this tour when Compare is on, and the time series tour otherwise.

## The Spatial Mapping Air Quality tour (`TOURS["mapping-airquality"]`)

27 steps, recorded with Playwright on 14 Dec 2026. Example: SO₂ in 2016 from EDGAR v8.1, with the OpenStreetMap
*Health facilities (dispensing status)* layer filtered to County Dublin (pharmacies in magenta #E6007E, symbols
11 px), the emission map in Plasma with the cells below about 4 t hidden; then, in the Plot tab, MapEIre and EDGAR
for a rectangle drawn over County Dublin (`AQ.draw`), MapEIre removed, and the JPG with its two maps.
The example values are in `AQ`, just above the tour.

`requireMode: "aq"` keeps the Air Quality view open during the map steps (and `ensureMapping` does not switch back
to Raster Layer while this tour runs). The rectangle is drawn through `window.inpactAqPlot`, a small hook
of the Plot tab in `explorer/page/index.html` ("4h"): `state()`, `drawRect(s, w, n, e)`, `moveBy(dLat, dLng)` and
`fit(bounds)`. They fire the same map events as a mouse, so the viewer sees the rectangle drawn (`moveBy` is kept for a tour that drags it). The
floating help button starts this tour when the Air Quality view is open.

## The Explorer Dashboard overview (`TOURS["dashboard"]`)

28 steps that walk through every section of the Explorer page. The pattern for each section is the same: a step
explains the panel and opens it with its **Open …** button, the next step shows the opened page, and a
`homeStep(...)` step returns to the dashboard with the **Explorer Dashboard** menu tab. To add a section, copy
one of those three-step groups and change the panel label (`exPanel("Datasets")` uses the panel's `aria-label`).

Example values used: Sector Explorer CO₂ · Energy Industries, Inventory CH₄, years 2009–2030, International and
EU policies off, map EDGAR · CH4 · AGRICULTURE · 2022 · opacity 40, the "EU Emissions Trading System" roadmap
item (steps 15–17 open its Policy Timeline profile through `openEts()`, so step 17 works even after Next), the MapEIre card in Datasets, and the User Guide. The last step runs `resetExplorer()`, which puts the filters back to their
defaults. The Feedback panel is only described, because it is behind an access code.

Helpers just above the tour: `exPanel(label)`, `openHead(label)` (clicks the panel's **Open** button),
`setYears(a, b)`, `setPol(value, on)`, `radio(id)`, `goHome()` and `resetExplorer()`.

## The Trend Analysis tour (`TOURS["trend"]`)

Example: CO₂ · Agriculture/Forestry fuel combustion (step 4), then CO₂ · Energy Industries (step 19). Steps 17–18
open the card of the Climate Action Act 2015 line on the chart (`TrendAnalysis.showPolicy(key)`) and its Policy Timeline
profile in a new browser tab. The
example values are constants just above the tour (`TR_GAS`, `TR_SECTOR`, `TR_SECTOR2`, `TR_MANUAL` = the
hand-added breakpoint year, `POL_ACT`, `POL_ESD` = policy keys). Steps with `tab: "trend"` open the tab and wait for the chart before they run.

Actions that need a click on the chart use the hooks at the end of `trend/trend-chart.js`:
`window.TrendAnalysis.state()` (gas, sector, breakpoints, detection, pins, mode…), `.addBreakpoint(year)`,
`.setMode("breakpoint" | "zoom" | "edit")` and `.editPart(part, info)`. In tour steps, use `pClick(sel)` and
`pSelect(sel, value)` for controls on the dashboard page (the `c.click` / `c.select` helpers act inside the
Spatial Mapping frame), and `pin(policyKey, "relevant" | "core" | "sector")` to tick a policy.

A policy key is `c|<year>|<name>` for a core policy and `s|<slug>` for a sector policy: read it from the
`data-polkey` of its tick box (right-click → Inspect). If you change the example gas or sector, check the
breakpoint years quoted in the `autodetect` steps against what Auto-detect finds.

## A step

```js
{
  id: "year",                                  // unique within the tour
  phase: "Select the data",                    // shown in the card's top line
  where: "map",                                // "map" = inside Spatial Mapping, "page" = the dashboard
  title: "Step 2 · Select the layer: year",    // card heading (HTML allowed)
  summary: "…",                                // optional: one line for the User Guide list
  text: `<p>…</p>`,                            // the explanation (HTML)
  tip: `…`,                                    // optional: teal hint box
  warn: `…`,                                   // optional: amber caution box
  target: c => c.q("#rasterYear").closest(".raster-field"),   // what is highlighted
  place: "right",                              // preferred side of the card
  prepare: c => c.openStep("msStep2Btn"),      // runs before the step (opens a panel section)
  task: "Set Year to 2019.",                   // what the user should do
  done: c => c.q("#rasterYear").value === "2019",            // ticks the task when true
  auto: c => c.select("#rasterYear", "2019")   // what Next (when not done) and Auto-play do
}
```

Only `id`, `phase`, `title` and `text` are required. Without `target` the card is centred;
without `task`/`done` there is nothing to tick; without `auto` Next just moves on.

**Next performs the step.** The steps build on each other, so when the viewer presses **Next** (or →) on a step
whose `done` check is still false, the tour runs its `auto` action first, shows the result briefly, then moves on
(a step with `auto` but no `done` is always performed). Steps with `noReplay: true` (downloads) are never performed
by Next: no file is saved unless the viewer presses the button. If the action fails, its message is shown and the
next press of Next moves on without it. There is no separate "Do it for me" button.
Add `opensPage: true` to a step that opens a new browser tab: only Next performs it (not Auto-play, nor a
tour started part-way through). Add `noReplay: true` to steps that download a file, so they are not repeated when a tour is
started part-way through from the User Guide.

## Common edits

| To… | Do this |
|---|---|
| Change wording | Edit `title`, `text`, `tip`, `warn`, `task` or `summary`. |
| Change the example (e.g. another year, sector or county) | Change the value in both `done` and `auto` of that step, and the wording. Values are the option **values** of the drop-down (e.g. `K_AgriLivestock`, `CH4`, `Dublin`); the visible labels also work. |
| Remove a step | Delete its `{ … },` block. |
| Add a step | Copy a similar step, give it a new `id`, change the target and text. |
| Reorder | Move the blocks. Keep the order the dashboard needs (a layer must be chosen before it can be plotted). |

### Helpers available as `c` in `target`, `prepare`, `done` and `auto`

* `c.q(selector)`: an element in the Spatial Mapping workspace; `c.page(selector)`: in the dashboard
* `c.openStep(buttonId)`: open a numbered section of the map's left panel (`msStep1Btn`, `msStep2Btn`,
  `msStepAreaBtn`, `msStepAddBtn`, `msStep3Btn` Map style, `msStep4Btn` Download, `msAboutBtn`)
* `c.click(selector)`, `c.select(selector, value)`: act on a control once it is ready
* `c.pressed(selector)`: true when a button/tab/radio is selected
* `c.wait(fn, ms)`, `c.sleep(ms)`

To find a control's selector: right-click it in Chrome → **Inspect**, and use its `id`
(e.g. `#tsAdd`), or record the action with Playwright as before and reuse the names it shows.

## The tour card

The card is compact (300 px wide, 400 px for the centred intro and finish cards; set in `tour.css`, `.gt-card`).
Its text scrolls inside `.gt-body` (at most 36% of the screen height), while the controls stay in one tinted bar at
the bottom, always in the same place: **Back**, **Auto-play** and **Next** (`.gt-foot`), with the Auto-play
settings (Delay, Include downloads, status) in a slim line under them (`.gt-play`).

## Auto-play

The **Auto-play** button on the tour card (and on the User Guide and *Guided tours* launchers, via
`data-tour-autoplay`) runs the rest of the tour by itself. Each step stays on screen for **Delay** seconds (5 s by
default, 1–30 s in steps of 1 s, remembered in the browser), whatever the length of its text. It then performs the step's
`auto` action if the step is not already `done`, waits **Delay** again so the result can be seen, then moves to the next
step, until the last card.

Between steps the card fades out, the highlight glides to the next control and the new card fades in: in Auto-play the
change from one card to the next takes one second (0.5 s out, 0.5 s in). The timings are
`SWAP` in `tour.js` (ms; Auto-play uses `playOut`/`playIn`) and the `.gt-swap` and `.gt-slow` rules in
`tour.css`. With reduced motion set in the system, there is no fade.

* Steps without `auto` are only shown for the delay.
* Steps with `noReplay: true` (downloads) are skipped unless **Include downloads** is ticked.
* Pressing **Pause**, Back, Next or Esc stops it; an error message stops it too.
* From the console: `inpactTour.start("mapping-timeseries", 0, { autoplay: true })`.

So a new step works with Auto-play as long as its `auto` action really completes the task.

## Things to know

* **Time series is a switch.** It is on when Spatial Mapping opens; clicking it again closes the
  analysis and its panel. The time-series tour has `requireTs: true`, so it switches the analysis
  back on if a user closes it. Keep that line when you copy this tour for another time-series topic.
* After editing, bump the version in `explorer/page/index.html`
  (`tour.js?v=…` and `tour.css?v=…`, and `trend-chart.js?v=…` if you changed it), otherwise browsers keep the old file.
* Testing locally with `runserver`: restart the server after editing a static file. WhiteNoise remembers each
  file's size from its first request, so an edited file that grew is served cut short (the console shows
  "Unexpected end of input") until the server restarts.
* Test locally, then deploy: commit, push, and
  `ssh inpact-aws 'cd ~/INPACT_AWS && bash deploy/update.sh'`.
* Quick check: open the browser console and run `inpactTour.start("mapping-timeseries", 5)`
  to jump to step 6 (steps count from 0).
