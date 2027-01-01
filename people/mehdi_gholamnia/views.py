"""Mehdi Gholamnia's personal page: /research-team/Mehdi-Gholamnia/ (opened from the Research Team cards).

site/ is an unedited copy of the personal website (plain HTML, CSS and JS with relative links);
renew it with scripts/sync_mehdi_page.py. The INPACT bar above its header is added here.
"""
from pathlib import Path
from urllib.parse import quote

from django.http import Http404, HttpResponse, HttpResponseRedirect
from django.urls import path, re_path
from django.views.decorators.http import require_safe
from django.views.static import serve

ROOT = "/research-team/Mehdi-Gholamnia/"
SITE = Path(__file__).resolve().parent / "site"
# Fixed types: the server sends nosniff, and Windows may report .js and .webp wrongly
TYPES = {".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
         ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".pdf": "application/pdf"}

HEADER = '<header class="top">'
BAR = """<style>
.inpact-bar{background:#fff;border-bottom:1px solid #d3dce3;font-size:16px;line-height:1.3}
.inpact-bar div{display:flex;align-items:center;justify-content:space-between;gap:8px 20px;padding:6px max(5vw,18px)}
.inpact-bar img{height:40px;width:auto}
.inpact-bar span{display:flex;align-items:center;gap:14px;color:#4c5b68}
.inpact-bar a.to{display:inline-flex;align-items:center;min-height:44px;font-weight:600;color:#0b6b69;text-decoration:none;white-space:nowrap}
.inpact-bar a.to:hover{text-decoration:underline}
@media (max-width:600px){.inpact-bar small{display:none}}
@media print{.inpact-bar{display:none}}
</style>
<nav class="inpact-bar" aria-label="INPACT"><div><span><a href="/" aria-label="INPACT dashboard"><img src="/static/img/inpact-logo.jpg" alt="INPACT"></a><small>Research team</small></span><a class="to" href="/">&larr; INPACT dashboard</a></div></nav>
"""


@require_safe
def page(request, name="index.html"):
    file = SITE / name
    if not file.is_file():
        raise Http404
    html = file.read_text(encoding="utf-8").replace(HEADER, BAR + HEADER, 1)
    # the main page has one address: /research-team/Mehdi-Gholamnia/, not .../index.html
    resp = HttpResponse(html.replace('href="index.html', 'href="./'))
    resp["Cache-Control"] = "no-cache"
    return resp


@require_safe
def asset(request, name):
    kind = TYPES.get(Path(name).suffix.lower())
    if not kind:
        raise Http404
    resp = serve(request, name, document_root=SITE)      # refuses paths outside SITE; answers 304 when unchanged
    if resp.status_code == 200:
        resp["Content-Type"] = kind
    # style and scripts are checked on every visit, pictures once a day
    resp["Cache-Control"] = "no-cache" if kind.startswith("text/") else "public, max-age=86400"
    return resp


@require_safe
def moved(request, rest=""):
    """The first address (/Mehdi_Gholamnia/), other capitals and the spelling "reseach-team" lead to ROOT."""
    if request.path.startswith(ROOT):        # already the right address, but no such page
        raise Http404
    query = request.META.get("QUERY_STRING")
    return HttpResponseRedirect(ROOT + quote(rest) + ("?" + query if query else ""))


def _any_case(text):
    # Not (?i): Django's reverse() cannot read it, which breaks every {% url %} of the site
    return "".join(f"[{c.upper()}{c}]" if c.isalpha() else c for c in text)


_NAME = _any_case("mehdi") + "[-_]" + _any_case("gholamnia")
_TEAM = _any_case("resea") + "[Rr]?" + _any_case("ch-team") + "/"

urlpatterns = [
    path(ROOT[1:], page, name="mehdi_gholamnia"),
    re_path(rf"^{ROOT[1:]}(?P<name>[a-z]+\.html)$", page),
    re_path(rf"^{ROOT[1:]}(?P<name>(?:assets|css|js|papers)/.+)$", asset),
    re_path(rf"^(?:{_TEAM})?{_NAME}(?:/(?P<rest>.*))?$", moved),
]
