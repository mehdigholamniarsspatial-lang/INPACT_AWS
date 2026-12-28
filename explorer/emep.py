"""
EMEP/CEIP gridded ammonia for the Spatial Mapping panel: 0.1 degree, whole island of Ireland, 2024.

Ireland and the United Kingdom report their own emissions, so a cell on the border has two parts. The Republic
map uses Ireland's part, the Northern Ireland map the UK's, and All Ireland their sum: the two totals add up
exactly. ``scripts/build_emep_grids.py`` writes the data file.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Optional

import numpy as np

from . import areas

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "EMEP" / "emep_nh3.json"


@lru_cache(maxsize=1)
def load() -> dict:
    try:
        return json.loads(DATA_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def catalog() -> dict:
    """Grid, years, sectors and credits (everything but the cell values)."""
    return {k: v for k, v in load().items() if k != "layers"}


def layer(gas: str, sector: str, year: str, area: str = "") -> Optional[dict]:
    """Cell values in the order of ``grid.cells`` (``None`` outside the boundary), or ``None`` if not valid."""
    d = load()
    if not d or gas not in d["gases"] or not areas.has("emep", area):
        return None
    parts = d["layers"].get(f"{sector}|{year}")
    if parts is None:
        return None
    a = areas.key(area)
    in_roi, in_ni = (np.asarray(d["grid"][k], dtype=bool) for k in ("roi", "ni"))
    roi, ni = np.asarray(parts["roi"]), np.asarray(parts["ni"])
    values, inside = {"roi": (roi, in_roi), "ni": (ni, in_ni), "island": (roi + ni, in_roi | in_ni)}[a]
    shown = values[inside]
    return {
        "values": [float(f"{v:.5g}") if k else None for v, k in zip(values.tolist(), inside.tolist())],
        "area": "" if a == areas.DEFAULT else a,
        "unit": d["unit"], "scale": d["scales"][sector],
        "total": float(shown.sum()), "cells": int(inside.sum()), "nonzero_cells": int((shown > 0).sum()),
        **({"area_split": {"roi": float(roi.sum()), "ni": float(ni.sum())}} if a == "island" else {}),
    }
