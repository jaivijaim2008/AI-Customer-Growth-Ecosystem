
from pathlib import Path

import pandas as pd
import numpy as np


# ============================================================
# 1. PROJECT PATHS
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

DATA_DIR = ROOT / "data" / "processed"
REPORT_DIR = ROOT / "reports"

REPORT_DIR.mkdir(parents=True, exist_ok=True)

PRODUCTS_FILE = DATA_DIR / "products.parquet"
ITEMS_FILE = DATA_DIR / "order_items.parquet"
ORDERS_FILE = DATA_DIR / "orders.parquet"

PRODUCT_REPORT = REPORT_DIR / "product_sales_performance.csv"
CATEGORY_REPORT = REPORT_DIR / "category_sales_performance.csv"
BRAND_REPORT = REPORT_DIR / "brand_sales_performance.csv"
DEPARTMENT_REPORT = REPORT_DIR / "department_sales_performance.csv"


# ============================================================
# 2. PROJECT HEADER
# ============================================================

print("=" * 70)
print("AI CUSTOMER GROWTH ECOSYSTEM")
print("PRODUCT SALES PERFORMANCE ANALYSIS")
print("=" * 70)


# ============================================================
# 3. CHECK INPUT FILES
# ============================================================

for file in [PRODUCTS_FILE, ITEMS_FILE, ORDERS_FILE]:

    if not file.exists():
        raise FileNotFoundError(
            f"Required dataset not found: {file}"
        )


# ============================================================
# 4. LOAD DATASETS
# ============================================================

products = pd.read_parquet(PRODUCTS_FILE)
items = pd.read_parquet(ITEMS_FILE)
orders = pd.read_parquet(ORDERS_FILE)

print("\nDATA LOADING")
print("-" * 70)

print("Products:", f"{len(products):,}")
print("Order items:", f"{len(items):,}")
print("Orders:", f"{len(orders):,}")


# ============================================================
# 5. VALIDATE REQUIRED COLUMNS
# ============================================================

required_products = {
    "product_id",
    "cost",
    "name",
    "brand",
    "category",
    "department",
    "retail_price"
}

required_items = {
    "product_id",
    "order_id",
    "sale_price",
    "status"
}

required_orders = {
    "order_id",
    "created_at"
}

for dataset, required, label in [
    (products, required_products, "products"),
    (items, required_items, "order_items"),
    (orders, required_orders, "orders")
]:

    missing = required - set(dataset.columns)

    if missing:
        raise ValueError(
            f"Missing columns in {label}: {missing}"
        )


# ============================================================
# 6. VALIDATE NULL IDENTIFIERS
# ============================================================

for dataset, column, label in [
    (products, "product_id", "products"),
    (items, "product_id", "order_items"),
    (items, "order_id", "order_items"),
    (orders, "order_id", "orders")
]:

    if dataset[column].isna().any():

        raise ValueError(
            f"Null {column} values found in {label}."
        )


# ============================================================
# 7. NORMALIZE JOIN KEYS
# ============================================================

products["product_id"] = (
    products["product_id"]
    .astype("string")
    .str.strip()
)

items["product_id"] = (
    items["product_id"]
    .astype("string")
    .str.strip()
)

items["order_id"] = (
    items["order_id"]
    .astype("string")
    .str.strip()
)

orders["order_id"] = (
    orders["order_id"]
    .astype("string")
    .str.strip()
)

# Validate uniqueness after key normalization.

if products["product_id"].duplicated().any():
    raise ValueError("Duplicate product IDs found.")

if orders["order_id"].duplicated().any():
    raise ValueError("Duplicate order IDs found.")


# ============================================================
# 8. PREPARE PRODUCT INFORMATION
# ============================================================

products["unit_cost"] = pd.to_numeric(
    products["cost"],
    errors="coerce"
)

products["catalog_price"] = pd.to_numeric(
    products["retail_price"],
    errors="coerce"
)

if products["unit_cost"].isna().any():
    raise ValueError("Missing or invalid product cost values.")

if products["catalog_price"].isna().any():
    raise ValueError("Missing or invalid retail prices.")

if (products["unit_cost"] < 0).any():
    raise ValueError("Negative product costs found.")

if (products["catalog_price"] < 0).any():
    raise ValueError("Negative retail prices found.")


# Use fallback fields where available.

if "name_for_analysis" in products.columns:

    products["product_name"] = (
        products["name_for_analysis"]
        .fillna(products["name"])
    )

