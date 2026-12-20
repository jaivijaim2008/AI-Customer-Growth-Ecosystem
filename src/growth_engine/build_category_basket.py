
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

ITEMSET_REPORT = REPORT_DIR / "frequent_category_itemsets.csv"
RULE_REPORT = REPORT_DIR / "category_association_rules.csv"
RECOMMENDATION_REPORT = REPORT_DIR / "category_product_recommendations.csv"

MIN_SUPPORT_COUNTS = [20, 10, 5]
MIN_CONFIDENCE = 0.10
MIN_LIFT = 1.0

MAX_ITEMSET_LENGTH = 3
TOP_PRODUCTS_PER_CATEGORY = 3


# ============================================================
# 2. PROJECT HEADER
# ============================================================

print("=" * 70)
print("AI CUSTOMER GROWTH ECOSYSTEM")
print("CATEGORY-LEVEL MARKET BASKET ANALYSIS")
print("=" * 70)


# ============================================================
# 3. CHECK INPUT FILES
# ============================================================

for file in [
    PRODUCTS_FILE,
    ITEMS_FILE,
    ORDERS_FILE
]:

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
    "name",
    "category",
    "department"
}

required_items = {
    "order_id",
    "product_id",
    "status",
    "sale_price"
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
            f"Null identifiers found in {column}"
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
# 7. PREPARE PRODUCT CATEGORIES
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

products["department"] = (
    products["department"]
    .fillna("Unknown Department")
    .astype(str)
    .str.strip()
)

products["category"] = (
    products["category"]
    .fillna("Unknown Category")
    .astype(str)
    .str.strip()
)

# Use department + category to distinguish
# Men's Jeans from Women's Jeans.

products["category_token"] = (
    products["department"]
    + " :: "
    + products["category"]
)

category_lookup = (
    products.drop_duplicates("category_token")
    .set_index("category_token")
    .apply(
        lambda row: (
            f"{row['department']} - {row['category']}"
        ),
        axis=1
    )
    .to_dict()
)

product_lookup = dict(
    zip(
        products["product_id"],
        products["product_name"]
    )
)

product_category_lookup = dict(
    zip(
        products["product_id"],
        products["category_token"]
    )
)


# ============================================================
# 8. PREPARE HISTORICAL ORDERS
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

# Exclude the current UTC date and future dates.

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

print("Invalid order dates:", f"{invalid_dates:,}")
print("Historical orders:", f"{len(orders):,}")
print("Start date:", orders["order_date"].min())
print("End date:", orders["order_date"].max())


# ============================================================
# 9. SELECT COMPLETED PURCHASE ITEMS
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
    raise ValueError("Invalid sale prices found.")

if (items["sale_price"] < 0).any():
    raise ValueError("Negative sale prices found.")

completed_items = items[
    items["status_clean"] == "complete"
].copy()

completed_items = completed_items[
    completed_items["order_id"].isin(
        historical_order_ids
    )
].copy()

print("\nCOMPLETED PURCHASE DATA")
print("-" * 70)

print("Completed item records:", f"{len(completed_items):,}")

print(
    "Distinct completed orders:",
    f"{completed_items['order_id'].nunique():,}"
)


# ============================================================
# 10. JOIN PURCHASES WITH PRODUCT CATEGORIES
# ============================================================

sales = completed_items.merge(
    products[
        [
            "product_id",
            "product_name",
            "category",
            "department",
            "category_token"
        ]
    ],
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
        f"{unmatched_products:,} items did not match products."
    )

sales = sales.drop(columns="_merge")

print("\nPRODUCT JOIN VALIDATION")
print("-" * 70)

print("Matched product records:", f"{len(sales):,}")
print("Unmatched products:", f"{unmatched_products:,}")


# ============================================================
# 11. BUILD CATEGORY TRANSACTION BASKETS
# ============================================================

# Each order becomes a basket of distinct categories.
# Repeated purchases within the same category count once
# for association analysis.

basket_series = (
    sales.groupby("order_id")["category_token"]
    .agg(lambda values: sorted(set(values)))
)

all_baskets = basket_series.tolist()

single_category_baskets = sum(
    len(basket) == 1
    for basket in all_baskets
)

multi_category_baskets = sum(
    len(basket) >= 2
    for basket in all_baskets
)

transaction_count = len(all_baskets)

print("\nCATEGORY TRANSACTION ANALYSIS")
print("-" * 70)

print("Total baskets:", f"{transaction_count:,}")

print(
    "Single-category baskets:",
    f"{single_category_baskets:,}"
)

print(
    "Multi-category baskets:",
    f"{multi_category_baskets:,}"
)

if multi_category_baskets < 20:
    raise ValueError(
        "Too few multi-category baskets for association analysis."
    )


# ============================================================
# 12. CATEGORY FREQUENCY
# ============================================================

category_counts = Counter(
    category
    for basket in all_baskets
    for category in basket
)

print("\nMOST FREQUENT CATEGORIES")
print("-" * 70)

for category, count in category_counts.most_common(15):

    print(
        category_lookup.get(category, category),
        ":",
        f"{count:,}"
    )


# ============================================================
# 13. TRANSACTION ENCODING
# ============================================================

encoder = TransactionEncoder()

encoded = encoder.fit(
    all_baskets
).transform(
    all_baskets,
    sparse=True
)

basket_df = pd.DataFrame.sparse.from_spmatrix(
    encoded,
    columns=encoder.columns_
)

print("\nTRANSACTION ENCODING")
print("-" * 70)

print("Encoded matrix:", basket_df.shape)


# ============================================================
# 14. APRIORI FREQUENT ITEMSET MINING
# ============================================================

frequent_itemsets = pd.DataFrame()
selected_support_count = None

print("\nAPRIORI CATEGORY ANALYSIS")
print("-" * 70)

for support_count in MIN_SUPPORT_COUNTS:

    support = support_count / transaction_count

    print(
        f"Trying minimum support count: {support_count}"
        f" ({support:.6%})"
    )

    candidate_itemsets = apriori(
        basket_df,
        min_support=support,
        use_colnames=True,
        max_len=MAX_ITEMSET_LENGTH,
        low_memory=True
    )

    pair_itemsets = candidate_itemsets[
        candidate_itemsets["itemsets"].apply(
            lambda values: len(values) >= 2
        )
    ]

    print(
        "Frequent itemsets:",
        len(candidate_itemsets),
        "| Frequent category combinations:",
        len(pair_itemsets)
    )

    if not pair_itemsets.empty:

        frequent_itemsets = candidate_itemsets
        selected_support_count = support_count

        break

if frequent_itemsets.empty:

    raise ValueError(
        "No category combinations found even at the "
        "minimum support count. We should investigate "
        "department-level or broader basket behaviour."
    )

selected_support = (
    selected_support_count / transaction_count
)

print("\nSelected minimum support count:", selected_support_count)


# ============================================================
# 15. FORMAT FREQUENT CATEGORY ITEMSETS
# ============================================================

def category_names(itemset):

    return " | ".join(
        category_lookup.get(token, token)
        for token in sorted(itemset)
    )


itemset_output = frequent_itemsets.copy()

itemset_output["itemset_length"] = (
    itemset_output["itemsets"].apply(len)
)

itemset_output["categories"] = (
    itemset_output["itemsets"].apply(category_names)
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
# 16. GENERATE CATEGORY ASSOCIATION RULES
# ============================================================

rules = association_rules(
    frequent_itemsets,
    metric="confidence",
    min_threshold=MIN_CONFIDENCE
)

if rules.empty:

    print("\nNo rules met the confidence threshold.")

    rules_output = pd.DataFrame(
        columns=[
            "antecedent_category",
            "recommended_category",
            "support",
            "support_count",
            "confidence",
            "confidence_pct",
            "lift"
        ]
    )

else:

    # Keep simple one-category-to-one-category rules.

    rules = rules[
        rules["antecedents"].apply(
            lambda values: len(values) == 1
        )
        &
        rules["consequents"].apply(
            lambda values: len(values) == 1
        )
    ].copy()

    rules["antecedent_category"] = (
        rules["antecedents"].apply(
            lambda values: category_names(values)
        )
    )

    rules["recommended_category"] = (
        rules["consequents"].apply(
            lambda values: category_names(values)
        )
    )

    rules["support_count"] = (
        rules["support"] * transaction_count
    ).round().astype(int)

    rules["confidence_pct"] = (
        rules["confidence"] * 100
    )

    rules["lift"] = rules["lift"].round(4)

    rules["leverage"] = rules["leverage"].round(6)

    rules["conviction"] = (
        rules["conviction"].replace(
            [np.inf, -np.inf],
            np.nan
        )
    )

    rule_columns = [
        "antecedent_category",
        "recommended_category",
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
# 17. ANALYSE TOP PRODUCTS IN EACH CATEGORY
# ============================================================

category_product_sales = (
    sales.groupby(
        [
            "category_token",
            "product_id",
            "product_name"
        ],
        as_index=False
    )
    .agg(
        completed_units=("sale_price", "size"),
        completed_revenue=("sale_price", "sum")
    )
)

category_product_sales = category_product_sales.sort_values(
    [
        "category_token",
        "completed_units",
        "completed_revenue"
    ],
    ascending=[True, False, False]
)

top_products_by_category = {}

for category, group in category_product_sales.groupby(
    "category_token"
):

    top_products_by_category[category] = group.head(
        TOP_PRODUCTS_PER_CATEGORY
    )["product_name"].tolist()


# ============================================================
# 18. BUILD CATEGORY-TO-PRODUCT RECOMMENDATIONS
# ============================================================

recommendation_rows = []

if not rules_output.empty:

    positive_rules = rules_output[
        rules_output["lift"] > MIN_LIFT
    ].copy()

    for _, rule in positive_rules.iterrows():

        # Find the category token corresponding to the
        # recommended category's display name.

        target_label = rule["recommended_category"]

        target_tokens = [
            token
            for token, label in category_lookup.items()
            if label == target_label
        ]

        if not target_tokens:
            continue

        target_token = target_tokens[0]

        suggested_products = (
            top_products_by_category.get(
                target_token,
                []
            )
        )

        recommendation_rows.append({
            "customer_bought_category": (
                rule["antecedent_category"]
            ),
            "recommended_category": target_label,
            "support": rule["support"],
            "support_count": rule["support_count"],
            "confidence_pct": rule["confidence_pct"],
            "lift": rule["lift"],
            "top_products_to_recommend": (
                " | ".join(suggested_products)
            )
        })


recommendation_output = pd.DataFrame(
    recommendation_rows,
    columns=[
        "customer_bought_category",
        "recommended_category",
        "support",
        "support_count",
        "confidence_pct",
        "lift",
        "top_products_to_recommend"
    ]
)

if not recommendation_output.empty:

    recommendation_output = recommendation_output.sort_values(
        ["lift", "confidence_pct", "support"],
        ascending=False
    )

recommendation_output.to_csv(
    RECOMMENDATION_REPORT,
    index=False
)


# ============================================================
# 19. DISPLAY FREQUENT CATEGORY COMBINATIONS
# ============================================================

print("\n" + "=" * 70)
print("TOP 20 FREQUENT CATEGORY COMBINATIONS")
print("=" * 70)

print(
    itemset_output[
        [
            "categories",
            "itemset_length",
            "support",
            "support_count"
        ]
    ].head(20).to_string(index=False)
)


# ============================================================
# 20. DISPLAY CATEGORY ASSOCIATION RULES
# ============================================================

print("\n" + "=" * 70)
print("TOP CATEGORY ASSOCIATION RULES")
print("=" * 70)

if rules_output.empty:

    print("No association rules generated.")

else:

    print(
        rules_output.head(25).to_string(index=False)
    )


# ============================================================
# 21. DISPLAY PRODUCT RECOMMENDATIONS
# ============================================================

print("\n" + "=" * 70)
print("CATEGORY-BASED PRODUCT RECOMMENDATIONS")
print("=" * 70)

if recommendation_output.empty:

    print(
        "No positive-lift recommendations generated."
    )

else:

    print(
        recommendation_output.head(25).to_string(index=False)
    )


# ============================================================
# 22. FINAL VALIDATION
# ============================================================

if len(all_baskets) != transaction_count:
    raise ValueError(
        "Transaction denominator validation failed."
    )

if itemset_output.empty:
    raise ValueError(
        "No frequent category itemsets generated."
    )

print("\n" + "=" * 70)
print("CATEGORY MARKET BASKET SUMMARY")
print("=" * 70)

print("Completed-order baskets:", f"{transaction_count:,}")
print("Single-category baskets:", f"{single_category_baskets:,}")
print("Multi-category baskets:", f"{multi_category_baskets:,}")
print("Distinct categories:", len(category_counts))
print("Frequent itemsets:", len(frequent_itemsets))
print("Association rules:", len(rules_output))
print("Positive-lift recommendations:", len(recommendation_output))

print("Selected minimum support count:", selected_support_count)
print("Minimum confidence:", MIN_CONFIDENCE)
print("Minimum lift:", MIN_LIFT)


# ============================================================
# 23. GENERATED REPORTS
# ============================================================

print("\n" + "=" * 70)
print("GENERATED REPORTS")
print("=" * 70)

print("1. Frequent category itemsets:")
print(ITEMSET_REPORT)

print("\n2. Category association rules:")
print(RULE_REPORT)

print("\n3. Category-to-product recommendations:")
print(RECOMMENDATION_REPORT)

print("\n" + "=" * 70)
print("CATEGORY MARKET BASKET ANALYSIS COMPLETED.")
print("=" * 70)
