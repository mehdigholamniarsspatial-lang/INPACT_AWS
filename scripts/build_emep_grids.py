"""
Pack the EMEP/CEIP ammonia grid of the island of Ireland for the map (explorer/emep.py).

Source: ``EMEP_NH3_AllIsland/parts.npz`` (written by its build_nh3_all_island.py from the CEIP 2026 text
files): tonnes per 0.1 degree cell, with the values reported by Ireland and by the United Kingdom kept apart.

Writes data/EMEP/emep_nh3.json: grid, the cells of each boundary, and per sector the two parts of every cell.
Only 2024 is packed. Northern Ireland's part of the UK total is spread with a map that changes every few years,
so the earlier years do not make a trend there.

Usage (from the InpactAWS folder, numpy only):  python scripts/build_emep_grids.py
"""
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent / "EMEP_NH3_AllIsland" / "parts.npz"
OUT = ROOT / "data" / "EMEP" / "emep_nh3.json"
YEARS = [2024]
WEST, NORTH, RES = -10.8, 55.5, 0.1
SECTORS = {
    "total": ("total", "All sectors", "all GNFR sectors", "National total of every GNFR sector"),
    "livestock": ("livestock", "Agriculture – Livestock", "GNFR K", "Manure in animal housing and storage"),
    "soils": ("other_farming", "Agriculture – Other", "GNFR L", "Fertiliser and manure spread on soils, grazing animals and other farming"),
    "other": ("other_sectors", "Other sectors", "GNFR A–J and M", "Every sector outside agriculture: road transport, waste, industry, heating and others"),
}


def main():
    z = np.load(SRC)
    names, years = [str(n) for n in z["layers"]], [int(y) for y in z["years"]]
    data = z["data"].astype("float64")                      # year, layer, (IE, GB), row, col
    rows, cols = data.shape[-2:]
    used = data.sum(axis=(0, 1))
    roi, ni = z["roi"] | (used[0] > 0), z["ni"]
    idx = np.flatnonzero(roi | ni)
    layers, scales = {}, {}
    for key, (src, *_) in SECTORS.items():
        for y in YEARS:
            part = np.clip(data[years.index(y), names.index(src)], 0, None).reshape(2, -1)[:, idx]
            layers[f"{key}|{y}"] = {"roi": [float(f"{v:.5g}") for v in part[0]], "ni": [float(f"{v:.5g}") for v in part[1]]}
        # one colour scale for every boundary, from the all-island cells: 5th percentile of
        # non-zero cells (below it are mostly coastal cells with a sliver of land) .. maximum
        cell = np.concatenate([np.add(layers[f"{key}|{y}"]["roi"], layers[f"{key}|{y}"]["ni"]) for y in YEARS])
        pos = cell[cell > 0]
        scales[key] = {"lo": float(f"{np.percentile(pos, 5):.3g}"), "hi": float(f"{pos.max():.3g}")}
    out = {
        "grid": {"west": WEST, "north": NORTH, "res": RES, "rows": rows, "cols": cols, "cells": idx.tolist(),
                 "roi": [int(v) for v in roi.ravel()[idx]], "ni": [int(v) for v in ni.ravel()[idx]]},
        "years": YEARS,
        "gases": {"NH3": {"formula": "NH₃", "name": "Ammonia"}},
        "sectors": {k: {"name": n, "code": c, "contents": t} for k, (_, n, c, t) in SECTORS.items()},
        "layers": layers, "scales": scales, "unit": "t NH₃ per cell per year",
        "source": {"dataset": "EMEP/CEIP 2026 gridded emissions", "credit": "EMEP Centre on Emission Inventories and Projections, CC BY 4.0",
                   "url": "https://www.ceip.at/the-emep-grid/gridded-emissions", "accessed": "28 December 2026",
                   "resolution": "0.1° × 0.1° (≈ 7 × 11 km)"},
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
    print(f"{len(idx)} cells (ROI {roi.sum()}, NI {ni.sum()}), {OUT.stat().st_size / 1024:.0f} KB; scales {scales}")
    for k, v in layers.items():
        print(k, "ROI", round(sum(v["roi"]) / 1e3, 3), "NI", round(sum(v["ni"]) / 1e3, 3), "kt")


if __name__ == "__main__":
    main()
