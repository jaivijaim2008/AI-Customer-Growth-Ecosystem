
from pathlib import Path
from collections import Counter

import pandas as pd
import numpy as np

from mlxtend.preprocessing import TransactionEncoder
from mlxtend.frequent_patterns import apriori, association_rules


# ============================================================
# 1. PROJECT PATHS AND SETTINGS
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

DATA_DIR = ROOT / "data" / "processed"
REPORT_DIR = ROOT / "reports"

REPORT_DIR.mkdir(parents=True, exist_ok=True)

PRODUCTS_FILE = DATA_DIR / "products.parquet"
ITEMS_FILE = DATA_DIR / "order_items.parquet"
ORDERS_FILE = DATA_DIR / "orders.parquet"

ITEMSET_REPORT = REPORT_DIR / "frequent_product_itemsets.csv"
RULE_REPORT = REPORT_DIR / "product_association_rules.csv"
RECOMMENDATION_REPORT = REPORT_DIR / "product_recommendations.csv"

TOP_PRODUCTS_LIMIT = 1000
MAX_ITEMSET_LENGTH = 2
MIN_CONFIDENCE = 0.10
MIN_LIFT = 1.0

MIN_SUPPORT_COUNT = 5

MIN_CONFIDENCE = 0.10
MIN_LIFT = 1.0


# ============================================================
# 2. PROJECT HEADER
# ============================================================

print("=" * 70)
print("AI CUSTOMER GROWTH ECOSYSTEM")
print("APRIORI MARKET BASKET RECOMMENDATION ENGINE")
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
    "name"
}

