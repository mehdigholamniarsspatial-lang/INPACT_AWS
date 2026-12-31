"""A simple step-by-step guide to the agriculture policy paper: /publication/agriculture_policy_guide/

The page is index.html + guide.css + guide.js in this folder. Every address below needs the same
password cookie as the other publication pages (gate.py), so nothing is served from /static/.

Numbers for the graphs, calculators and data files come from the dashboard's own data folder.
The supplementary tables and figures are NOT in Git. They are read from PUBLICATION_GUIDE_DIR
(default: manuscript_private/guide_content next to the repository). Without that folder the page
still opens, but the explorer lists the data files only.
"""
import csv
import io
import json
import math
import os
import re
from functools import lru_cache, wraps
from pathlib import Path

from django.conf import settings
from django.http import Http404, HttpResponse, JsonResponse
from django.urls import path
from django.views.decorators.http import require_GET

from publication import gate

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "agriculture_policy" / "dashboard" / "data"
PRIVATE = Path(os.environ.get("PUBLICATION_GUIDE_DIR", "").strip()
               or Path(settings.BASE_DIR).parent / "manuscript_private" / "guide_content")
ASSETS = {"guide.css": "text/css; charset=utf-8", "guide.js": "text/javascript; charset=utf-8"}

CATEGORIES = {"Animal digestion": ["enteric_kt"], "Manure storage": ["manure_kt"], "Soils and fertiliser": ["soils_kt"],
              "Lime and urea": ["liming_kt", "urea_kt"]}
# Primary objective of each mitigation-related policy (Supplementary Tables S1.9b and S4.2)
OBJECTIVES = {"Water quality": ["M02", "M03", "M09"], "Nature and landscape": ["M01", "M04", "M07", "M10"],
              "Market assurance": ["M06", "M11"], "Climate": ["M05", "M08"]}
FACTORS = ["activity", "productivity", "intensity", "other"]


