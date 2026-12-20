
from pathlib import Path

import pandas as pd
import numpy as np


# ============================================================
# 1. PROJECT PATHS
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

PROCESSED_DIR = ROOT / "data" / "processed"
REPORT_DIR = ROOT / "reports"

PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
REPORT_DIR.mkdir(parents=True, exist_ok=True)

ORDERS_FILE = PROCESSED_DIR / "orders.parquet"
ITEMS_FILE = PROCESSED_DIR / "order_items.parquet"

OUTPUT_PARQUET = PROCESSED_DIR / "daily_sales.parquet"
OUTPUT_CSV = REPORT_DIR / "daily_sales_summary.csv"


# ============================================================
# 2. PROJECT HEADER
# ============================================================

print("=" * 70)
print("AI CUSTOMER GROWTH ECOSYSTEM")
print("DAILY SALES DATASET GENERATION")
print("=" * 70)


# ============================================================
# 3. CHECK INPUT FILES
# ============================================================

if not ORDERS_FILE.exists():
    raise FileNotFoundError(
        f"Orders dataset not found: {ORDERS_FILE}"
    )

if not ITEMS_FILE.exists():
    raise FileNotFoundError(
        f"Order items dataset not found: {ITEMS_FILE}"
    )


# ============================================================
# 4. LOAD DATA
# ============================================================

orders = pd.read_parquet(ORDERS_FILE)
items = pd.read_parquet(ITEMS_FILE)

print("\nDATA LOADING")
print("-" * 70)

print("Orders loaded:", f"{len(orders):,}")
print("Order items loaded:", f"{len(items):,}")


# ============================================================
# 5. VALIDATE REQUIRED COLUMNS
# ============================================================

required_orders = {
    "order_id",
    "created_at"
}

required_items = {
    "order_id",
    "sale_price",
    "status"
}

missing_order_columns = required_orders - set(orders.columns)
missing_item_columns = required_items - set(items.columns)

if missing_order_columns:
    raise ValueError(
        f"Missing order columns: {missing_order_columns}"
    )

if missing_item_columns:
    raise ValueError(
        f"Missing order item columns: {missing_item_columns}"
    )

if orders["order_id"].isna().any():
    raise ValueError(
        "Null order IDs found in orders dataset."
    )

if items["order_id"].isna().any():
    raise ValueError(
        "Null order IDs found in order items dataset."
    )

if orders["order_id"].duplicated().any():
    raise ValueError(
        "Duplicate order IDs found in orders dataset."
    )


# ============================================================
# 6. PREPARE ORDER DATES
# ============================================================

orders["created_at"] = pd.to_datetime(
    orders["created_at"],
    utc=True,
    errors="coerce"
)

invalid_order_dates = orders["created_at"].isna().sum()

# Remove records that do not have a valid parent order date.
orders = orders.dropna(
    subset=["order_id", "created_at"]
).copy()

# Use the parent order creation date as the transaction date.
# Convert timestamps to UTC and remove timezone information.
orders["order_date"] = (
    orders["created_at"]
    .dt.tz_convert(None)
    .dt.normalize()
)

# Exclude the current UTC day and all future dates.
# This prevents incomplete current-day data from entering
# the historical forecasting dataset.

today_utc = (
    pd.Timestamp.now(tz="UTC")
    .tz_localize(None)
    .normalize()
)

orders = orders[
    orders["order_date"] < today_utc
].copy()

if orders.empty:
    raise ValueError(
        "No valid historical orders found after date filtering."
    )

print("\nORDER DATE VALIDATION")
print("-" * 70)

print("Invalid order dates removed:", f"{invalid_order_dates:,}")
print("Historical orders retained:", f"{len(orders):,}")
print("First order date:", orders["order_date"].min())
print("Last order date:", orders["order_date"].max())


# ============================================================
# 7. PREPARE ORDER ITEMS
# ============================================================

items["status_clean"] = (
    items["status"]
    .astype("string")
    .str.strip()
    .str.lower()
)

items["sale_price"] = pd.to_numeric(
    items["sale_price"],
    errors="coerce"
)

if items["sale_price"].isna().any():
    invalid_prices = items["sale_price"].isna().sum()

    raise ValueError(
        f"Invalid sale_price values found: {invalid_prices:,}"
    )

if (items["sale_price"] < 0).any():
    raise ValueError(
        "Negative sale_price values found."
    )

# Keep completed and returned item records for revenue analysis.
valid_statuses = {
    "complete",
    "returned"
}

sales_items = items[
    items["status_clean"].isin(valid_statuses)
].copy()

