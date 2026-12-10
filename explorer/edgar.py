"""
EDGAR gridded emissions for the Spatial Environmental Mapping panel, in two families:

* greenhouse gases (``ghg``): CO2, CH4, N2O, EDGAR_2025_GHG, 8 sectors, annual
  and monthly 2000-2024. ``scripts/build_edgar_grids.py`` packs ``geotiff/``
  into ``data/EDGAR/<GAS>_<SECTOR>.npz`` + ``edgar_metadata.json``.
* air pollutants (``ap``): NOx, SO2, NH3, CO, NMVOC, PM2.5, PM10, BC, OC,
  EDGAR v8.1, detailed IPCC sectors grouped under the same 8 sector names,
  annual 1970-2022; monthly 2000-2022 for the sector totals and "All sectors"
  (EDGAR publishes months only for its 8 aggregated sectors). ``scripts/build_edgar_ap_grids.py`` packs them into
  ``data/EDGAR_AP/<POLLUTANT>_<SECTOR>.npz`` + ``edgar_ap_metadata.json``.

Each family has its own grid (the boundaries differ slightly), years, sectors
and colour scales. ``meta_for(gas)`` returns the family metadata of a gas in
the same shape for both, so callers (layer, time series, map export) need not
know which family they serve. Only numpy is needed (no rasterio on the server).

The page draws each 0.1° cell itself (so it can show the value on hover), so
the API returns the raw cell values in the order of ``grid.cells`` rather than
a rendered image.
"""
from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Dict, Optional

import numpy as np

BASE_DIR = Path(__file__).resolve().parent.parent
EDGAR_DIR = BASE_DIR / "data" / "EDGAR"
METADATA_PATH = EDGAR_DIR / "edgar_metadata.json"
AP_DIR = BASE_DIR / "data" / "EDGAR_AP"
AP_METADATA_PATH = AP_DIR / "edgar_ap_metadata.json"

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
          "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

# Pollutant list groups, in the order the page shows them
GHG_GROUP = "Greenhouse gases"

_META_CACHE: Dict[str, dict] = {}
_GRID_CACHE: Dict[str, dict] = {}
_LOCK = threading.Lock()


def _read_json(path: Path) -> dict:
    """Return a metadata file, re-read whenever it changes on disk."""
    try:
        mtime = path.stat().st_mtime
    except OSError:
        return {}
    cached = _META_CACHE.get(str(path))
    if cached is None or cached["mtime"] != mtime:
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except ValueError:
            data = {}
        cached = {"mtime": mtime, "data": data}
        _META_CACHE[str(path)] = cached
    return cached["data"]


def load_metadata() -> dict:
    """The greenhouse-gas family (``edgar_metadata.json``); kept for the landing banner (hero.js)."""
    return _read_json(METADATA_PATH)


def load_ap_metadata() -> dict:
    """The air-pollutant family (``edgar_ap_metadata.json``)."""
    return _read_json(AP_METADATA_PATH)


def family_of(gas: str) -> Optional[str]:
    """``"ghg"`` or ``"ap"`` for a known gas or pollutant key, else ``None``."""
    if gas in load_metadata().get("gases", {}):
        return "ghg"
    if gas in load_ap_metadata().get("gases", {}):
        return "ap"
    return None


def meta_for(gas: str) -> dict:
    """The metadata of the family a gas belongs to (same keys for both families), or ``{}``."""
    fam = family_of(gas)
    return load_metadata() if fam == "ghg" else load_ap_metadata() if fam == "ap" else {}


def has_layer(gas: str, sector: str) -> bool:
    """True if this gas/pollutant and sector make a layer (air pollutants: only non-empty layers exist)."""
    meta = meta_for(gas)
    if sector not in meta.get("sectors", {}):
        return False
    return "layers" not in meta or f"{gas}|{sector}" in meta["layers"]


def monthly_years(gas: str, sector: str) -> list:
    """The years with monthly values for a layer (greenhouse gases: every year; air pollutants:
    the sector totals and All sectors, 2000-2022, where the JRC source is complete)."""
    meta = meta_for(gas)
    if family_of(gas) == "ghg":
        return meta.get("years", []) if has_layer(gas, sector) else []
    return meta.get("monthly", {}).get(f"{gas}|{sector}", [])


