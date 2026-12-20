
from pathlib import Path
import calendar

import pandas as pd
import numpy as np
import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt


# ============================================================
# 1. PROJECT PATHS
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

PROCESSED_DIR = ROOT / "data" / "processed"
REPORT_DIR = ROOT / "reports"

REPORT_DIR.mkdir(parents=True, exist_ok=True)

INPUT_FILE = PROCESSED_DIR / "daily_sales.parquet"

MONTHLY_OUTPUT = REPORT_DIR / "monthly_sales_summary.csv"
WEEKDAY_OUTPUT = REPORT_DIR / "weekday_sales_analysis.csv"

MONTHLY_PLOT = REPORT_DIR / "monthly_revenue_trend.png"
DAILY_PLOT = REPORT_DIR / "daily_revenue_trend.png"
WEEKDAY_PLOT = REPORT_DIR / "weekday_revenue_pattern.png"


# ============================================================
# 2. PROJECT HEADER
# ============================================================

print("=" * 70)
print("AI CUSTOMER GROWTH ECOSYSTEM")
print("SALES TIME SERIES ANALYSIS")
print("=" * 70)


# ============================================================
# 3. CHECK AND LOAD DATA
# ============================================================

if not INPUT_FILE.exists():
    raise FileNotFoundError(
        f"Daily sales dataset not found: {INPUT_FILE}\n"
        "Run build_daily_sales.py first."
    )

daily = pd.read_parquet(INPUT_FILE)

if daily.empty:
    raise ValueError("Daily sales dataset is empty.")

print("\nDATA LOADING")
print("-" * 70)

print("Records loaded:", f"{len(daily):,}")


# ============================================================
# 4. VALIDATE REQUIRED COLUMNS
# ============================================================

required_columns = {
    "date",
    "gross_completed_revenue",
    "returned_revenue",
    "net_revenue",
    "completed_items",
    "returned_items",
    "total_orders",
    "recognized_orders"
}

missing_columns = required_columns - set(daily.columns)

if missing_columns:
    raise ValueError(
        f"Missing required columns: {missing_columns}"
    )


# ============================================================
# 5. PREPARE DATA TYPES
# ============================================================

daily["date"] = pd.to_datetime(
    daily["date"],
    errors="coerce"
)

if daily["date"].isna().any():
    raise ValueError("Invalid dates found in daily sales data.")

numeric_columns = [
    "gross_completed_revenue",
    "returned_revenue",
    "net_revenue",
    "completed_items",
    "returned_items",
    "total_orders",
    "recognized_orders"
]

for column in numeric_columns:
    daily[column] = pd.to_numeric(
        daily[column],
        errors="coerce"
    )

if daily[numeric_columns].isna().any().any():
    raise ValueError("Missing or invalid numeric values found.")

daily = daily.sort_values("date").reset_index(drop=True)

if daily["date"].duplicated().any():
    raise ValueError("Duplicate dates found.")

if not daily["date"].is_monotonic_increasing:
    raise ValueError("Dates are not in chronological order.")


# ============================================================
# 6. GENERAL TIME SERIES SUMMARY
# ============================================================

print("\nTIME SERIES OVERVIEW")
print("-" * 70)

print("Start date:", daily["date"].min().date())
print("End date:", daily["date"].max().date())
print("Total observations:", f"{len(daily):,}")

print(
    "Total completed revenue:",
    f"{daily['gross_completed_revenue'].sum():,.2f}"
)

print(
    "Total returned revenue:",
    f"{daily['returned_revenue'].sum():,.2f}"
)

print(
    "Total net revenue:",
    f"{daily['net_revenue'].sum():,.2f}"
)

print(
    "Average daily completed revenue:",
    f"{daily['gross_completed_revenue'].mean():,.2f}"
)

print(
    "Median daily completed revenue:",
    f"{daily['gross_completed_revenue'].median():,.2f}"
)

print(
    "Zero completed-revenue days:",
    f"{(daily['gross_completed_revenue'] == 0).sum():,}"
)

print(
    "Negative net-revenue days:",
    f"{(daily['net_revenue'] < 0).sum():,}"
)


# ============================================================
# 7. MONTHLY SALES AGGREGATION
# ============================================================


# ============================================================
# 7. MONTHLY SALES AGGREGATION
# ============================================================

monthly = (
    daily.set_index("date")
    .resample("MS")
    .agg(
        gross_completed_revenue=(
            "gross_completed_revenue",
            "sum"
        ),
        returned_revenue=(
            "returned_revenue",
            "sum"
        ),
        net_revenue=(
            "net_revenue",
            "sum"
        ),
        completed_items=(
            "completed_items",
            "sum"
        ),
        returned_items=(
            "returned_items",
            "sum"
        ),
        total_orders=(
            "total_orders",
            "sum"
        ),
        recognized_orders=(
            "recognized_orders",
            "sum"
        ),
        recorded_days=(
            "gross_completed_revenue",
            "count"
        )
    )
    .reset_index()
)

monthly["year"] = monthly["date"].dt.year

monthly["month"] = monthly["date"].dt.month

monthly["month_name"] = monthly["date"].dt.month_name()

# Month-over-month revenue growth
monthly["revenue_growth_pct"] = (
    monthly["gross_completed_revenue"]
    .pct_change()
    .replace([np.inf, -np.inf], np.nan)
    * 100
)

monthly.to_csv(
    MONTHLY_OUTPUT,
    index=False
)

print("\nMonthly aggregation completed.")
print("Monthly records:", len(monthly))



# ============================================================
# 8. WEEKDAY SALES ANALYSIS
# ============================================================

daily["day_of_week"] = daily["date"].dt.day_of_week

