"""
Boundary of the raster maps: Republic of Ireland (default), Northern Ireland or All Ireland.

``AVAILABLE`` says which areas each raster dataset covers; the page offers only those, and gives
the reason when a chosen area is lost. The outlines and each inverse-model cell's part in an area come from
data/boundaries/map_areas.json (scripts/build_map_areas.py). The Republic has no weights here: the
inverse model then keeps the modellers' own Ireland attribution area and national totals.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Optional

import numpy as np

AREAS_PATH = Path(__file__).resolve().parent.parent / "data" / "boundaries" / "map_areas.json"
DEFAULT = "roi"
NAMES = {"roi": "Republic of Ireland", "ni": "Northern Ireland", "island": "All Ireland"}

# dataset -> the areas it covers, and why the others are not offered
AVAILABLE = {
    "inverse": {"areas": ["roi", "ni", "island"], "reason": ""},
    "emep": {"areas": ["roi", "ni", "island"], "reason": ""},
    "edgar": {"areas": ["roi"], "reason": "EDGAR: Northern Ireland data not yet added"},
    "mapeire": {"areas": ["roi"], "reason": "MapEIre covers the Republic of Ireland only"},
}


@lru_cache(maxsize=1)
def _data() -> dict:
    try:
        return json.loads(AREAS_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def key(area: Optional[str]) -> str:
    """The area of a query: empty means the Republic."""
    return area or DEFAULT


def has(dataset: str, area: Optional[str]) -> bool:
    a = key(area)
    return a in AVAILABLE.get(dataset, {}).get("areas", ()) and (a == DEFAULT or bool(_data()))


def inverse_weights(area: Optional[str]) -> Optional[np.ndarray]:
    """Part of each inverse-model cell that counts for ``area`` (0 outside it); ``None`` for the Republic."""
    a = key(area)
    if a == DEFAULT:
        return None
    return np.asarray(_data()["inverse"][a], dtype="float64")


def catalog() -> dict:
    d = _data()
    return {"names": NAMES, "default": DEFAULT, "shapes": d.get("shapes", {}), "source": d.get("source", ""),
            "ni_share": d.get("inverse", {}).get("ni", []),
            "datasets": {ds: {**v, "areas": [a for a in v["areas"] if has(ds, a)]} for ds, v in AVAILABLE.items()}}
