"""
Pack the EDGAR v8.1 air-pollutant Ireland GeoTIFFs into compact grids the map can serve.

Source: the annual multi-band GeoTIFFs written by
``EDGAR_v81_AP/edgar_ireland_pipeline.py`` (one file per pollutant x detailed
IPCC sector, one band per year 1970-2022, already clipped to the Republic of
Ireland with SHP/AdminLevel6.shp).

Writes, for the Spatial Mapping EDGAR selector (explorer/edgar.py):

    data/EDGAR_AP/<POLLUTANT>_<SECTOR>.npz    annual (years, cells) float32, and for the
                                              sector totals also monthly (2000-2022, 12, cells)
    data/EDGAR_AP/edgar_ap_metadata.json      grid, years, pollutants, sectors,
                                              available years per layer,
                                              colour scales, national totals, credits

Only layers with emissions inside Ireland are kept: a pollutant x sector
combination whose Ireland total is zero in every year is dropped, and so is
supersonic aviation (Concorde, 1976-2003, negligible over Ireland). For every
sector group with more than one sub-sector, an "All <group>" layer (the sum of
its sub-sectors) is added. Each layer lists the years in which its Ireland
total is above zero; the page offers only those years.

Monthly (2000-2022): EDGAR publishes months only for its 8 aggregated sectors
(``EDGAR_v81_AP/monthly/Geotiff``, ``*_bkl_<GROUP>.tif``). Each is stored with the
annual layer it equals: "All <group>", or the group's only sub-sector for the
pollutant (12-month sums match the annual totals), and their sum with "All
sectors". Months missing in the JRC source (NOx agriculture, 2000) are NaN and
that year is not offered as monthly.

Usage (from the InpactAWS folder, in an environment with rasterio, e.g. fluxie):

    python scripts/build_edgar_ap_grids.py [--src ..\\EDGAR_v81_AP\\annual\\Geotiff]
"""
import argparse
import json
import os
import sys
from pathlib import Path

_share = Path(sys.prefix) / "Library" / "share"          # conda PROJ/GDAL data (see the pipeline)
if (_share / "proj" / "proj.db").exists():
    os.environ["PROJ_LIB"] = os.environ["PROJ_DATA"] = str(_share / "proj")
if (_share / "gdal").exists():
    os.environ["GDAL_DATA"] = str(_share / "gdal")

import numpy as np          # noqa: E402
import rasterio             # noqa: E402

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SRC = PROJECT_ROOT.parent / "EDGAR_v81_AP" / "annual" / "Geotiff"
OUT_DIR = PROJECT_ROOT / "data" / "EDGAR_AP"
RELEASE = "EDGAR v8.1 air pollutants (v8.1_FT2022_AP)"

# Pollutant key (API / file name) -> source code in the GeoTIFF names, formula, name, group
POLLUTANTS = {
    "NOx":   ("NOx",   "NOₓ",   "Nitrogen oxides",                    "gases"),
    "SO2":   ("SO2",   "SO₂",   "Sulphur dioxide",                    "gases"),
    "NH3":   ("NH3",   "NH₃",   "Ammonia",                            "gases"),
    "CO":    ("CO",    "CO",    "Carbon monoxide",                    "gases"),
    "NMVOC": ("NMVOC", "NMVOC", "Non-methane volatile organic compounds", "gases"),
    "PM25":  ("PM2.5", "PM₂.₅", "Fine particulate matter",            "pm"),
    "PM10":  ("PM10",  "PM₁₀",  "Particulate matter",                 "pm"),
    "BC":    ("BC",    "BC",    "Black carbon",                       "pm"),
    "OC":    ("OC",    "OC",    "Organic carbon",                     "pm"),
}
POLLUTANT_GROUPS = {"gases": "Air pollutants · Gases", "pm": "Air pollutants · Particulate matter"}
POLLUTANT_NOTES = {
    "OC": "Mass of carbon in the organic aerosol.",
    "NOx": "Expressed as NO₂.",
}

