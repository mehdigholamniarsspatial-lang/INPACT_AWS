"""Copy the paper dashboard into publication/agriculture_policy/dashboard/.

The research dashboard for the manuscript "Expansion versus mitigation ..." is developed in its
own project (a Plotly Dash app). The INPACT site serves a copy of it at
/publication/agriculture_policy/ (see publication/mount.py). Run this after changing the
paper dashboard, then commit and deploy as usual:

    python scripts/sync_paper_dashboard.py "<path to ireland-agri-dashboardnew>"
"""
import shutil
import sys
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "publication" / "agriculture_policy" / "dashboard"


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1]) / "dashboard"
    if not (src / "app.py").is_file() or not (src / "paths.py").is_file():
        sys.exit(f"Not a prefix-aware paper dashboard: {src}")
    if DEST.exists():
        shutil.rmtree(DEST)
    shutil.copytree(src, DEST, ignore=shutil.ignore_patterns("__pycache__", "*.pyc", "~$*"))
    n = sum(1 for p in DEST.rglob("*") if p.is_file())
    print(f"Copied {n} files from {src} to {DEST}")


if __name__ == "__main__":
    main()
