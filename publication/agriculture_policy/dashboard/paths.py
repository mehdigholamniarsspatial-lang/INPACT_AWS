"""URL prefix the dashboard is served under.

Standalone (run_local.py, Vercel) the site lives at "/". When it is mounted inside another
site (e.g. the INPACT platform at /publication/agriculture_policy/), the host sets
DASH_URL_BASE before importing dashboard.app. Internal links go through url() and the
router through strip(), so the page modules keep using plain "/data", "/methods", ...
"""
import os

BASE = "/" + os.environ.get("DASH_URL_BASE", "/").strip("/") + "/"
BASE = BASE.replace("//", "/")


def url(path):
    """'/data' -> '<BASE>data'; '/' -> BASE."""
    return BASE + path.lstrip("/")


def strip(pathname):
    """Browser pathname -> internal page path ('/', '/data', ...)."""
    p = pathname or "/"
    if BASE != "/" and (p + "/").startswith(BASE):
        p = p[len(BASE) - 1:]
    return p.rstrip("/") or "/"
