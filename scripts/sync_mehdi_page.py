"""Copy Mehdi Gholamnia's personal website into the site (people/mehdi_gholamnia/site/).

    python scripts/sync_mehdi_page.py "C:/path/to/website"

Run it after editing the original website, then commit and deploy. The copy is replaced as a whole
and is never edited by hand: what INPACT adds to the pages is added in people/mehdi_gholamnia/views.py.
"""
import shutil
import sys
from pathlib import Path

DEST = Path(__file__).resolve().parent.parent / "people" / "mehdi_gholamnia" / "site"
KEEP = {".html", ".css", ".js", ".svg", ".webp", ".jpg", ".png", ".pdf"}
SKIP = {"inpact.html"}         # taken out of the site, kept in the original folder

if len(sys.argv) != 2 or not (Path(sys.argv[1]) / "index.html").is_file():
    sys.exit('Usage: python scripts/sync_mehdi_page.py "<website folder with index.html>"')
src = Path(sys.argv[1]).resolve()
files = [f for f in src.rglob("*") if f.is_file() and f.suffix.lower() in KEEP and f.name not in SKIP
         and not any(part.startswith(".") for part in f.relative_to(src).parts)]
if DEST.exists():
    shutil.rmtree(DEST)
for f in files:
    to = DEST / f.relative_to(src)
    to.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(f, to)
print(f"{len(files)} files copied to {DEST}")