# Sector groups: the same names as the EDGAR greenhouse-gas sectors on the page
GROUPS = {
    "AGRICULTURE": "Agriculture",
    "BUILDINGS": "Buildings",
    "FUEL_EXPLOITATION": "Fuel exploitation",
    "IND_COMBUSTION": "Industrial combustion",
    "IND_PROCESSES": "Industrial processes",
    "POWER_INDUSTRY": "Power industry",
    "TRANSPORT": "Transport",
    "WASTE": "Waste",
}
# Detailed sector code -> (group, name, IPCC 2006 code, contents)
SECTORS = {
    "MNM": ("AGRICULTURE", "Manure management", "3A2", "Emissions from storing and handling livestock manure."),
    "AGS": ("AGRICULTURE", "Agricultural soils", "3C2+3C3+3C4+3C7",
            "Fertiliser and manure application, grazing, liming and urea, rice cultivation."),
    "AWB": ("AGRICULTURE", "Agricultural waste burning", "3C1b", "Open burning of crop residues."),
    "RCO": ("BUILDINGS", "Energy for buildings", "1A4+1A5",
            "Fuel combustion in residential, commercial and agriculture/forestry/fishing buildings."),
    "REF_TRF": ("FUEL_EXPLOITATION", "Oil refineries and transformation industry", "1A1b+1A1c+1A5b",
                "Refineries, solid-fuel manufacture and other energy transformation."),
    "PRO_FFF": ("FUEL_EXPLOITATION", "Fugitive emissions from fuels", "1B",
                "Fugitive emissions from coal, oil and gas production and distribution."),
    "IND": ("IND_COMBUSTION", "Combustion for manufacturing", "1A2",
            "Fuel combustion in manufacturing industries and construction."),
    "NMM": ("IND_PROCESSES", "Non-metallic minerals production", "2A", "Cement, lime, glass and other minerals."),
    "CHE": ("IND_PROCESSES", "Chemical processes", "2B", "Process emissions from the chemical industry."),
    "IRO": ("IND_PROCESSES", "Iron and steel production", "2C1+2C2", "Iron, steel and ferroalloy production."),
    "NFE": ("IND_PROCESSES", "Non-ferrous metals production", "2C3+2C4+2C5", "Aluminium, magnesium, lead, zinc."),
    "NEU": ("IND_PROCESSES", "Non-energy use of fuels", "2D", "Lubricants, paraffin wax and other non-energy uses."),
    "PRU_SOL": ("IND_PROCESSES", "Solvents and product use", "2D3+2E+2F+2G", "Solvent use and other product use."),
    "FOO_PAP": ("IND_PROCESSES", "Food and paper", "2H", "Food, beverage, pulp and paper industries."),
    "ENE": ("POWER_INDUSTRY", "Power industry", "1A1a",
            "Public electricity and heat production, allocated to power-plant locations."),
    "TRO": ("TRANSPORT", "Road transport", "1A3b", "Cars, light and heavy-duty vehicles, buses and motorcycles."),
    "TNR_Other": ("TRANSPORT", "Rail, pipelines and off-road transport", "1A3c+1A3e",
                  "Railways, pipeline transport and off-road machinery."),
    "TNR_Ship": ("TRANSPORT", "Shipping", "1A3d",
                 "Domestic and international shipping in cells inside the boundary (offshore cells are excluded)."),
    "TNR_Aviation_LTO": ("TRANSPORT", "Aviation: landing and take-off", "1A3a", "Aircraft below 1,000 m (LTO cycle)."),
    "TNR_Aviation_CDS": ("TRANSPORT", "Aviation: climb and descent", "1A3a",
                         "Aircraft climbing and descending, mapped to the cells they fly over."),
    "TNR_Aviation_CRS": ("TRANSPORT", "Aviation: cruise", "1A3a",
                         "Aircraft at cruise altitude, mapped to the cells they fly over."),
    "SWD_LDF": ("WASTE", "Solid waste landfills", "4A+4B", "Landfills and biological treatment of waste."),
    "SWD_INC": ("WASTE", "Waste incineration", "4C", "Incineration and open burning of waste."),
    "WWT": ("WASTE", "Wastewater handling", "4D", "Domestic and industrial wastewater treatment."),
}
EXCLUDED_SECTORS = {"TNR_Aviation_SPS": "Supersonic aviation (Concorde, 1976–2003): negligible over Ireland."}



