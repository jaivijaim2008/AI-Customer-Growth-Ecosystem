"""Generate compact supplementary JSON for the Next.js Liquid Glass dashboard.

Reads existing outputs from data/processed/ and reports/ without modifying any
existing analytics scripts or datasets.
"""
from __future__ import annotations

import json
import math
import os
from pathlib import Path

import pandas as pd

WEB_DIR = Path(__file__).resolve().parents[1]
ROOT = WEB_DIR.parent
OUT = WEB_DIR / "src" / "data"
OUT.mkdir(parents=True, exist_ok=True)


def clean(val):
    if val is None:
        return None
    if isinstance(val, pd.Timestamp):
        return val.isoformat()
    if hasattr(val, "item"):
        val = val.item()
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    if isinstance(val, dict):
        return {str(k): clean(v) for k, v in val.items()}
    if isinstance(val, (list, tuple)):
        return [clean(v) for v in val]
    return val


# 1. Exact RFM repeat-buyer & complete-month retention definitions
hist_summary = pd.read_csv(ROOT / "reports/historical_customer_value_summary.csv").set_index("metric")["value"]
repeat_summary = pd.read_csv(ROOT / "reports/repeat_purchase_summary.csv").set_index("metric")["value"]
rfm_summary = pd.read_csv(ROOT / "reports/customer_rfm_summary.csv").iloc[0]

# 2. Sampled RFM scatter points (qualifying buyers only, deterministic seed)
segments_df = pd.read_parquet(ROOT / "data/processed/customer_segments.parquet")
buyers_df = segments_df[segments_df["cluster"].notna()].copy()
buyers_df["cluster"] = buyers_df["cluster"].astype(int)
sample_0 = buyers_df[buyers_df["cluster"] == 0].sample(n=min(180, (buyers_df["cluster"] == 0).sum()), random_state=42)
sample_1 = buyers_df[buyers_df["cluster"] == 1].sample(n=min(180, (buyers_df["cluster"] == 1).sum()), random_state=42)
rfm_sample = pd.concat([sample_0, sample_1], ignore_index=True)
rfm_scatter = [
    {
        "id": int(r["customer_id"]),
        "recency": round(float(r["recency"]), 0),
        "frequency": int(r["frequency"]),
        "monetary": round(float(r["monetary"]), 2),
        "cluster": int(r["cluster"]),
    }
    for _, r in rfm_sample.iterrows()
]

# 3. Full top 100 historical customers (real CSV)
top_hist = pd.read_csv(ROOT / "reports/top_100_customers_by_historical_value.csv")
top_hist_rows = [
    {
        "rank": int(r["customer_rank"]) if "customer_rank" in r and pd.notna(r["customer_rank"]) else i + 1,
        "customerId": int(r["customer_id"]),
        "cluster": int(r["cluster"]),
        "country": str(r["country"]),
        "trafficSource": str(r["traffic_source"]),
        "recency": int(r["recency"]),
        "frequency": int(r["frequency"]),
        "historicalValue": round(float(r["historical_customer_value"]), 2),
        "avgOrderValue": round(float(r["historical_average_order_value"]), 2),
        "repeat": bool(r["is_repeat_customer"]),
        "decile": int(r["value_decile"]),
    }
    for i, (_, r) in enumerate(top_hist.iterrows())
]

# 4. Complete monthly history (Feb 2019 - Nov 2026, excluding partial Dec 2026)
monthly = pd.read_csv(ROOT / "reports/monthly_sales_summary.csv")
monthly["date"] = pd.to_datetime(monthly["date"])
monthly = monthly.sort_values("date").reset_index(drop=True)
monthly["ym"] = monthly["date"].dt.strftime("%Y-%m")
complete_monthly = monthly[(monthly["ym"] >= "2019-02") & (monthly["ym"] <= "2026-11")].copy()
monthly_all = [
    {
        "month": r["ym"],
        "label": r["date"].strftime("%b %Y"),
        "gross": round(float(r["gross_completed_revenue"]), 2),
        "returned": round(float(r["returned_revenue"]), 2),
        "net": round(float(r["net_revenue"]), 2),
        "orders": int(r["total_orders"]),
        "completedOrders": int(r["recognized_orders"]),
    }
    for _, r in complete_monthly.iterrows()
]