required_items = {
    "order_id",
    "product_id",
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
# 6. NORMALIZE IDENTIFIERS
# ============================================================

for dataframe, column in [
    (products, "product_id"),
    (items, "product_id"),
    (items, "order_id"),
    (orders, "order_id")
]:

    if dataframe[column].isna().any():
        raise ValueError(
            f"Null values found in {column}"
        )

    dataframe[column] = (
        dataframe[column]
        .astype("string")
        .str.strip()
    )

if products["product_id"].duplicated().any():
    raise ValueError("Duplicate product IDs found.")

if orders["order_id"].duplicated().any():
    raise ValueError("Duplicate order IDs found.")


# ============================================================
# 7. PREPARE PRODUCT LOOKUP
# ============================================================

if "name_for_analysis" in products.columns:

    products["product_name"] = (
        products["name_for_analysis"]
        .fillna(products["name"])
    )

else:

    products["product_name"] = products["name"]

products["product_name"] = (
    products["product_name"]
    .fillna("Unknown Product")
)

product_lookup = dict(
    zip(
        products["product_id"],
        products["product_name"]
    )
)


# ============================================================
# 8. PREPARE HISTORICAL ORDER DATES
# ============================================================

orders["created_at"] = pd.to_datetime(
    orders["created_at"],
    utc=True,
    errors="coerce"
)

invalid_dates = orders["created_at"].isna().sum()

orders = orders.dropna(
    subset=["created_at"]
).copy()

orders["order_date"] = (
    orders["created_at"]
    .dt.tz_convert(None)
    .dt.normalize()
)

# Match the historical date cutoff used by other modules.

today_utc = (
    pd.Timestamp.now(tz="UTC")
    .tz_localize(None)
    .normalize()
)

orders = orders[
    orders["order_date"] < today_utc
].copy()

historical_order_ids = set(
    orders["order_id"]
)

print("\nHISTORICAL ORDER VALIDATION")
print("-" * 70)

print("Invalid dates:", f"{invalid_dates:,}")
print("Historical orders:", f"{len(orders):,}")

print(
    "Start date:",
    orders["order_date"].min()
)

print(
    "End date:",
    orders["order_date"].max()
)


# ============================================================
# 9. SELECT COMPLETED PURCHASE ITEMS
# ============================================================

items["status_clean"] = (
    items["status"]
    .astype("string")
    .str.strip()
    .str.lower()
)

completed_items = items[
    items["status_clean"] == "complete"
].copy()

# Keep only items belonging to historical parent orders.

completed_items = completed_items[
    completed_items["order_id"].isin(
        historical_order_ids
    )
].copy()

# Remove duplicate product entries within the same order.

completed_items = completed_items.drop_duplicates(
    subset=["order_id", "product_id"]
)

# Keep products that exist in the catalogue.

product_ids = set(
    products["product_id"]
)

completed_items = completed_items[
    completed_items["product_id"].isin(product_ids)
].copy()

print("\nCOMPLETED PURCHASE DATA")
print("-" * 70)

print("Completed item records:", f"{len(completed_items):,}")

print(
    "Distinct completed orders:",
    f"{completed_items['order_id'].nunique():,}"
)

if completed_items.empty:
    raise ValueError("No completed purchase items found.")


# ============================================================
# 10. BUILD TRANSACTION BASKETS
# ============================================================

basket_series = (
    completed_items.groupby("order_id")["product_id"]
    .agg(lambda values: sorted(set(values)))
)

# Keep every completed-order basket.
# Single-product baskets must remain in the support denominator.

all_baskets = basket_series.tolist()

single_product_baskets = sum(
    len(basket) == 1
    for basket in all_baskets
)

multi_product_baskets = sum(
    len(basket) >= 2
    for basket in all_baskets
)

print("\nTRANSACTION ANALYSIS")
print("-" * 70)

print("Total baskets:", f"{len(all_baskets):,}")
print("Single-product baskets:", f"{single_product_baskets:,}")
print("Multi-product baskets:", f"{multi_product_baskets:,}")

if len(all_baskets) < 20:
    raise ValueError("Insufficient transaction baskets.")


# ============================================================
# 11. SELECT FREQUENT PRODUCTS
# ============================================================

# Count product occurrences across ALL completed baskets.

product_counts = Counter(
    product_id
    for basket in all_baskets
    for product_id in basket
)

top_products = {
    product_id
    for product_id, count in product_counts.most_common(
        TOP_PRODUCTS_LIMIT
    )
}

# Filter products without dropping any original basket.
# Empty and single-product filtered baskets remain in the denominator.

filtered_baskets = [
    sorted(set(basket) & top_products)
    for basket in all_baskets
]

transaction_count = len(filtered_baskets)

multi_product_candidate_baskets = sum(
    len(basket) >= 2
    for basket in filtered_baskets
)

print("\nCANDIDATE PRODUCT FILTER")
print("-" * 70)

print("Candidate products:", len(top_products))
print("Total baskets:", f"{transaction_count:,}")

print(
    "Baskets containing at least two candidate products:",
    f"{multi_product_candidate_baskets:,}"
)

if multi_product_candidate_baskets < 20:
    raise ValueError(
        "Insufficient multi-product baskets after filtering. "
        "Increase TOP_PRODUCTS_LIMIT."
    )


# ============================================================
# 12. ENCODE TRANSACTION DATA
# ============================================================

encoder = TransactionEncoder()

encoded = encoder.fit(
    filtered_baskets
).transform(
    filtered_baskets,
    sparse=True
)

basket_df = pd.DataFrame.sparse.from_spmatrix(
    encoded,
    columns=encoder.columns_
)

print("\nTRANSACTION ENCODING")
print("-" * 70)

print("Encoded matrix:", basket_df.shape)
print("Encoding completed successfully.")


# ============================================================
# 13. APRIORI FREQUENT ITEMSET MINING
# ============================================================

# ============================================================
# 13. APRIORI FREQUENT ITEMSET MINING
# ============================================================

# Require a product pair to occur in at least five
# different completed-order baskets.

selected_support = (
    MIN_SUPPORT_COUNT / transaction_count
)

print("\nAPRIORI MODEL")
print("-" * 70)

print("Minimum support count:", MIN_SUPPORT_COUNT)
print("Minimum support percentage:", round(
    selected_support * 100, 5
), "%")

frequent_itemsets = apriori(
    basket_df,
    min_support=selected_support,
    use_colnames=True,
    max_len=MAX_ITEMSET_LENGTH,
    low_memory=True
)

# Keep product combinations containing at least two products.

pair_itemsets = frequent_itemsets[
    frequent_itemsets["itemsets"].apply(
        lambda values: len(values) >= 2
    )
].copy()

print("Frequent itemsets found:", len(frequent_itemsets))
print("Frequent product pairs:", len(pair_itemsets))

if pair_itemsets.empty:

    raise ValueError(
        "No product pairs occurred together in at least "
        "five baskets. Product-level associations are too sparse. "
        "We should switch to category-level market basket analysis."
    )

frequent_itemsets = frequent_itemsets.copy()



# ============================================================
# 14. FORMAT FREQUENT ITEMSETS
# ============================================================

def product_names(itemset):

    return " | ".join(
        str(product_lookup.get(product_id, product_id))
        for product_id in sorted(itemset)
    )


itemset_output = frequent_itemsets.copy()

itemset_output["itemset_length"] = (
    itemset_output["itemsets"].apply(len)
)

itemset_output["product_ids"] = (
    itemset_output["itemsets"].apply(
        lambda values: " | ".join(sorted(values))
    )
)

itemset_output["products"] = (
    itemset_output["itemsets"].apply(product_names)
)

itemset_output["support_count"] = (
    itemset_output["support"] * transaction_count
).round().astype(int)

itemset_output = itemset_output.drop(
    columns=["itemsets"]
)

itemset_output = itemset_output.sort_values(
    ["itemset_length", "support"],
    ascending=[False, False]
)

itemset_output.to_csv(
    ITEMSET_REPORT,
    index=False
)


# ============================================================
# 15. GENERATE ASSOCIATION RULES
# ============================================================

rules = association_rules(
    frequent_itemsets,
    metric="confidence",
    min_threshold=MIN_CONFIDENCE
)

if rules.empty:
    raise ValueError(
        "No association rules found. "
        "Review the minimum confidence threshold."
    )

# Retain rules where the association is stronger than
# the independent occurrence of the recommended products.

rules = rules[
    rules["lift"] > MIN_LIFT
].copy()

if rules.empty:
    raise ValueError(
        "No positive association rules found. "
        "Review support and confidence thresholds."
    )


# ============================================================
# 16. FORMAT ASSOCIATION RULES
# ============================================================

rules["antecedent_products"] = (
    rules["antecedents"].apply(product_names)
)

rules["recommended_products"] = (
    rules["consequents"].apply(product_names)
)

rules["antecedent_ids"] = (
    rules["antecedents"].apply(
        lambda values: " | ".join(sorted(values))
    )
)

rules["consequent_ids"] = (
    rules["consequents"].apply(
        lambda values: " | ".join(sorted(values))
    )
)

rules["support_count"] = (
    rules["support"] * transaction_count
).round().astype(int)

rules["confidence_pct"] = (
    rules["confidence"] * 100
)

rules["lift"] = rules["lift"].round(4)

rules["leverage"] = rules["leverage"].round(5)

rules["conviction"] = (
    rules["conviction"].replace(
        [np.inf, -np.inf],
        np.nan
    )
)

rule_columns = [
    "antecedent_products",
    "recommended_products",
    "antecedent_ids",
    "consequent_ids",
    "support",
    "support_count",
    "confidence",
    "confidence_pct",
    "lift",
    "leverage",
    "conviction"
]

rules_output = rules[
    rule_columns
].copy()

rules_output = rules_output.sort_values(
    ["lift", "confidence", "support"],
    ascending=False
)

rules_output.to_csv(
    RULE_REPORT,
    index=False
)


# ============================================================
# 17. BUILD RECOMMENDATION REPORT
# ============================================================

recommendations = rules_output[
    [
        "antecedent_products",
        "recommended_products",
        "support",
        "confidence",
        "confidence_pct",
        "lift"
    ]
].copy()

recommendations = recommendations.rename(
    columns={
        "antecedent_products": "customer_bought",
        "recommended_products": "recommendation"
    }
)

recommendations["recommendation_rank"] = (
    recommendations.groupby("customer_bought")["lift"]
    .rank(
        method="first",
        ascending=False
    )
    .astype(int)
)

recommendations = recommendations.sort_values(
    ["customer_bought", "recommendation_rank"]
)

recommendations.to_csv(
    RECOMMENDATION_REPORT,
    index=False
)


# ============================================================
# 18. DISPLAY FREQUENT PRODUCT COMBINATIONS
# ============================================================

print("\n" + "=" * 70)
print("TOP 20 FREQUENT PRODUCT COMBINATIONS")
print("=" * 70)

print(
    itemset_output[
        [
            "products",
            "itemset_length",
            "support",
            "support_count"
        ]
    ].head(20).to_string(index=False)
)


# ============================================================
# 19. DISPLAY ASSOCIATION RULES
# ============================================================

print("\n" + "=" * 70)
print("TOP 25 PRODUCT ASSOCIATION RULES")
print("=" * 70)

print(
    rules_output.head(25).to_string(index=False)
)


# ============================================================
# 20. FINAL VALIDATION
# ============================================================

if len(filtered_baskets) != transaction_count:
    raise ValueError("Transaction denominator validation failed.")

if (rules_output["lift"] <= MIN_LIFT).any():
    raise ValueError("Invalid lift values in final rules.")

if rules_output.empty:
    raise ValueError("No recommendations generated.")

print("\n" + "=" * 70)
print("MARKET BASKET ANALYSIS SUMMARY")
print("=" * 70)

print("Total completed-order baskets:", f"{transaction_count:,}")
print("Single-product baskets:", f"{single_product_baskets:,}")
print("Multi-product baskets:", f"{multi_product_baskets:,}")
print("Candidate products:", len(top_products))
print("Frequent itemsets:", len(frequent_itemsets))
print("Positive association rules:", len(rules_output))
print("Minimum support:", round(selected_support, 6))
print("Minimum confidence:", MIN_CONFIDENCE)
print("Minimum lift:", MIN_LIFT)


# ============================================================
# 21. GENERATED REPORTS
# ============================================================

print("\n" + "=" * 70)
print("GENERATED REPORTS")
print("=" * 70)

print("1. Frequent product itemsets:")
print(ITEMSET_REPORT)

print("\n2. Product association rules:")
print(RULE_REPORT)

print("\n3. Product recommendations:")
print(RECOMMENDATION_REPORT)

print("\n" + "=" * 70)
print("MARKET BASKET ANALYSIS COMPLETED SUCCESSFULLY.")
print("=" * 70)