else:

    products["product_name"] = products["name"]


if "brand_for_analysis" in products.columns:

    products["brand_name"] = (
        products["brand_for_analysis"]
        .fillna(products["brand"])
    )

else:

    products["brand_name"] = products["brand"]


products["product_name"] = (
    products["product_name"]
    .fillna("Unknown Product")
)

products["brand_name"] = (
    products["brand_name"]
    .fillna("Unknown Brand")
)

products["category"] = (
    products["category"]
    .fillna("Unknown Category")
)

products["department"] = (
    products["department"]
    .fillna("Unknown Department")
)


# ============================================================
# 9. PREPARE HISTORICAL ORDER DATES
# ============================================================

orders["created_at"] = pd.to_datetime(
    orders["created_at"],
    utc=True,
    errors="coerce"
)

invalid_dates = orders["created_at"].isna().sum()

# Preserve all parent IDs for relationship auditing.
all_parent_order_ids = set(
    orders["order_id"]
)

orders = orders.dropna(
    subset=["order_id", "created_at"]
).copy()

orders["order_date"] = (
    orders["created_at"]
    .dt.tz_convert(None)
    .dt.normalize()
)

# Exclude the current UTC day and future dates.

today_utc = (
    pd.Timestamp.now(tz="UTC")
    .tz_localize(None)
    .normalize()
)

historical_orders = orders[
    orders["order_date"] < today_utc
].copy()

historical_order_ids = set(
    historical_orders["order_id"]
)

excluded_order_ids = (
    all_parent_order_ids - historical_order_ids
)

print("\nORDER DATE VALIDATION")
print("-" * 70)

print("Invalid order dates:", f"{invalid_dates:,}")
print("All parent orders:", f"{len(all_parent_order_ids):,}")
print("Historical orders:", f"{len(historical_orders):,}")
print("Current/future or invalid-date orders excluded:",
      f"{len(excluded_order_ids):,}")

if historical_orders.empty:
    raise ValueError("No historical orders available.")

print(
    "Start date:",
    historical_orders["order_date"].min()
)

print(
    "End date:",
    historical_orders["order_date"].max()
)


# ============================================================
# 10. CLEAN ORDER ITEMS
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
    raise ValueError("Invalid sale_price values found.")

if (items["sale_price"] < 0).any():
    raise ValueError("Negative sale_price values found.")

# Consider completed and returned items only.

valid_statuses = {
    "complete",
    "returned"
}

sales_items = items[
    items["status_clean"].isin(valid_statuses)
].copy()

print("\nRECOGNIZED ORDER ITEMS")
print("-" * 70)

print(
    "Completed items:",
    f"{(sales_items['status_clean'] == 'complete').sum():,}"
)

print(
    "Returned items:",
    f"{(sales_items['status_clean'] == 'returned').sum():,}"
)

print(
    "Recognized items:",
    f"{len(sales_items):,}"
)


# ============================================================
# 11. AUDIT ORDER ITEM RELATIONSHIPS
# ============================================================

item_order_ids = set(
    sales_items["order_id"]
)

orphan_order_ids = (
    item_order_ids - all_parent_order_ids
)

excluded_item_order_ids = (
    item_order_ids & excluded_order_ids
)

print("\nORDER RELATIONSHIP AUDIT")
print("-" * 70)

print(
    "Order IDs without parent order:",
    f"{len(orphan_order_ids):,}"
)

print(
    "Order IDs excluded by historical cutoff:",
    f"{len(excluded_item_order_ids):,}"
)

# Keep only items with historical parent orders.

historical_items = sales_items[
    sales_items["order_id"].isin(
        historical_order_ids
    )
].copy()

excluded_item_rows = (
    len(sales_items) - len(historical_items)
)

print(
    "Item rows excluded from historical analysis:",
    f"{excluded_item_rows:,}"
)


# ============================================================
# 12. JOIN ITEMS WITH PARENT ORDER DATES
# ============================================================

sales = historical_items.merge(
    historical_orders[
        ["order_id", "order_date"]
    ],
    on="order_id",
    how="inner",
    validate="many_to_one"
)

if sales.empty:
    raise ValueError(
        "No recognized sales items matched historical orders."
    )

if len(sales) != len(historical_items):
    raise ValueError(
        "Some historical order items failed the parent order join."
    )

print("\nORDER JOIN VALIDATION")
print("-" * 70)

