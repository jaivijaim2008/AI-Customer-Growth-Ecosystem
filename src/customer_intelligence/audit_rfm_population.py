
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
PROCESSED = ROOT / "data" / "processed"

customers = pd.read_parquet(PROCESSED / "customers.parquet")
orders = pd.read_parquet(PROCESSED / "orders.parquet")
items = pd.read_parquet(PROCESSED / "order_items.parquet")
rfm = pd.read_parquet(PROCESSED / "customer_rfm_features.parquet")

# Normalize status values for reliable comparisons.
items["status_clean"] = (
    items["status"].astype(str).str.strip().str.lower()
)

active_statuses = {"complete", "shipped", "processing"}

all_customer_ids = set(customers["customer_id"].dropna())

order_customer_ids = set(orders["user_id"].dropna())

retained_ids = set(
    items.loc[
        items["status_clean"].isin(active_statuses), "user_id"
    ].dropna()
)

returned_ids = set(
    items.loc[
        items["status_clean"] == "returned", "user_id"
    ].dropna()
)

cancelled_ids = set(
    items.loc[
        items["status_clean"] == "cancelled", "user_id"
    ].dropna()
)

# Customers with historical orders but no qualifying retained items.
returned_only_ids = (
    order_customer_ids & returned_ids
) - retained_ids

cancelled_only_ids = (
    order_customer_ids & cancelled_ids
) - retained_ids - returned_ids

no_order_ids = all_customer_ids - order_customer_ids

print("\n" + "=" * 55)
print("CUSTOMER PURCHASE POPULATION AUDIT")
print("=" * 55)

print(f"Total customers: {len(all_customer_ids):,}")
print(f"Customers with any order history: {len(order_customer_ids):,}")
print(f"Customers with retained purchase items: {len(retained_ids):,}")
print(f"Customers with returned items: {len(returned_ids):,}")
print(f"Customers with no order history: {len(no_order_ids):,}")
print(f"Returned-only customers: {len(returned_only_ids):,}")
print(f"Cancelled-only customers: {len(cancelled_only_ids):,}")

print("\nRFM FEATURE VALIDATION")
print("-" * 55)

print("RFM rows:", len(rfm))
print("RFM customers:", rfm["customer_id"].nunique())

if "frequency" in rfm.columns:
    print("RFM frequency > 0:", (rfm["frequency"] > 0).sum())
    print("RFM frequency = 0:", (rfm["frequency"] == 0).sum())

if "monetary" in rfm.columns:
    print("Missing monetary:", rfm["monetary"].isna().sum())

if "recency" in rfm.columns:
    print("Missing recency:", rfm["recency"].isna().sum())

print("\n" + "=" * 55)
print("AUDIT COMPLETED")
print("=" * 55)