# 5. Top 60 products by completed revenue (balanced across Men & Women)
products_df = pd.read_csv(ROOT / "reports/product_sales_performance.csv")
top_products_rows = []
for dept in sorted(products_df["department"].dropna().unique()):
    sub = products_df[products_df["department"] == dept].sort_values("completed_revenue", ascending=False).head(30)
    for _, r in sub.iterrows():
        top_products_rows.append(
            {
                "productId": int(r["product_id"]),
                "department": str(r["department"]),
                "name": str(r["product_name"]),
                "brand": str(r["brand_name"]),
                "category": str(r["category"]),
                "completedUnits": int(r["completed_units"]),
                "returnedUnits": int(r["returned_units"]),
                "completedRevenue": round(float(r["completed_revenue"]), 2),
                "returnedRevenue": round(float(r["returned_revenue"]), 2),
                "netRevenue": round(float(r["net_revenue"]), 2),
                "estGrossProfit": round(float(r["estimated_gross_profit"]), 2),
                "marginPct": round(float(r["estimated_gross_margin_pct"]), 2) if pd.notna(r["estimated_gross_margin_pct"]) else None,
                "returnedUnitShare": round(float(r["returned_unit_share_pct"]), 2),
            }
        )

# 6. Full cohort monthly retention summary (last 18 cohorts, M0..M11) for clean heatmap
cohort_long = pd.read_csv(ROOT / "reports/customer_cohort_retention_long.csv")
cohort_long["cohort_month"] = cohort_long["cohort_month"].astype(str)
recent_cohorts = sorted(cohort_long["cohort_month"].unique())[-18:]
cohort_lookup = {(r["cohort_month"], int(r["cohort_index"])): r for _, r in cohort_long.iterrows()}
cohort_compact = []
for c in recent_cohorts:
    size = int(cohort_long[cohort_long["cohort_month"] == c]["cohort_size"].max())
    age = (pd.Timestamp("2026-11-01").to_period("M") - pd.Timestamp(c + "-01").to_period("M")).n
    vals = []
    counts = []
    for idx in range(12):
        if idx > age:
            vals.append(None)
            counts.append(None)
        else:
            rec = cohort_lookup.get((c, idx))
            if rec is None:
                vals.append(0.0)
                counts.append(0)
            else:
                vals.append(round(float(rec["retention_pct"]), 2))
                counts.append(int(rec["active_customers"]))
    cohort_compact.append({"cohort": c, "size": size, "values": vals, "counts": counts})

# 7. Order status breakdown from orders.parquet (transparent context)
orders_df = pd.read_parquet(ROOT / "data/processed/orders.parquet")
status_counts = orders_df["status"].astype(str).value_counts().to_dict()

payload = {
    "datasetNote": "Synthetic e-commerce data from Google BigQuery public dataset: bigquery-public-data.thelook_ecommerce",
    "rfmRepeat": {
        "totalCustomers": int(hist_summary["total_customers"]),
        "qualifyingBuyers": int(hist_summary["qualifying_buyers"]),
        "nonBuyers": int(hist_summary["customers_without_qualifying_purchases"]),
        "repeatBuyers": int(hist_summary["repeat_buyers"]),
        "repeatBuyerSharePct": round(float(hist_summary["repeat_buyer_share_pct"]), 2),
        "avgRecencyDays": round(float(rfm_summary["average_recency_days"]), 1),
        "avgFrequency": round(float(rfm_summary["average_frequency"]), 2),
        "totalRetainedSales": round(float(rfm_summary["total_retained_sales"]), 2),
    },
    "retentionComplete": {
        "window": "Feb 2019 – Nov 2026 (complete calendar months)",
        "qualifyingCustomers": int(repeat_summary["qualifying_customers"]),
        "oneTimeCustomers": int(repeat_summary["one_time_customers"]),
        "repeatCustomers": int(repeat_summary["repeat_customers"]),
        "repeatPurchaseRatePct": round(float(repeat_summary["repeat_purchase_rate_pct"]), 2),
        "avgOrdersPerCustomer": round(float(repeat_summary["average_orders_per_customer"]), 2),
    },
    "orderStatusCounts": {str(k): int(v) for k, v in status_counts.items()},
    "rfmScatter": rfm_scatter,
    "topHistoricalCustomers": top_hist_rows,
    "monthlyAll": monthly_all,
    "topProducts": top_products_rows,
    "cohortCompact": cohort_compact,
}

out_path = OUT / "extras.json"
with open(out_path, "w", encoding="utf-8") as fh:
    json.dump(clean(payload), fh, indent=1, allow_nan=False)

print(f"wrote extras.json: {os.path.getsize(out_path) / 1024:.1f} KB")
print(f"rfmRepeat: {payload['rfmRepeat']}")
print(f"retentionComplete: {payload['retentionComplete']}")
print(f"monthlyAll count: {len(monthly_all)}  rfmScatter: {len(rfm_scatter)}  topHist: {len(top_hist_rows)}  topProducts: {len(top_products_rows)}")
