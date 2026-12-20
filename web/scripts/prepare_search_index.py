"""Create a tiny lazy-loaded search index for the floating header search bar.

Keeps DashboardShell JS payload near zero while supporting instant global search
over pages, top customers, top products, categories, and AI-ranked accounts.
"""
from __future__ import annotations

import json
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]
DATA = WEB / "src" / "data"
OUT = WEB / "public" / "search-index.json"
OUT.parent.mkdir(parents=True, exist_ok=True)

COUNTRY_MAP = {"Brasil": "Brazil", "Deutschland": "Germany", "España": "Spain"}
GROUP_MAP = {0: "Customer Group A", 1: "Customer Group B"}

extras = json.loads((DATA / "extras.json").read_text(encoding="utf-8"))
rich = json.loads((DATA / "rich.json").read_text(encoding="utf-8"))
products = json.loads((DATA / "products.json").read_text(encoding="utf-8"))
ai = json.loads((DATA / "ai.json").read_text(encoding="utf-8"))

entries = []

for c in extras["topHistoricalCustomers"]:
    country = COUNTRY_MAP.get(c["country"], c["country"])
    entries.append({
        "t": "Customer",
        "k": f"Top buyer #{c['rank']}",
        "s": f"{country} · {GROUP_MAP.get(c['cluster'], '')} · ${round(c['historicalValue']):,}",
        "h": f"/customers?q={c['customerId']}",
        "q": f"{c['customerId']} {country} {c['rank']}".lower(),
    })

for p in rich["topProducts120"]:
    entries.append({
        "t": "Product",
        "k": p["name"],
        "s": f"{p['department']} · {p['category']} · ${round(p['completedRevenue']):,}",
        "h": f"/products?q={p['name'][:18]}",
        "q": f"{p['name']} {p['brand']} {p['category']}".lower(),
    })

for cat in products["categories"]:
    entries.append({
        "t": "Category",
        "k": f"{cat['category']} ({cat['department']})",
        "s": f"${round(cat['completedRevenue']):,} sales",
        "h": f"/products?dept={cat['department']}&cat={cat['category']}",
        "q": f"{cat['category']} {cat['department']}".lower(),
    })

for r in ai["topPredicted"]:
    country = COUNTRY_MAP.get(r["country"], r["country"])
    entries.append({
        "t": "Account",
        "k": f"Account ID {r['customerId']}",
        "s": f"{country} · Est. 12 mo.: ${round(r['expectedSales']):,}",
        "h": f"/ai-insights?q={r['customerId']}",
        "q": f"{r['customerId']} {country}".lower(),
    })

OUT.write_text(json.dumps(entries, separators=(",", ":")), encoding="utf-8")
print(f"wrote {OUT.name}: {OUT.stat().st_size / 1024:.1f} KB ({len(entries)} entries)")
