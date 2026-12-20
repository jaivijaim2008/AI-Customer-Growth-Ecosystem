
from pathlib import Path

import pandas as pd
import numpy as np


# ============================================================
# 1. PROJECT PATHS
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

PROCESSED_DIR = ROOT / "data" / "processed"
REPORT_DIR = ROOT / "reports"

REPORT_DIR.mkdir(parents=True, exist_ok=True)

PRODUCTS_FILE = PROCESSED_DIR / "products.parquet"

CATEGORY_REPORT = REPORT_DIR / "product_category_summary.csv"
BRAND_REPORT = REPORT_DIR / "product_brand_summary.csv"
PRODUCT_REPORT = REPORT_DIR / "product_catalogue_report.csv"


# ============================================================
# 2. PROJECT HEADER
# ============================================================

print("=" * 70)
print("AI CUSTOMER GROWTH ECOSYSTEM")
print("PRODUCT CATALOGUE EXPLORATION")
print("=" * 70)


# ============================================================
# 3. CHECK INPUT FILE
# ============================================================

if not PRODUCTS_FILE.exists():
    raise FileNotFoundError(
        f"Products dataset not found: {PRODUCTS_FILE}\n"
        "Check whether products.parquet exists."
    )


# ============================================================
# 4. LOAD PRODUCT DATASET
# ============================================================

products = pd.read_parquet(PRODUCTS_FILE)

if products.empty:
    raise ValueError("The product catalogue is empty.")

print("\nPRODUCT DATA LOADING")
print("-" * 70)

print("Total products:", f"{len(products):,}")

print("\nAvailable columns:")
print(products.columns.tolist())


# ============================================================
# 5. VALIDATE REQUIRED COLUMNS
# ============================================================

required_columns = {
    "name",
    "brand",
    "category",
    "department",
    "retail_price"
}

missing_columns = required_columns - set(products.columns)

if missing_columns:
    raise ValueError(
        f"Required product columns are missing: {missing_columns}"
    )


# ============================================================
# 6. DATA TYPE VALIDATION
# ============================================================

products["retail_price"] = pd.to_numeric(
    products["retail_price"],
    errors="coerce"
)

invalid_prices = products["retail_price"].isna().sum()

negative_prices = (
    products["retail_price"] < 0
).sum()

print("\nPRODUCT DATA QUALITY")
print("-" * 70)

print("Missing product names:", products["name"].isna().sum())
print("Missing brands:", products["brand"].isna().sum())
print("Missing categories:", products["category"].isna().sum())
print("Missing departments:", products["department"].isna().sum())
print("Missing or invalid prices:", invalid_prices)
print("Negative prices:", negative_prices)

if negative_prices > 0:
    raise ValueError("Negative retail prices detected.")


# ============================================================
# 7. PRODUCT DEPARTMENT ANALYSIS
# ============================================================

print("\n" + "=" * 70)
print("PRODUCT DEPARTMENT ANALYSIS")
print("=" * 70)

department_summary = (
    products.groupby(
        "department",
        dropna=False
    )
    .agg(
        product_count=("name", "size"),
        average_price=("retail_price", "mean"),
        median_price=("retail_price", "median"),
        minimum_price=("retail_price", "min"),
        maximum_price=("retail_price", "max")
    )
    .reset_index()
)

department_summary["product_percentage"] = (
    department_summary["product_count"]
    / len(products)
    * 100
)

department_summary["average_price"] = (
    department_summary["average_price"].round(2)
)

department_summary["median_price"] = (
    department_summary["median_price"].round(2)
)

department_summary["product_percentage"] = (
    department_summary["product_percentage"].round(2)
)

department_summary = department_summary.sort_values(
    "product_count",
    ascending=False
)

print(department_summary.to_string(index=False))


# ============================================================
# 8. PRODUCT CATEGORY ANALYSIS
# ============================================================

print("\n" + "=" * 70)
print("PRODUCT CATEGORY ANALYSIS")
print("=" * 70)

category_summary = (
    products.groupby(
        ["department", "category"],
        dropna=False
    )
    .agg(
        product_count=("name", "size"),
        average_price=("retail_price", "mean"),
        median_price=("retail_price", "median"),
        minimum_price=("retail_price", "min"),
        maximum_price=("retail_price", "max")
    )
    .reset_index()
)

