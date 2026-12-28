"""
Boundaries of the raster maps: Republic of Ireland, Northern Ireland, All Ireland.

Reads SHP/AllIsland.shp (26 counties + 11 Northern Ireland districts, column ``jurisdict``
ROI | NI, built by EDGAR_v81_AP/build_all_island_boundary.py next to this project) and writes
data/boundaries/map_areas.json, served by explorer/areas.py with numpy only:

    shapes   simplified outlines of ROI, NI and the whole island (lon, lat rings)
    inverse  the part of every inverse-model cell that counts for each area

How a cell counts: a cell value is the mean over the whole cell, sea included, and nearly all
of a coastal cell's emission comes from its land, so the whole cell is counted (1). A cell
crossed by the border is split by land area: Northern Ireland land / island land. Cells with
less than 0.5 % island land are left out. The split is an approximation, not something the
inversions resolve.

Usage (an environment with geopandas):  python scripts/build_map_areas.py
"""
import json
import os
import sys
from pathlib import Path

_proj = Path(sys.prefix) / "Library" / "share" / "proj"       # conda environment that is not activated
if (_proj / "proj.db").exists():
    os.environ["PROJ_LIB"] = os.environ["PROJ_DATA"] = str(_proj)

import geopandas as gpd     # noqa: E402
import numpy as np          # noqa: E402
from shapely.geometry import box  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SHP = ROOT.parent / "SHP" / "AllIsland.shp"
META = ROOT / "data" / "InverseModel" / "inverse_metadata.json"
OUT = ROOT / "data" / "boundaries" / "map_areas.json"
LAND_MIN = 0.005


def main():
    shp = gpd.read_file(SHP)
    part = {j: shp[shp["jurisdict"] == j] for j in ("ROI", "NI")}
    shapes = {}
    for key, g in (("roi", part["ROI"]), ("ni", part["NI"]), ("island", shp)):
        # a small closing in metres joins the counties and districts along their shared border
        geom = g.to_crs(2157).buffer(100).union_all().buffer(-100).simplify(300)
        geom = gpd.GeoSeries([geom], crs=2157).to_crs(4326).iloc[0]
        shapes[key] = [[[round(x, 4), round(y, 4)] for x, y in p.exterior.coords]
                       for p in getattr(geom, "geoms", [geom]) if p.area > 2e-4]

    g = json.loads(META.read_text(encoding="utf-8"))["grid"]
    cells = gpd.GeoSeries(
        [box(g["west"] + c * g["dlon"], g["north"] - (r + 1) * g["dlat"],
             g["west"] + (c + 1) * g["dlon"], g["north"] - r * g["dlat"])
         for r in range(g["rows"]) for c in range(g["cols"])], crs=4326).to_crs(6933)      # equal area
    land = {j: cells.intersection(p.to_crs(6933).union_all()).area.to_numpy() for j, p in part.items()}
    island = land["ROI"] + land["NI"]
    keep = island / cells.area.to_numpy() >= LAND_MIN
    ni = np.where(keep, land["NI"] / np.where(keep, island, 1), 0)
    OUT.write_text(json.dumps({
        "source": "Republic: 26 counties; Northern Ireland: 11 local government districts (OpenStreetMap, ODbL)",
        "shapes": shapes,
        "inverse": {"rows": g["rows"], "cols": g["cols"],
                    "island": [int(k) for k in keep], "ni": [round(float(v), 5) for v in ni]},
    }, separators=(",", ":")), encoding="utf-8", newline="\n")
    print(f"{keep.sum()} island cells, {(ni > 0).sum()} with NI land, {((ni > 0) & (ni < 1)).sum()} split; "
          f"{OUT.stat().st_size / 1024:.0f} KB; rings {({k: len(v) for k, v in shapes.items()})}")


if __name__ == "__main__":
    main()