# The all-sector total of each pollutant: listed first in the Sector list. The same key and
# description are used for the greenhouse gases (scripts/build_edgar_grids.py).
TOTAL_KEY = "TOTAL"
TOTAL_SECTOR = {"name": "All sectors", "ipcc": "all sectors", "group": None, "total": True, "all": True,
                "contents": "Total emissions from all sectors: the sum of every sector EDGAR maps in Ireland."}

def _scale(values):
    """Fixed log colour-scale limits over all years: P1 of non-zero cells .. max (as the GHG layer)."""
    pos = values[np.isfinite(values) & (values > 0)]
    if pos.size == 0:
        return None
    hi = float(pos.max())
    lo = max(float(np.percentile(pos, 1)), hi * 1e-5)
    return {"lo": lo, "hi": hi}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", type=Path, default=DEFAULT_SRC)
    args = ap.parse_args()
    src = args.src
    tifs = {}
    for p in sorted(src.glob("EDGAR_v81_AP_IE_annual_*.tif")):
        with rasterio.open(p) as ds:
            tifs[(ds.tags()["pollutant"], ds.tags()["sector_code"])] = p
    if not tifs:
        sys.exit(f"No GeoTIFFs found in {src}")

    # Grid and valid cells, from the first file; every file must match it
    first = next(iter(tifs.values()))
    with rasterio.open(first) as ds:
        t, rows, cols = ds.transform, ds.height, ds.width
        years = [int(ds.tags(i)["year"]) for i in range(1, ds.count + 1)]
        mask = np.isfinite(ds.read(1))
        boundary = ds.tags().get("boundary", "")
    cells = np.flatnonzero(mask.ravel())

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for old in OUT_DIR.glob("*.npz"):
        old.unlink()                                         # rebuild from scratch

    def read(path):
        """(years, cells) float32 over the full year range; missing years -> 0."""
        out = np.zeros((len(years), cells.size), dtype="float32")
        with rasterio.open(path) as ds:
            if (ds.transform, ds.height, ds.width) != (t, rows, cols):
                raise ValueError(f"{path.name}: grid differs from {first.name}")
            for b in range(1, ds.count + 1):
                y = int(ds.tags(b)["year"])
                out[years.index(y)] = np.nan_to_num(ds.read(b).ravel()[cells])
        return out

    layers, scales, totals, dropped = {}, {}, {}, []
    sector_meta = {}

    def save(pkey, skey, arr):
        tot = arr.sum(axis=1, dtype="float64")
        yrs = [y for y, v in zip(years, tot) if v > 0]
        if not yrs:
            return False
        # 5 significant figures (what the API sends) compresses far better than raw float32
        mag = np.where(arr > 0, 10.0 ** (4 - np.floor(np.log10(np.where(arr > 0, arr, 1.0)))), 1.0)
        stored = (np.round(arr * mag) / mag).astype("float32")
        np.savez_compressed(OUT_DIR / f"{pkey}_{skey}.npz", annual=stored)
        key = f"{pkey}|{skey}"
        layers[key] = yrs
        scales[key] = {"annual": _scale(arr)}
        totals[key] = [round(float(v), 4) for v in tot]
        return True

    for pkey, (code, formula, name, _g) in POLLUTANTS.items():
        by_group = {}
        for skey, (group, *_rest) in SECTORS.items():
            path = tifs.get((code, skey))
            if path is None:
                continue                                     # EDGAR has no file for this pair
            arr = read(path)
            if save(pkey, skey, arr):
                by_group.setdefault(group, []).append(arr)
            else:
                dropped.append(f"{pkey}|{skey}")
        # "All <group>" = sum of the sub-sectors, where a group has more than one
        for group, arrs in by_group.items():
            if len(arrs) > 1:
                save(pkey, f"ALL_{group}", np.sum(arrs, axis=0))
        # "All sectors" = the pollutant's national total map (sum of every sub-sector kept)
        save(pkey, TOTAL_KEY, np.sum([a for arrs in by_group.values() for a in arrs], axis=0))
        kept = sum(1 for k in layers if k.startswith(pkey + "|"))
        print(f"{pkey:6s} {kept:3d} layers")

    # ---- Monthly, 2000-2022: the 8 aggregated sectors (bkl_<GROUP>) and their sum ----
    msrc = src.parent.parent / "monthly" / "Geotiff"
    mfiles = {}
    for p in sorted(msrc.glob("EDGAR_v81_AP_IE_monthly_*_bkl_*.tif")):
        code, grp = p.stem[len("EDGAR_v81_AP_IE_monthly_"):].split("_bkl_")
        mfiles[(code, grp)] = p
    myears, monthly, flat = [], {}, []
    if mfiles:
        with rasterio.open(next(iter(mfiles.values()))) as ds:
            myears = sorted({int(ds.tags(b)["year"]) for b in range(1, ds.count + 1)})

    def read_monthly(path):
        """(monthly years, 12, cells) float32; months missing in the JRC source stay NaN."""
        out = np.full((len(myears), 12, cells.size), np.nan, dtype="float32")
        with rasterio.open(path) as ds:
            if (ds.transform, ds.height, ds.width) != (t, rows, cols):
                raise ValueError(f"{path.name}: grid differs from {first.name}")
            for b in range(1, ds.count + 1):
                tg = ds.tags(b)
                if tg.get("missing_in_source") == "yes":
                    continue
                out[myears.index(int(tg["year"])), int(tg["month"]) - 1] = np.nan_to_num(ds.read(b).ravel()[cells])
        return out

    def save_monthly(pkey, skey, m):
        """Add the monthly array to an existing annual layer; record its complete years."""
        key = f"{pkey}|{skey}"
        ok = [y for i, y in enumerate(myears) if np.isfinite(m[i]).all() and m[i].sum() > 0]
        if key not in layers or not ok:
            return
        # 4 significant figures keeps the files small (the map shows 3)
        mag = np.where(m > 0, 10.0 ** (3 - np.floor(np.log10(np.where(m > 0, m, 1.0)))), 1.0)
        stored = (np.round(m * mag) / mag).astype("float32")
        with np.load(OUT_DIR / f"{pkey}_{skey}.npz") as npz:
            annual = npz["annual"]
        np.savez_compressed(OUT_DIR / f"{pkey}_{skey}.npz", annual=annual, monthly=stored)
        monthly[key] = ok
        scales[key]["monthly"] = _scale(m)
        nat = np.nansum(m, axis=2, dtype="float64")[[myears.index(y) for y in ok]]
        if np.all(np.abs(nat - nat.mean(axis=1, keepdims=True)) <= 1e-4 * nat.mean(axis=1, keepdims=True)):
            flat.append(key)                                 # monthly = annual / 12

    for pkey, (code, *_rest) in POLLUTANTS.items():
        parts, have = [], set()
        for grp in GROUPS:
            path = mfiles.get((code, grp))
            if path is None:
                continue
            m = read_monthly(path)
            parts.append(m)
            have.add(grp)
            subs = [s for s, v in SECTORS.items() if v[0] == grp and f"{pkey}|{s}" in layers]
            key = f"ALL_{grp}" if f"{pkey}|ALL_{grp}" in layers else (subs[0] if len(subs) == 1 else None)
            if key:
                save_monthly(pkey, key, m)
        # All sectors: only if every sector group with annual emissions has months
        if parts and {SECTORS[s][0] for s in SECTORS if f"{pkey}|{s}" in layers} <= have:
            save_monthly(pkey, TOTAL_KEY, np.sum(parts, axis=0))
        print(f"{pkey:6s} monthly: {sum(1 for k in monthly if k.startswith(pkey + '|')):2d} layers")

    for skey, (group, sname, ipcc, contents) in SECTORS.items():
        sector_meta[skey] = {"name": sname, "ipcc": ipcc, "contents": contents, "group": group, "total": False}
    for group, gname in GROUPS.items():
        subs = [s for s, v in SECTORS.items() if v[0] == group]
        sector_meta[f"ALL_{group}"] = {
            "name": f"All {gname.lower()}", "ipcc": "+".join(dict.fromkeys(c for s in subs for c in SECTORS[s][2].split("+"))),
            "contents": f"Sum of the {gname.lower()} sub-sectors available for the pollutant.",
            "group": group, "total": True}
    sector_meta[TOTAL_KEY] = dict(TOTAL_SECTOR)

    meta = {
        "_about": "Written by scripts/build_edgar_ap_grids.py from EDGAR_v81_AP/annual/Geotiff. Do not edit by hand.",
        "release": RELEASE,
        "grid": {"west": t.c, "north": t.f, "res": t.a, "rows": rows, "cols": cols,
                 "crs": "EPSG:4326 (WGS 84)", "cells": cells.tolist()},
        "years": years,
        "gases": {k: {"formula": f, "name": n, "group": POLLUTANT_GROUPS[g], "note": POLLUTANT_NOTES.get(k, ""),
                      "source_code": c}
                  for k, (c, f, n, g) in POLLUTANTS.items()},
        "groups": GROUPS,
        "sectors": {k: {**v, "order": i} for i, (k, v) in enumerate(sector_meta.items())},
        "layers": layers,
        "monthly_years": myears,
        "monthly": monthly,
        "flat_monthly": sorted(flat),
        "scales": scales,
        "national_totals": totals,
        "units": {"annual": "t {gas} per 0.1° cell per year", "monthly": "t {gas} per 0.1° cell, {month}"},
        "dropped": {"all_zero_in_ireland": dropped, "excluded_sectors": EXCLUDED_SECTORS},
        "source": {
            "dataset": "EDGAR v8.1 Global Air Pollutant Emissions",
            "credit": "European Commission JRC",
            "url": "https://edgar.jrc.ec.europa.eu/dataset_ap81",
            "resolution": "0.1° × 0.1° (≈ 11 × 7 km)",
            "coverage": "Republic of Ireland (cells whose centre lies inside the boundary)",
            "boundary": "County boundaries (AdminLevel6)" if "AdminLevel6" in boundary else boundary,
            "citation": "Crippa, M. et al. (2024). EDGAR v8.1 Global Air Pollutant Emissions. "
                        "European Commission, Joint Research Centre. https://edgar.jrc.ec.europa.eu/dataset_ap81",
            "notes": [
                "Values are tonnes of each pollutant per 0.1° cell per year.",
                "Spatial pattern is modelled from proxies; do not read single cells as facility data.",
                "Monthly values (2000–2022) exist for the sector totals and all sectors; detailed "
                "sub-sectors are annual only. Recent years are EDGAR fast-track estimates.",
                "Offshore shipping and Northern Ireland lie outside the boundary and are not shown.",
            ],
        },
    }
    (OUT_DIR / "edgar_ap_metadata.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    size = sum(p.stat().st_size for p in OUT_DIR.glob("*.npz")) / 2**20
    print(f"Wrote {len(layers)} layers ({size:.1f} MB), {len(cells)} cells, {years[0]}–{years[-1]}; "
          f"dropped {len(dropped)} all-zero layers: {', '.join(dropped)}")


if __name__ == "__main__":
    main()
