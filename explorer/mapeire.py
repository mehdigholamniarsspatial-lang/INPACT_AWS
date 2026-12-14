"""
MapEIre national gridded emissions (1 km, Irish Grid) for the Spatial Environmental Mapping panel.

The multiband GeoTIFFs (one per year and sector, one band per pollutant) are packed by
``scripts/build_mapeire_grids.py`` into ``data/MapEIre/<YEAR>_<SECTOR>.npz`` (the stored int16
integers of each pollutant on one 397 × 533 grid), ``mapeire_grid.npz`` (cell centres in WGS 84)
and ``mapeire_metadata.json``, so this module needs numpy only, like ``edgar`` and ``inverse``.

Values: ``value = stored × scale + offset`` with the band's own scale and offset; NoData is -32768
and |value| below half a step is exactly zero (the rule the page applies too). The layer API sends
the stored integers and lets the page decode them: a 1 km grid as integers is small once gzipped.
"""
from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Dict, Optional

import numpy as np

BASE_DIR = Path(__file__).resolve().parent.parent
MAPEIRE_DIR = BASE_DIR / "data" / "MapEIre"
METADATA_PATH = MAPEIRE_DIR / "mapeire_metadata.json"
GRID_PATH = MAPEIRE_DIR / "mapeire_grid.npz"

_META_CACHE: Dict[str, object] = {"mtime": None, "data": {}}
_LAYER_CACHE: Dict[str, np.ndarray] = {}
_CENTRES: Dict[str, np.ndarray] = {}
_LOCK = threading.Lock()
_CACHE_MAX = 48                      # decoded layers kept per worker (~0.4 MB each)


def load_metadata() -> dict:
    """Return ``mapeire_metadata.json``, re-read whenever the file changes."""
    try:
        mtime = METADATA_PATH.stat().st_mtime
    except OSError:
        return {}
    if _META_CACHE["mtime"] != mtime:
        try:
            data = json.loads(METADATA_PATH.read_text(encoding="utf-8"))
        except ValueError:
            data = {}
        _META_CACHE.update(mtime=mtime, data=data)
    return _META_CACHE["data"]  # type: ignore[return-value]


def band_info(year: str, sector: str, pollutant: str) -> Optional[dict]:
    """Scale, offset, total … of one layer, or ``None`` if the selection does not exist."""
    entry = load_metadata().get("layers", {}).get(f"{year}|{sector}")
    if not entry:
        return None
    return entry["pollutants"].get(pollutant)


def stored(year: str, sector: str, pollutant: str) -> Optional[np.ndarray]:
    """The stored int16 grid (rows × cols) of a valid selection; checked against the metadata."""
    if band_info(year, sector, pollutant) is None:
        return None
    key = f"{year}|{sector}|{pollutant}"
    with _LOCK:
        arr = _LAYER_CACHE.get(key)
    if arr is None:
        with np.load(MAPEIRE_DIR / f"{year}_{sector}.npz") as npz:
            arr = npz[pollutant]
        with _LOCK:
            if len(_LAYER_CACHE) >= _CACHE_MAX:
                _LAYER_CACHE.pop(next(iter(_LAYER_CACHE)))
            _LAYER_CACHE[key] = arr
    return arr


def values(year: str, sector: str, pollutant: str) -> Optional[np.ndarray]:
    """Decoded float64 grid (rows × cols): NaN = NoData, near-zero snapped to 0."""
    q = stored(year, sector, pollutant)
    if q is None:
        return None
    b = band_info(year, sector, pollutant)
    nodata = load_metadata()["grid"]["nodata"]
    v = np.where(q == nodata, np.nan, q.astype("float64") * b["scale"] + b["offset"])
    v[np.abs(v) < b["scale"] / 2] = 0.0
    return v


def centres() -> Dict[str, np.ndarray]:
    """``lat`` / ``lng`` (rows × cols, float64) of every cell centre and the ``valid`` mask."""
    with _LOCK:
        if not _CENTRES:
            with np.load(GRID_PATH) as npz:
                _CENTRES.update(lat=npz["lat"].astype("float64"), lng=npz["lng"].astype("float64"),
                                valid=npz["valid"])
        return dict(_CENTRES)


def cell_at(lat: float, lng: float) -> Optional[int]:
    """Flat index of the 1 km cell containing (lat, lng), or ``None`` outside the grid.

    The cell whose centre is nearest in a local metric frame; a point farther than ~0.72 km from
    every centre on either axis (the half cell plus the grid's rotation) is outside the grid."""
    c = centres()
    k = np.cos(np.radians(lat))
    dx = (c["lng"] - lng) * k * 111.32
    dy = (c["lat"] - lat) * 111.32
    d = dx * dx + dy * dy
    i = int(np.argmin(d))
    if max(abs(dx.flat[i]), abs(dy.flat[i])) > 0.72:
        return None
    return i


def layer(year: str, sector: str, pollutant: str) -> Optional[dict]:
    """
    The stored integers and everything needed to decode and colour them, or ``None`` if the
    selection is not valid. Inputs are checked against the metadata, never used to build a path.
    """
    if sector == TOTAL:
        return total_layer(year, pollutant)
    meta = load_metadata()
    b = band_info(year, sector, pollutant)
    if b is None or sector not in meta.get("sectors", {}) or pollutant not in meta.get("pollutants", {}):
        return None
    q = stored(year, sector, pollutant)
    p = meta["pollutants"][pollutant]
    return {
        "q": q.ravel().tolist(),
        "nodata": meta["grid"]["nodata"],
        "scale": b["scale"], "offset": b["offset"],
        "unit": p["unit"], "unit_long": p["unit_long"],
        "total": b["total"], "min": b["min"], "max": b["max"],
        "nonzero_cells": b["nonzero"], "cells": b["cells"],
        "all_zero": b["nonzero"] == 0,
        "colour": meta["scales"].get(f"{sector}|{pollutant}"),
    }


