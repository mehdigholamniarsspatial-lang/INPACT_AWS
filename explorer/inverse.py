"""
PARIS inverse-model (top-down) CH4 and N2O fluxes for the Spatial Environmental Mapping panel.

The GeoTIFFs in ``InversionModel/InversionModelGeotiff/`` are packed by
``scripts/build_inverse_grids.py`` into ``data/InverseModel/<MODEL>_<TRANSPORT>_<GAS>.npz``
plus ``data/InverseModel/inverse_metadata.json``, so this module needs numpy
only and works on Vercel without rasterio.

One request returns prior, posterior and their 15.9th–84.1st percentile range
for a year, so the page can switch between the estimates in ``ESTIMATES`` (the
fluxes, their difference and the uncertainty layers derived from the percentile
range) without another round trip.

Methane is the PARIS release of November 2026, written by ``scripts/build_inverse_ch4.py`` after the two
other scripts; nitrous oxide is still the previous release. ``source()`` gives the credit of each gas.

``national()`` serves Ireland's national totals with their uncertainty, built by
``scripts/build_inverse_national.py`` from the modellers' own country totals.

The **Ensemble** "model" combines the runs as fluxie does (``flux_combine``): over the years all
members share, the mean of their fluxes, and the envelope of their ranges (lowest 15.9th, highest
84.1st percentile). Its transport is FLEXPART, NAME (three systems each) or All (six runs). It adds
the spread between the runs (``model_spread``, ``model_agreement``): how far the systems disagree,
often the most honest measure of the uncertainty of a top-down estimate.
"""
from __future__ import annotations

import csv
import json
import threading
import warnings
from pathlib import Path
from typing import Dict, Optional

import numpy as np

from . import areas

BASE_DIR = Path(__file__).resolve().parent.parent
INVERSE_DIR = BASE_DIR / "data" / "InverseModel"
METADATA_PATH = INVERSE_DIR / "inverse_metadata.json"
NATIONAL_PATH = INVERSE_DIR / "inverse_national.json"
INVENTORY_PATH = BASE_DIR / "data" / "ghg_inventory.csv"
# The EPA inventory is in kt CO2-eq with the IPCC AR5 100-year GWPs used for Ireland's UNFCCC reporting.
GWP_AR5 = {"CH4": 28, "N2O": 265}
INVENTORY_COLUMNS = {"CH4": "CH4 - (CO2 equivalent)", "N2O": "N2O - (CO2 equivalent)"}

# What each map estimate shows. ``kind``: log (flux scale), sigma (log, uncertainty scale),
# div (symmetric around zero, flux unit), pct (linear %, ``range``), pctdiv (% symmetric around
# zero, ``range``). The page and the downloads both use this.
ESTIMATES = {
    "posterior": {"name": "Posterior", "kind": "log"},
    "prior": {"name": "Prior", "kind": "log"},
    "posterior_sigma": {"name": "Posterior uncertainty (1σ)", "kind": "sigma"},
    "prior_sigma": {"name": "Prior uncertainty (1σ)", "kind": "sigma"},
    "relative_uncertainty": {"name": "Relative posterior uncertainty", "kind": "pct", "range": [0, 200]},
    "uncertainty_reduction": {"name": "Uncertainty reduction", "kind": "pctdiv", "range": [-100, 100]},
    "significant_difference": {"name": "Significant difference (posterior − prior)", "kind": "div"},
    # Ensemble only: how much the member runs disagree (posterior)
    "model_spread": {"name": "Model spread (1 SD of the runs)", "kind": "sigma", "ensemble": True},
    "model_agreement": {"name": "Model spread relative to the mean", "kind": "pct", "range": [0, 100],
                        "ensemble": True},
}
ENSEMBLE = "Ensemble"
# Ensemble transports and the member transports they combine
ENSEMBLE_TRANSPORTS = {"All": ("FLEXPART", "NAME"), "FLEXPART": ("FLEXPART",), "NAME": ("NAME",)}
UNCERTAINTY_ESTIMATES = ("posterior_sigma", "prior_sigma", "relative_uncertainty",
                         "uncertainty_reduction", "significant_difference")

_LAYERS = ("prior", "posterior", "prior_lo", "prior_hi", "posterior_lo", "posterior_hi")

_META_CACHE: Dict[str, object] = {"mtime": None, "data": {}}
_GRID_CACHE: Dict[str, dict] = {}
_LOCK = threading.Lock()


