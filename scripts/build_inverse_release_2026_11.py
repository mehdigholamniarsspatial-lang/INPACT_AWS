"""
Methane and nitrous oxide of the PARIS inversions, release of November 2026 (doi:10.18160/GG1N-W68S), for the
map and the Ireland total. It replaces the previous release (doi:10.18160/GR1Q-6SK4).

Run it AFTER scripts/build_inverse_grids.py and scripts/build_inverse_national.py: those two write both gases
from the previous release, with the grid and the texts. This script then replaces, for both gases:

* data/InverseModel/<MODEL>_<TRANSPORT>_<GAS>.npz annual prior, posterior and 15.9th / 84.1st percentiles
* inverse_metadata.json                           runs, colour scale, prior, source and Ireland area
* inverse_national.json                           the modellers' Ireland totals

The rules are those of the two scripts: day-weighted calendar-year means of the monthly values, percentiles
averaged with the same weights, the same grid window and colour-scale rule. Dimensions are read by name,
because their order differs between the releases.

Usage (an environment with netCDF4 and xarray, e.g. fluxie):

    python scripts/build_inverse_release_2026_11.py [folder of the *_flux.nc files]
    python scripts/build_inverse_release_2026_11.py --check [folder]   compare with the data on the site, writes nothing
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
NEW = PARIS / "PARISNID2027" / "flux"
YEARS = range(2012, 2026)
MOLAR_G, SEC_YEAR = {"CH4": 16.04, "N2O": 44.013}, 365.25 * 86400
NAME = re.compile(r"^(ELRIS|InTEM|RHIME)_(FLEXPART|NAME)_EUROPE_.+_PARISNID\d+_(ch4|n2o)_monthly_flux\.nc$")
SOURCE = {
    "release": "November 2026",
    "credit": "Horizon Europe PARIS project, release of November 2026, via ICOS Carbon Portal (CC BY 4.0)",
    "doi": "10.18160/GG1N-W68S",
    "url": "https://doi.org/10.18160/GG1N-W68S",
    "release_note": "Newer version: PARIS release of November 2026, which replaced the earlier release on this site. "
                    "It adds ",
}
ADDS = {"CH4": "2025, two Irish stations (Malin Head and Carnsore Point) and fires in the prior.",
        "N2O": "2025 and fires in the prior."}
PRIOR = {"CH4": "EDGAR 2025 + WetCHARTs + GFED fires", "N2O": "EDGAR 2025 + GFED fires"}
REPRESENTS = {"CH4": "Total flux: anthropogenic plus natural wetland emissions and fires. Not directly comparable with "
                     "the EPA inventory, which is anthropogenic only (Irish peatlands make this a large term)."}


def by_name(var, order, **sel):
    """The variable with the wanted dimension order; ``sel`` picks an index or a slice of a dimension."""
    a = np.ma.filled(var[tuple(sel.get(d, slice(None)) for d in var.dimensions)].astype("f8"), np.nan)
    left = [d for d in var.dimensions if not isinstance(sel.get(d, slice(None)), (int, np.integer))]
    return a.transpose([left.index(d) for d in order])


def read(job):
    path, g, years = job
    model, transport, gas = NAME.match(path.name).groups()
    gas = gas.upper()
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
           * MOLAR_G[gas] / 1000 * 1e6 * SEC_YEAR for k, v in cube.items()}
    national.YEARS = years
    return f"{model}|{transport}|{gas}", yrs, {k: v.astype("float32") for k, v in out.items()}, frac, national._run(path)


def main():
    args = sys.argv[1:]
    check = "--check" in args
    args = [a for a in args if a != "--check"]
    src = Path(args[0]) if args else NEW
    meta = json.loads((DATA / "inverse_metadata.json").read_text(encoding="utf-8"))
    nat = json.loads((DATA / "inverse_national.json").read_text(encoding="utf-8"))
    files = [p for p in sorted(src.glob("*.nc")) if NAME.match(p.name)]
    assert len(files) == 12, f"expected 12 runs in {src}, found {len(files)}"
    with ProcessPoolExecutor(3) as ex:
        runs = list(ex.map(read, [(p, meta["grid"], YEARS) for p in files]))

    if check:                                       # rebuild and compare with the data on the site
        for key, yrs, a, frac, n in runs:
            with np.load(DATA / f"{key.replace('|', '_')}.npz") as z:
                assert yrs == meta["runs"][key]["years"]
                worst = {k: round(float(np.nanmax(np.abs(a[k] - z[k]) / np.maximum(np.abs(z["posterior"]), 1000))), 4) for k in a}
            print(key, "largest cell difference", worst, "| same Ireland totals:", n == nat["runs"][key])
        return

    km2 = np.asarray(meta["cell_area_km2"])
    flux, diff = {g: [] for g in PRIOR}, {g: [] for g in PRIOR}
    meta["country_fraction_gas"] = {}
    for key, yrs, a, frac, n in runs:
        gas = key.split("|")[2]
        assert all(np.isfinite(v).all() for v in a.values()), key
        assert n["years"] == yrs
        np.savez_compressed(DATA / f"{key.replace('|', '_')}.npz", **a)
        nat["runs"][key] = n
        total = lambda v: [round(float(q), 3) for q in (v * km2 * frac).sum(axis=1) / 1e6]          # noqa: E731,B023
        width = lambda e: ((a[f"{e}_hi"] - a[f"{e}_lo"]) * frac).sum(axis=1)                        # noqa: E731,B023
        meta["runs"][key] = {"years": yrs, "total_prior": total(a["prior"]), "total_posterior": total(a["posterior"]),
                             "urr": [round(float(v), 3) for v in width("posterior") / width("prior")]}
        meta["country_fraction_gas"][key.split("|")[0] + "|" + gas] = [round(float(v), 4) for v in frac]
        flux[gas] += [a["prior"][:, frac > 0].ravel(), a["posterior"][:, frac > 0].ravel()]
        diff[gas].append(np.abs(a["posterior"] - a["prior"])[:, frac > 0].ravel())
        print(f"{key:20s} {yrs[0]}-{yrs[-1]}  2024: map {meta['runs'][key]['total_posterior'][yrs.index(2024)]:.1f}, "
              f"modellers {n['posterior'][yrs.index(2024)]:.1f} Gg", {y: m for y, m in zip(yrs, n["months"]) if m < 12} or "")
    for gas in PRIOR:
        f = np.concatenate(flux[gas])
        f = f[f > 0]
        top = float(np.percentile(f, 99.5))
        meta["scales"][gas] = {"flux": {"lo": max(float(np.percentile(f, 1)), top / 1e3), "hi": top},
                               "difference": {"limit": float(np.percentile(np.concatenate(diff[gas]), 99))}}
        meta["gases"][gas].update(prior=PRIOR[gas], source={**meta["source"], **SOURCE,
                                                            "release_note": SOURCE["release_note"] + ADDS[gas]})
        if gas in REPRESENTS:
            meta["gases"][gas]["represents"] = REPRESENTS[gas]
    meta["_about"] = "Written by scripts/build_inverse_grids.py, then scripts/build_inverse_release_2026_11.py. Do not edit by hand."
    with open(DATA / "inverse_metadata.json", "w", encoding="utf-8", newline="\n") as fh:
        json.dump(meta, fh, ensure_ascii=False, indent=1)
    with open(DATA / "inverse_national.json", "w", encoding="utf-8", newline="\n") as fh:
        json.dump(nat, fh, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
