"""The Publications page and the password for everything under /publication/.

Nothing in the INPACT Explorer links to this page for now; it opens at its address.

The password is PUBLICATION_GATE_CODE in the environment (/etc/inpact/inpact.env on the server),
never in Git; while it is unset nothing can be opened. A correct password is exchanged at
/publication/gate/ for a signed cookie (HttpOnly, valid GATE_HOURS). Changing the password
ends every access given with the old one.

    /publication/        one box per publication; without the cookie, LOGIN_PAGE instead
    /publication/gate/   POST {"code": "..."} sets the cookie
    /publication/<name>/ a dashboard (mount.py); without the cookie, LOGIN_PAGE instead
    /publication/agriculture_policy_guide/ the simple guide (agriculture_policy_guide/views.py), same rule
"""
import hashlib
import hmac
import json
import os
import time
from http.cookies import CookieError, SimpleCookie

from django.core import signing
from django.http import HttpResponse, JsonResponse
from django.urls import include, path
from django.utils.html import format_html_join
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

COOKIE, GATE_HOURS = "inpact_publication", 12
FAIL_MAX, FAIL_WINDOW = 8, 900
_fails = {}                        # client address -> recent wrong-password times (per worker)

# The boxes of the Publications page, newest first
PUBLICATIONS = [
    {
        "url": "/publication/agriculture_policy/",
        "tag": "Agriculture policy",
        "title": "Growth incentives and mitigation instruments in Irish agriculture, 1990–2024",
        "text": "How policies that support production and policies that reduce emissions developed "
                "side by side, and how agricultural emissions changed.",
        "date": "December 2026",
    },
    {
        "url": "/publication/agriculture_policy_guide/",
        "tag": "Simple guide",
        "title": "Farm policy and emissions in Ireland: a simple guide",
        "text": "The same study in six short steps, in plain language, with graphs, calculators and all the data.",
        "date": "December 2026",
    },
]


def _code():
    return os.environ.get("PUBLICATION_GATE_CODE", "").strip()


def _salt():
    # tied to the password, so that a new password makes the old cookies invalid
    return "inpact.publication.gate." + hashlib.sha256(_code().encode("utf-8")).hexdigest()


def token_ok(token):
    if not token or not _code():
        return False
    try:
        return signing.loads(token, salt=_salt(), max_age=GATE_HOURS * 3600) == {"publication": True}
    except signing.BadSignature:
        return False


def environ_ok(environ):
    """The same check for a raw WSGI request (mount.py)."""
    try:
        cookie = SimpleCookie(environ.get("HTTP_COOKIE", "")).get(COOKIE)
    except CookieError:
        return False
    return bool(cookie) and token_ok(cookie.value)


def _private(resp):
    resp["Cache-Control"] = "no-store"
    resp["X-Robots-Tag"] = "noindex, nofollow"
    return resp


def _json(data, status=200):
    return _private(JsonResponse(data, status=status))


@csrf_exempt
@require_POST
def gate(request):
    try:
        data = json.loads(request.body.decode("utf-8")) if len(request.body) <= 2048 else None
    except ValueError:
        data = None
    if not isinstance(data, dict):
        return _json({"ok": False, "detail": "Could not read the request."}, 400)
    # X-Real-IP is set by nginx and overwrites anything the client sends
    addr = request.META.get("HTTP_X_REAL_IP", "").strip() or request.META.get("REMOTE_ADDR", "") or "?"
    now = time.time()
    fails = [t for t in _fails.get(addr, []) if now - t < FAIL_WINDOW]
    if len(fails) >= FAIL_MAX:
        return _json({"ok": False, "detail": "Too many attempts. Please wait 15 minutes and try again."}, 429)
    given, expected = str(data.get("code") or "").strip(), _code()
    if not expected or not hmac.compare_digest(given.encode("utf-8"), expected.encode("utf-8")):
        _fails[addr] = fails + [now]
        time.sleep(0.6)                                       # slows down guessing
        return _json({"ok": False, "detail": "This password is not correct."}, 403)
    _fails.pop(addr, None)
    resp = _json({"ok": True})
    resp.set_cookie(COOKIE, signing.dumps({"publication": True}, salt=_salt()), max_age=GATE_HOURS * 3600,
                    path="/publication/", httponly=True, secure=request.is_secure(), samesite="Lax")
    return resp


@require_GET
def index(request):
    if not token_ok(request.COOKIES.get(COOKIE)):
        return _private(HttpResponse(LOGIN_PAGE, status=403))
    boxes = format_html_join("", BOX, PUBLICATIONS)
    return _private(HttpResponse(LIST_PAGE.replace("<!--BOXES-->", boxes)))


urlpatterns = [
    path("", index, name="publication_index"),
    path("gate/", gate, name="publication_gate"),
    path("agriculture_policy_guide/", include("publication.agriculture_policy_guide.views")),
]

BOX = """<a class="card" href="{url}">
<span class="pic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21V10M12 13c0-4 2.5-6.5 7.5-6.5 0 5-2.5 7-7.5 7M12 16c0-3.5-2-5.5-6.5-5.5 0 4.300 2.200 6 6.5 6M7 21h10"/></svg></span>
<span class="body"><span class="meta"><b>{tag}</b><span>{date}</span></span>
<strong>{title}</strong><span class="text">{text}</span><span class="open">Open &rarr;</span></span></a>"""

