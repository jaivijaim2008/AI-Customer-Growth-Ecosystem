
from pathlib import Path

import pandas as pd


# ==========================================
# PROJECT PATHS
# ==========================================

ROOT = Path(__file__).resolve().parents[2]

DATA_DIR = ROOT / "data" / "processed"
REPORT_DIR = ROOT / "reports"

REPORT_DIR.mkdir(parents=True, exist_ok=True)


# ==========================================
# LOAD DATASETS
# ==========================================

def load_data():

    customers = pd.read_parquet(
        DATA_DIR / "customers.parquet"
    )

    orders = pd.read_parquet(
        DATA_DIR / "orders.parquet"
    )

    order_items = pd.read_parquet(
        DATA_DIR / "order_items.parquet"
    )

    events = pd.read_parquet(
        DATA_DIR / "customer_event_features.parquet"
    )

    print("All datasets loaded successfully.")

    return customers, orders, order_items, events


# ==========================================
# PREPARE CUSTOMER RFM FEATURES
# ==========================================

def build_rfm(customers, orders, order_items, events):

    print("\nBuilding customer purchase features...")

    # Normalize customer identifiers.
    customers["customer_id"] = pd.to_numeric(
        customers["customer_id"],
        errors="raise"
    ).astype("int64")

    orders["user_id"] = pd.to_numeric(
        orders["user_id"],
        errors="raise"
    ).astype("int64")

    orders["created_at"] = pd.to_datetime(
        orders["created_at"],
        utc=True,
        errors="coerce"
    )

    order_items["sale_price"] = pd.to_numeric(
        order_items["sale_price"],
        errors="coerce"
    )

    # Parent orders provide the transaction date.
    parent_orders = orders[
        ["order_id", "user_id", "created_at"]
    ].rename(columns={
        "user_id": "customer_id",
        "created_at": "order_date"
    })

    # Each order item must connect to one parent order.
    transactions = order_items.merge(
        parent_orders,
        on="order_id",
        how="left",
        validate="many_to_one"
    )

    unmatched = transactions["customer_id"].isna().sum()

    if unmatched:
        raise ValueError(
            f"Found {unmatched} order items without a parent customer."
        )

    # The analysis snapshot uses the latest valid parent order date.
    snapshot_date = (
        transactions["order_date"].dropna().max().normalize()
        + pd.Timedelta(days=1)
    )

    transactions = transactions[
        transactions["order_date"].notna()
        & (transactions["order_date"] < snapshot_date)
    ].copy()

    # Normalize order item statuses.
    transactions["status"] = (
        transactions["status"]
        .astype("string")
        .str.strip()
        .str.lower()
    )

    # Active purchase statuses.
    # Cancelled and returned lines are excluded from retained spend.
    purchase_statuses = [
        "complete",
        "shipped",
        "processing"
    ]

    purchases = transactions[
        transactions["status"].isin(purchase_statuses)
        & transactions["sale_price"].notna()
        & (transactions["sale_price"] > 0)
    ].copy()

    returned = transactions[
        transactions["status"].eq("returned")
        & transactions["sale_price"].notna()
    ].copy()

    # --------------------------------------
    # RFM calculations
    # --------------------------------------

    rfm = purchases.groupby("customer_id").agg(
        last_purchase_date=("order_date", "max"),
        frequency=("order_id", "nunique"),
        monetary=("sale_price", "sum"),
        items_purchased=("order_item_id", "nunique")
    ).reset_index()

    # Recency in days.
    rfm["recency"] = (
        snapshot_date - rfm["last_purchase_date"]
    ).dt.days

    # --------------------------------------
    # Return analysis
    # --------------------------------------

    returned_features = returned.groupby(
        "customer_id"
    ).agg(
        returned_value=("sale_price", "sum"),
        returned_items=("order_item_id", "nunique")
    ).reset_index()

    # --------------------------------------
    # Merge customer profiles
    # --------------------------------------

    customer_features = customers.merge(
        rfm,
        on="customer_id",
        how="left",
        validate="one_to_one"
    )

    customer_features = customer_features.merge(
        returned_features,
        on="customer_id",
        how="left",
        validate="one_to_one"
    )

    # --------------------------------------
    # Merge website behaviour
    # --------------------------------------

    events["user_id"] = pd.to_numeric(
        events["user_id"],
        errors="raise"
    ).astype("int64")

    event_columns = [
        "user_id",
        "total_events",
        "total_sessions",
        "product_views",
        "cart_events",
        "purchase_events",
        "last_activity_at"
    ]

    customer_features = customer_features.merge(
        events[event_columns],
        left_on="customer_id",
        right_on="user_id",
        how="left",
        validate="one_to_one"
    )

    customer_features.drop(
        columns=["user_id"],
        inplace=True
    )

    # --------------------------------------
    # Missing values: customer-level features
    # --------------------------------------

    count_columns = [
        "frequency",
        "items_purchased",
        "returned_value",
        "returned_items",
        "total_events",
        "total_sessions",
        "product_views",
        "cart_events",
        "purchase_events"
    ]

    customer_features[count_columns] = (
        customer_features[count_columns].fillna(0)
    )

    customer_features["has_purchased"] = (
        customer_features["frequency"] > 0
    )

    customer_features["has_website_activity"] = (
        customer_features["total_events"] > 0
    )

    # Average retained order value.
    customer_features["average_order_value"] = (
        customer_features["monetary"]
        .div(customer_features["frequency"].replace(0, pd.NA))
        .fillna(0)
    )

    # Customer return ratio.
    gross_value = (
        customer_features["monetary"]
        + customer_features["returned_value"]
    )

    customer_features["return_rate"] = (
        customer_features["returned_value"]
        .div(gross_value.replace(0, pd.NA))
        .fillna(0)
    )

    # --------------------------------------
    # Save results
    # --------------------------------------

    output_path = (
        DATA_DIR / "customer_rfm_features.parquet"
    )

    customer_features.to_parquet(
        output_path,
        index=False,
        compression="snappy"
    )

    # Basic analysis summary.
    buyers = customer_features[
        customer_features["has_purchased"]
    ]

    summary = pd.DataFrame([{
        "snapshot_date": snapshot_date,
        "total_customers": len(customer_features),
        "customers_with_purchases": len(buyers),
        "customers_without_purchases": (
            len(customer_features) - len(buyers)
        ),
        "total_retained_sales": buyers["monetary"].sum(),
        "total_returned_value": (
            customer_features["returned_value"].sum()
        ),
        "average_recency_days": (
            buyers["recency"].mean()
        ),
        "average_frequency": (
            buyers["frequency"].mean()
        )
    }])

    report_path = (
        REPORT_DIR / "customer_rfm_summary.csv"
    )

    summary.to_csv(report_path, index=False)

    print("\nCUSTOMER INTELLIGENCE FEATURES COMPLETED")
    print("=" * 55)

    print(f"Total customers: {len(customer_features):,}")
    print(f"Customers with purchases: {len(buyers):,}")
    print(
        f"Customers without purchases: "
        f"{len(customer_features) - len(buyers):,}"
    )

    print(f"\nSaved features: {output_path}")
    print(f"Saved summary: {report_path}")

    print("\nRFM sample:")
    print(
        customer_features[
            [
                "customer_id",
                "recency",
                "frequency",
                "monetary",
                "returned_value"
            ]
        ].head(10).to_string(index=False)
    )

    return customer_features


# ==========================================
# MAIN
# ==========================================

def main():

    customers, orders, order_items, events = load_data()

    build_rfm(
        customers,
        orders,
        order_items,
        events
    )


if __name__ == "__main__":
    main()
