"""Build rich, exact, compact aggregated JSON for true multi-filter interactivity.

Reads existing reports/ and data/processed/ ONLY. Does not modify any completed
Python scripts, models, or datasets.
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


# ------------------------------------------------------------------ 1. Customers cube (exact 66,088 buyers)
seg = pd.read_parquet(ROOT / "data/processed/customer_segments.parquet")
hist_prof = pd.read_parquet(ROOT / "data/processed/customer_historical_value_profiles.parquet")

buyers = seg[seg["cluster"].notna()].copy()
buyers["cluster"] = buyers["cluster"].astype(int)
buyers["country"] = buyers["country"].fillna("Unknown").astype(str)
buyers["traffic_source"] = buyers["traffic_source"].fillna("Unknown").astype(str)

# Merge historical value & repeat flag safely
hp_cols = ["customer_id", "historical_customer_value", "is_repeat_customer", "value_decile", "observed_order_frequency"]
buyers = buyers.merge(hist_prof[hp_cols], on="customer_id", how="left")
buyers["is_repeat"] = buyers["is_repeat_customer"].fillna(False).astype(int)
buyers["hist_val"] = buyers["historical_customer_value"].fillna(buyers["monetary"]).astype(float)
buyers["freq"] = buyers["observed_order_frequency"].fillna(buyers["frequency"]).astype(float)

cube_rows = (
    buyers.groupby(["cluster", "country", "traffic_source"], as_index=False)
    .agg(
        buyers=("customer_id", "count"),
        repeatBuyers=("is_repeat", "sum"),
        totalValue=("hist_val", "sum"),
        sumRecency=("recency", "sum"),
        sumFrequency=("freq", "sum"),
        sumMonetary=("monetary", "sum"),
    )
)
cube = [
    {
        "cluster": int(r["cluster"]),
        "country": str(r["country"]),
        "source": str(r["traffic_source"]),
        "buyers": int(r["buyers"]),
        "repeatBuyers": int(r["repeatBuyers"]),
        "totalValue": round(float(r["totalValue"]), 2),
        "sumRecency": round(float(r["sumRecency"]), 1),
        "sumFrequency": round(float(r["sumFrequency"]), 2),
        "sumMonetary": round(float(r["sumMonetary"]), 2),
    }
    for _, r in cube_rows.iterrows()
]

# Non-buyers by country/source for exact total-customer lookup when filtering
non_buyers = seg[seg["cluster"].isna()].copy()
non_buyers["country"] = non_buyers["country"].fillna("Unknown").astype(str)
non_buyers["traffic_source"] = non_buyers["traffic_source"].fillna("Unknown").astype(str)
nb_cube_rows = (
    non_buyers.groupby(["country", "traffic_source"], as_index=False)
    .agg(nonBuyers=("customer_id", "count"))
)
non_buyer_cube = [
    {
        "country": str(r["country"]),
        "source": str(r["traffic_source"]),
        "nonBuyers": int(r["nonBuyers"]),
    }
    for _, r in nb_cube_rows.iterrows()
]

countries = sorted(buyers["country"].unique().tolist())
sources = sorted(buyers["traffic_source"].unique().tolist())

# ------------------------------------------------------------------ 2. Historical value distribution histogram
bins = [0, 25, 50, 75, 100, 150, 200, 300, 500, 100000]
labels = ["$0-25", "$25-50", "$50-75", "$75-100", "$100-150", "$150-200", "$200-300", "$300-500", "$500+"]
value_dist = []
for cl in [0, 1]:
    sub = buyers[buyers["cluster"] == cl]["hist_val"]
    cut = pd.cut(sub, bins=bins, labels=labels, right=False)
    vc = cut.value_counts().reindex(labels).fillna(0)
    for lbl in labels:
        value_dist.append({"cluster": cl, "bin": lbl, "customers": int(vc[lbl])})

# Order frequency distribution by cluster (exact qualifying buyers)
freq_dist = []
for cl in [0, 1]:
    sub = buyers[buyers["cluster"] == cl]["freq"].round().astype(int)
    for b in [1, 2, 3, 4]:
        if b < 4:
            cnt = int((sub == b).sum())
            lbl = f"{b} order" if b == 1 else f"{b} orders"
        else:
            cnt = int((sub >= 4).sum())
            lbl = "4+ orders"
        freq_dist.append({"cluster": cl, "bucket": lbl, "buyers": cnt})

# ------------------------------------------------------------------ 3. Weekday sales analysis
weekday_df = pd.read_csv(ROOT / "reports/weekday_sales_analysis.csv")
weekday_rows = [
    {
        "day": str(r["weekday_name"]),
        "avgRevenue": round(float(r["average_daily_revenue"]), 2),
        "avgNet": round(float(r["average_net_revenue"]), 2),
        "avgOrders": round(float(r["average_orders"]), 1),
        "days": int(r["number_of_days"]),
    }
    for _, r in weekday_df.sort_values("day_of_week").iterrows()
]

# ------------------------------------------------------------------ 4. Products: top brands + recommendations + top 120 products
brands_df = pd.read_csv(ROOT / "reports/brand_sales_performance.csv")
brands_top = [
    {
        "brand": str(r["brand_name"]),
        "products": int(r["product_count"]),
        "completedUnits": int(r["completed_units"]),
        "returnedUnits": int(r["returned_units"]),
        "completedRevenue": round(float(r["completed_revenue"]), 2),
        "returnedRevenue": round(float(r["returned_revenue"]), 2),
        "netRevenue": round(float(r["net_revenue"]), 2),
        "estGrossProfit": round(float(r["estimated_gross_profit"]), 2),
        "marginPct": round(float(r["estimated_gross_margin_pct"]), 2) if pd.notna(r["estimated_gross_margin_pct"]) else None,
        "returnedUnitShare": round(float(r["returned_unit_share_pct"]), 2),
    }
    for _, r in brands_df.sort_values("completed_revenue", ascending=False).head(30).iterrows()
]

rec_df = pd.read_csv(ROOT / "reports/category_product_recommendations.csv")
recommendations = [
    {
        "bought": str(r["customer_bought_category"]),
        "recommend": str(r["recommended_category"]),
        "supportCount": int(r["support_count"]),
        "confidencePct": round(float(r["confidence_pct"]), 2),
        "lift": round(float(r["lift"]), 3),
        "products": [p.strip() for p in str(r["top_products_to_recommend"]).split("|") if p.strip()][:3],
    }
    for _, r in rec_df.head(12).iterrows()
]

prod_df = pd.read_csv(ROOT / "reports/product_sales_performance.csv")
top_prod_120 = [
    {
        "productId": int(r["product_id"]),
        "name": str(r["product_name"]),
        "brand": str(r["brand_name"]),
        "category": str(r["category"]),
        "department": str(r["department"]),
        "completedUnits": int(r["completed_units"]),
        "returnedUnits": int(r["returned_units"]),
        "completedRevenue": round(float(r["completed_revenue"]), 2),
        "returnedRevenue": round(float(r["returned_revenue"]), 2),
        "netRevenue": round(float(r["net_revenue"]), 2),
        "estGrossProfit": round(float(r["estimated_gross_profit"]), 2),
        "marginPct": round(float(r["estimated_gross_margin_pct"]), 2) if pd.notna(r["estimated_gross_margin_pct"]) else None,
        "returnedUnitShare": round(float(r["returned_unit_share_pct"]), 2),
    }
    for _, r in prod_df.sort_values("completed_revenue", ascending=False).head(120).iterrows()
]

# ------------------------------------------------------------------ 5. AI Insights: expected sales histogram + country×source cube (all 84,570 test customers)
clv = pd.read_csv(ROOT / "reports/customer_clv_predictions_2025.csv")
clv["country"] = clv["country"].fillna("Unknown").astype(str)
clv["traffic_source"] = clv["traffic_source"].fillna("Unknown").astype(str)

exp_bins = [0, 5, 10, 15, 20, 25, 30, 40, 50, 1000]
exp_labels = ["$0-5", "$5-10", "$10-15", "$15-20", "$20-25", "$25-30", "$30-40", "$40-50", "$50+"]
exp_cut = pd.cut(clv["predicted_expected_12m_sales"], bins=exp_bins, labels=exp_labels, right=False)
exp_vc = exp_cut.value_counts().reindex(exp_labels).fillna(0)
expected_hist = [{"bin": lbl, "customers": int(exp_vc[lbl])} for lbl in exp_labels]

ai_cube_rows = (
    clv.groupby(["country", "traffic_source"], as_index=False)
    .agg(
        customers=("customer_id", "count"),
        actualBuyers=("actual_future_buyer", "sum"),
        sumProb=("predicted_purchase_probability", "sum"),
        sumExpected=("predicted_expected_12m_sales", "sum"),
        sumActual=("actual_future_12m_sales", "sum"),
    )
)
ai_cube = [
    {
        "country": str(r["country"]),
        "source": str(r["traffic_source"]),
        "customers": int(r["customers"]),
        "actualBuyers": int(r["actualBuyers"]),
        "sumProb": round(float(r["sumProb"]), 3),
        "sumExpected": round(float(r["sumExpected"]), 2),
        "sumActual": round(float(r["sumActual"]), 2),
    }
    for _, r in ai_cube_rows.iterrows()
]

# Probability decile calibration (real predicted vs actual future buyer rate)
clv["prob_decile"] = pd.qcut(clv["predicted_purchase_probability"].rank(method="first"), 10, labels=False) + 1
calib = (
    clv.groupby("prob_decile", as_index=False)
    .agg(
        customers=("customer_id", "count"),
        predRate=("predicted_purchase_probability", "mean"),
        actualRate=("actual_future_buyer", "mean"),
        avgExpected=("predicted_expected_12m_sales", "mean"),
        avgActual=("actual_future_12m_sales", "mean"),
    )
)
calibration = [
    {
        "decile": int(r["prob_decile"]),
        "customers": int(r["customers"]),
        "predRatePct": round(float(r["predRate"]) * 100, 2),
        "actualRatePct": round(float(r["actualRate"]) * 100, 2),
        "avgExpected": round(float(r["avgExpected"]), 2),
        "avgActual": round(float(r["avgActual"]), 2),
    }
    for _, r in calib.iterrows()
]

# ------------------------------------------------------------------ 6. Daily sales for last 365 days & full 24 cohorts
daily = pd.read_parquet(ROOT / "data/processed/daily_sales.parquet")
daily["date"] = pd.to_datetime(daily["date"])
daily = daily.sort_values("date")
daily_365 = [
    {
        "date": r["date"].strftime("%Y-%m-%d"),
        "gross": round(float(r["gross_completed_revenue"]), 2),
        "returned": round(float(r["returned_revenue"]), 2),
        "net": round(float(r["net_revenue"]), 2),
        "orders": int(r["total_orders"]),
    }
    for _, r in daily[daily["date"] < "2026-12-01"].tail(365).iterrows()
]

cohort_long = pd.read_csv(ROOT / "reports/customer_cohort_retention_long.csv")
cohort_long["cohort_month"] = cohort_long["cohort_month"].astype(str)
all_cohorts_24 = sorted(cohort_long["cohort_month"].unique())[-24:]
clookup = {(r["cohort_month"], int(r["cohort_index"])): r for _, r in cohort_long.iterrows()}
cohorts_24 = []
for c in all_cohorts_24:
    size = int(cohort_long[cohort_long["cohort_month"] == c]["cohort_size"].max())
    age = (pd.Timestamp("2026-11-01").to_period("M") - pd.Timestamp(c + "-01").to_period("M")).n
    vals, counts = [], []
    for idx in range(12):
        if idx > age:
            vals.append(None)
            counts.append(None)
        else:
            rec = clookup.get((c, idx))
            vals.append(round(float(rec["retention_pct"]), 2) if rec is not None else 0.0)
            counts.append(int(rec["active_customers"]) if rec is not None else 0)
    cohorts_24.append({"cohort": c, "size": size, "values": vals, "counts": counts})

# ------------------------------------------------------------------ 7. Retention monthly full (from 2022-01 for rich date filtering)
nr = pd.read_csv(ROOT / "reports/monthly_new_returning_customers.csv")
nr_full = [
    {
        "month": str(r["order_month"]),
        "active": int(r["active_customers"]),
        "new": int(r["new_customers"]),
        "returning": int(r["returning_customers"]),
        "returningShare": round(float(r["returning_customer_share_pct"]), 2),
    }
    for _, r in nr[nr["order_month"] >= "2022-01"].iterrows()
]

rich = {
    "countries": countries,
    "sources": sources,
    "customerCube": cube,
    "nonBuyerCube": non_buyer_cube,
    "valueDist": value_dist,
    "freqDist": freq_dist,
    "weekday": weekday_rows,
    "daily365": daily_365,
    "brandsTop": brands_top,
    "recommendations": recommendations,
    "topProducts120": top_prod_120,
    "expectedHist": expected_hist,
    "aiCube": ai_cube,
    "calibration": calibration,
    "cohorts24": cohorts_24,
    "newReturningFull": nr_full,
}

out_path = OUT / "rich.json"
with open(out_path, "w", encoding="utf-8") as fh:
    json.dump(clean(rich), fh, indent=1, allow_nan=False)

# Verification printout for filter-combination checks
tot_b = sum(r["buyers"] for r in cube)
tot_r = sum(r["repeatBuyers"] for r in cube)
tot_nb = sum(r["nonBuyers"] for r in non_buyer_cube)
c1_us_search = [r for r in cube if r["cluster"] == 1 and r["country"] == "United States" and r["source"] == "Search"]
print(f"wrote rich.json: {os.path.getsize(out_path)/1024:.1f} KB")
print(f"TOTAL CHECK -> buyers={tot_b} nonBuyers={tot_nb} total={tot_b+tot_nb} repeat={tot_r} ({100*tot_r/tot_b:.2f}%)")
print(f"FILTER CHECK (Cluster 1 + United States + Search): {c1_us_search}")
print(f"AI CHECK -> total={sum(r['customers'] for r in ai_cube)} actualBuyers={sum(r['actualBuyers'] for r in ai_cube)} sumExp={sum(r['sumExpected'] for r in ai_cube):,.2f}")