if sales_items.empty:
    raise ValueError(
        "No completed or returned order items found."
    )

print("\nORDER ITEM VALIDATION")
print("-" * 70)

print("Completed item rows:", f"{(sales_items['status_clean'] == 'complete').sum():,}")
print("Returned item rows:", f"{(sales_items['status_clean'] == 'returned').sum():,}")
print("Recognized item rows:", f"{len(sales_items):,}")


# ============================================================
# 8. JOIN ITEMS WITH PARENT ORDER DATES
# ============================================================

sales = sales_items.merge(
    orders[["order_id", "order_date"]],
    on="order_id",
    how="inner",
    validate="many_to_one"
)

unmatched_items = len(sales_items) - len(sales)

if sales.empty:
    raise ValueError(
        "No recognized sales items matched the historical orders."
    )

if unmatched_items > 0:
    print(
        "\nWarning: Unmatched recognized order items:",
        f"{unmatched_items:,}"
    )

print("\nSALES DATA JOIN")
print("-" * 70)

print("Matched sales and return rows:", f"{len(sales):,}")
print("Unmatched item rows:", f"{unmatched_items:,}")


# ============================================================
# 9. CALCULATE REVENUE COMPONENTS
# ============================================================

sales["completed_revenue"] = np.where(
    sales["status_clean"] == "complete",
    sales["sale_price"],
    0.0
)

sales["returned_revenue"] = np.where(
    sales["status_clean"] == "returned",
    sales["sale_price"],
    0.0
)

sales["completed_items"] = (
    sales["status_clean"] == "complete"
).astype("int64")

sales["returned_items"] = (
    sales["status_clean"] == "returned"
).astype("int64")


# ============================================================
# 10. AGGREGATE DAILY REVENUE
# ============================================================

