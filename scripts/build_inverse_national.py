"""
Ireland's national CH4 and N2O totals, with their uncertainty, from the PARIS inversion NetCDFs.

Why this exists
---------------
The map layers (scripts/build_inverse_grids.py) hold per-cell fluxes and their 15.9th-84.1st
percentiles. Those percentiles cannot be added up into a national range: neighbouring cells are
correlated and the files carry no cell-to-cell covariance. The modelling groups publish the
national total and its percentiles themselves (``flux_total_*_country`` and
``percentile_flux_total_*_country`` for IRL), so this script reads those, as fluxie does
(fluxie/operators/regions.py), and turns the monthly values into calendar years.

Monthly -> annual
-----------------
The central value is the day-weighted mean of the monthly rates (kg yr-1), as in the notebook
Ireland_TopDown_BottomUp_GHG V1.ipynb, Cell 10. The distances from the central value to the
15.9th and 84.1st percentiles are aggregated two ways, the two bounds fluxie offers
(``resample_uncert_correlation``):

* correlated:  d_year = sum(w_m d_m) / sum(w_m)              (months fully correlated; the rule
                                                             used for the annual map percentiles)
* independent: d_year = sqrt(sum(w_m^2 d_m^2)) / sum(w_m)    (months independent; narrower)

Posterior errors are correlated through transport and boundary-condition biases, so the truth
lies between the two (notebook, Cell 21). The dashboard shows "correlated" by default.

Each run also keeps its monthly values (``monthly``: the monthly rate in Gg yr-1 and its
15.9th / 84.1st percentiles, as published), for the monthly view and the seasonal cycle.

Output: data/InverseModel/inverse_national.json (Gg yr-1). Years follow the map layers
(2013-2024); a year with fewer than 12 months is kept and flagged.

Usage (any environment with xarray + netCDF4, e.g. the fluxie conda env):

    python scripts/build_inverse_national.py [path to the PARIS NetCDF folder]
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import xarray as xr

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SRC = Path(r"C:\MyDriveD\INPACT Project\Dataset\Inversion Model\Dataset\paris_data\3 Nov 2026")
OUT = PROJECT_ROOT / "data" / "InverseModel" / "inverse_national.json"
COUNTRY = "IRL"
YEARS = range(2013, 2025)          # the years of the map layers
NAME = re.compile(r"^(?P<model>ELRIS|InTEM|RHIME)_(?P<transport>FLEXPART|NAME)_EUROPE_\w+?_PARISNID2026_"
                  r"(?P<gas>ch4|n2o)_monthly_flux\.nc$")
# The country covariance matrix has two dimensions both called ``country``; xarray cannot open it.
DROP = ["covariance_flux_total_posterior_country"]


def _annual(central: np.ndarray, lo: np.ndarray, hi: np.ndarray, days: np.ndarray):
    """Day-weighted annual value and its 15.9 / 84.1 percentile distances, two ways."""
    w = days.astype("float64")
    sw = w.sum()
    d_lo, d_hi = central - lo, hi - central
    mean = float((w * central).sum() / sw)
    corr = (float((w * d_lo).sum() / sw), float((w * d_hi).sum() / sw))
    indep = (float(np.sqrt((w ** 2 * d_lo ** 2).sum()) / sw), float(np.sqrt((w ** 2 * d_hi ** 2).sum()) / sw))
    return mean, corr, indep


def _run(path: Path) -> dict:
    with xr.open_dataset(path, drop_variables=DROP) as ds:
        codes = [str(c) for c in ds["country"].values]
        i = codes.index(COUNTRY)
        pct = [float(p) for p in ds["percentile"].values]
        lo_i, hi_i = int(np.argmin(pct)), int(np.argmax(pct))
        time = ds["time"].to_index()
        days = np.asarray(time.days_in_month)
        out = {"years": [], "months": []}
        for est in ("prior", "posterior"):
            out[est] = []
            out[f"{est}_lo"], out[f"{est}_hi"] = [], []
            out[f"{est}_lo_indep"], out[f"{est}_hi_indep"] = [], []
        central = {e: ds[f"flux_total_{e}_country"].isel(country=i).values.astype("float64") * 1e-6
                   for e in ("prior", "posterior")}                     # kg yr-1 -> Gg yr-1
        bounds = {e: ds[f"percentile_flux_total_{e}_country"].isel(country=i)
                  .transpose("percentile", "time").values.astype("float64") * 1e-6
                  for e in ("prior", "posterior")}
        for year in YEARS:
            m = np.asarray(time.year == year) & np.isfinite(central["posterior"])
            if not m.any():
                continue
            out["years"].append(year)
            out["months"].append(int(m.sum()))
            for e in ("prior", "posterior"):
                mean, corr, indep = _annual(central[e][m], bounds[e][lo_i][m], bounds[e][hi_i][m], days[m])
                out[e].append(round(mean, 3))
                out[f"{e}_lo"].append(round(mean - corr[0], 3))
                out[f"{e}_hi"].append(round(mean + corr[1], 3))
                out[f"{e}_lo_indep"].append(round(mean - indep[0], 3))
                out[f"{e}_hi_indep"].append(round(mean + indep[1], 3))
        # The monthly values themselves (rates in Gg yr-1), every month of the map years
        keep = np.asarray((time.year >= YEARS.start) & (time.year < YEARS.stop)) & np.isfinite(central["posterior"])
        r2 = lambda a: [round(float(v), 2) for v in a[keep]]
        out["monthly"] = {"t": [f"{t.year}-{t.month:02d}" for t in time[keep]]}
        for e in ("prior", "posterior"):
            out["monthly"][e] = r2(central[e])
            out["monthly"][f"{e}_lo"] = r2(bounds[e][lo_i])
            out["monthly"][f"{e}_hi"] = r2(bounds[e][hi_i])
        out["percentiles"] = [pct[lo_i], pct[hi_i]]
    return out


def main(src: Path) -> None:
    runs = {}
    for path in sorted(src.glob("*.nc")):
        m = NAME.match(path.name)
        if not m:
            continue
        key = f"{m['model']}|{m['transport']}|{m['gas'].upper()}"
        runs[key] = _run(path)
        r = runs[key]
        print(f"{key:22s} {r['years'][0]}-{r['years'][-1]}  {r['years'][-1]}: posterior {r['posterior'][-1]:.1f} "
              f"[{r['posterior_lo'][-1]:.1f}, {r['posterior_hi'][-1]:.1f}] Gg, months {r['months'][-1]}")
    if len(runs) != 12:
        raise SystemExit(f"Expected 12 runs, found {len(runs)} in {src}")
    out = {
        "_about": "Written by scripts/build_inverse_national.py from the PARIS inversion NetCDFs "
                  "(flux_total_*_country and percentile_flux_total_*_country for IRL). Do not edit by hand.",
        "unit": "Gg yr⁻¹",
        "country": COUNTRY,
        "aggregation": "Day-weighted calendar-year mean of the modellers' monthly national totals",
        "uncertainty": {
            "range": "15.9th–84.1st percentiles (1σ-equivalent range) of the modellers' national total",
            "correlated": "Monthly ranges averaged (months fully correlated); the rule used for the annual maps",
            "independent": "Monthly ranges combined as independent errors: √Σw²d² / Σw (narrower)",
        },
        "runs": runs,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC)