daily["weekday_name"] = daily["date"].dt.day_name()

weekday = (
    daily.groupby(
        ["day_of_week", "weekday_name"],
        as_index=False
    )
    .agg(
        average_daily_revenue=(
            "gross_completed_revenue",
            "mean"
        ),
        median_daily_revenue=(
            "gross_completed_revenue",
            "median"
        ),
        total_revenue=(
            "gross_completed_revenue",
            "sum"
        ),
        average_net_revenue=(
            "net_revenue",
            "mean"
        ),
        average_orders=(
            "total_orders",
            "mean"
        ),
        number_of_days=(
            "date",
            "count"
        )
    )
    .sort_values("day_of_week")
)

weekday.to_csv(
    WEEKDAY_OUTPUT,
    index=False
)


# ============================================================
# 9. DAILY REVENUE ROLLING AVERAGE
# ============================================================

daily["revenue_7_day_avg"] = (
    daily["gross_completed_revenue"]
    .rolling(
        window=7,
        min_periods=1
    )
    .mean()
)

daily["revenue_30_day_avg"] = (
    daily["gross_completed_revenue"]
    .rolling(
        window=30,
        min_periods=1
    )
    .mean()
)


# ============================================================
# 10. MONTHLY REVENUE VISUALIZATION
# ============================================================

plt.figure(figsize=(14, 6))

plt.plot(
    monthly["date"],
    monthly["gross_completed_revenue"],
    label="Completed Revenue",
    linewidth=2
)

plt.plot(
    monthly["date"],
    monthly["returned_revenue"],
    label="Returned Revenue",
    linewidth=1.8
)

plt.title(
    "Monthly Sales and Returns Trend",
    fontsize=15
)

plt.xlabel("Month")
plt.ylabel("Revenue")

plt.legend()
plt.grid(alpha=0.25)

plt.tight_layout()

plt.savefig(
    MONTHLY_PLOT,
    dpi=200,
    bbox_inches="tight"
)

plt.close()


# ============================================================
# 11. DAILY REVENUE TREND
# ============================================================

plt.figure(figsize=(15, 6))

plt.plot(
    daily["date"],
    daily["gross_completed_revenue"],
    label="Daily Completed Revenue",
    alpha=0.35,
    linewidth=0.8
)

plt.plot(
    daily["date"],
    daily["revenue_7_day_avg"],
    label="7-Day Moving Average",
    linewidth=1.5
)

plt.plot(
    daily["date"],
    daily["revenue_30_day_avg"],
    label="30-Day Moving Average",
    linewidth=2
)

plt.title(
    "Daily Completed Revenue with Moving Averages",
    fontsize=15
)

plt.xlabel("Date")
plt.ylabel("Revenue")

plt.legend()
plt.grid(alpha=0.25)

plt.tight_layout()

plt.savefig(
    DAILY_PLOT,
    dpi=200,
    bbox_inches="tight"
)

plt.close()


# ============================================================
# 12. WEEKDAY REVENUE PATTERN
# ============================================================

plt.figure(figsize=(11, 6))

plt.bar(
    weekday["weekday_name"],
    weekday["average_daily_revenue"]
)

plt.title(
    "Average Completed Revenue by Weekday",
    fontsize=15
)

plt.xlabel("Day of Week")
plt.ylabel("Average Daily Revenue")

plt.xticks(rotation=25)

plt.grid(
    axis="y",
    alpha=0.25
)

plt.tight_layout()

plt.savefig(
    WEEKDAY_PLOT,
    dpi=200,
    bbox_inches="tight"
)

plt.close()


# ============================================================
# 13. TOP AND BOTTOM REVENUE MONTHS
# ============================================================

top_months = monthly.nlargest(
    5,
    "gross_completed_revenue"
)[
    [
        "date",
        "gross_completed_revenue",
        "returned_revenue",
        "net_revenue"
    ]
]

bottom_months = monthly.nsmallest(
    5,
    "gross_completed_revenue"
)[
    [
        "date",
        "gross_completed_revenue",
        "returned_revenue",
        "net_revenue"
    ]
]


# ============================================================
# 14. DISPLAY MONTHLY RESULTS
# ============================================================

print("\nMONTHLY SALES SUMMARY")
print("-" * 70)

print(
    monthly.tail(12).to_string(index=False)
)


# ============================================================
# 15. DISPLAY WEEKDAY RESULTS
# ============================================================

print("\nWEEKDAY SALES ANALYSIS")
print("-" * 70)

print(
    weekday.to_string(index=False)
)


# ============================================================
# 16. DISPLAY TOP REVENUE MONTHS
# ============================================================

print("\nTOP FIVE MONTHS BY COMPLETED REVENUE")
print("-" * 70)

print(
    top_months.to_string(index=False)
)


# ============================================================
# 17. DISPLAY LOWEST REVENUE MONTHS
# ============================================================

print("\nLOWEST FIVE MONTHS BY COMPLETED REVENUE")
print("-" * 70)

print(
    bottom_months.to_string(index=False)
)


# ============================================================
# 18. GENERATED FILES
# ============================================================

print("\n" + "=" * 70)
print("SALES TIME SERIES ANALYSIS COMPLETED")
print("=" * 70)

print("\nGENERATED REPORTS")
print("-" * 70)

print("1.", MONTHLY_OUTPUT)
print("2.", WEEKDAY_OUTPUT)

print("\nGENERATED VISUALIZATIONS")
print("-" * 70)

print("1.", MONTHLY_PLOT)
print("2.", DAILY_PLOT)
print("3.", WEEKDAY_PLOT)

print("\nALL SALES ANALYSIS TASKS COMPLETED SUCCESSFULLY.")
