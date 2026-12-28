"""
Time series of MapEIre / EDGAR / PARIS inverse-model cells for the map window's Time series panel.

One request returns a whole series (every year, or every month for EDGAR) for
one layer definition and one spatial selection:

* ``where=pixel``  – the grid cell under ``lat`` / ``lng``
* ``where=region`` – every cell that touches the region ``s``, ``w``, ``n``, ``e``,
  a drawn ``poly`` or a ``county`` (data/boundaries/counties.json): cells inside it
  and the cells its boundary crosses
* ``where=whole``  – every Ireland cell of the dataset; for the inverse model with ``agg=sum``
  the modellers' national total and its 15.9th–84.1st percentile range instead

For a region or the whole grid the cells are combined per time step with
``agg=mean``, ``agg=median`` or ``agg=sum`` (the total of the cells: EDGAR cells
are already totals per cell; inverse-model fluxes are multiplied by the cell
area and Ireland's share of the cell, giving t yr⁻¹). Inputs are checked against the metadata, never
used to build a path directly.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Optional

import numpy as np

from . import areas, edgar, inverse, mapeire

AGGREGATES = {"mean": np.nanmean, "median": np.nanmedian, "sum": np.nansum}
WHERE = ("pixel", "region", "whole")


class SelectionError(ValueError):
    """The request is well formed but selects nothing (e.g. a pixel outside Ireland)."""


def _num(q: dict, key: str) -> float:
    try:
        v = float(q.get(key, ""))
    except ValueError:
        raise SelectionError(f"Missing or invalid {key}.")
    if not np.isfinite(v):
        raise SelectionError(f"Missing or invalid {key}.")
    return v


def _bbox(q: dict):
    s, w, n, e = (_num(q, k) for k in ("s", "w", "n", "e"))
    return min(s, n), min(w, e), max(s, n), max(w, e)


MAX_VERTICES = 300


def _polygon(text: str) -> np.ndarray:
    """``poly=lat,lng;lat,lng;...`` → (k, 2) array of vertices."""
    try:
        pts = np.array([[float(v) for v in p.split(",")] for p in text.split(";") if p.strip()], dtype="float64")
    except ValueError:
        raise SelectionError("Invalid polygon.")
    if pts.ndim != 2 or pts.shape[1] != 2 or not 3 <= len(pts) <= MAX_VERTICES or not np.isfinite(pts).all():
        raise SelectionError(f"A polygon needs 3 to {MAX_VERTICES} vertices.")
    return pts


def _in_polygon(lat: np.ndarray, lng: np.ndarray, pts: np.ndarray) -> np.ndarray:
    """Even-odd ray casting of the cell centres against the polygon."""
    inside = np.zeros(lat.shape, dtype=bool)
    j = len(pts) - 1
    for i in range(len(pts)):
        (yi, xi), (yj, xj) = pts[i], pts[j]
        if yi != yj:
            crosses = (yi > lat) != (yj > lat)
            inside ^= crosses & (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)
        j = i
    return inside


COUNTIES_PATH = Path(__file__).resolve().parent.parent / "data" / "boundaries" / "counties.json"


@lru_cache(maxsize=1)
def counties() -> dict:
    """County name → list of (k, 2) lat/lng rings, from scripts/build_counties.py."""
    try:
        data = json.loads(COUNTIES_PATH.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}
    return {c["name"]: [np.asarray(r, dtype="float64") for r in c["rings"]] for c in data.get("counties", [])}


def _in_rings(lat: np.ndarray, lng: np.ndarray, rings) -> np.ndarray:
    """Even-odd over every ring: islands add cells, holes take them out."""
    inside = np.zeros(lat.shape, dtype=bool)
    for r in rings:
        inside ^= _in_polygon(lat, lng, r)
    return inside


def touching(lat: np.ndarray, lng: np.ndarray, half_lat, half_lng, rings) -> np.ndarray:
    """Cells that touch the region: the centre lies inside it (even-odd over the rings), or a ring's
    edge crosses the cell, a rectangle of ``half_lat`` × ``half_lng`` (scalars or one per cell) around
    its centre. So the cells along the boundary count in full, and a region smaller than a cell
    still selects the cell(s) it lies in. Cells that only share a corner or an edge line are left out."""
    lat, lng = np.asarray(lat, dtype="float64"), np.asarray(lng, dtype="float64")
    hy = np.broadcast_to(np.asarray(half_lat, dtype="float64"), lat.shape)
    hx = np.broadcast_to(np.asarray(half_lng, dtype="float64"), lat.shape)
    hit = _in_rings(lat, lng, rings)
    allpts = np.concatenate([np.asarray(r, dtype="float64") for r in rings])
    (y_lo, x_lo), (y_hi, x_hi) = allpts.min(axis=0), allpts.max(axis=0)
    cand = np.flatnonzero((lat + hy > y_lo) & (lat - hy < y_hi) & (lng + hx > x_lo) & (lng - hx < x_hi))
    if not cand.size:
        return hit
    # ~1 cm less than the cell on each side, so a boundary that only runs along a cell's edge line
    # (rounding of e.g. -6.25 - 0.05) does not count as crossing it
    cy, cx, hy, hx = lat[cand], lng[cand], hy[cand] - 1e-7, hx[cand] - 1e-7
    edge = np.zeros(cand.size, dtype=bool)
    for r in rings:
        r = np.asarray(r, dtype="float64")
        for (y0, x0), (y1, x1) in zip(np.roll(r, 1, axis=0), r):
            # Overlap of the segment's box with the cell, then the separating axis across the segment
            m = (~edge & (cx + hx > min(x0, x1)) & (cx - hx < max(x0, x1))
                 & (cy + hy > min(y0, y1)) & (cy - hy < max(y0, y1)))
            if not m.any():
                continue
            i = np.flatnonzero(m)
            dx, dy = x1 - x0, y1 - y0
            f = dx * (cy[i] - y0) - dy * (cx[i] - x0)
            edge[i[np.abs(f) < abs(dx) * hy[i] + abs(dy) * hx[i]]] = True
    hit[cand] |= edge
    return hit


def region_rings(q: dict):
    """The region of ``q`` as (k, 2) lat/lng rings and a point at its centre: a county, a drawn polygon
    or the ``s``, ``w``, ``n``, ``e`` rectangle."""
    if q.get("county"):
        rings = counties().get(q["county"])
        if rings is None:
            raise SelectionError("Unknown county.")
        return rings, max(rings, key=len).mean(axis=0)
    if q.get("poly"):
        pts = _polygon(q["poly"])
        return [pts], pts.mean(axis=0)
    s, w, n, e = _bbox(q)
    return [np.array([[s, w], [s, e], [n, e], [n, w]], dtype="float64")], np.array([(s + n) / 2, (w + e) / 2])


def _pick(q: dict, centres_lat: np.ndarray, centres_lng: np.ndarray, pixel_index, half_lat, half_lng):
    """Positions (into the value arrays) of the selected cells, and whether the region fell back to one cell.
    ``half_lat`` / ``half_lng``: half the cell size in degrees (scalars or one per cell)."""
    where = q.get("where")
    if where == "whole":
        return np.arange(centres_lat.size), False
    if where == "region":
        rings, centre = region_rings(q)
        sel = np.flatnonzero(touching(centres_lat, centres_lng, half_lat, half_lng, rings))
        if sel.size:
            return sel, False
        # Smaller than one cell of this dataset (e.g. the 25 km inverse grid): use the cell at its centre
        pos = pixel_index(float(centre[0]), float(centre[1]))
        if pos is None:
            raise SelectionError("No grid cell of this dataset lies inside the region; draw it over Ireland.")
        return np.array([pos]), True
    pos = pixel_index(_num(q, "lat"), _num(q, "lng"))
    if pos is None:
        raise SelectionError("This point is outside the dataset's Ireland cells; click on Ireland.")
    return np.array([pos]), False


def _agg(q: dict) -> str:
    """How the cells are combined; a single pixel is its own value."""
    return "mean" if q.get("where") == "pixel" else (q.get("agg") or "mean")


def _combine(block: np.ndarray, agg: str) -> list:
    """``block`` is time × cells; returns one value per time step (None where nothing is finite)."""
    out = []
    for row in block:
        finite = row[np.isfinite(row)]
        out.append(float(f"{AGGREGATES[agg](finite):.6g}") if finite.size else None)
    return out


def _edgar(q: dict) -> Optional[dict]:
    gas, sector, step = q.get("gas") or "", q.get("sector") or "", q.get("step") or "annual"
    meta = edgar.meta_for(gas)              # greenhouse gas or air pollutant family
    if not edgar.has_layer(gas, sector) or step not in ("annual", "monthly"):
        return None
    m_years = edgar.monthly_years(gas, sector) if step == "monthly" else []
    if step == "monthly" and not m_years:
        return None                         # this layer has no months (air-pollutant sub-sectors)
    g = meta["grid"]
    cells = np.asarray(g["cells"])
    rows, cols = cells // g["cols"], cells % g["cols"]
    lat = g["north"] - (rows + 0.5) * g["res"]
    lng = g["west"] + (cols + 0.5) * g["res"]
    lookup = {int(c): i for i, c in enumerate(cells)}

    def pixel_index(la, ln):
        r, c = int(np.floor((g["north"] - la) / g["res"])), int(np.floor((ln - g["west"]) / g["res"]))
        if not (0 <= r < g["rows"] and 0 <= c < g["cols"]):
            return None
        return lookup.get(r * g["cols"] + c)

    sel, fallback = _pick(q, lat, lng, pixel_index, g["res"] / 2, g["res"] / 2)
    grid = edgar._load_grid(gas, sector)
    years = meta["years"]
    formula = meta["gases"][gas]["formula"]
    if step == "annual":
        block = grid["annual"][:, sel]
        t = [float(y) for y in years]
        labels = [str(y) for y in years]
        unit = f"t {formula} per 0.1° cell per year"
    else:
        # the monthly array is indexed by the family's monthly years (air pollutants: from 2000);
        # only complete years are plotted
        all_m = meta.get("monthly_years", years)
        years = m_years
        block = grid["monthly"][[all_m.index(y) for y in years]][:, :, sel].reshape(len(years) * 12, sel.size)
        t = [round(y + m / 12, 4) for y in years for m in range(12)]   # Jan at the year tick, like annual points
        labels = [f"{edgar.MONTHS[m]} {y}" for y in years for m in range(12)]
        unit = f"t {formula} per 0.1° cell per month"
    agg = _agg(q)
    if agg == "sum":
        unit = f"t {formula} per {'month' if step == 'monthly' else 'year'} (total of the cells)"
    return {
        "t": t, "labels": labels, "values": _combine(block.astype("float64"), agg),
        "unit": unit, "formula": formula, "n_cells": int(sel.size), "fallback": fallback,
        "cell": _edgar_cell(g, int(cells[sel[0]])) if q.get("where") == "pixel" else None,
        "title": f"EDGAR {formula} · {meta['sectors'][sector]['name']}" + (" · monthly" if step == "monthly" else ""),
    }


def _edgar_cell(g: dict, idx: int) -> list:
    n = g["north"] - (idx // g["cols"]) * g["res"]
    w = g["west"] + (idx % g["cols"]) * g["res"]
    return [[round(n - g["res"], 4), round(w, 4)], [round(n, 4), round(w + g["res"], 4)]]


def _inverse(q: dict) -> Optional[dict]:
    meta = inverse.load_metadata()
    model, transport, gas = q.get("model"), q.get("transport"), q.get("gas")
    estimate = q.get("estimate") or "posterior"
    run = meta.get("runs", {}).get(f"{model}|{transport}|{gas}")
    if run is None or estimate not in ("prior", "posterior"):
        return None
    g = meta["grid"]
    area = areas.key(q.get("area"))
    weights = areas.inverse_weights(area) if areas.has("inverse", area) else None
    if area != areas.DEFAULT and weights is None:
        return None
    if area == "ni" and q.get("county"):
        raise SelectionError("The counties are in the Republic of Ireland: draw a region over Northern Ireland instead.")
    frac = weights if weights is not None else np.asarray(inverse.fraction(meta, model, gas), dtype="float64")
    ireland = np.flatnonzero(frac > 0)                     # the modellers' Ireland attribution area, or the chosen one
    rows, cols = ireland // g["cols"], ireland % g["cols"]
    lat = g["north"] - (rows + 0.5) * g["dlat"]
    lng = g["west"] + (cols + 0.5) * g["dlon"]
    lookup = {int(c): i for i, c in enumerate(ireland)}

    def pixel_index(la, ln):
        r, c = int(np.floor((g["north"] - la) / g["dlat"])), int(np.floor((ln - g["west"]) / g["dlon"]))
        if not (0 <= r < g["rows"] and 0 <= c < g["cols"]):
            return None
        return lookup.get(r * g["cols"] + c)

    try:
        sel, fallback = _pick(q, lat, lng, pixel_index, g["dlat"] / 2, g["dlon"] / 2)
    except SelectionError as err:
        if weights is None:
            raise
        raise SelectionError(str(err).replace("draw it over Ireland", f"draw it over {areas.NAMES[area]}")
                             .replace("the dataset's Ireland cells; click on Ireland",
                                      f"the cells of {areas.NAMES[area]}; click inside it"))
    cells = ireland[sel]
    grid = inverse._load_grid(model, transport, gas)
    n_years = len(run["years"])
    if estimate == "difference":
        block = grid["posterior"][:n_years, cells] - grid["prior"][:n_years, cells]
    else:
        block = grid[estimate][:n_years, cells]
    agg = _agg(q)
    formula = meta["gases"][gas]["formula"]
    unit = meta["unit"].format(gas=formula)
    block = block.astype("float64")
    if agg == "sum":   # kg km⁻² yr⁻¹ × km² × Ireland share of the cell → t yr⁻¹
        weight = np.asarray(meta["cell_area_km2"], dtype="float64")[cells] * frac[cells] / 1000.0
        block = block * weight
        unit = f"t {formula} yr⁻¹ (total of the cells)"
    out = {
        "t": [float(y) for y in run["years"]], "labels": [str(y) for y in run["years"]],
        "values": _combine(block, agg),
        "unit": unit, "formula": formula, "n_cells": int(sel.size), "fallback": fallback,
        "cell": None,
        "title": f"Inverse {formula} · {model} {transport} · {estimate.capitalize()}"
                 + (f" · {areas.NAMES[area]}" if weights is not None else ""),
    }
    if q.get("where") == "pixel":
        idx = int(cells[0])
        n = g["north"] - (idx // g["cols"]) * g["dlat"]
        w = g["west"] + (idx % g["cols"]) * g["dlon"]
        out["cell"] = [[round(n - g["dlat"], 4), round(w, 4)], [round(n, 4), round(w + g["dlon"], 4)]]
        if estimate != "difference":                        # 1σ-equivalent range of the single cell
            out["lo"] = _combine(grid[f"{estimate}_lo"][:n_years, cells].astype("float64"), "mean")
            out["hi"] = _combine(grid[f"{estimate}_hi"][:n_years, cells].astype("float64"), "mean")
    elif q.get("where") == "whole" and agg == "sum" and weights is None:
        _national_total(out, model, transport, gas, estimate, run["years"], formula)
    return out


def _national_total(out: dict, model: str, transport: str, gas: str, estimate: str, years: list, formula: str) -> None:
    """Whole image, Sum: the modellers' own Ireland total and its 15.9th–84.1st percentile range
    (data/InverseModel/inverse_national.json) instead of the sum of the cells. Cell ranges cannot be
    added up (neighbouring cells are correlated), so only the national figure has a band. The sum of
    the cells stays when the national file is missing."""
    nat = inverse.national_run(model, transport, gas)
    if not nat:
        return
    at = {y: i for i, y in enumerate(nat["years"])}
    pick = lambda key: [None if y not in at else round(nat[key][at[y]] * 1000.0, 1) for y in years]  # Gg -> t
    out.update(values=pick(estimate), lo=pick(f"{estimate}_lo"), hi=pick(f"{estimate}_hi"),
               unit=f"t {formula} yr⁻¹ (Ireland total)",
               title=f"Inverse {formula} · {model} {transport} · {estimate.capitalize()} · Ireland total",
               national=True,
               partial=[y for y in years if y in at and nat["months"][at[y]] < 12])


def mapeire_half(lat: np.ndarray):
    """Half of a MapEIre 1 km cell in degrees of latitude and longitude at ``lat`` (the grid's ~1°
    rotation against north is ignored: under 2 % of a cell)."""
    return 0.5 / 111.32, 0.5 / (111.32 * np.cos(np.radians(lat)))


def _mapeire(q: dict) -> Optional[dict]:
    """MapEIre: one value per year of the dataset (2015, 2016, 2019) for one sector and pollutant."""
    meta = mapeire.load_metadata()
    code, sector = q.get("gas"), q.get("sector")
    total = sector == mapeire.TOTAL           # national total (GNFR A–L), as on the Air Quality map
    if code not in meta.get("pollutants", {}) or (not total and sector not in meta.get("sectors", {})):
        return None
    if total:
        grids_y = [(y, mapeire.total_values(str(y), code)) for y in meta["years"]]
        grids_y = [(y, g) for y, g in grids_y if g is not None]
        years, grids = [y for y, _ in grids_y], [g for _, g in grids_y]
    else:
        years = [y for y in meta["years"] if mapeire.band_info(str(y), sector, code) is not None]
        grids = [mapeire.values(str(y), sector, code) for y in years]
    if not years:
        return None
    stack = np.stack([g.ravel() for g in grids])                     # years × all grid cells
    cand = np.flatnonzero(np.isfinite(stack).any(axis=0))           # cells inside the layer's clip buffer
    c = mapeire.centres()
    lat, lng = c["lat"].ravel()[cand], c["lng"].ravel()[cand]
    lookup = {int(i): k for k, i in enumerate(cand)}

    def pixel_index(la, ln):
        i = mapeire.cell_at(la, ln)
        return None if i is None else lookup.get(i)

    sel, fallback = _pick(q, lat, lng, pixel_index, *mapeire_half(lat))
    block = stack[:, cand[sel]]
    agg = _agg(q)
    p = meta["pollutants"][code]
    s = {"name": "National total (GNFR A–L)", "code": ""} if total else meta["sectors"][sector]
    formula = p["formula"]
    unit = p["unit_long"] or "unit not stated in the MapEIre report"
    if agg == "sum":
        unit = (f"{p['unit_code']} {formula} per year (total of the cells)" if p["unit_code"]
                else "total of the cells (unit not stated in the MapEIre report)")
    out = {
        "t": [float(y) for y in years], "labels": [str(y) for y in years],
        "values": _combine(block, agg),
        "unit": unit, "formula": formula, "n_cells": int(sel.size), "fallback": fallback, "cell": None,
        "title": f"MapEIre {formula} · {s['name']}",
        "sparse": True,                    # only some years: the page draws the points, not a trend line
    }
    if q.get("where") == "pixel":
        g = meta["grid"]
        idx = int(cand[sel[0]])
        r, col = divmod(idx, g["cols"])
        la, ln = float(lat[sel[0]]), float(lng[sel[0]])
        half_lat, half_lng = 0.5 / 111.32, 0.5 / (111.32 * np.cos(np.radians(la)))
        out["cell"] = [[round(la - half_lat, 5), round(ln - half_lng, 5)], [round(la + half_lat, 5), round(ln + half_lng, 5)]]
        out["grid_ref"] = {"east": g["west"] + (col + 0.5) * g["res"], "north": g["north"] - (r + 0.5) * g["res"]}
    return out


def series(q: dict) -> Optional[dict]:
    """The series for one request, ``None`` for an unknown layer; raises ``SelectionError``."""
    if q.get("where") not in WHERE:
        return None
    if (q.get("agg") or "mean") not in AGGREGATES:
        return None
    dataset = q.get("dataset")
    if dataset == "edgar":
        return _edgar(q)
    if dataset == "inverse":
        return _inverse(q)
    if dataset == "mapeire":
        return _mapeire(q)
    return None
