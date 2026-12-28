"""
Methane of the PARIS inversions, release of November 2026 (doi:10.18160/GG1N-W68S), for the map and the
Ireland total. It replaces the methane of the previous release (doi:10.18160/GR1Q-6SK4).

Run it AFTER scripts/build_inverse_grids.py and scripts/build_inverse_national.py: those two write both gases
from the previous release, which nitrous oxide still uses. This script then replaces, for CH4 only:

* data/InverseModel/<MODEL>_<TRANSPORT>_CH4.npz   annual prior, posterior and 15.9th / 84.1st percentiles
* inverse_metadata.json                           runs, colour scale, prior, source and Ireland area of CH4
* inverse_national.json                           the modellers' Ireland totals of CH4

The rules are those of the two scripts: day-weighted calendar-year means of the monthly values, percentiles
averaged with the same weights, the same grid window and colour-scale rule. Dimensions are read by name,
because their order differs between the releases.

Usage (an environment with netCDF4 and xarray, e.g. fluxie):

    python scripts/build_inverse_ch4.py [folder of the *_flux.nc files]
    python scripts/build_inverse_ch4.py --check [folder of the previous release]   compare only, writes nothing
"""
import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import netCDF4
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_inverse_national as national  # noqa: E402

DATA = Path(__file__).resolve().parent.parent / "data" / "InverseModel"
PARIS = Path(r"C:\MyDriveD\INPACT Project\Dataset\Inversion Model\Dataset\paris_data")
NEW, OLD = PARIS / "PARISNID2027" / "flux", PARIS / "3 Nov 2026"
YEARS = range(2012, 2026)
MOLAR_G, SEC_YEAR = 16.04, 365.25 * 86400
NAME = re.compile(r"^(ELRIS|InTEM|RHIME)_(FLEXPART|NAME)_EUROPE_.+_PARISNID\d+_ch4_monthly_flux\.nc$")
SOURCE = {
    "release": "November 2026",
    "credit": "Horizon Europe PARIS project, release of November 2026, via ICOS Carbon Portal (CC BY 4.0)",
    "doi": "10.18160/GG1N-W68S",
    "url": "https://doi.org/10.18160/GG1N-W68S",
    "release_note": "Newer version: PARIS release of November 2026, which replaced the earlier release on this site. "
                    "It adds 2025, two Irish stations (Malin Head and Carnsore Point) and fires in the prior.",
}
PRIOR = "EDGAR 2025 + WetCHARTs + GFED fires"


def by_name(var, order, **sel):
    """The variable with the wanted dimension order; ``sel`` picks an index or a slice of a dimension."""
    a = np.ma.filled(var[tuple(sel.get(d, slice(None)) for d in var.dimensions)].astype("f8"), np.nan)
    left = [d for d in var.dimensions if not isinstance(sel.get(d, slice(None)), (int, np.integer))]
    return a.transpose([left.index(d) for d in order])


def read(job):
    path, g, years = job
    model, transport = NAME.match(path.name).groups()
    with netCDF4.Dataset(path) as d:
        lon, lat = np.asarray(d["longitude"][:]), np.asarray(d["latitude"][:])
        clon = g["west"] + (np.arange(g["cols"]) + 0.5) * g["dlon"]
        clat = g["north"] - (np.arange(g["rows"]) + 0.5) * g["dlat"]
        x0, y1 = int(abs(lon - clon[0]).argmin()), int(abs(lat - clat[0]).argmin())
        xs, ys = slice(x0, x0 + g["cols"]), slice(y1 - g["rows"] + 1, y1 + 1)
        assert np.allclose(lon[xs], clon, atol=1e-3) and np.allclose(lat[ys][::-1], clat, atol=1e-3)
        i = [str(c) for c in d["country"][:]].index("IRL")
        frac = np.nan_to_num(by_name(d["country_fraction"], ("latitude", "longitude"), country=i, latitude=ys, longitude=xs))[::-1].ravel()
        when = netCDF4.num2date(d["time"][:], d["time"].units)
        days = np.array([q.daysinmonth for q in when], float)
        of = np.array([q.year for q in when])
        pct = np.asarray(d["percentile"][:])
        lo, hi = int(pct.argmin()), int(pct.argmax())
        assert np.allclose(sorted(pct), [0.159, 0.841], atol=2e-3)
        cube = {}
        for e in ("prior", "posterior"):
            for key, name, sel in ((e, f"flux_total_{e}", {}), (f"{e}_lo", f"percentile_flux_total_{e}", {"percentile": lo}),
                                   (f"{e}_hi", f"percentile_flux_total_{e}", {"percentile": hi})):
                assert d[name].units == "mol m-2 s-1", (path.name, name)
                cube[key] = by_name(d[name], ("time", "latitude", "longitude"), latitude=ys, longitude=xs, **sel)[:, ::-1].reshape(len(of), -1)
    ok = np.isfinite(cube["posterior"]).all(1)
    yrs = [y for y in years if (ok & (of == y)).any()]
    out = {k: np.stack([np.average(v[ok & (of == y)], axis=0, weights=days[ok & (of == y)]) for y in yrs])
           * MOLAR_G / 1000 * 1e6 * SEC_YEAR for k, v in cube.items()}
    national.YEARS = years
    return f"{model}|{transport}|CH4", yrs, {k: v.astype("float32") for k, v in out.items()}, frac, national._run(path)


