"""Build compact, chart-ready JSON for the dashboard from the real pipeline outputs.

Every number written here comes from reports/ or data/processed/. Nothing is invented.
Run:  .venv/Scripts/python.exe src/dashboard/build_dashboard_data.py
"""
from __future__ import annotations

import json
import math
import os

import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "web", "src", "data")
os.makedirs(OUT, exist_ok=True)


def read_parquet(rel: str) -> pd.DataFrame:
    return pd.read_parquet(os.path.join(ROOT, rel))


def read_csv(rel: str) -> pd.DataFrame:
    return pd.read_csv(os.path.join(ROOT, rel))


def clean(value):
    """Convert numpy / pandas scalars into plain JSON-safe values."""
    if value is None:
        return None
    if isinstance(value, (pd.Timestamp,)):
        return value.isoformat()
    if hasattr(value, "item"):
        value = value.item()
    if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
        return None
    if isinstance(value, dict):
        return {str(k): clean(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [clean(v) for v in value]
    return value


def frame_records(df: pd.DataFrame) -> list[dict]:
    return [{str(k): clean(v) for k, v in row.items()} for row in df.to_dict("records")]


def write(name: str, payload: dict) -> None:
    path = os.path.join(OUT, name)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(clean(payload), fh, indent=1, allow_nan=False)
    print(f"wrote {name}: {os.path.getsize(path) / 1024:.1f} KB")


# ---------------------------------------------------------------- sources
daily = read_parquet("data/processed/daily_sales.parquet")
monthly = read_csv("reports/monthly_sales_summary.csv")
monthly["date"] = pd.to_datetime(monthly["date"])
forecast = read_csv("reports/monthly_sales_forecast_next_6_months.csv")
model_compare = read_csv("reports/forecast_model_comparison.csv")
clusters = read_csv("reports/customer_cluster_profiles.csv")
value_by_segment = read_csv("reports/customer_value_by_segment.csv")
deciles = read_csv("reports/customer_value_deciles.csv")
concentration = read_csv("reports/customer_value_concentration.csv")
value_summary = read_csv("reports/historical_customer_value_summary.csv").set_index("metric")["value"]
repeat_summary = read_csv("reports/repeat_purchase_summary.csv").set_index("metric")["value"]
order_freq = read_csv("reports/customer_order_frequency.csv")
interval_summary = read_csv("reports/purchase_interval_summary.csv").set_index("metric")["value"]
intervals = read_csv("reports/customer_purchase_intervals.csv")
cohort_long = read_csv("reports/customer_cohort_retention_long.csv")
history_profiles = read_parquet("data/processed/customer_historical_value_profiles.parquet")
purchase_behavior = read_parquet("data/processed/customer_purchase_behavior.parquet")
departments = read_csv("reports/department_sales_performance.csv")
categories = read_csv("reports/category_sales_performance.csv")
brands = read_csv("reports/brand_sales_performance.csv")
products = read_csv("reports/product_sales_performance.csv")
rules = read_csv("reports/category_association_rules.csv")
recommendations = read_csv("reports/category_product_recommendations.csv")
clv_metrics = read_csv("reports/predictive_clv_model_metrics.csv")
feature_importance = read_csv("reports/predictive_clv_feature_importance.csv")
top_predicted = read_csv("reports/top_100_predicted_clv_customers.csv")
clv_predictions = read_csv("reports/customer_clv_predictions_2025.csv")
kmeans = read_csv("reports/kmeans_evaluation.csv")
funnel_stage = read_csv("reports/shopping_funnel_stage_summary.csv")
funnel_source = read_csv("reports/shopping_funnel_by_traffic_source.csv")
rfm_summary = read_csv("reports/customer_rfm_summary.csv").iloc[0]

# ---------------------------------------------------------------- definitions
gross_completed = float(daily["gross_completed_revenue"].sum())
returned_revenue = float(daily["returned_revenue"].sum())
net_revenue = float(daily["net_revenue"].sum())
completed_items = int(daily["completed_items"].sum())
returned_items = int(daily["returned_items"].sum())
est_gross_profit = float(departments["estimated_gross_profit"].sum())
qualifying_orders = int(purchase_behavior["qualifying_orders"].sum())
total_customers = int(value_summary["total_customers"])
buyers = int(value_summary["qualifying_buyers"])
repeat_customers = int(repeat_summary["repeat_customers"])
repeat_rate = float(repeat_summary["repeat_purchase_rate_pct"])
avg_orders_per_customer = float(repeat_summary["average_orders_per_customer"])
total_hist_value = float(value_summary["total_historical_customer_value"])
avg_value_per_buyer = float(value_summary["average_historical_value_per_buyer"])
median_value_per_buyer = float(value_summary["median_historical_value_per_buyer"])
avg_order_value = float(value_summary["average_order_value"])
return_rate = float(value_summary["average_return_rate"])
data_start = daily["date"].min().strftime("%Y-%m-%d")
data_end = daily["date"].max().strftime("%Y-%m-%d")

# ---------------------------------------------------------------- shared series
monthly = monthly.sort_values("date").reset_index(drop=True)
monthly["month"] = monthly["date"].dt.strftime("%Y-%m")
complete_monthly = monthly[monthly["month"] < "2026-12"].copy()
partial_month = monthly[monthly["month"] == "2026-12"].iloc[0]
monthly_series_36 = complete_monthly.tail(36)
monthly_series = [
    {
        "month": r["month"],
        "label": pd.Timestamp(r["date"]).strftime("%b %Y"),
        "gross": round(float(r["gross_completed_revenue"]), 2),
        "returned": round(float(r["returned_revenue"]), 2),
        "net": round(float(r["net_revenue"]), 2),
        "orders": int(r["total_orders"]),
        "completedOrders": int(r["recognized_orders"]),
    }
    for _, r in monthly_series_36.iterrows()
]
daily_series = daily[["date", "gross_completed_revenue", "net_revenue", "total_orders"]].copy()
daily_series["date"] = daily_series["date"].dt.strftime("%Y-%m-%d")
daily_series["gross"] = daily_series["gross_completed_revenue"].round(2)
daily_series["net"] = daily_series["net_revenue"].round(2)
daily_series["orders"] = daily_series["total_orders"].astype(int)
daily_series = daily_series[["date", "gross", "net", "orders"]].tail(731)
daily_series_rows = frame_records(daily_series)

forecast_rows = [
    {
        "month": pd.Timestamp(r["date"]).strftime("%Y-%m"),
        "label": r["forecast_month"],
        "forecast": round(float(r["forecasted_gross_completed_revenue"]), 2),
        "model": r["model"],
    }
    for _, r in forecast.iterrows()
]

segments = []
for _, r in clusters.iterrows():
    seg = value_by_segment[value_by_segment["cluster"] == r["cluster"]].iloc[0]
    segments.append(
        {
            "cluster": int(r["cluster"]),
            "label": "Loyal repeat buyers" if int(r["cluster"]) == 1 else "Occasional buyers",
            "customers": int(r["customer_count"]),
            "share": round(float(r["customer_percentage"]), 2),
            "avgRecency": round(float(r["avg_recency"]), 1),
            "medianRecency": round(float(r["median_recency"]), 1),
            "avgFrequency": round(float(r["avg_frequency"]), 2),
            "medianFrequency": round(float(r["median_frequency"]), 2),
            "avgMonetary": round(float(r["avg_monetary"]), 2),
            "medianMonetary": round(float(r["median_monetary"]), 2),
            "totalValue": round(float(seg["total_historical_value"]), 2),
            "avgValue": round(float(seg["average_value"]), 2),
            "medianValue": round(float(seg["median_value"]), 2),
            "valueShare": round(float(seg["historical_value_share_pct"]), 2),
            "repeatCustomers": int(seg["repeat_customers"]),
            "repeatShare": round(float(seg["repeat_customer_share_pct"]), 2),
        }
    )

decile_rows = [
    {
        "decile": int(r["value_decile"]),
        "customers": int(r["customers"]),
        "totalValue": round(float(r["total_historical_value"]), 2),
        "avgValue": round(float(r["average_customer_value"]), 2),
        "medianValue": round(float(r["median_customer_value"]), 2),
        "avgFrequency": round(float(r["average_order_frequency"]), 2),
        "avgOrderValue": round(float(r["average_order_value"]), 2),
        "repeatCustomers": int(r["repeat_customers"]),
        "valueShare": round(float(r["historical_value_share_pct"]), 2),
        "repeatShare": round(float(r["repeat_customer_share_pct"]), 2),
    }
    for _, r in deciles.iterrows()
]

concentration_rows = [
    {"valueShare": int(r["target_value_share_pct"]), "customers": int(r["customers_required"]), "populationShare": round(float(r["customer_population_share_pct"]), 2)}
    for _, r in concentration.iterrows()
]

new_returning = read_csv("reports/monthly_new_returning_customers.csv")
new_returning_rows = [
    {
        "month": str(r["order_month"]),
        "active": int(r["active_customers"]),
        "new": int(r["new_customers"]),
        "returning": int(r["returning_customers"]),
        "returningShare": round(float(r["returning_customer_share_pct"]), 2),
    }
    for _, r in new_returning[new_returning["order_month"] >= "2024-01"].iterrows()
]

# ---------------------------------------------------------------- customer page
cluster_ids = history_profiles["cluster"].dropna().astype(int)
history = history_profiles[history_profiles["cluster"].notna()].copy()
history["cluster"] = history["cluster"].astype(int)

cluster_deciles = []
for cluster_id in sorted(history["cluster"].unique()):
    sub = history[history["cluster"] == cluster_id]
    counts = sub["value_decile"].value_counts().sort_index()
    for decile in range(1, 11):
        cluster_deciles.append(
            {
                "cluster": int(cluster_id),
                "decile": decile,
                "customers": int(counts.get(decile, 0)),
                "avgValue": round(float(sub[sub["value_decile"] == decile]["historical_customer_value"].mean() or 0), 2) if (sub["value_decile"] == decile).any() else 0,
            }
        )

# Interval histograms overall and per cluster
cluster_map = history[["customer_id", "cluster"]].drop_duplicates("customer_id")
intervals_with_cluster = intervals.merge(cluster_map, left_on="user_id", right_on="customer_id", how="inner")
bins = [0, 30, 60, 90, 180, 365, 730, 1095, 100000]
bin_labels = ["0-30d", "31-60d", "61-90d", "91-180d", "181-365d", "1-2 yrs", "2-3 yrs", "3+ yrs"]


def interval_histogram(series: pd.Series) -> list[dict]:
    cut = pd.cut(series.dropna(), bins=bins, labels=bin_labels, right=True)
    counts = cut.value_counts().reindex(bin_labels).fillna(0)
    total = int(counts.sum())
    return [
        {"bin": label, "orders": int(counts[label]), "share": round(100 * counts[label] / total, 2) if total else 0}
        for label in bin_labels
    ]


interval_hist = {
    "all": interval_histogram(intervals_with_cluster["days_since_previous_order"]),
}
for cluster_id in sorted(history["cluster"].unique()):
    interval_hist[str(cluster_id)] = interval_histogram(
        intervals_with_cluster[intervals_with_cluster["cluster"] == cluster_id]["days_since_previous_order"]
    )

interval_metrics = {
    "repeatOrderIntervals": int(interval_summary["repeat_order_intervals"]),
    "meanDays": round(float(interval_summary["mean_days_between_orders"]), 2),
    "medianDays": round(float(interval_summary["median_days_between_orders"]), 2),
    "p75Days": round(float(interval_summary["p75_days_between_orders"]), 2),
    "p90Days": round(float(interval_summary["p90_days_between_orders"]), 2),
}

# Cohort heatmap: last 24 cohorts, first 24 months
cohort_long["cohort_month"] = cohort_long["cohort_month"].astype(str)
cohorts = sorted(cohort_long["cohort_month"].unique())[-24:]
max_index = 23
cohort_lookup = {(r["cohort_month"], int(r["cohort_index"])): r for _, r in cohort_long.iterrows()}
cohort_rows = []
for cohort in cohorts:
    size = int(cohort_long[cohort_long["cohort_month"] == cohort]["cohort_size"].max())
    row = {"cohort": cohort, "size": size, "values": []}
    cohort_age = (pd.Timestamp("2026-11-01").to_period("M") - pd.Timestamp(cohort + "-01").to_period("M")).n
    for index in range(max_index + 1):
        if index > cohort_age:
            row["values"].append(None)
        else:
            rec = cohort_lookup.get((cohort, index))
            row["values"].append(round(float(rec["retention_pct"]), 2) if rec is not None else 0.0)
    cohort_rows.append(row)

top_values = read_csv("reports/top_100_customers_by_historical_value.csv").head(25)
top_value_rows = [
    {
        "rank": i + 1,
        "customerId": int(r["customer_id"]),
        "cluster": int(r["cluster"]),
        "country": r["country"],
        "trafficSource": r["traffic_source"],
        "recency": int(r["recency"]),
        "frequency": int(r["frequency"]),
        "historicalValue": round(float(r["historical_customer_value"]), 2),
        "avgOrderValue": round(float(r["historical_average_order_value"]), 2),
        "repeat": bool(r["is_repeat_customer"]),
    }
    for i, (_, r) in enumerate(top_values.iterrows())
]

customer_kpis = {
    "totalCustomers": total_customers,
    "buyers": buyers,
    "buyerPenetration": round(100 * buyers / total_customers, 2),
    "repeatCustomers": repeat_customers,
    "repeatRate": round(repeat_rate, 2),
    "avgValuePerBuyer": round(avg_value_per_buyer, 2),
    "medianValuePerBuyer": round(median_value_per_buyer, 2),
    "totalHistoricalValue": round(total_hist_value, 2),
    "avgOrderValue": round(avg_order_value, 2),
    "avgOrdersPerCustomer": round(avg_orders_per_customer, 2),
}

# ---------------------------------------------------------------- product page
department_rows = [
    {
        "department": r["department"],
        "products": int(r["product_count"]),
        "sellingProducts": int(r["selling_product_count"]),
        "units": int(r["completed_units"]),
        "returnedUnits": int(r["returned_units"]),
        "completedRevenue": round(float(r["completed_revenue"]), 2),
        "returnedRevenue": round(float(r["returned_revenue"]), 2),
        "netRevenue": round(float(r["net_revenue"]), 2),
        "estGrossProfit": round(float(r["estimated_gross_profit"]), 2),
        "marginPct": round(float(r["estimated_gross_margin_pct"]), 2),
        "returnedUnitShare": round(float(r["returned_unit_share_pct"]), 2),
        "revenueShare": round(float(r["revenue_share_pct"]), 2),
        "completedOrders": int(r["unique_completed_orders"]),
        "returnedOrders": int(r["unique_returned_orders"]),
    }
    for _, r in departments.iterrows()
]
category_rows = [
    {
        "department": r["department"],
        "category": r["category"],
        "completedRevenue": round(float(r["completed_revenue"]), 2),
        "returnedRevenue": round(float(r["returned_revenue"]), 2),
        "netRevenue": round(float(r["net_revenue"]), 2),
        "estGrossProfit": round(float(r["estimated_gross_profit"]), 2),
        "marginPct": round(float(r["estimated_gross_margin_pct"]), 2),
        "returnedUnitShare": round(float(r["returned_unit_share_pct"]), 2),
        "revenueShare": round(float(r["revenue_share_pct"]), 2),
        "products": int(r["product_count"]),
        "units": int(r["completed_units"]),
    }
    for _, r in categories.sort_values("completed_revenue", ascending=False).iterrows()
]

brand_dept = (
    products.groupby(["department", "brand_name"], as_index=False)
    .agg(
        completedRevenue=("completed_revenue", "sum"),
        returnedRevenue=("returned_revenue", "sum"),
        estGrossProfit=("estimated_gross_profit", "sum"),
        products=("product_id", "count"),
    )
)
brand_dept["marginPct"] = 100 * brand_dept["estGrossProfit"] / brand_dept["completedRevenue"].replace(0, pd.NA)
brand_rows = []
for dept in sorted(brand_dept["department"].unique()):
    subset = brand_dept[brand_dept["department"] == dept].sort_values("completedRevenue", ascending=False).head(12)
    for _, r in subset.iterrows():
        brand_rows.append(
            {
                "department": dept,
                "brand": r["brand_name"],
                "completedRevenue": round(float(r["completedRevenue"]), 2),
                "returnedRevenue": round(float(r["returnedRevenue"]), 2),
                "estGrossProfit": round(float(r["estGrossProfit"]), 2),
                "marginPct": round(float(r["marginPct"]), 2) if pd.notna(r["marginPct"]) else None,
                "products": int(r["products"]),
            }
        )

product_rows = []
for dept in sorted(products["department"].unique()):
    subset = products[products["department"] == dept].sort_values("completed_revenue", ascending=False).head(12)
    for i, (_, r) in enumerate(subset.iterrows()):
        product_rows.append(
            {
                "department": dept,
                "rank": i + 1,
                "productId": int(r["product_id"]),
                "name": r["product_name"],
                "brand": r["brand_name"],
                "category": r["category"],
                "completedRevenue": round(float(r["completed_revenue"]), 2),
                "returnedRevenue": round(float(r["returned_revenue"]), 2),
                "netRevenue": round(float(r["net_revenue"]), 2),
                "estGrossProfit": round(float(r["estimated_gross_profit"]), 2),
                "marginPct": round(float(r["estimated_gross_margin_pct"]), 2) if pd.notna(r["estimated_gross_margin_pct"]) else None,
                "returnedUnitShare": round(float(r["returned_unit_share_pct"]), 2),
                "completedUnits": int(r["completed_units"]),
            }
        )

rule_rows = [
    {
        "antecedent": r["antecedent_category"],
        "recommended": r["recommended_category"],
        "supportCount": int(r["support_count"]),
        "confidencePct": round(float(r["confidence_pct"]), 2),
        "lift": round(float(r["lift"]), 3),
    }
    for _, r in rules.head(15).iterrows()
]
recommendation_rows = [
    {
        "bought": r["customer_bought_category"],
        "recommend": r["recommended_category"],
        "confidencePct": round(float(r["confidence_pct"]), 2),
        "lift": round(float(r["lift"]), 3),
        "products": [p.strip() for p in str(r["top_products_to_recommend"]).split("|") if p.strip()],
    }
    for _, r in recommendations.head(15).iterrows()
]

product_kpis = {
    "completedRevenue": round(float(departments["completed_revenue"].sum()), 2),
    "returnedRevenue": round(float(departments["returned_revenue"].sum()), 2),
    "netRevenue": round(float(departments["net_revenue"].sum()), 2),
    "estGrossProfit": round(est_gross_profit, 2),
    "grossMarginPct": round(100 * est_gross_profit / float(departments["completed_revenue"].sum()), 2),
    "returnedUnitShare": round(100 * float(departments["returned_units"].sum()) / (float(departments["completed_units"].sum()) + float(departments["returned_units"].sum())), 2),
    "categories": int(categories["category"].nunique()),
    "brands": int(brands["brand_name"].nunique()),
    "products": int(products["product_id"].nunique()),
}

# ---------------------------------------------------------------- forecast page
model_compare_rows = [
    {
        "model": r["model"],
        "mae": round(float(r["MAE"]), 2),
        "rmse": round(float(r["RMSE"]), 2),
        "wape": round(float(r["WAPE_pct"]), 2),
        "trainObs": int(r["training_observations"]),
        "testObs": int(r["testing_observations"]),
        "testStart": r["test_start"],
        "testEnd": r["test_end"],
    }
    for _, r in model_compare.iterrows()
]
forecast_test = model_compare.iloc[0]
forecast_kpis = {
    "model": forecast_test["model"],
    "wape": round(float(forecast_test["WAPE_pct"]), 2),
    "mae": round(float(forecast_test["MAE"]), 2),
    "rmse": round(float(forecast_test["RMSE"]), 2),
    "testStart": forecast_test["test_start"],
    "testEnd": forecast_test["test_end"],
    "testMonths": int(forecast_test["testing_observations"]),
    "trainMonths": int(forecast_test["training_observations"]),
    "nextSixTotal": round(float(forecast["forecasted_gross_completed_revenue"].sum()), 2),
    "nextSixAvg": round(float(forecast["forecasted_gross_completed_revenue"].mean()), 2),
}

# ---------------------------------------------------------------- AI page
metrics_rows = frame_records(clv_metrics.round(4))
classifier_test = clv_metrics[(clv_metrics["split"] == "Test_2025") & (clv_metrics["model"] == "Purchase classifier")].iloc[0]
regressor_test = clv_metrics[(clv_metrics["split"] == "Test_2025") & (clv_metrics["model"] == "Two-stage expected sales model")].iloc[0]
fi_classifier = feature_importance[feature_importance["model"] == "Purchase classifier"].head(12)
fi_regressor = feature_importance[feature_importance["model"] == "Conditional sales regressor"].head(12)


def short_feature(name: str) -> str:
    name = name.replace("numeric__", "").replace("categorical__", "")
    return name.replace("_", " ")


def fi_rows(df: pd.DataFrame) -> list[dict]:
    return [
        {"feature": short_feature(r["feature"]), "raw": r["feature"], "importance": round(float(r["importance"]), 4)}
        for _, r in df.iterrows()
    ]


prediction_rows = [
    {
        "customerId": int(r["customer_id"]),
        "gender": r["gender"],
        "country": r["country"],
        "trafficSource": r["traffic_source"],
        "lifetimeOrders": int(r["lifetime_order_count"]),
        "prior12mOrders": int(r["prior_12m_order_count"]),
        "daysSinceLastOrder": round(float(r["days_since_last_order"]), 1),
        "prob": round(float(r["predicted_purchase_probability"]), 4),
        "salesIfBuyer": round(float(r["predicted_sales_if_buyer"]), 2),
        "expectedSales": round(float(r["predicted_expected_12m_sales"]), 2),
    }
    for _, r in top_predicted.iterrows()
]

prob_edges = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
prob_counts = pd.cut(clv_predictions["predicted_purchase_probability"], bins=prob_edges, right=False).value_counts().sort_index()
prob_hist = [
    {
        "bin": f"{int(prob_edges[i] * 100)}-{int(prob_edges[i + 1] * 100)}%",
        "customers": int(prob_counts.iloc[i]),
    }
    for i in range(len(prob_edges) - 1)
]

scatter_sample = clv_predictions.sample(n=min(400, len(clv_predictions)), random_state=42)
scatter_rows = [
    {
        "predicted": round(float(r["predicted_expected_12m_sales"]), 2),
        "actual": round(float(r["actual_future_12m_sales"]), 2),
        "buyer": int(r["actual_future_buyer"]),
    }
    for _, r in scatter_sample.iterrows()
]

ai_kpis = {
    "customersScored": int(classifier_test["customers"]),
    "rocAuc": round(float(classifier_test["roc_auc"]), 3),
    "averagePrecision": round(float(classifier_test["average_precision"]), 3),
    "brier": round(float(classifier_test["brier_score"]), 3),
    "actualBuyerShare": round(float(classifier_test["actual_future_buyer_share_pct"]), 2),
    "predictedBuyerShare": round(float(classifier_test["predicted_future_buyer_probability_pct"]), 2),
    "regressorWape": round(float(regressor_test["wape_pct"]), 2),
    "regressorR2": round(float(regressor_test["r2"]), 4),
    "regressorBias": round(float(regressor_test["total_prediction_bias_pct"]), 2),
    "actualTotalSales": round(float(regressor_test["actual_total_sales"]), 2),
    "predictedTotalSales": round(float(regressor_test["predicted_total_sales"]), 2),
    "highPotentialCount": int((clv_predictions["predicted_purchase_probability"] >= 0.5).sum()),
    "meanProbability": round(float(clv_predictions["predicted_purchase_probability"].mean()), 4),
    "meanExpectedSales": round(float(clv_predictions["predicted_expected_12m_sales"].mean()), 2),
    "top100ExpectedTotal": round(float(top_predicted["predicted_expected_12m_sales"].sum()), 2),
    "top100MeanExpected": round(float(top_predicted["predicted_expected_12m_sales"].mean()), 2),
}

# ---------------------------------------------------------------- executive overview
monthly_revenue_last_12 = monthly_series[-12:]
revenue_last_12 = sum(m["gross"] for m in monthly_revenue_last_12)
top_decile = decile_rows[-1]
insights = [
    {
        "id": "concentration",
        "title": "Revenue is concentrated in a small buyer group",
        "body": f"The top 10% of buyers by historical value ({top_decile['customers']:,} customers) hold {top_decile['valueShare']:.1f}% of total historical customer value.",
        "source": "Rule-based",
        "tone": "neutral",
    },
    {
        "id": "repeat",
        "title": "Repeat buyers drive most retention value",
        "body": f"{repeat_customers:,} of {buyers:,} buyers are repeat customers ({repeat_rate:.1f}%). The loyal cluster holds {segments[1]['repeatShare']:.1f}% of repeat-customer records.",
        "source": "Rule-based",
        "tone": "positive",
    },
    {
        "id": "forecast",
        "title": "Forecast growth continues but with wide error",
        "body": f"The Exponential Smoothing model projects ${forecast_kpis['nextSixTotal']:,.0f} in completed revenue over the next six months. Backtest WAPE is {forecast_kpis['wape']:.1f}%, so treat each month as a range, not a promise.",
        "source": "Model output",
        "tone": "warning",
    },
    {
        "id": "clv",
        "title": "Predictive CLV is directional only",
        "body": f"On 2025 test customers the expected-sales model explains little variance (R² {ai_kpis['regressorR2']:.3f}, WAPE {ai_kpis['regressorWape']:.1f}%). Use rankings for prioritisation, not for booked revenue.",
        "source": "Model output",
        "tone": "warning",
    },
    {
        "id": "returns",
        "title": "Returns materially reduce net revenue",
        "body": f"Returned revenue is ${returned_revenue:,.0f}, or {100 * returned_revenue / gross_completed:,.1f}% of gross completed revenue.",
        "source": "Rule-based",
        "tone": "negative",
    },
]

overview = {
    "generatedAt": pd.Timestamp.now(tz="UTC").isoformat(),
    "dataStart": data_start,
    "dataEnd": data_end,
    "snapshotDate": str(rfm_summary["snapshot_date"])[:10],
    "kpis": {
        "grossCompletedRevenue": round(gross_completed, 2),
        "returnedRevenue": round(returned_revenue, 2),
        "netRevenue": round(net_revenue, 2),
        "completedItems": completed_items,
        "returnedItems": returned_items,
        "estimatedGrossProfit": round(est_gross_profit, 2),
        "totalCustomers": total_customers,
        "qualifyingBuyers": buyers,
        "qualifyingOrders": qualifying_orders,
        "repeatCustomers": repeat_customers,
        "repeatRate": round(repeat_rate, 2),
        "avgOrdersPerCustomer": round(avg_orders_per_customer, 2),
        "totalHistoricalValue": round(total_hist_value, 2),
        "last12Gross": round(revenue_last_12, 2),
        "partialMonth": {
            "month": "2026-12",
            "recordedDays": int(partial_month["recorded_days"]),
            "gross": round(float(partial_month["gross_completed_revenue"]), 2),
            "net": round(float(partial_month["net_revenue"]), 2),
        },
        "returnShareOfGross": round(100 * returned_revenue / gross_completed, 2),
    },
    "monthly": monthly_series,
    "forecast": forecast_rows,
    "segments": segments,
    "deciles": decile_rows,
    "insights": insights,
}

# ---------------------------------------------------------------- meta / model page
session_origin = read_csv("reports/synthetic_session_origin_summary.csv")
meta = {
    "generatedAt": pd.Timestamp.now(tz="UTC").isoformat(),
    "dataStart": data_start,
    "dataEnd": data_end,
    "snapshotDate": str(rfm_summary["snapshot_date"])[:10],
    "forecastHorizon": "2027-01 to 2027-06",
    "sources": {
        "orders": "data/processed/orders.parquet",
        "orderItems": "data/processed/order_items.parquet",
        "dailySales": "data/processed/daily_sales.parquet",
        "customers": "data/processed/customers.parquet",
        "customerSegments": "data/processed/customer_segments.parquet",
        "historicalValue": "data/processed/customer_historical_value_profiles.parquet",
        "clvSnapshots": "data/processed/clv_training_snapshots.parquet",
        "forecast": "reports/monthly_sales_forecast_next_6_months.csv",
        "models": "reports/predictive_clv_model_metrics.csv",
    },
    "notes": [
        "Revenue is gross completed item value. Returned revenue is subtracted to get net revenue.",
        "The December 2026 month is partial (18 recorded days) and is excluded from trend comparisons.",
        "Anonymous website sessions are synthetic; identified order sequences come from real order events.",
        "Predictive CLV is experimental 12-month expected sales, not proven lifetime profitability.",
        "Estimated gross profit uses product cost and sale price, not accounting profit.",
    ],
    "funnel": {
        "stages": [
            {
                "event": r["event_type"].capitalize(),
                "events": int(r["total_events"]),
                "sessions": int(r["unique_sessions"]),
                "pct": round(float(r["percentage_of_all_sessions"]), 2),
            }
            for _, r in funnel_stage.iterrows()
        ],
        "bySource": [
            {
                "source": r["traffic_source"],
                "sessions": int(r["total_sessions"]),
                "purchaseSessions": int(r["sessions_with_purchase"]),
                "productToCart": round(float(r["product_to_cart_conversion_pct"]), 2),
                "cartToPurchase": round(float(r["cart_to_purchase_conversion_pct"]), 2),
                "productToPurchase": round(float(r["product_to_purchase_conversion_pct"]), 2),
            }
            for _, r in funnel_source.iterrows()
        ],
    },
    "dataset": {
        "customers": 100000,
        "orders": int(read_parquet("data/processed/orders.parquet").shape[0]),
        "orderItems": int(read_parquet("data/processed/order_items.parquet").shape[0]),
        "products": int(read_parquet("data/processed/products.parquet").shape[0]),
        "days": int(len(daily)),
        "syntheticSessions": int(session_origin.loc[session_origin["session_origin"] == "anonymous_synthetic_visitor", "sessions"].sum()),
        "syntheticEvents": int(session_origin.loc[session_origin["session_origin"] == "anonymous_synthetic_visitor", "total_events"].sum()),
        "identifiedSessions": int(session_origin.loc[session_origin["session_origin"] == "identified_order_sequence", "sessions"].sum()),
        "identifiedEvents": int(session_origin.loc[session_origin["session_origin"] == "identified_order_sequence", "total_events"].sum()),
    },
    "kmeans": frame_records(kmeans),
}

write("overview.json", overview)
write("customers.json", {
    "kpis": customer_kpis,
    "clusters": segments,
    "deciles": decile_rows,
    "concentration": concentration_rows,
    "clusterDeciles": cluster_deciles,
    "intervalHistogram": interval_hist,
    "intervalMetrics": interval_metrics,
    "orderFrequency": frame_records(order_freq),
    "cohorts": cohort_rows,
    "newReturning": new_returning_rows,
    "topCustomers": top_value_rows,
    "notes": [
        "Historical customer value is observed qualifying sales, not a forecast.",
        "Cohorts are monthly acquisition groups; retention is the share with an order in that month index.",
        "Clusters come from KMeans on RFM features (k=2).",
    ],
})
write("products.json", {
    "kpis": product_kpis,
    "departments": department_rows,
    "categories": category_rows,
    "brands": brand_rows,
    "products": product_rows,
    "rules": rule_rows,
    "recommendations": recommendation_rows,
    "notes": [
        "Estimated gross profit = completed revenue - completed item cost.",
        "Returned revenue is not profit; it is the value of returned items.",
        "Category association rules use basket co-occurrence across completed orders.",
    ],
})
write("forecast.json", {
    "kpis": forecast_kpis,
    "history": monthly_series,
    "daily": daily_series_rows,
    "forecast": forecast_rows,
    "models": model_compare_rows,
    "notes": [
        "Forecast values are monthly gross completed revenue, not net revenue.",
        "No uncertainty interval is stored in the pipeline output, so none is shown.",
        "Test window is 2025-05 to 2026-11 (19 months); training uses 75 months.",
    ],
})
write("ai.json", {
    "kpis": ai_kpis,
    "metrics": metrics_rows,
    "featureImportance": {
        "classifier": fi_rows(fi_classifier),
        "regressor": fi_rows(fi_regressor),
    },
    "topPredicted": prediction_rows,
    "probabilityHistogram": prob_hist,
    "scatter": scatter_rows,
    "notes": [
        "Probabilities are P(future 12-month buyer) from the purchase classifier.",
        "Expected 12-month sales = P(buyer) x predicted sales conditional on purchase.",
        "Metrics are measured on 2025 test customers that were not used for training.",
        "This is experimental, not a proven lifetime-value estimate.",
    ],
})
write("meta.json", meta)

# Console verification of the values used on screen
print("\nREAL VALUES")
print(f"gross={gross_completed:,.2f} returned={returned_revenue:,.2f} net={net_revenue:,.2f}")
print(f"customers={total_customers:,} buyers={buyers:,} orders={qualifying_orders:,} repeat={repeat_rate}%")
print(f"est profit={est_gross_profit:,.2f}  forecast 6m={forecast_kpis['nextSixTotal']:,.2f}")
print(f"test auc={ai_kpis['rocAuc']} ap={ai_kpis['averagePrecision']} r2={ai_kpis['regressorR2']}")
