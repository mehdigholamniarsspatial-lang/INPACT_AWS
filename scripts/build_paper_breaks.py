"""Build explorer/static/explorer/trend/paper-breaks.json from the sector break workbook.

The workbook ("Ireland all sector break point estimation.xlsx") holds the 408 rows for Ireland of
"all_structural_breaks.csv" (Tebecis and Crespo Cuaresma, 2024, Zenodo, version 3,
doi:10.5281/zenodo.14223997, CC BY 4.0), described in Tebecis and Crespo Cuaresma (2025),
Scientific Data 12:42, doi:10.1038/s41597-024-04321-w. It lists structural breaks
detected in Ireland's emissions for each gas and IPCC sector, for two comparison samples
(EU15, OECD) and three significance levels (0.05, 0.01, 0.001). Its sectors follow the
IPCC classification that the GCCMPD uses to link policies to sectoral emissions
(Wu et al., 2024, Scientific Data 11:580).

This script re-keys every row by the gas and sector names of the Trend Analysis tab, so the
tab can offer the breaks of the selected series next to Auto-detect and label each
breakpoint line with the workbook's "sector description".

    python scripts/build_paper_breaks.py "<path to the workbook>"
"""
import json
import sys
from pathlib import Path

import pandas as pd

OUT = Path(__file__).resolve().parent.parent / "explorer" / "static" / "explorer" / "trend" / "paper-breaks.json"

# workbook gas -> (Trend gas, label shown when it differs from the Trend gas)
GAS = {
    "all_ghg": ("Total GHG", None),
    "co2": ("CO₂", None),
    "ch4": ("CH₄", None),
    "n2o": ("N₂O", None),
    "fgas": ("Total GHG", "F-gases"),   # the Trend tab has no F-gas series; shown under Total GHG
}

# IPCC code -> Trend sector. Codes with no matching Trend series are left out (listed below).
SECTOR = {
    "1.A.1.a": "Public electricity and heat production",
    "1.A.1.bc": "Petroleum refining",
    "1.A.2": "Manufacturing Combustion",
    "1.A.3.a": "Domestic aviation",
    "1.A.3.b_noRES": "Road transportation",
    "1.A.3.d": "Domestic navigation",
    "1.A.3.e": "Other transportation",
    "1.A.4": "Residential",
    "1.B.1": "Fugitive emissions",
    "1.B.2": "Fugitive emissions",
    "2.A.3": "Mineral industry",
    "2.B": "Chemical industry",
    "2.C": "Metal industry",
    "2.D": "Non-energy products from fuels and solvent use",
    "2.E": "F-Gases",
    "2.F": "F-Gases",
    "2.G": "Other product manufacture and use",
    "3.A.1": "Enteric fermentation",
    "3.A.2": "Manure management",
    "3.C.2": "Liming",
    "3.C.4": "Agricultural soils",
    "3.C.5": "Agricultural soils",
    "3.C.6": "Manure management",
    "4.A": "Landfills",
    "4.B": "Biological treatment of solid waste",
    "4.C": "Incineration and open burning of waste",
    "4.D": "Wastewater treatment and discharge",
}
UNMATCHED = {"1.A.5": "Non-specified", "3.C.1": "Biomass burning", "5.A": "Indirect N2O - nitrogen"}


def num(v):
    try:
        return round(float(v), 4)
    except (TypeError, ValueError):
        return None


def main(path):
    df = pd.read_excel(path)
    df = df[df["country code"] == "IE"]
    out, skipped = {}, {}
    for r in df.itertuples(index=False):
        code = getattr(r, "_2")                       # "IPCC code"
        gas, gas_label = GAS[r.gas]
        sector = SECTOR.get(code)
        if sector is None:
            skipped[code] = skipped.get(code, 0) + 1
            continue
        pv = str(getattr(r, "_12")).strip()           # "p-value", e.g. "<0.001" or "0.001"
        out.setdefault(gas, {}).setdefault(sector, []).append({
            "year": int(r.year),
            "code": code.replace("_noRES", ""),
            "desc": " ".join(str(getattr(r, "_4")).split()),   # "sector description"
            "group": getattr(r, "_3"),                          # "sector group"
            "sample": r.sample,
            "level": num(getattr(r, "_5")),                     # "target p-value"
            "coef": num(r.coef), "se": num(getattr(r, "_10")), "t": num(getattr(r, "_11")),
            "p": pv, "dir": getattr(r, "_13"),
            **({"gas": gas_label} if gas_label else {}),
        })
    for g in out.values():
        for lst in g.values():
            lst.sort(key=lambda b: (b["sample"], b["level"], b["year"], b["code"]))
    doc = {
        "source": "Tebecis, T. and Crespo Cuaresma, J. (2025). A dataset of structural breaks in greenhouse gas "
                  "emissions for climate policy evaluation. Scientific Data 12:42, doi:10.1038/s41597-024-04321-w. "
                  "Data: Zenodo, version 3, doi:10.5281/zenodo.14223997",
        "licence": "CC BY 4.0",
        "changes": "Rows for Ireland only, matched to the sector names of the Trend Analysis tab; "
                   "rows with no matching sector are left out",
        "samples": sorted(df["sample"].unique().tolist()),
        "levels": sorted(float(v) for v in df["target p-value"].unique()),
        "breaks": out,
    }
    OUT.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    n = sum(len(l) for g in out.values() for l in g.values())
    print(f"wrote {OUT} ({n} breaks); not matched to a Trend sector: {skipped}")


if __name__ == "__main__":
    main(sys.argv[1])