def main():
    args = sys.argv[1:]
    check = "--check" in args
    args = [a for a in args if a != "--check"]
    src = Path(args[0]) if args else (OLD if check else NEW)
    meta = json.loads((DATA / "inverse_metadata.json").read_text(encoding="utf-8"))
    nat = json.loads((DATA / "inverse_national.json").read_text(encoding="utf-8"))
    files = [p for p in sorted(src.glob("*.nc")) if NAME.match(p.name)]
    assert len(files) == 6, f"expected 6 methane runs in {src}, found {len(files)}"
    with ProcessPoolExecutor(3) as ex:
        runs = list(ex.map(read, [(p, meta["grid"], range(2013, 2025) if check else YEARS) for p in files]))

    if check:                                       # rebuild the release on the site and compare
        for key, yrs, a, frac, n in runs:
            with np.load(DATA / f"{key.replace('|', '_')}.npz") as z:
                assert yrs == meta["runs"][key]["years"]
                worst = {k: round(float(np.nanmax(np.abs(a[k] - z[k]) / np.maximum(np.abs(z["posterior"]), 1000))), 4) for k in a}
            print(key, "largest cell difference", worst, "| same Ireland totals:", n == nat["runs"][key])
        return

    km2 = np.asarray(meta["cell_area_km2"])
    flux, diff = [], []
    meta["country_fraction_gas"] = {}
    for key, yrs, a, frac, n in runs:
        assert all(np.isfinite(v).all() for v in a.values()), key
        assert n["years"] == yrs
        np.savez_compressed(DATA / f"{key.replace('|', '_')}.npz", **a)
        nat["runs"][key] = n
        total = lambda v: [round(float(q), 3) for q in (v * km2 * frac).sum(axis=1) / 1e6]          # noqa: E731,B023
        width = lambda e: ((a[f"{e}_hi"] - a[f"{e}_lo"]) * frac).sum(axis=1)                        # noqa: E731,B023
        meta["runs"][key] = {"years": yrs, "total_prior": total(a["prior"]), "total_posterior": total(a["posterior"]),
                             "urr": [round(float(v), 3) for v in width("posterior") / width("prior")]}
        meta["country_fraction_gas"][key.split("|")[0] + "|CH4"] = [round(float(v), 4) for v in frac]
        flux += [a["prior"][:, frac > 0].ravel(), a["posterior"][:, frac > 0].ravel()]
        diff.append(np.abs(a["posterior"] - a["prior"])[:, frac > 0].ravel())
        print(f"{key:20s} {yrs[0]}-{yrs[-1]}  2024: map {meta['runs'][key]['total_posterior'][yrs.index(2024)]:.1f}, "
              f"modellers {n['posterior'][yrs.index(2024)]:.1f} Gg", {y: m for y, m in zip(yrs, n["months"]) if m < 12} or "")
    f = np.concatenate(flux)
    f = f[f > 0]
    top = float(np.percentile(f, 99.5))
    meta["scales"]["CH4"] = {"flux": {"lo": max(float(np.percentile(f, 1)), top / 1e3), "hi": top},
                             "difference": {"limit": float(np.percentile(np.concatenate(diff), 99))}}
    meta["gases"]["CH4"].update(
        prior=PRIOR, source={**meta["source"], **SOURCE},
        represents="Total flux: anthropogenic plus natural wetland emissions and fires. Not directly comparable with "
                   "the EPA inventory, which is anthropogenic only (Irish peatlands make this a large term).")
    meta["_about"] = "Written by scripts/build_inverse_grids.py, then scripts/build_inverse_ch4.py for methane. Do not edit by hand."
    with open(DATA / "inverse_metadata.json", "w", encoding="utf-8", newline="\n") as fh:
        json.dump(meta, fh, ensure_ascii=False, indent=1)
    with open(DATA / "inverse_national.json", "w", encoding="utf-8", newline="\n") as fh:
        json.dump(nat, fh, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
