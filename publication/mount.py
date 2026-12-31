"""Publication section: research dashboards that accompany papers.

Nothing in the INPACT Explorer links here for now. They open from the boxes at /publication/
or at their own address, always with the section's password (publication/gate.py):

    /publication/agriculture_policy/   Expansion versus mitigation: production-oriented policy
                                       and agricultural emissions in Ireland, 1990-2024 (manuscript)

Each dashboard is a Plotly Dash (Flask) app. wrap() puts them in front of Django at the WSGI
level, so gunicorn, `manage.py runserver` and nginx need no changes. A dashboard is imported on
its first request, so the rest of the site starts (and keeps working) even if it fails to load.
/publication/ itself is left to Django (gate.py).
"""
import os
import threading

# Import numpy and pandas completely now, while the worker starts and no request thread runs.
# Plotly uses pandas whenever it is already in sys.modules, even half-imported by another thread
# (e.g. the Policy Timeline view loading it lazily), which fails with "partially initialized
# module 'pandas' has no attribute 'Series'". Both are already site dependencies.
import numpy  # noqa: F401,E402
import pandas  # noqa: F401,E402

from . import gate  # noqa: E402

MOUNTS = {
    # URL prefix (no trailing slash) -> module holding the Dash app
    "/publication/agriculture_policy": "publication.agriculture_policy.dashboard.app",
}

# Extra headers on every dashboard response. Django's SecurityMiddleware does not see these
# requests, so the equivalent headers are set here. noindex keeps the pages out of search
# engines while the paper is under review; set PUBLICATION_INDEXABLE=1 to allow indexing.
_HEADERS = [
    ("X-Content-Type-Options", "nosniff"),
    ("X-Frame-Options", "SAMEORIGIN"),
    ("Referrer-Policy", "same-origin"),
]
if os.environ.get("PUBLICATION_INDEXABLE", "0") != "1":
    _HEADERS.append(("X-Robots-Tag", "noindex, nofollow"))

_apps = {}
_lock = threading.Lock()


def _load(prefix):
    app = _apps.get(prefix)
    if app is None:
        with _lock:
            app = _apps.get(prefix)
            if app is None:
                import importlib
                # The Dash app reads its public URL prefix at import time (dashboard/paths.py)
                os.environ["DASH_URL_BASE"] = prefix + "/"
                module = importlib.import_module(MOUNTS[prefix])
                app = module.server
                # Dash registers its JS bundles while rendering the index page. With several
                # gunicorn workers, a worker's first request can be a script (the browser got
                # the index from another worker) and would fail with "not a registered library".
                # Render the index once here so every worker is ready for any request.
                app.test_client().get("/")
                # Plotly imports numpy/pandas lazily the first time a figure is built. Two gunicorn
                # threads doing that at once see a half-imported module ("partially initialized
                # module 'numpy'"). Build every page once here, under the lock, so those imports
                # are complete before any request reaches the dashboard.
                for page in getattr(module, "PAGES", []):
                    page[3].layout()
                _apps[prefix] = app
    return app


def wrap(django_app):
    def application(environ, start_response):
        path = environ.get("PATH_INFO", "") or "/"
        for prefix in MOUNTS:
            if path == prefix:                       # /publication/agriculture_policy -> .../
                qs = environ.get("QUERY_STRING")
                loc = environ.get("SCRIPT_NAME", "") + prefix + "/" + ("?" + qs if qs else "")
                start_response("301 Moved Permanently", [("Location", loc), ("Content-Length", "0")] + _HEADERS)
                return [b""]
            if path.startswith(prefix + "/"):
                if not gate.environ_ok(environ):         # no password yet: ask for it at this address
                    start_response("403 Forbidden", [("Content-Type", "text/html; charset=utf-8"),
                                                     ("Content-Length", str(len(gate.LOGIN_PAGE))),
                                                     ("Cache-Control", "no-store")] + _HEADERS)
                    return [gate.LOGIN_PAGE]
                app = _load(prefix)
                env = dict(environ)
                env["SCRIPT_NAME"] = environ.get("SCRIPT_NAME", "") + prefix
                env["PATH_INFO"] = path[len(prefix):]

                def sr(status, headers, exc_info=None):
                    names = {h[0].lower() for h in headers}
                    if "cache-control" not in names:     # never kept by the browser or a proxy
                        headers = headers + [("Cache-Control", "private, no-store")]
                    return start_response(status, headers + [h for h in _HEADERS if h[0].lower() not in names], exc_info)

                return app(env, sr)
        return django_app(environ, start_response)

    return application
