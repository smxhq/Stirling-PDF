"""Reject known online code and missing static assets in the release directory."""
from pathlib import Path
import re
import sys

root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("dist-offline")
for pattern in ("assets/pdfium-*.wasm", "assets/pdf.worker*.js", "fonts/NotoSans-Regular.ttf",
                "pdfjs/cmaps/*.bcmap", "pdfjs/standard_fonts/*.pfb", "locales/en-US/translation.toml",
                "index.html"):
    if not any(f.stat().st_size for f in root.glob(pattern)):
        sys.exit("Missing offline asset: " + pattern)
for name in ("msal-redirect.html", "mockServiceWorker.js", "js/thirdParty/cookieconsent.umd.js"):
    if (root / name).exists():
        sys.exit("Unexpected online asset: " + name)
hosts = set()
for file in root.rglob("*"):
    if file.suffix not in (".js", ".css", ".html", ".mjs"):
        continue
    text = file.read_text()
    for token in ("static.scarf.sh", "supabase.stirling.com/functions", "tool-recommendations/usage", "file-run-events/reports",
                  "eu.i.posthog.com", "api-js.mixpanel.com", "graph.microsoft.com/v1.0",
                  "login.microsoftonline.com/", "github.com/Stirling-Tools/Stirling-PDF/releases/latest/download/latest.json"):
        if token in text:
            sys.exit(f"{file.name} contains {token}")
    hosts.update(re.findall(r'https?://([\w.-]+)', text))
print("Host literals for review:", ", ".join(sorted(hosts)))