def _load_grid(gas: str, sector: str) -> dict:
    """Load (and cache) the annual (and, for greenhouse gases, monthly) arrays of one layer."""
    key = f"{gas}_{sector}"
    with _LOCK:
        cached = _GRID_CACHE.get(key)
    if cached is None:
        folder = AP_DIR if family_of(gas) == "ap" else EDGAR_DIR
        with np.load(folder / f"{key}.npz") as npz:
            cached = {"annual": npz["annual"], "monthly": npz["monthly"] if "monthly" in npz.files else None}
        with _LOCK:
            _GRID_CACHE[key] = cached
    return cached


def layer(gas: str, sector: str, year: str, month: str) -> Optional[dict]:
    """
    Cell values and labels for one selection, or ``None`` if it is not valid.

    ``month`` is ``"annual"`` or ``"1"``..``"12"``; month *n* is band *n* of
    the monthly GeoTIFF (air pollutants: sector totals and All sectors, 2000-2022). Inputs are checked against the
    metadata, never used to build a path directly.
    """
    meta = meta_for(gas)
    if not has_layer(gas, sector):
        return None
    try:
        year_idx = meta["years"].index(int(year))
    except (ValueError, KeyError):
        return None
    annual = month == "annual"
    if not annual and month not in {str(m) for m in range(1, 13)}:
        return None

    grid = _load_grid(gas, sector)
    if not annual:
        if int(year) not in monthly_years(gas, sector) or grid["monthly"] is None:
            return None                     # no months for this layer / year
        # air pollutants: the monthly array starts at meta["monthly_years"][0] (2000), not 1970
        m_idx = meta["monthly_years"].index(int(year)) if "monthly_years" in meta else year_idx
    values = grid["annual"][year_idx] if annual else grid["monthly"][m_idx, int(month) - 1]
    period = "annual" if annual else "monthly"
    formula = meta["gases"][gas]["formula"]
    month_label = "" if annual else f"{MONTHS[int(month) - 1]} {year}"
    nonzero = values[values > 0]
    key = f"{gas}|{sector}"
    return {
        "values": [float(f"{v:.5g}") for v in values.tolist()],
        "period": period,
        "month_label": month_label,
        "unit": meta["units"][period].format(gas=formula, month=month_label),
        "scale": meta["scales"][key][period],
        "total": float(values.sum(dtype="float64")),
        "max": float(values.max()) if values.size else 0.0,
        "nonzero_cells": int(nonzero.size),
        "all_zero": nonzero.size == 0,
        "flat_monthly": key in meta.get("flat_monthly", []),
        "family": family_of(gas),
    }


def catalog() -> dict:
    """
    Everything the page needs to build the EDGAR dropdowns and legend.

    The top-level ``grid``/``years``/``source``/``release`` are the greenhouse-gas
    family's (as before). ``gases`` and ``sectors`` hold both families, each entry
    tagged with ``family``; ``families`` gives each family's grid, years, source and
    whether it has months; ``layers`` lists the years with emissions of every
    air-pollutant layer; ``gas_groups`` orders the pollutant list.
    """
    ghg, ap = load_metadata(), load_ap_metadata()
    if not ghg:
        return {}
    out = {k: ghg[k] for k in ("release", "grid", "years", "source") if k in ghg} | {"months": MONTHS}
    gases = {k: {**v, "family": "ghg", "group": GHG_GROUP} for k, v in ghg.get("gases", {}).items()}
    sectors = {k: {**v, "family": "ghg"} for k, v in ghg.get("sectors", {}).items()}
    totals = dict(ghg.get("national_totals", {}))
    families = {"ghg": {"release": ghg.get("release", ""), "grid": ghg.get("grid"), "years": ghg.get("years", []),
                        "source": ghg.get("source", {}), "monthly": True, "label": "Greenhouse gases"}}
    groups = [[GHG_GROUP, list(ghg.get("gases", {}))]]
    layers = {}
    if ap:
        gases |= {k: {**v, "family": "ap"} for k, v in ap["gases"].items()}
        # "TOTAL" (All sectors) is in both families: one shared entry, family "all"
        sectors |= {k: {**v, "family": "all" if k in sectors else "ap"} for k, v in ap["sectors"].items()}
        totals |= ap.get("national_totals", {})
        layers = ap.get("layers", {})
        families["ap"] = {"release": ap.get("release", ""), "grid": ap.get("grid"), "years": ap.get("years", []),
                          "source": ap.get("source", {}), "monthly": True, "label": "Air pollutants",
                          "groups": ap.get("groups", {}), "monthly_years": ap.get("monthly_years", []),
                          "monthly_layers": ap.get("monthly", {})}
        for k, v in ap["gases"].items():
            names = [g[0] for g in groups]
            if v["group"] not in names:
                groups.append([v["group"], []])
            next(g for g in groups if g[0] == v["group"])[1].append(k)
    return out | {"gases": gases, "sectors": sectors, "national_totals": totals,
                  "families": families, "layers": layers, "gas_groups": groups}