sales_daily = sales.groupby("order_date").agg(
    gross_completed_revenue=(
        "completed_revenue",
        "sum"
    ),

    returned_revenue=(
        "returned_revenue",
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

    recognized_orders=(
        "order_id",
        "nunique"
    )
)


# ============================================================
# 11. AGGREGATE ALL DAILY ORDERS
# ============================================================

# Count every order from the parent orders dataset.
# This includes orders with statuses other than complete
# or returned.

orders_daily = orders.groupby("order_date").agg(
    total_orders=(
        "order_id",
        "nunique"
    )
)


# ============================================================
# 12. COMBINE DAILY ORDER AND REVENUE DATA
# ============================================================

daily = orders_daily.join(
    sales_daily,
    how="left"
)

if daily.empty:
    raise ValueError(
        "Daily aggregation produced an empty dataset."
    )


# ============================================================
# 13. BUILD A CONTINUOUS DAILY TIME SERIES
# ============================================================

full_dates = pd.date_range(
    start=orders["order_date"].min(),
    end=orders["order_date"].max(),
    freq="D"
)

daily = daily.reindex(full_dates)

daily.index.name = "date"

# Days without recognized sales receive zero revenue.
numeric_columns = [
    "gross_completed_revenue",
    "returned_revenue",
    "completed_items",
    "returned_items",
    "recognized_orders",
    "total_orders"
]

daily[numeric_columns] = daily[numeric_columns].fillna(0)

daily = daily.reset_index()


# ============================================================
# 14. CONVERT COUNT COLUMNS TO INTEGER
# ============================================================

count_columns = [
    "completed_items",
    "returned_items",
    "recognized_orders",
    "total_orders"
]

for column in count_columns:
    daily[column] = daily[column].astype("int64")


# ============================================================
# 15. CALCULATE NET REVENUE
# ============================================================

daily["net_revenue"] = (
    daily["gross_completed_revenue"]
    - daily["returned_revenue"]
)


# ============================================================
# 16. ADD TIME-BASED FEATURES
# ============================================================

daily["year"] = daily["date"].dt.year

daily["month"] = daily["date"].dt.month

# Monday = 0, Sunday = 6
daily["day_of_week"] = daily["date"].dt.day_of_week

daily["day_of_month"] = daily["date"].dt.day

daily["is_weekend"] = (
    daily["day_of_week"] >= 5
).astype("int64")


# ============================================================
# 17. REORDER COLUMNS
# ============================================================

column_order = [
    "date",
    "gross_completed_revenue",
    "returned_revenue",
    "net_revenue",
    "completed_items",
    "returned_items",
    "total_orders",
    "recognized_orders",
    "year",
    "month",
    "day_of_week",
    "day_of_month",
    "is_weekend"
]

daily = daily[column_order]


# ============================================================
# 18. DATA QUALITY VALIDATION
# ============================================================

print("\n" + "=" * 70)
print("DAILY SALES DATA VALIDATION")
print("=" * 70)

print("\nDATE INFORMATION")
print("-" * 70)

print(
    "Date range:",
    daily["date"].min(),
    "to",
    daily["date"].max()
)

print("Number of days:", f"{len(daily):,}")

print(
    "Expected continuous days:",
    len(
        pd.date_range(
            daily["date"].min(),
            daily["date"].max(),
            freq="D"
        )
    )
)

print("\nDATA QUALITY")
print("-" * 70)

print(
    "Missing values:",
    f"{daily.isna().sum().sum():,}"
)

print(
    "Duplicate dates:",
    f"{daily['date'].duplicated().sum():,}"
)

print(
    "Future dates:",
    f"{(daily['date'] >= today_utc).sum():,}"
)

print(
    "Negative gross revenue days:",
    f"{(daily['gross_completed_revenue'] < 0).sum():,}"
)

print(
    "Negative returned revenue days:",
    f"{(daily['returned_revenue'] < 0).sum():,}"
)


# ============================================================
# 19. REVENUE SUMMARY
# ============================================================

total_completed_revenue = (
    daily["gross_completed_revenue"].sum()
)

total_returned_revenue = (
    daily["returned_revenue"].sum()
)

total_net_revenue = (
    daily["net_revenue"].sum()
)

average_daily_revenue = (
    daily["gross_completed_revenue"].mean()
)

average_daily_net_revenue = (
    daily["net_revenue"].mean()
)

print("\nREVENUE SUMMARY")
print("-" * 70)

print(
    "Total completed revenue:",
    f"{total_completed_revenue:,.2f}"
)

print(
    "Total returned revenue:",
    f"{total_returned_revenue:,.2f}"
)

print(
    "Total net revenue:",
    f"{total_net_revenue:,.2f}"
)

print(
    "Average daily completed revenue:",
    f"{average_daily_revenue:,.2f}"
)

print(
    "Average daily net revenue:",
    f"{average_daily_net_revenue:,.2f}"
)


# ============================================================
# 20. ORDER SUMMARY
# ============================================================

print("\nORDER SUMMARY")
print("-" * 70)

print(
    "Total unique historical orders:",
    f"{orders['order_id'].nunique():,}"
)

print(
    "Total orders across daily dataset:",
    f"{daily['total_orders'].sum():,}"
)

print(
    "Recognized orders:",
    f"{daily['recognized_orders'].sum():,}"
)

print(
    "Completed items:",
    f"{daily['completed_items'].sum():,}"
)

print(
    "Returned items:",
    f"{daily['returned_items'].sum():,}"
)


# ============================================================
# 21. FINAL VALIDATION
# ============================================================

if daily.isna().sum().sum() > 0:
    raise ValueError(
        "Missing values detected in final daily sales dataset."
    )

if daily["date"].duplicated().any():
    raise ValueError(
        "Duplicate dates detected in final daily sales dataset."
    )

if not daily["date"].is_monotonic_increasing:
    raise ValueError(
        "Daily dates are not in chronological order."
    )

if (daily["date"] >= today_utc).any():
    raise ValueError(
        "Current-day or future records detected."
    )

if not np.allclose(
    daily["net_revenue"],
    daily["gross_completed_revenue"] - daily["returned_revenue"]
):
    raise ValueError(
        "Net revenue calculation validation failed."
    )

print("\nAll final validation checks passed.")


# ============================================================
# 22. SAVE PROCESSED DATASETS
# ============================================================

daily.to_parquet(
    OUTPUT_PARQUET,
    index=False
)

daily.to_csv(
    OUTPUT_CSV,
    index=False
)


# ============================================================
# 23. DISPLAY RESULTS
# ============================================================

print("\n" + "=" * 70)
print("DAILY SALES DATASET COMPLETED SUCCESSFULLY")
print("=" * 70)

print("\nFIRST FIVE ROWS")
print("-" * 70)

print(
    daily.head().to_string(index=False)
)

print("\nLAST FIVE ROWS")
print("-" * 70)

print(
    daily.tail().to_string(index=False)
)

print("\nGENERATED FILES")
print("-" * 70)

print("1. Processed Parquet:")
print(OUTPUT_PARQUET)

print("\n2. CSV Report:")
print(OUTPUT_CSV)

print("\n" + "=" * 70)
print("ALL DAILY SALES TASKS COMPLETED SUCCESSFULLY.")
print("=" * 70)