print("Matched items:", f"{len(sales):,}")
print("Unmatched historical item rows:", 0)


# ============================================================
# 13. JOIN WITH PRODUCT CATALOGUE
# ============================================================

product_columns = [
    "product_id",
    "product_name",
    "brand_name",
    "category",
    "department",
    "unit_cost",
    "catalog_price"
]

sales = sales.merge(
    products[product_columns],
    on="product_id",
    how="left",
    validate="many_to_one",
    indicator=True
)

unmatched_products = (
    sales["_merge"] != "both"
).sum()

if unmatched_products > 0:

    raise ValueError(
        f"{unmatched_products:,} order items do not match "
        "the product catalogue."
    )

sales = sales.drop(
    columns="_merge"
)

print("\nPRODUCT JOIN VALIDATION")
print("-" * 70)

print("Product matches:", f"{len(sales):,}")
print("Unmatched product IDs:", f"{unmatched_products:,}")


# ============================================================
# 14. CALCULATE SALES METRICS
# ============================================================

sales["is_completed"] = (
    sales["status_clean"] == "complete"
)

sales["is_returned"] = (
    sales["status_clean"] == "returned"
)

sales["completed_revenue"] = np.where(
    sales["is_completed"],
    sales["sale_price"],
    0.0
)

sales["returned_revenue"] = np.where(
    sales["is_returned"],
    sales["sale_price"],
    0.0
)

sales["completed_units"] = (
    sales["is_completed"].astype("int64")
)

sales["returned_units"] = (
    sales["is_returned"].astype("int64")
)

# Estimated merchandise cost for completed items.

sales["completed_cost"] = np.where(
    sales["is_completed"],
    sales["unit_cost"],
    0.0
)

# Estimated gross profit on completed merchandise.

sales["estimated_gross_profit"] = (
    sales["completed_revenue"]
    - sales["completed_cost"]
)

# Order IDs for distinct order calculations.

sales["completed_order_id"] = (
    sales["order_id"].where(
        sales["is_completed"]
    )
)

sales["returned_order_id"] = (
    sales["order_id"].where(
        sales["is_returned"]
    )
)


# ============================================================
# 15. PRODUCT-LEVEL PERFORMANCE
# ============================================================

product_sales = (
    sales.groupby(
        "product_id",
        as_index=False
    )
    .agg(
        completed_units=(
            "completed_units",
            "sum"
        ),

        returned_units=(
            "returned_units",
            "sum"
        ),

        completed_revenue=(
            "completed_revenue",
            "sum"
        ),

        returned_revenue=(
            "returned_revenue",
            "sum"
        ),

        completed_cost=(
            "completed_cost",
            "sum"
        ),

        estimated_gross_profit=(
            "estimated_gross_profit",
            "sum"
        ),

        completed_orders=(
            "completed_order_id",
            "nunique"
        ),

        returned_orders=(
            "returned_order_id",
            "nunique"
        )
    )
)


# Include all catalogue products, including unsold products.

performance = products[
    product_columns
].merge(
    product_sales,
    on="product_id",
    how="left",
    validate="one_to_one"
)


# Replace missing sales values with zero.

metric_columns = [
    "completed_units",
    "returned_units",
    "completed_revenue",
    "returned_revenue",
    "completed_cost",
    "estimated_gross_profit",
    "completed_orders",
    "returned_orders"
]

performance[metric_columns] = (
    performance[metric_columns]
    .fillna(0)
)


# Convert count fields to integers.

integer_columns = [
    "completed_units",
    "returned_units",
    "completed_orders",
    "returned_orders"
]

for column in integer_columns:

    performance[column] = (
        performance[column]
        .astype("int64")
    )


# ============================================================
# 16. CALCULATE PRODUCT PERFORMANCE RATIOS
# ============================================================

performance["net_revenue"] = (
    performance["completed_revenue"]
    - performance["returned_revenue"]
)

performance["average_selling_price"] = np.where(
    performance["completed_units"] > 0,

    performance["completed_revenue"]
    / performance["completed_units"],

    0
)

recognized_units = (
    performance["completed_units"]
    + performance["returned_units"]
)

performance["returned_unit_share_pct"] = np.where(
    recognized_units > 0,

    performance["returned_units"]
    / recognized_units * 100,

    0
)

total_completed_revenue = (
    performance["completed_revenue"].sum()
)

performance["revenue_share_pct"] = np.where(
    total_completed_revenue > 0,

    performance["completed_revenue"]
    / total_completed_revenue * 100,

    0
)