LIST_PAGE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>INPACT publications</title>
<link rel="icon" href="/static/img/favicon.ico?v=3">
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;color:#1C2B3A;background:#F1F7F4;font:16px/1.5 "Source Sans 3","Segoe UI",system-ui,sans-serif}
header{background:linear-gradient(100deg,#0A2038,#0D5C63 70%,#0A6A4B)}
.in{max-width:1160px;margin:0 auto;padding:1rem 1.25rem}
header .in{display:flex;align-items:center;justify-content:space-between;gap:1rem}
header img{height:52px;display:block;background:#fff;border-radius:10px;padding:4px 8px}
header a.back{color:#fff;font-weight:600;font-size:.95rem}
main{padding-top:2rem!important;padding-bottom:3rem!important}
h1{font-size:1.7rem;line-height:1.2;margin:0 0 .3rem;color:#16324F}
main>p{margin:0 0 1.5rem;color:#51606F}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr));gap:1.1rem}
.card{display:flex;flex-direction:column;background:#fff;border:1px solid #DCE5EA;border-radius:14px;overflow:hidden;color:inherit;text-decoration:none;
  box-shadow:0 3px 12px rgba(16,40,64,.07);transition:transform .2s,box-shadow .2s,border-color .2s}
.card:hover{transform:translateY(-3px);border-color:#0B7876;box-shadow:0 12px 26px rgba(16,40,64,.15)}
a:focus-visible{outline:3px solid #E8A33D;outline-offset:2px}
.pic{height:108px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,#0A6A4B,#0D5C63 60%,#113A5C)}
.pic svg{width:58px;height:58px}
.body{display:flex;flex-direction:column;flex:1;padding:.9rem 1rem 1rem}
.meta{display:flex;justify-content:space-between;gap:.5rem;font-size:.8rem;color:#51606F}
.meta b,.open{color:#0B6B69}
.card strong{font-size:1.05rem;line-height:1.3;color:#16324F;margin:.4rem 0}
.text{font-size:.9rem;line-height:1.45;color:#51606F;margin-bottom:.8rem}
.open{margin-top:auto;font-size:.9rem;font-weight:700}
@media (prefers-reduced-motion:reduce){.card{transition:none}.card:hover{transform:none}}
</style></head><body>
<header><div class="in"><img src="/static/img/inpact-logo.jpg" alt="INPACT"><a class="back" href="/">INPACT dashboard</a></div></header>
<main class="in"><h1>Publications</h1><p>Interactive dashboards that accompany the INPACT papers.</p>
<div class="grid"><!--BOXES--></div></main></body></html>
"""

# Shown at any /publication/ address until the password is given; then the page reloads itself
LOGIN_PAGE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>INPACT publications</title>
<link rel="icon" href="/static/img/favicon.ico?v=3">
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1rem;color:#1C2B3A;
  font:16px/1.5 "Source Sans 3","Segoe UI",system-ui,sans-serif;background:linear-gradient(160deg,#0A2038,#0D5C63 70%,#0A6A4B)}
main{background:#fff;border-radius:16px;padding:1.8rem;width:100%;max-width:440px;box-shadow:0 20px 50px rgba(4,18,34,.35)}
img{height:56px;display:block;margin-bottom:1rem}
h1{font-size:1.3rem;margin:0 0 .3rem;color:#16324F}
p{margin:0 0 1rem;color:#5C6B7A}
label{display:block;font-weight:700;font-size:.9rem;margin-bottom:.3rem}
form div{display:flex;gap:.5rem}
input{flex:1;min-width:0;font:inherit;padding:.5rem .75rem;border:1px solid #B9C6D2;border-radius:9px}
button{font:inherit;font-weight:700;color:#fff;background:#0B7876;border:0;border-radius:9px;padding:.5rem 1.2rem;cursor:pointer}
button:hover{background:#096765}button:disabled{opacity:.6}
input:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid #E8A33D;outline-offset:2px}
#msg{min-height:1.5em;margin:.5rem 0;color:#B3261E;font-size:.92rem}
a{color:#0B7876;font-size:.92rem}
</style></head><body><main>
<img src="/static/img/inpact-logo.jpg" alt="INPACT">
<h1>INPACT publications</h1>
<p>This page is protected. Enter the password you received from the INPACT team.</p>
<form id="f"><label for="c">Password</label>
<div><input type="password" id="c" maxlength="64" autocomplete="current-password" autofocus required aria-describedby="msg"><button id="b">Open</button></div>
<p id="msg" role="status"></p></form>
<a href="/">Back to the INPACT dashboard</a>
</main><script>
const f=document.getElementById("f"),c=document.getElementById("c"),b=document.getElementById("b"),m=document.getElementById("msg");
f.addEventListener("submit",async e=>{e.preventDefault();b.disabled=true;m.textContent="";
  try{const r=await fetch("/publication/gate/",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:c.value})});
    if(r.ok){location.reload();return}
    m.textContent=(await r.json()).detail;
  }catch(_){m.textContent="Could not check the password. Please try again."}
  b.disabled=false;c.select()});
</script></body></html>
""".encode("utf-8")