def load_metadata() -> dict:
    """Return ``inverse_metadata.json``, re-read whenever the file changes."""
    try:
        mtime = METADATA_PATH.stat().st_mtime
    except OSError:
        return {}
    if _META_CACHE["mtime"] != mtime:
        try:
            data = json.loads(METADATA_PATH.read_text(encoding="utf-8"))
        except ValueError:
            data = {}
        with _LOCK:
            for k in [k for k in _GRID_CACHE if k.startswith(ENSEMBLE + "_")]:
                del _GRID_CACHE[k]
        _META_CACHE.update(mtime=mtime, data=_with_ensemble(data) if data else data)
    return _META_CACHE["data"]  # type: ignore[return-value]


def source(gas: str) -> dict:
    """Credit of one gas: methane comes from a newer PARIS release than nitrous oxide."""
    meta = load_metadata()
    return meta["gases"].get(gas, {}).get("source") or meta["source"]


def fraction(meta: dict, model: str, gas: str) -> list:
    """The modellers' Ireland part of every cell for one system and gas (it can differ between releases)."""
    return meta.get("country_fraction_gas", {}).get(f"{model}|{gas}") or meta["country_fraction"][model]


def _members(runs: dict, transport: str, gas: str) -> list:
    """The member runs (``model|transport|gas``) of one ensemble, in a fixed order."""
    return [k for k in sorted(runs) if not k.startswith(ENSEMBLE + "|")
            and k.split("|")[1] in ENSEMBLE_TRANSPORTS.get(transport, ()) and k.split("|")[2] == gas]


def _ensemble_grid(meta: dict, transport: str, gas: str) -> dict:
    """Mean of the members' fluxes and the envelope of their ranges over the shared years, plus the
    spread (sample standard deviation) of the members' posteriors."""
    runs = meta["runs"]
    keys = _members(runs, transport, gas)
    years = sorted(set.intersection(*(set(runs[k]["years"]) for k in keys)))
    stack = {name: [] for name in _LAYERS}
    for k in keys:
        model, tr, g = k.split("|")
        grid = _load_grid(model, tr, g)
        idx = [runs[k]["years"].index(y) for y in years]
        for name in _LAYERS:
            stack[name].append(np.asarray(grid[name], dtype="float64")[idx])
    with np.errstate(invalid="ignore"), warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)          # all-NaN cells stay NaN
        a = {name: np.stack(v) for name, v in stack.items()}
        out = {"prior": np.nanmean(a["prior"], axis=0), "posterior": np.nanmean(a["posterior"], axis=0),
               "prior_lo": np.nanmin(a["prior_lo"], axis=0), "prior_hi": np.nanmax(a["prior_hi"], axis=0),
               "posterior_lo": np.nanmin(a["posterior_lo"], axis=0), "posterior_hi": np.nanmax(a["posterior_hi"], axis=0),
               "spread": np.nanstd(a["posterior"], axis=0, ddof=1)}
    return {"years": years, "members": keys, **{k: v.astype("float32") for k, v in out.items()}}


def _with_ensemble(meta: dict) -> dict:
    """The metadata plus the ensemble runs (``Ensemble|All|CH4`` …) and their grids."""
    meta = {**meta, "runs": dict(meta["runs"]), "models": dict(meta["models"]),
            "transports": dict(meta["transports"]), "country_fraction": dict(meta["country_fraction"]),
            "country_fraction_gas": dict(meta.get("country_fraction_gas", {}))}
    models = [m for m in meta["models"]]
    meta["models"][ENSEMBLE] = ("Mean of the inversion systems (" + ", ".join(models) + "), with the envelope of "
                                "their 15.9th–84.1st percentile ranges, as fluxie combines models")
    meta["transports"]["All"] = "Both transport models: FLEXPART and NAME (ensemble only)"
    # The Ireland area of the ensemble: a cell is in it if it is in any member's area
    for gas in meta["gases"]:
        meta["country_fraction_gas"][f"{ENSEMBLE}|{gas}"] = np.max(
            [np.asarray(fraction(meta, m, gas), dtype="float64") for m in models], axis=0).round(4).tolist()
        frac = np.asarray(fraction(meta, ENSEMBLE, gas), dtype="float64")
        for transport in ENSEMBLE_TRANSPORTS:
            keys = _members(meta["runs"], transport, gas)
            if len(keys) < 2:
                continue
            g = _ensemble_grid(meta, transport, gas)
            with _LOCK:
                _GRID_CACHE[f"{ENSEMBLE}_{transport}_{gas}"] = g
            mean_total = lambda name: [round(float(np.mean([meta["runs"][k][name][meta["runs"][k]["years"].index(y)]
                                                             for k in keys])), 3) for y in g["years"]]
            spread = lambda lo, hi: ((g[hi] - g[lo]) * frac).sum(axis=1) / frac.sum()
            with np.errstate(invalid="ignore", divide="ignore"):
                urr = np.nan_to_num(spread("posterior_lo", "posterior_hi") / spread("prior_lo", "prior_hi"))
            meta["runs"][f"{ENSEMBLE}|{transport}|{gas}"] = {
                "years": g["years"], "members": keys,
                "total_prior": mean_total("total_prior"), "total_posterior": mean_total("total_posterior"),
                "urr": [round(float(v), 3) for v in urr],
            }
    return meta