performance["estimated_gross_margin_pct"] = np.where(
    performance["completed_revenue"] > 0,

    performance["estimated_gross_profit"]
    / performance["completed_revenue"] * 100,

    0
)

performance = performance.sort_values(
    "completed_revenue",
    ascending=False
).reset_index(drop=True)


# ============================================================
# 17. SAVE PRODUCT-LEVEL REPORT
# ============================================================

performance.to_csv(
    PRODUCT_REPORT,
    index=False
)


# ============================================================
# 18. GROUP-LEVEL PERFORMANCE FUNCTION
# ============================================================

def build_group_summary(data, group_columns):

    # Aggregate product performance metrics.

    summary = (
        data.groupby(
            group_columns,
            dropna=False
        )
        .agg(
            product_count=(
                "product_id",
                "nunique"
            ),

            selling_product_count=(
                "completed_units",
                lambda values: (values > 0).sum()
            ),

            completed_units=(
                "completed_units",
                "sum"
            ),

            returned_units=(
                "returned_units",
                "sum"
            ),

            completed_revenue=(
                "completed_revenue",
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

            estimated_gross_profit=(
                "estimated_gross_profit",
                "sum"
            )
        )
        .reset_index()
    )


    # IMPORTANT:
    # Calculate distinct completed and returned orders
    # directly from transaction-level sales records.
    #
    # Do not sum product-level order counts because one
    # order can contain multiple products from the same group.

    order_summary = (
        sales.groupby(
            group_columns,
            dropna=False
        )
        .agg(
            unique_completed_orders=(
                "completed_order_id",
                "nunique"
            ),

            unique_returned_orders=(
                "returned_order_id",
                "nunique"
            )
        )
        .reset_index()
    )

    summary = summary.merge(
        order_summary,
        on=group_columns,
        how="left",
        validate="one_to_one"
    )

    order_columns = [
        "unique_completed_orders",
        "unique_returned_orders"
    ]

    summary[order_columns] = (
        summary[order_columns]
        .fillna(0)
        .astype("int64")
    )


    # Return share among recognized item units.

    recognized_units = (
        summary["completed_units"]
        + summary["returned_units"]
    )

    summary["returned_unit_share_pct"] = np.where(
        recognized_units > 0,

        summary["returned_units"]
        / recognized_units * 100,

        0
    )


    # Share of total completed revenue.

    summary["revenue_share_pct"] = np.where(
        total_completed_revenue > 0,

        summary["completed_revenue"]
        / total_completed_revenue * 100,

        0
    )


    # Revenue per catalogue product.

    summary["average_revenue_per_product"] = np.where(
        summary["product_count"] > 0,

        summary["completed_revenue"]
        / summary["product_count"],

        0
    )


    # Revenue per product that actually sold.

    summary["average_revenue_per_selling_product"] = np.where(
        summary["selling_product_count"] > 0,

        summary["completed_revenue"]
        / summary["selling_product_count"],

        0
    )


    # Estimated gross margin.

    summary["estimated_gross_margin_pct"] = np.where(
        summary["completed_revenue"] > 0,

        summary["estimated_gross_profit"]
        / summary["completed_revenue"] * 100,

        0
    )

    summary = summary.sort_values(
        "completed_revenue",
        ascending=False
    ).reset_index(drop=True)

    return summary


# ============================================================
# 19. CATEGORY PERFORMANCE
# ============================================================

category_summary = build_group_summary(
    performance,
    ["department", "category"]
)

category_summary.to_csv(
    CATEGORY_REPORT,
    index=False
)


# ============================================================
# 20. BRAND PERFORMANCE
# ============================================================

brand_summary = build_group_summary(
    performance,
    ["brand_name"]
)

brand_summary.to_csv(
    BRAND_REPORT,
    index=False
)


# ============================================================
# 21. DEPARTMENT PERFORMANCE
# ============================================================

department_summary = build_group_summary(
    performance,
    ["department"]
)

department_summary.to_csv(
    DEPARTMENT_REPORT,
    index=False
)


# ============================================================
# 22. DISPLAY TOP-SELLING PRODUCTS
# ============================================================

display_columns = [
    "product_name",
    "brand_name",
    "category",
    "department",
    "completed_units",
    "returned_units",
    "completed_orders",
    "completed_revenue",
    "returned_revenue",
    "net_revenue",
    "estimated_gross_profit"
]

print("\n" + "=" * 70)
print("TOP 20 PRODUCTS BY COMPLETED REVENUE")
print("=" * 70)

print(
    performance[display_columns]
    .head(20)
    .to_string(index=False)
)


# ============================================================
# 23. DISPLAY CATEGORY PERFORMANCE
# ============================================================

print("\n" + "=" * 70)
print("TOP CATEGORIES BY COMPLETED REVENUE")
print("=" * 70)

category_display_columns = [
    "department",
    "category",
    "product_count",
    "selling_product_count",
    "completed_units",
    "returned_units",
    "unique_completed_orders",
    "completed_revenue",
    "returned_revenue",
    "net_revenue",
    "estimated_gross_profit",
    "returned_unit_share_pct",
    "revenue_share_pct"
]

print(
    category_summary[
        category_display_columns
    ].head(15).to_string(index=False)
)


# ============================================================
# 24. DISPLAY BRAND PERFORMANCE
# ============================================================

print("\n" + "=" * 70)
print("TOP 15 BRANDS BY COMPLETED REVENUE")
print("=" * 70)

print(
    brand_summary.head(15).to_string(index=False)
)


# ============================================================
# 25. DISPLAY DEPARTMENT PERFORMANCE
# ============================================================

print("\n" + "=" * 70)
print("DEPARTMENT SALES PERFORMANCE")
print("=" * 70)

print(
    department_summary.to_string(index=False)
)


# ============================================================
# 26. PRODUCT PERFORMANCE SUMMARY
# ============================================================

print("\n" + "=" * 70)
print("PRODUCT PERFORMANCE SUMMARY")
print("=" * 70)

print(
    "Total catalogue products:",
    f"{len(products):,}"
)

print(
    "Products with completed sales:",
    f"{(performance['completed_units'] > 0).sum():,}"
)

print(
    "Products without completed sales:",
    f"{(performance['completed_units'] == 0).sum():,}"
)

print(
    "Total completed units:",
    f"{performance['completed_units'].sum():,}"
)

print(
    "Total returned units:",
    f"{performance['returned_units'].sum():,}"
)

print(
    "Total completed revenue:",
    f"{performance['completed_revenue'].sum():,.2f}"
)

print(
    "Total returned revenue:",
    f"{performance['returned_revenue'].sum():,.2f}"
)

print(
    "Total net revenue:",
    f"{performance['net_revenue'].sum():,.2f}"
)

print(
    "Estimated gross profit on completed items:",
    f"{performance['estimated_gross_profit'].sum():,.2f}"
)


# ============================================================
# 27. RECONCILIATION AND FINAL VALIDATION
# ============================================================

if performance["product_id"].duplicated().any():

    raise ValueError(
        "Duplicate product records in final output."
    )


if len(performance) != len(products):

    raise ValueError(
        "Final product count does not match the catalogue."
    )


if not np.isclose(
    performance["completed_revenue"].sum(),
    sales["completed_revenue"].sum()
):

    raise ValueError(
        "Completed revenue reconciliation failed."
    )


if not np.isclose(
    performance["returned_revenue"].sum(),
    sales["returned_revenue"].sum()
):

    raise ValueError(
        "Returned revenue reconciliation failed."
    )


if not np.isclose(
    performance["estimated_gross_profit"].sum(),
    sales["estimated_gross_profit"].sum()
):

    raise ValueError(
        "Estimated gross profit reconciliation failed."
    )


if not np.isclose(
    category_summary["completed_revenue"].sum(),
    total_completed_revenue
):

    raise ValueError(
        "Category revenue reconciliation failed."
    )


if not np.isclose(
    department_summary["completed_revenue"].sum(),
    total_completed_revenue
):

    raise ValueError(
        "Department revenue reconciliation failed."
    )


print("\nAll product performance validation checks passed.")


# ============================================================
# 28. GENERATED REPORTS
# ============================================================

print("\n" + "=" * 70)
print("GENERATED REPORTS")
print("=" * 70)

print("\n1. Product performance:")
print(PRODUCT_REPORT)

print("\n2. Category performance:")
print(CATEGORY_REPORT)

print("\n3. Brand performance:")
print(BRAND_REPORT)

print("\n4. Department performance:")
print(DEPARTMENT_REPORT)

print("\n" + "=" * 70)
print("PRODUCT PERFORMANCE ANALYSIS COMPLETED SUCCESSFULLY.")
print("=" * 70)