category_summary["product_percentage"] = (
    category_summary["product_count"]
    / len(products)
    * 100
)

price_columns = [
    "average_price",
    "median_price",
    "minimum_price",
    "maximum_price"
]

category_summary[price_columns] = (
    category_summary[price_columns].round(2)
)

category_summary["product_percentage"] = (
    category_summary["product_percentage"].round(2)
)

category_summary = category_summary.sort_values(
    "product_count",
    ascending=False
)

print(
    category_summary.head(30).to_string(index=False)
)

category_summary.to_csv(
    CATEGORY_REPORT,
    index=False
)


# ============================================================
# 9. BRAND ANALYSIS
# ============================================================

print("\n" + "=" * 70)
print("TOP PRODUCT BRANDS")
print("=" * 70)

brand_summary = (
    products.groupby(
        "brand",
        dropna=False
    )
    .agg(
        product_count=("name", "size"),
        average_price=("retail_price", "mean"),
        median_price=("retail_price", "median")
    )
    .reset_index()
)

brand_summary["average_price"] = (
    brand_summary["average_price"].round(2)
)

brand_summary["median_price"] = (
    brand_summary["median_price"].round(2)
)

brand_summary = brand_summary.sort_values(
    "product_count",
    ascending=False
)

print(
    brand_summary.head(20).to_string(index=False)
)

brand_summary.to_csv(
    BRAND_REPORT,
    index=False
)


# ============================================================
# 10. SAMPLE PRODUCTS
# ============================================================

print("\n" + "=" * 70)
print("SAMPLE PRODUCTS")
print("=" * 70)

sample_columns = [
    "name",
    "brand",
    "category",
    "department",
    "retail_price"
]

print(
    products[sample_columns]
    .head(30)
    .to_string(index=False)
)


# ============================================================
# 11. PRICE DISTRIBUTION
# ============================================================

print("\n" + "=" * 70)
print("PRODUCT PRICE ANALYSIS")
print("=" * 70)

valid_prices = products["retail_price"].dropna()

if not valid_prices.empty:

    print("Average product price:", round(valid_prices.mean(), 2))
    print("Median product price:", round(valid_prices.median(), 2))
    print("Minimum product price:", round(valid_prices.min(), 2))
    print("Maximum product price:", round(valid_prices.max(), 2))

    print("\nPRICE DISTRIBUTION")

    price_bins = [
        0,
        25,
        50,
        100,
        200,
        500,
        np.inf
    ]

    price_labels = [
        "0-25",
        "25-50",
        "50-100",
        "100-200",
        "200-500",
        "500+"
    ]

    price_distribution = pd.cut(
        valid_prices,
        bins=price_bins,
        labels=price_labels,
        right=False
    )

    print(
        price_distribution.value_counts(sort=False)
    )


# ============================================================
# 12. SAVE COMPLETE PRODUCT CATALOGUE REPORT
# ============================================================

products.to_csv(
    PRODUCT_REPORT,
    index=False
)


# ============================================================
# 13. FINAL VALIDATION
# ============================================================

print("\n" + "=" * 70)
print("FINAL PRODUCT CATALOGUE VALIDATION")
print("=" * 70)

print("Total product records:", f"{len(products):,}")

print(
    "Products represented in department summary:",
    f"{department_summary['product_count'].sum():,}"
)

print(
    "Products represented in category summary:",
    f"{category_summary['product_count'].sum():,}"
)

print(
    "Products represented in brand summary:",
    f"{brand_summary['product_count'].sum():,}"
)

if category_summary["product_count"].sum() != len(products):
    raise ValueError(
        "Category summary product count does not match catalogue."
    )

if department_summary["product_count"].sum() != len(products):
    raise ValueError(
        "Department summary product count does not match catalogue."
    )

print("\nAll product catalogue validation checks passed.")


# ============================================================
# 14. GENERATED FILES
# ============================================================

print("\n" + "=" * 70)
print("GENERATED REPORTS")
print("=" * 70)

print("1. Product category summary:")
print(CATEGORY_REPORT)

print("\n2. Product brand summary:")
print(BRAND_REPORT)

print("\n3. Complete product catalogue:")
print(PRODUCT_REPORT)

print("\n" + "=" * 70)
print("PRODUCT CATALOGUE EXPLORATION COMPLETED SUCCESSFULLY.")
print("=" * 70)