def _load_grid(model: str, transport: str, gas: str) -> dict:
    """Load (and cache) the prior / posterior arrays for one run."""
    key = f"{model}_{transport}_{gas}"
    if model == ENSEMBLE:
        load_metadata()                        # builds (or rebuilds) the ensemble grids
    with _LOCK:
        cached = _GRID_CACHE.get(key)
    if cached is None:
        with np.load(INVERSE_DIR / f"{key}.npz") as npz:
            cached = {name: npz[name] for name in _LAYERS}
        with _LOCK:
            _GRID_CACHE[key] = cached
    return cached


def estimate_values(arrays: dict, estimate: str) -> np.ndarray:
    """
    Cell values of one map estimate from the six arrays of a year (prior, posterior and their
    15.9th / 84.1st percentiles). The uncertainty layers:

    * ``*_sigma``: half the 15.9th–84.1st range, a 1σ equivalent (same unit as the flux);
    * ``relative_uncertainty``: posterior 1σ / posterior × 100 (cells with a positive posterior);
    * ``uncertainty_reduction``: (1 − posterior 1σ / prior 1σ) × 100, how much the observations
      narrowed the prior range in the cell (negative: the range widened);
    * ``significant_difference``: posterior − prior where the prior lies outside the posterior
      15.9th–84.1st range, NaN where the change is within the posterior uncertainty.

    Ensemble only (``spread`` array): ``model_spread``, the standard deviation of the member runs'
    posteriors; ``model_agreement``, that spread as a % of the ensemble mean.
    """
    a = {k: np.asarray(v, dtype="float64") for k, v in arrays.items()}
    post, prior = a["posterior"], a["prior"]
    if estimate in ("model_spread", "model_agreement"):        # ensemble only
        spread = a.get("spread", np.full_like(post, np.nan))
        with np.errstate(divide="ignore", invalid="ignore"):
            return spread if estimate == "model_spread" else np.where(post > 0, spread / post * 100, np.nan)
    s_post = (a["posterior_hi"] - a["posterior_lo"]) / 2
    s_prior = (a["prior_hi"] - a["prior_lo"]) / 2
    with np.errstate(divide="ignore", invalid="ignore"):
        if estimate in ("posterior", "prior"):
            return a[estimate]
        if estimate == "difference":
            return post - prior
        if estimate == "posterior_sigma":
            return s_post
        if estimate == "prior_sigma":
            return s_prior
        if estimate == "relative_uncertainty":
            return np.where(post > 0, s_post / post * 100, np.nan)
        if estimate == "uncertainty_reduction":
            return np.where(s_prior > 0, (1 - s_post / s_prior) * 100, np.nan)
        if estimate == "significant_difference":
            outside = (prior < a["posterior_lo"]) | (prior > a["posterior_hi"])
            return np.where(outside, post - prior, np.nan)
    raise ValueError(estimate)


_SIGMA_SCALES: Dict[str, dict] = {}


def sigma_scale(gas: str) -> dict:
    """Fixed log colour range of the 1σ layers of one gas (prior and posterior, every run and
    year, Ireland cells only), as the flux scale is fixed: P99.5 and three decades below it."""
    if gas in _SIGMA_SCALES:
        return _SIGMA_SCALES[gas]
    meta = load_metadata()
    vals = []
    for key in meta.get("runs", {}):
        model, transport, g = key.split("|")
        if g != gas or model == ENSEMBLE:
            continue
        grid = _load_grid(model, transport, gas)
        irl = np.asarray(fraction(meta, model, gas), dtype="float64") > 0
        for est in ("posterior", "prior"):
            vals.append(((grid[f"{est}_hi"] - grid[f"{est}_lo"]) / 2)[:, irl].ravel())
    v = np.concatenate(vals) if vals else np.array([1.0])
    v = v[np.isfinite(v) & (v > 0)]
    hi = float(np.percentile(v, 99.5))
    _SIGMA_SCALES[gas] = {"lo": max(float(np.percentile(v, 1)), hi / 1e3), "hi": hi}
    return _SIGMA_SCALES[gas]