@lru_cache(maxsize=None)
def _results():
    return json.loads((DATA / "results.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=None)
def _items():
    f = PRIVATE / "items.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else []


def _scores():
    """{policy id: score in every year}, for the policies and the strategy and target signals."""
    r = _results()
    return {k: v for s in "PGMT" for k, v in r["score" + s]["cols"].items()}


def _by_year(text):
    """'2015:0.75;2016-2024:1' -> {year: value}"""
    out = {}
    for part in str(text).split(";"):
        years, value = part.split(":")
        a, _, b = years.partition("-")
        out.update({y: float(value) for y in range(int(a), int(b or a) + 1)})
    return out


def _policy_sources():
    """data_sources.json with the policy rows as in the final codebook; the placeholder second scoring is left out."""
    text = {34: ("P (P01–P05) and G (G01–G03)", "Growth policies and growth strategies: implementation, coverage, eligibility and force, "
                 "scored from legal and programme documents", "Supplementary Material S1"),
            36: ("M (M01–M11) and T (T01)", "Mitigation-related policies and the emissions-target framework, scored with the same rules",
                 "Supplementary Material S1")}
    rows = []
    for i in json.loads((DATA / "data_sources.json").read_text(encoding="utf-8"))["items"]:
        if i["id"] == 35 or not i["used"]:
            continue
        i = dict(i)
        if i["id"] in text:
            i["parameter"], i["description"], i["dataset"] = text[i["id"]]
            i["provider"] = "Author"
        rows.append({k: i.get(k) or "" for k in ("group", "parameter", "description", "unit", "years", "dataset", "provider", "docs")})
    return rows


def _panel_rows():
    with open(DATA / "ireland_agri_panel_1990_2024.csv", encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh))


def _score_rows():
    r = _results()
    scores = _scores()
    out = []
    for c in r["codebook"]:
        if c["policy_id"] not in scores:
            continue
        impl, elig = _by_year(c["implementation"]), _by_year(c["eligibility"])
        for y, x in zip(r["scoreP"]["years"], scores[c["policy_id"]]):
            active = y in impl
            out.append({"year": y, "policy_id": c["policy_id"], "policy": c["name"], "group": c["policy_id"][0],
                        "implementation_I": impl.get(y, 0), "coverage_s": c["coverage_share"] if active else "",
                        "eligibility_e": elig.get(y, "") if active else "", "force_B": c["bindingness"] if active else "",
                        "content_weight_w": c["content_weight"] if active else "", "score_x": round(x, 6)})
    return out


DATASETS = {
    "annual_panel": (_panel_rows, "Annual data for Ireland, 1990–2024", "Data",
                     "One row per year: emissions, animals, milk, nitrogen, prices and the policy indices. Empty cells are missing years; nothing was filled in."),
    "policy_scores": (_score_rows, "Policy scores by year, 1990–2024", "Policies",
                      "One row per policy and year, with the parts of each score and the result."),
    "regional_livestock": (lambda: _results()["regional"], "Livestock by region, 1991–2024", "Regions",
                           "Cows, cattle, sheep and livestock units for five regions. Regional emissions are estimates made from national averages, not measurements."),
    "data_sources": (_policy_sources, "List of data sources", "Data",
                     "Where each series comes from, with links to the providers."),
}


def _trend_fits(r):
    """The segmented trends of Supplementary Equation S4.3, refitted for the stored break years of 0 to 4 breaks."""
    y = [math.log(v) for v in r["panel"]["cols"]["crf3_kt"]]
    out = []
    for m in r["bp"]:
        breaks = json.loads(m["break_years"])
        cuts = [0] + [b - 1990 for b in breaks] + [len(y)]
        fit, slopes = [], []
        for a, b in zip(cuts, cuts[1:]):
            mx, my = (a + b - 1) / 2, sum(y[a:b]) / (b - a)
            s = sum((t - mx) * (y[t] - my) for t in range(a, b)) / sum((t - mx) ** 2 for t in range(a, b))
            fit += [math.exp(my + s * (t - mx)) for t in range(a, b)]
            slopes.append((math.exp(s) - 1) * 100)
        out.append({"breaks": breaks, "bic": m["BIC"], "fit": fit, "slopes": slopes})
    return out


@lru_cache(maxsize=None)
def _page_data():
    r = _results()
    c, k = r["panel"]["cols"], r["key"]
    scores = _scores()
    n = len(r["panel"]["years"])
    annual = {}
    for e in r["lmdi_annual"]:
        annual.setdefault(e["year"], dict.fromkeys(FACTORS, 0.0))[e["factor"]] += e["effect"]
    names = ["A", "B", "C", "D", "E"]
    policies = []
    for p in r["codebook"]:
        i = p["policy_id"]
        if i not in scores:
            continue
        rng = re.findall(r"[\d.]+", str(p.get("eligibility_range") or ""))
        policies.append({
            "id": i, "name": p["name"], "start": p["start"], "end": p["end"], "s": p["coverage_share"], "B": p["bindingness"],
            "w": p["content_weight"], "I": _by_year(p["implementation"]), "e": _by_year(p["eligibility"]),
            "eRange": [float(x) for x in rng] if len(rng) == 2 else None, "x": scores[i],
            "objective": next((o for o, ids in OBJECTIVES.items() if i in ids), None)})
    items = [dict(i) for i in _items()]
    for key, (_, title, topic, plain) in DATASETS.items():
        items.append({"id": "data-" + key, "label": "Data file", "kind": "data", "title": title, "source": "Data files", "topic": topic,
                      "plain": plain, "file": key})
    return {
        "years": r["panel"]["years"], "total": c["crf3_kt"],
        "sources": {name: [sum(c[x][j] for x in cols) for j in range(n)] for name, cols in CATEGORIES.items()},
        "P": c["P"], "M": c["M"],
        "objectives": {o: [sum(scores[i][j] for i in ids) for j in range(n)] for o, ids in OBJECTIVES.items()},
        "phases": [dict(p, id=names[j], name=p["phase"][3:]) for j, p in enumerate(r["lmdi_phase"])],
        "annual": [dict(v, year=y) for y, v in sorted(annual.items())],
        "breaks": k["breaks"]["break_years"], "slopes": k["breaks"]["segment_slopes_pct"],
        "gases": {"Methane": c["crf3_ch4_kt"], "Nitrous oxide": c["crf3_n2o_kt"], "Carbon dioxide": c["crf3_co2_kt"]},
        "fits": _trend_fits(r), "herd": c["dairy_cows"], "milk": c["milk_mlitres"], "dairy": c["dairy_kt"],
        "model": r["ardl_fit"], "runs": [[x["variant"], x["theta_P"], x["theta_M"]] for x in r["robust"]],
        "power": [[x["theta_abs"], x["power_size_adjusted"]] for x in r["power"] if x["index"] == "M"],
        "dM": k["policy"]["M_2024"] - k["policy"]["M_2000"],
        "policies": policies, "items": items, "complete": bool(_items()),
    }


def protected(view):
    @wraps(view)
    def inner(request, *args, **kwargs):
        if not gate.token_ok(request.COOKIES.get(gate.COOKIE)):
            return gate._private(HttpResponse(gate.LOGIN_PAGE, status=403))
        return gate._private(view(request, *args, **kwargs))
    return require_GET(inner)


@protected
def page(request):
    return HttpResponse((HERE / "index.html").read_text(encoding="utf-8"))


@protected
def asset(request, name):
    if name not in ASSETS:
        raise Http404
    return HttpResponse((HERE / name).read_bytes(), content_type=ASSETS[name])


@protected
def data(request):
    return JsonResponse(_page_data())


def _known(item_id):
    """Only ids of the list are opened, so an address can never point to another file."""
    item = next((i for i in _items() if i["id"] == item_id), None)
    if item is None:
        raise Http404
    return item, json.loads((PRIVATE / "items" / f"{item_id}.json").read_text(encoding="utf-8"))


@protected
def item(request, item_id):
    return JsonResponse(_known(item_id)[1])


def _csv(rows, name):
    out = io.StringIO()
    csv.writer(out, lineterminator="\r\n").writerows(rows)
    resp = HttpResponse("\ufeff" + out.getvalue(), content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = f'attachment; filename="{name}.csv"'
    return resp


@protected
def item_csv(request, item_id):
    meta, body = _known(item_id)
    if "rows" not in body:
        raise Http404
    return _csv([[f"{meta['label']}. {meta['title']}"]] + body["rows"], item_id)


@protected
def image(request, item_id):
    _, body = _known(item_id)
    if "img" not in body:
        raise Http404
    resp = HttpResponse((PRIVATE / "img" / body["img"]).read_bytes(), content_type="image/png")
    if "download" in request.GET:
        resp["Content-Disposition"] = f'attachment; filename="{item_id}.png"'
    return resp


@protected
def dataset(request, name):
    if name not in DATASETS:
        raise Http404
    rows = DATASETS[name][0]()
    head = list(rows[0])
    return _csv([head] + [["" if r[h] is None else r[h] for h in head] for r in rows], name)


urlpatterns = [
    path("", page, name="publication_guide"),
    path("data.json", data),
    path("item/<slug:item_id>.json", item),
    path("item/<slug:item_id>.csv", item_csv),
    path("item/<slug:item_id>.png", image),
    path("data/<slug:name>.csv", dataset),
    path("<str:name>", asset),
]