# ---------------------------------------------------------------------------
# National total (sector "TOTAL"): the sum of the national GNFR sectors A–L, as in the national
# inventory reported under the Air Convention. The memo items (O aviation cruise, P international
# shipping) and LULUCF are not added. Used by the Air Quality view's pollutant map.
# ---------------------------------------------------------------------------
TOTAL = "TOTAL"
_TOTAL_CACHE: Dict[str, np.ndarray] = {}
_TOTAL_SCALE: Dict[str, Optional[dict]] = {}


def national_sectors() -> list:
    """Sector keys of GNFR A–L (the national total), in metadata order."""
    out = []
    for key, s in load_metadata().get("sectors", {}).items():
        code = str(s.get("code", ""))
        if code.startswith("GNFR ") and code[5:] in tuple("ABCDEFGHIJKL"):
            out.append(key)
    return out


def total_values(year: str, pollutant: str) -> Optional[np.ndarray]:
    """Decoded national-total grid (rows × cols) of a pollutant: NaN where every sector is NoData."""
    sectors = [s for s in national_sectors() if band_info(year, s, pollutant) is not None]
    if not sectors:
        return None
    key = f"{year}|{pollutant}|{_META_CACHE['mtime']}"
    with _LOCK:
        arr = _TOTAL_CACHE.get(key)
    if arr is None:
        acc, seen = None, None
        for s in sectors:
            v = values(year, s, pollutant)
            ok = np.isfinite(v)
            acc = np.where(ok, v, 0.0) if acc is None else acc + np.where(ok, v, 0.0)
            seen = ok if seen is None else (seen | ok)
        arr = np.where(seen, acc, np.nan)
        with _LOCK:
            if len(_TOTAL_CACHE) >= 24:
                _TOTAL_CACHE.pop(next(iter(_TOTAL_CACHE)))
            _TOTAL_CACHE[key] = arr
    return arr


def total_scale(pollutant: str) -> Optional[dict]:
    """Log colour scale of the national total, fixed over every year (the rule of build_mapeire_grids.py)."""
    key = f"{pollutant}|{_META_CACHE['mtime']}"
    if key not in _TOTAL_SCALE:
        parts = []
        for y in load_metadata().get("years", []):
            v = total_values(str(y), pollutant)
            if v is not None:
                parts.append(v[np.isfinite(v) & (v > 0)])
        pos = np.concatenate(parts) if parts else np.array([])
        if not pos.size:
            _TOTAL_SCALE[key] = None
        else:
            hi = float(np.percentile(pos, 99.5)) if pos.size > 200 else float(pos.max())
            lo = max(float(np.percentile(pos, 1)), hi * 1e-5)
            _TOTAL_SCALE[key] = {"kind": "log", "lo": min(lo, hi), "hi": hi}
    return _TOTAL_SCALE[key]


def national_availability() -> dict:
    """{year: {pollutant: {"total", "sectors"}}} for national totals with emissions (from the metadata only)."""
    meta, out = load_metadata(), {}
    for y in meta.get("years", []):
        for s in national_sectors():
            entry = meta.get("layers", {}).get(f"{y}|{s}")
            if not entry:
                continue
            for code, p in entry["pollutants"].items():
                if p.get("nonzero"):
                    t = out.setdefault(str(y), {}).setdefault(code, {"total": 0.0, "sectors": 0})
                    t["total"] += p["total"]
                    t["sectors"] += 1
    return out


def total_layer(year: str, pollutant: str) -> Optional[dict]:
    """The national-total layer as decoded values (4 significant digits; null = NoData)."""
    meta = load_metadata()
    if pollutant not in meta.get("pollutants", {}):
        return None
    v = total_values(year, pollutant)
    if v is None:
        return None
    p = meta["pollutants"][pollutant]
    flat = v.ravel()
    finite = np.isfinite(flat)
    pos = flat[finite & (flat > 0)]
    return {
        "v": [float(f"{x:.4g}") if ok else None for x, ok in zip(flat.tolist(), finite.tolist())],
        "unit": p["unit"], "unit_long": p["unit_long"],
        "total": float(np.nansum(flat)), "min": float(pos.min()) if pos.size else 0.0,
        "max": float(pos.max()) if pos.size else 0.0,
        "nonzero_cells": int(pos.size), "cells": int(finite.sum()),
        "all_zero": not pos.size,
        "colour": total_scale(pollutant),
        "sectors": [s for s in national_sectors() if band_info(year, s, pollutant) is not None],
    }


def catalog() -> dict:
    """Everything the page needs to build the MapEIre dropdowns, draw the grid and label the layers."""
    meta = load_metadata()
    if not meta:
        return {}
    avail = {}
    for key, entry in meta["layers"].items():
        year, sector = key.split("|")
        avail.setdefault(year, {})[sector] = {
            code: {"nonzero": p["nonzero"], "total": p["total"]} for code, p in entry["pollutants"].items()}
    # The data version (the metadata file's modification time): the page adds it to every layer URL,
    # so a rebuilt dataset is never served from a browser cache of the old one
    version = str(int(_META_CACHE["mtime"] or 0))
    return {k: meta[k] for k in ("grid", "years", "sectors", "pollutants", "groups", "scales", "source") if k in meta} \
        | {"layers": avail, "version": version, "national": national_availability(),
           "national_sectors": national_sectors()}