_NATIONAL_CACHE: Dict[str, object] = {"mtime": None, "data": {}}


def _national_data() -> dict:
    """``inverse_national.json``, re-read whenever the file changes."""
    try:
        mtime = NATIONAL_PATH.stat().st_mtime
    except OSError:
        return {}
    if _NATIONAL_CACHE["mtime"] != mtime:
        try:
            data = json.loads(NATIONAL_PATH.read_text(encoding="utf-8"))
        except ValueError:
            data = {}
        _NATIONAL_CACHE.update(mtime=mtime, data=data)
    return _NATIONAL_CACHE["data"]  # type: ignore[return-value]


def national_run(model: str, transport: str, gas: str) -> Optional[dict]:
    """Every year of one run's Ireland total (Gg yr-1) with its range, or ``None``. The ensemble:
    the mean of its members' totals and the envelope of their ranges, over the years they share."""
    runs = _national_data().get("runs", {})
    if model != ENSEMBLE:
        return runs.get(f"{model}|{transport}|{gas}")
    keys = [k for k in _members(runs, transport, gas)]
    if len(keys) < 2:
        return None
    years = sorted(set.intersection(*(set(runs[k]["years"]) for k in keys)))
    at = lambda k, name, y: runs[k][name][runs[k]["years"].index(y)]
    out = {"years": years, "months": [min(at(k, "months", y) for k in keys) for y in years]}
    for est in ("prior", "posterior"):
        out[est] = [round(sum(at(k, est, y) for k in keys) / len(keys), 3) for y in years]
        for sfx, pick in (("_lo", min), ("_hi", max), ("_lo_indep", min), ("_hi_indep", max)):
            out[est + sfx] = [round(pick(at(k, est + sfx, y) for k in keys), 3) for y in years]
    return out


def national_year(model: str, transport: str, gas: str, year: int) -> Optional[dict]:
    """The modellers' Ireland total of one run and year with its range and the national constraint
    (posterior 15.9th–84.1st range / prior range), or ``None``."""
    run = national_run(model, transport, gas)
    if not run or year not in run["years"]:
        return None
    i = run["years"].index(year)
    pick = {k: run[k][i] for k in ("prior", "posterior", "prior_lo", "prior_hi", "posterior_lo", "posterior_hi")}
    prior_range = pick["prior_hi"] - pick["prior_lo"]
    pick["urr"] = round((pick["posterior_hi"] - pick["posterior_lo"]) / prior_range, 3) if prior_range > 0 else None
    pick["months"] = run["months"][i]
    return pick


def _round(values: np.ndarray) -> list:
    return [None if not np.isfinite(v) else float(f"{v:.5g}") for v in values.tolist()]


def _area_layer(out: dict, model: str, transport: str, gas: str, idx: int, area: str) -> dict:
    """``out`` (a ``layer``) for Northern Ireland or All Ireland: only the cells of the area keep their
    values, ``country_fraction`` is the part of each cell that counts, and the totals are the sums of
    the cells (flux × cell area × part). The modellers have no total for these areas, so ``national``
    is ``None``; the ensemble gives the range of its runs' totals instead (``area_runs``)."""
    meta = load_metadata()
    w = areas.inverse_weights(area)
    km2 = np.asarray(meta["cell_area_km2"], dtype="float64")
    run = meta["runs"][f"{model}|{transport}|{gas}"]
    year = run["years"][idx]
    grid = _load_grid(model, transport, gas)
    cell = lambda name: np.nan_to_num(np.asarray(grid[name][idx], dtype="float64"))
    total = lambda values, part: round(float((np.nan_to_num(values.astype("float64")) * km2 * part).sum()) / 1e6, 3)
    for name in (*_LAYERS, "spread"):
        if name in out:
            out[name] = [v if part > 0 else None for v, part in zip(out[name], w)]
    width = lambda e: float(((cell(f"{e}_hi") - cell(f"{e}_lo")) * w).sum())
    prior_width = width("prior")
    ni = areas.inverse_weights("ni")
    out.update(area=area, area_name=areas.NAMES[area], country_fraction=w.tolist(), national=None,
               months=(out["national"] or {}).get("months"),        # months of data behind the year
               total_prior=total(grid["prior"][idx], w), total_posterior=total(grid["posterior"][idx], w),
               urr=round(width("posterior") / prior_width, 3) if prior_width > 0 else 0.0)
    if area == "island":
        out["area_split"] = {e: {"ni": total(grid[e][idx], ni), "roi": total(grid[e][idx], w - ni)}
                             for e in ("prior", "posterior")}
    if model == ENSEMBLE:
        runs = {}
        for e in ("prior", "posterior"):
            t = [total(_load_grid(*k.split("|"))[e][meta["runs"][k]["years"].index(year)], w) for k in run["members"]]
            runs[e] = [min(t), max(t)]
        out["area_runs"] = runs
    return out


