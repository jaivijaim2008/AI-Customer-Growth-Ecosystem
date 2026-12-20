"""Emit lightweight per-route JSON slices from the already-built dashboard JSON.

Reduces initial JavaScript bundle size dramatically so page navigation —
especially AI Insights — responds immediately without parsing unused datasets.
"""
from __future__ import annotations

import json
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "src" / "data"
SLICE = DATA / "slices"
SLICE.mkdir(parents=True, exist_ok=True)


def load(name: str):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def dump(name: str, obj):
    p = SLICE / name
    p.write_text(json.dumps(obj, separators=(",", ":")), encoding="utf-8")
    print(f"wrote slices/{name}: {p.stat().st_size / 1024:.1f} KB")


overview = load("overview.json")
customers = load("customers.json")
products = load("products.json")
forecast = load("forecast.json")
ai = load("ai.json")
extras = load("extras.json")
rich = load("rich.json")
meta = load("meta.json")

dump("meta.json", {
    "dataStart": meta["dataStart"],
    "dataEnd": meta["dataEnd"],
    "snapshotDate": meta["snapshotDate"],
    "forecastHorizon": meta["forecastHorizon"],
    "kmeans": meta["kmeans"],
})

dump("overview.json", {
    "dataStart": overview["dataStart"],
    "dataEnd": overview["dataEnd"],
    "snapshotDate": overview["snapshotDate"],
    "kpis": overview["kpis"],
    "customersBuyers": customers["kpis"]["buyers"],
    "segments": overview["segments"],
    "rfmRepeat": extras["rfmRepeat"],
    "retentionComplete": extras["retentionComplete"],
    "orderStatusCounts": extras["orderStatusCounts"],
    "monthly36": extras["monthlyAll"][-36:],
    "forecast": forecast["forecast"],
    "forecastKpis": forecast["kpis"],
    "departments": products["departments"],
    "topCategories": products["categories"][:4],
    "productKpis": products["kpis"],
    "newReturning12": rich["newReturningFull"][-12:],
})

dump("customers.json", {
    "concentration": customers["concentration"],
    "deciles": customers["deciles"],
    "rfmScatter": extras["rfmScatter"],
    "topHistoricalCustomers": extras["topHistoricalCustomers"],
    "countries": rich["countries"],
    "sources": rich["sources"],
    "customerCube": rich["customerCube"],
    "nonBuyerCube": rich["nonBuyerCube"],
    "freqDist": rich["freqDist"],
    "valueDist": rich["valueDist"],
})

dump("sales.json", {
    "monthlyAll": extras["monthlyAll"],
    "forecast": forecast["forecast"],
    "forecastKpis": forecast["kpis"],
    "models": forecast["models"],
    "daily365": rich["daily365"],
    "weekday": rich["weekday"],
})

dump("products.json", {
    "categories": products["categories"],
    "departments": products["departments"],
    "brandsTop": rich["brandsTop"],
    "recommendations": rich["recommendations"],
    "topProducts120": rich["topProducts120"],
})

dump("retention.json", {
    "intervalHistogram": customers["intervalHistogram"],
    "intervalMetrics": customers["intervalMetrics"],
    "retentionComplete": extras["retentionComplete"],
    "cohorts24": rich["cohorts24"],
    "newReturningFull": rich["newReturningFull"],
})

dump("ai-core.json", {
    "kpis": ai["kpis"],
    "probabilityHistogram": ai["probabilityHistogram"],
    "expectedHist": rich["expectedHist"],
    "aiCube": rich["aiCube"],
    "countries": rich["countries"],
    "sources": rich["sources"],
    "topPredicted": ai["topPredicted"],
})

dump("ai-details.json", {
    "calibration": rich["calibration"],
    "scatter": ai["scatter"],
    "featureImportance": ai["featureImportance"],
    "metrics": ai["metrics"],
    "kmeans": meta["kmeans"],
})