_TOTALS_CACHE: Dict[str, dict] = {}
TOTAL_LEVELS = 64
CHANGE_LEVELS = 32      # each side of "no change"
CHANGE_CAP = 1.25       # x1.25 (or /1.25) against the first year is the end of the change scale


def totals(gas: str) -> Optional[dict]:
    """
    Annual emissions of one gas summed over all sectors, for every year, made
    small for the landing banner's animated map (hero.js): each cell is a level
    0..TOTAL_LEVELS on a log scale between ``lo`` and ``hi`` (0 = no emission),
    with the national total per year in tonnes.
    """
    meta = load_metadata()
    if gas not in meta.get("gases", {}):
        return None
    with _LOCK:
        cached = _TOTALS_CACHE.get(gas)
    if cached is not None:
        return cached
    total = None
    for sector, info in meta.get("sectors", {}).items():
        if info.get("total"):
            continue                        # the "All sectors" layer: already the sum
        try:
            a = _load_grid(gas, sector)["annual"].astype("float64")
        except OSError:
            continue
        total = a if total is None else total + a
    if total is None:
        return None
    pos = total[total > 0]
    lo = float(np.percentile(pos, 2)) if pos.size else 1.0
    hi = float(np.percentile(pos, 99.5)) if pos.size else 1.0
    hi = max(hi, lo * 10)
    lv = np.clip(np.log(np.maximum(total, lo) / lo) / np.log(hi / lo), 0, 1)
    levels = np.where(total > 0, 1 + np.round(lv * (TOTAL_LEVELS - 1)), 0).astype(int)
    # Change of each cell against the first year, on a log scale: -CHANGE_LEVELS .. +CHANGE_LEVELS
    # (year-to-year changes are only a few per cent, too small to see on the emission scale)
    base = total[0]
    with np.errstate(divide="ignore", invalid="ignore"):
        ratio = np.log(np.maximum(total, 1e-12) / base) / np.log(CHANGE_CAP)
    change = np.where(base > 0, np.clip(np.round(ratio * CHANGE_LEVELS), -CHANGE_LEVELS, CHANGE_LEVELS),
                      np.where(total > 0, CHANGE_LEVELS, 0)).astype(int)
    out = {
        "gas": gas,
        "formula": meta["gases"][gas]["formula"],
        "years": meta["years"],
        "grid": meta["grid"],
        "levels": TOTAL_LEVELS,
        "lo": float(f"{lo:.3g}"),
        "hi": float(f"{hi:.3g}"),
        "unit": f"t {meta['gases'][gas]['formula']} per 0.1° cell per year",
        "national": [float(f"{v:.4g}") for v in total.sum(axis=1).tolist()],
        "cells": levels.tolist(),
        "change_levels": CHANGE_LEVELS,
        "change_cap": CHANGE_CAP,
        "change": change.tolist(),
        "release": meta.get("release", ""),
    }
    with _LOCK:
        _TOTALS_CACHE[gas] = out
    return out