def layer(model: str, transport: str, gas: str, year: str, area: str = "") -> Optional[dict]:
    """
    Cell values and Ireland totals for one run and year, or ``None`` if the
    selection is not valid. Inputs are checked against the metadata, never
    used to build a path directly. ``area``: "" or "roi" (the modellers' Ireland), "ni" or "island".
    """
    if not areas.has("inverse", area):
        return None
    meta = load_metadata()
    run = meta.get("runs", {}).get(f"{model}|{transport}|{gas}")
    if run is None:
        return None
    try:
        idx = run["years"].index(int(year))
    except ValueError:
        return None

    grid = _load_grid(model, transport, gas)
    out = {
        **{name: _round(grid[name][idx]) for name in _LAYERS},
        "country_fraction": fraction(meta, model, gas),
        "unit": meta["unit"].format(gas=meta["gases"][gas]["formula"]),
        "scale": {**meta["scales"][gas], "sigma": sigma_scale(gas)},
        "total_prior": run["total_prior"][idx],
        "total_posterior": run["total_posterior"][idx],
        "urr": run["urr"][idx],
        # the modellers' own Ireland total with its uncertainty (None if the national file is missing)
        "national": national_year(model, transport, gas, int(year)),
        **({"spread": _round(grid["spread"][idx]), "members": run["members"]} if model == ENSEMBLE else {}),
    }
    return out if areas.key(area) == areas.DEFAULT else _area_layer(out, model, transport, gas, idx, area)


def catalog() -> dict:
    """Everything the page needs to build the Inverse Model dropdowns and legend."""
    meta = load_metadata()
    if not meta:
        return {}
    runs = {key: {"years": run["years"], **({"members": run["members"]} if "members" in run else {})}
            for key, run in meta["runs"].items()}
    return {k: meta[k] for k in
            ("grid", "cell_area_km2", "models", "transports", "gases", "source")
            if k in meta} | {"runs": runs, "estimates": ESTIMATES,
                             "national": NATIONAL_PATH.exists()}


def _inventory() -> dict:
    """EPA national inventory of CH4 and N2O in Gg of the gas (kt CO2-eq / AR5 GWP), by year."""
    out = {gas: {"years": [], "values": []} for gas in GWP_AR5}
    try:
        with INVENTORY_PATH.open(encoding="utf-8-sig", newline="") as fh:
            for row in csv.DictReader(fh):
                for gas, col in INVENTORY_COLUMNS.items():
                    try:
                        v = float(row[col]) / GWP_AR5[gas]
                    except (KeyError, TypeError, ValueError):
                        continue
                    out[gas]["years"].append(int(row["year"]))
                    out[gas]["values"].append(round(v, 3))
    except OSError:
        pass
    return out


def national() -> dict:
    """Ireland's national totals per run with their 15.9th–84.1st range, plus the EPA inventory."""
    data = _national_data()
    if not data:
        return {}
    meta = load_metadata()
    return {
        **{k: data[k] for k in ("unit", "country", "aggregation", "uncertainty", "runs")},
        "models": meta.get("models", {}), "transports": meta.get("transports", {}),
        "gases": meta.get("gases", {}), "source": meta.get("source", {}),
        "inventory": {
            "name": "EPA national GHG inventory",
            "note": "Anthropogenic emissions only, converted from kt CO₂-eq with AR5 GWPs "
                    "(CH₄ 28, N₂O 265). The inversions also include natural fluxes "
                    "(wetlands for CH₄; soils and oceans for N₂O).",
            "series": _inventory(),
        },
    }
