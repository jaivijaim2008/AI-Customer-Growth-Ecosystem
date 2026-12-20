
from pathlib import Path

import numpy as np
import pandas as pd


# ============================================================
# PROJECT CONFIGURATION
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

DATA_DIR = ROOT / "data" / "processed"
REPORTS_DIR = ROOT / "reports"

CUSTOMERS_FILE = DATA_DIR / "customers.parquet"
ORDERS_FILE = DATA_DIR / "orders.parquet"
ITEMS_FILE = DATA_DIR / "order_items.parquet"

OUTPUT_FILE = DATA_DIR / "clv_training_snapshots.parquet"

QUALIFYING_STATUSES = [
    "Complete",
    "Shipped",
    "Processing",
]

# Six annual observation snapshots.
SNAPSHOT_YEARS = [
    2020, 2021, 2022, 2023, 2024, 2025
]

SNAPSHOT_MONTH = 11
SNAPSHOT_DAY = 30


# ============================================================
# LOAD AND VALIDATE SOURCE DATA
# ============================================================

def load_source_data():

    print("\nLOADING SOURCE DATA")
    print("=" * 65)

    customers = pd.read_parquet(CUSTOMERS_FILE)
    orders = pd.read_parquet(ORDERS_FILE)
    items = pd.read_parquet(ITEMS_FILE)

    # Normalize timestamps.
    customers["created_at"] = pd.to_datetime(
        customers["created_at"],
        utc=True,
        errors="coerce",
    )

    orders["created_at"] = pd.to_datetime(
        orders["created_at"],
        utc=True,
        errors="coerce",
    )

    items["created_at"] = pd.to_datetime(
        items["created_at"],
        utc=True,
        errors="coerce",
    )

    # Normalize order statuses.
    orders["status"] = (
        orders["status"]
        .astype("string")
        .str.strip()
        .str.title()
    )

    items["status"] = (
        items["status"]
        .astype("string")
        .str.strip()
        .str.title()
    )

    # Normalize sales values.
    items["sale_price"] = pd.to_numeric(
        items["sale_price"],
        errors="coerce",
    )

    # Validate primary keys.
    if customers["customer_id"].duplicated().any():
        raise ValueError("Duplicate customer IDs detected.")

    if orders["order_id"].duplicated().any():
        raise ValueError("Duplicate parent order IDs detected.")

    if items["order_item_id"].duplicated().any():
        raise ValueError("Duplicate order item IDs detected.")

    # Validate required fields.
    if customers["created_at"].isna().any():
        raise ValueError("Invalid customer creation timestamps.")

    if orders["created_at"].isna().any():
        raise ValueError("Invalid parent order timestamps.")

    if items["created_at"].isna().any():
        raise ValueError("Invalid order item timestamps.")

    if items["sale_price"].isna().any():
        raise ValueError("Missing order item sale prices.")

    # Remove customers/orders explicitly marked future
    # relative to the dataset extraction timestamp.
    if "created_at_is_future" in customers.columns:

        customers = customers[
            ~customers["created_at_is_future"].fillna(True)
        ].copy()

    if "created_at_is_future" in orders.columns:

        orders = orders[
            ~orders["created_at_is_future"].fillna(True)
        ].copy()

    print(f"Customers: {len(customers):,}")
    print(f"Orders: {len(orders):,}")
    print(f"Order items: {len(items):,}")

    print("\nORDER STATUS DISTRIBUTION")
    print("-" * 65)

    print(
        orders["status"]
        .value_counts()
        .to_string()
    )

    return customers, orders, items


# ============================================================
# PREPARE ORDER-ITEM RELATIONSHIPS
# ============================================================

def prepare_transactions(orders, items):

    print("\nPREPARING TRANSACTION DATA")
    print("=" * 65)

    parent_columns = [
        "order_id",
        "user_id",
        "status",
        "created_at",
    ]

    parent = orders[parent_columns].rename(
        columns={
            "user_id": "customer_id",
            "status": "parent_status",
            "created_at": "parent_order_date",
        }
    )

    transactions = items.merge(
        parent,
        on="order_id",
        how="left",
        validate="many_to_one",
        indicator=True,
    )

    unmatched = int(
        (transactions["_merge"] != "both").sum()
    )

    if unmatched:

        raise ValueError(
            f"{unmatched:,} order items have no matching parent order."
        )

    # Remove the merge indicator without using deprecated inplace.
    transactions = transactions.drop(
        columns=["_merge"]
    )

    # Confirm item and parent statuses agree.
    mismatches = (
        transactions["status"]
        != transactions["parent_status"]
    )

    if mismatches.any():

        raise ValueError(
            f"{int(mismatches.sum()):,} item/parent status mismatches."
        )

    # Month index derived from the parent order date.
    transactions["parent_month_id"] = (
        transactions["parent_order_date"].dt.year * 12
        + transactions["parent_order_date"].dt.month
    )

    # Check customer ID consistency.
    user_mismatches = (
        transactions["user_id"]
        != transactions["customer_id"]
    )

    if user_mismatches.any():

        raise ValueError(
            f"{int(user_mismatches.sum()):,} item/parent customer mismatches."
        )

    print(f"Matched order items: {len(transactions):,}")

    print(
        "Item records created after extraction time:",
        f"{(transactions['created_at'] > pd.Timestamp.now(tz='UTC')).sum():,}"
    )

    return transactions


# ============================================================
# GENERIC DISTINCT ORDER AGGREGATION
# ============================================================

def aggregate_orders(frame, prefix):

    columns = [
        "customer_id",
        f"{prefix}_order_count",
        f"{prefix}_active_months",
        f"{prefix}_first_order_at",
        f"{prefix}_last_order_at",
    ]

    if frame.empty:

        return pd.DataFrame(columns=columns)

    # Work directly with parent order records.
    work = frame[
        [
            "user_id",
            "order_id",
            "created_at",
        ]
    ].copy()

    # Calculate month index from parent order timestamp.
    work["order_month_id"] = (
        work["created_at"].dt.year * 12
        + work["created_at"].dt.month
    )

    result = (
        work.groupby("user_id")
        .agg(
            order_count=("order_id", "nunique"),
            active_months=("order_month_id", "nunique"),
            first_order_at=("created_at", "min"),
            last_order_at=("created_at", "max"),
        )
        .reset_index()
        .rename(
            columns={
                "user_id": "customer_id",
                "order_count": f"{prefix}_order_count",
                "active_months": f"{prefix}_active_months",
                "first_order_at": f"{prefix}_first_order_at",
                "last_order_at": f"{prefix}_last_order_at",
            }
        )
    )

    return result


# ============================================================
# GENERIC ORDER ITEM AGGREGATION
# ============================================================

def aggregate_items(frame, prefix):

    columns = [
        "customer_id",
        f"{prefix}_item_count",
        f"{prefix}_gross_ordered_value",
    ]

    if frame.empty:

        return pd.DataFrame(columns=columns)

    result = (
        frame.groupby("customer_id")
        .agg(
            item_count=("order_item_id", "count"),
            gross_ordered_value=("sale_price", "sum"),
        )
        .reset_index()
        .rename(
            columns={
                "item_count": f"{prefix}_item_count",
                "gross_ordered_value": f"{prefix}_gross_ordered_value",
            }
        )
    )

    return result


# ============================================================
# BUILD ONE CUSTOMER SNAPSHOT
# ============================================================

def build_one_snapshot(
    customers,
    orders,
    transactions,
    year,
):

    # Full UTC calendar day, including its final nanosecond.
    next_day = pd.Timestamp(
        year=year,
        month=SNAPSHOT_MONTH,
        day=SNAPSHOT_DAY,
        tz="UTC",
    ) + pd.Timedelta(days=1)

    cutoff = next_day - pd.Timedelta(nanoseconds=1)

    # One-year historical lookback and prediction horizon.
    history_start = cutoff - pd.DateOffset(years=1)
    target_end = cutoff + pd.DateOffset(years=1)

    print("\n" + "-" * 65)
    print(f"BUILDING SNAPSHOT: {cutoff.date()}")
    print(f"Historical start: {history_start.date()}")
    print(f"Prediction end: {target_end.date()}")
    print("-" * 65)

    # --------------------------------------------------------
    # STEP 1: Eligible customers
    # --------------------------------------------------------

    eligible = customers[
        customers["created_at"].notna()
        & (customers["created_at"] <= cutoff)
    ].copy()

    eligible = eligible[
        [
            "customer_id",
            "created_at",
            "gender",
            "traffic_source",
            "country",
        ]
    ].rename(
        columns={
            "created_at": "customer_created_at",
        }
    )

    print(f"Eligible customers: {len(eligible):,}")

    # --------------------------------------------------------
    # STEP 2: Historical qualifying parent orders
    # --------------------------------------------------------

    history_orders = orders[
        (orders["created_at"] <= cutoff)
        & orders["status"].isin(QUALIFYING_STATUSES)
    ].copy()

    prior_12m_orders = history_orders[
        history_orders["created_at"] > history_start
    ].copy()

    lifetime_order_features = aggregate_orders(
        history_orders,
        "lifetime",
    )

    prior_order_features = aggregate_orders(
        prior_12m_orders,
        "prior_12m",
    )

    # --------------------------------------------------------
    # STEP 3: Historical qualifying order items
    #
    # Parent order date determines transaction period.
    # Item creation date determines historical data availability.
    # --------------------------------------------------------

    history_items = transactions[
        (transactions["parent_order_date"] <= cutoff)
        & (transactions["created_at"] <= cutoff)
        & transactions["parent_status"].isin(
            QUALIFYING_STATUSES
        )
    ].copy()

    prior_12m_items = history_items[
        history_items["parent_order_date"] > history_start
    ].copy()

    lifetime_item_features = aggregate_items(
        history_items,
        "lifetime",
    )

    prior_item_features = aggregate_items(
        prior_12m_items,
        "prior_12m",
    )

    # --------------------------------------------------------
    # STEP 4: Combine customer features
    # --------------------------------------------------------

    snapshot = eligible.copy()

    snapshot["snapshot_date"] = cutoff
    snapshot["snapshot_year"] = year

    snapshot["customer_tenure_days"] = (
        cutoff - snapshot["customer_created_at"]
    ).dt.total_seconds() / 86400

    feature_tables = [
        lifetime_order_features,
        prior_order_features,
        lifetime_item_features,
        prior_item_features,
    ]

    for table in feature_tables:

        snapshot = snapshot.merge(
            table,
            on="customer_id",
            how="left",
            validate="one_to_one",
        )

    # Missing historical activity means zero.
    count_columns = [
        "lifetime_order_count",
        "lifetime_active_months",
        "prior_12m_order_count",
        "prior_12m_active_months",
        "lifetime_item_count",
        "prior_12m_item_count",
    ]

    value_columns = [
        "lifetime_gross_ordered_value",
        "prior_12m_gross_ordered_value",
    ]

    for col in count_columns + value_columns:

        if col not in snapshot.columns:
            snapshot[col] = 0

        snapshot[col] = snapshot[col].fillna(0)

    # --------------------------------------------------------
    # STEP 5: Recency and average order value features
    # --------------------------------------------------------

    snapshot["days_since_last_order"] = (
        cutoff - snapshot["lifetime_last_order_at"]
    ).dt.total_seconds() / 86400

    snapshot["never_ordered_before"] = (
        snapshot["lifetime_order_count"] == 0
    ).astype("int8")

    snapshot["days_since_last_order"] = (
        snapshot["days_since_last_order"]
        .fillna(snapshot["customer_tenure_days"])
    )

    snapshot["lifetime_average_ordered_value"] = (
        snapshot["lifetime_gross_ordered_value"]
        / snapshot["lifetime_order_count"].replace(0, np.nan)
    ).fillna(0)

    snapshot["prior_12m_average_ordered_value"] = (
        snapshot["prior_12m_gross_ordered_value"]
        / snapshot["prior_12m_order_count"].replace(0, np.nan)
    ).fillna(0)

    # --------------------------------------------------------
    # STEP 6: Future 12-month order targets
    # --------------------------------------------------------

    future_orders = orders[
        (orders["created_at"] > cutoff)
        & (orders["created_at"] <= target_end)
        & orders["status"].isin(QUALIFYING_STATUSES)
    ].copy()

    future_order_features = aggregate_orders(
        future_orders,
        "future_12m",
    )

    # --------------------------------------------------------
    # STEP 7: Future 12-month qualifying sales target
    #
    # IMPORTANT:
    # Assign future item revenue using the parent order date.
    # Do not filter future item rows using item created_at
    # relative to target_end. Some item timestamps occur
    # after their parent order date in this synthetic dataset.
    # --------------------------------------------------------

    future_items = transactions[
        (transactions["parent_order_date"] > cutoff)
        & (transactions["parent_order_date"] <= target_end)
        & transactions["parent_status"].isin(
            QUALIFYING_STATUSES
        )
    ].copy()

    if future_items.empty:

        future_sales = pd.DataFrame(
            columns=[
                "customer_id",
                "future_12m_qualifying_sales_value",
                "future_12m_item_count",
            ]
        )

    else:

        future_sales = (
            future_items.groupby("customer_id")
            .agg(
                future_12m_qualifying_sales_value=(
                    "sale_price",
                    "sum",
                ),
                future_12m_item_count=(
                    "order_item_id",
                    "count",
                ),
            )
            .reset_index()
        )

    # Join future order-count targets.
    snapshot = snapshot.merge(
        future_order_features,
        on="customer_id",
        how="left",
        validate="one_to_one",
    )

    # Join future revenue targets.
    snapshot = snapshot.merge(
        future_sales,
        on="customer_id",
        how="left",
        validate="one_to_one",
    )

    target_columns = [
        "future_12m_order_count",
        "future_12m_active_months",
        "future_12m_item_count",
        "future_12m_qualifying_sales_value",
    ]

    for col in target_columns:

        if col not in snapshot.columns:
            snapshot[col] = 0

        snapshot[col] = snapshot[col].fillna(0)

    # --------------------------------------------------------
    # STEP 8: Snapshot validation
    # --------------------------------------------------------

    if snapshot["customer_id"].duplicated().any():

        raise ValueError(
            f"Duplicate customer records in snapshot {year}."
        )

    if snapshot["future_12m_qualifying_sales_value"].isna().any():

        raise ValueError(
            f"Missing future revenue targets in snapshot {year}."
        )

    if (
        snapshot["future_12m_qualifying_sales_value"] < 0
    ).any():

        raise ValueError(
            f"Negative future revenue targets in snapshot {year}."
        )

    if (
        snapshot["future_12m_order_count"] < 0
    ).any():

        raise ValueError(
            f"Negative future order counts in snapshot {year}."
        )

    # No customer feature may use data after the cutoff.
    if (
        snapshot["lifetime_last_order_at"].dropna()
        > cutoff
    ).any():

        raise ValueError(
            f"Historical feature leakage detected in snapshot {year}."
        )

    # Report snapshot statistics.
    future_buyers = int(
        (snapshot["future_12m_qualifying_sales_value"] > 0).sum()
    )

    zero_targets = int(
        (snapshot["future_12m_qualifying_sales_value"] == 0).sum()
    )

    total_future_sales = (
        snapshot["future_12m_qualifying_sales_value"].sum()
    )

    print(
        "Customers with prior qualifying orders:",
        f"{(snapshot['lifetime_order_count'] > 0).sum():,}"
    )

    print(
        "Customers with future qualifying sales:",
        f"{future_buyers:,}"
    )

    print(
        "Customers with zero future sales:",
        f"{zero_targets:,}"
    )

    print(
        f"Total future qualifying sales: "
        f"${total_future_sales:,.2f}"
    )

    return snapshot


# ============================================================
# BUILD SNAPSHOT QUALITY SUMMARY
# ============================================================

def build_quality_summary(dataset):

    summary = (
        dataset.groupby("snapshot_year")
        .agg(
            customers=("customer_id", "count"),

            customers_with_prior_orders=(
                "lifetime_order_count",
                lambda x: (x > 0).sum(),
            ),

            future_buyers=(
                "future_12m_qualifying_sales_value",
                lambda x: (x > 0).sum(),
            ),

            total_future_orders=(
                "future_12m_order_count",
                "sum",
            ),

            total_future_items=(
                "future_12m_item_count",
                "sum",
            ),

            total_future_sales=(
                "future_12m_qualifying_sales_value",
                "sum",
            ),

            average_future_sales=(
                "future_12m_qualifying_sales_value",
                "mean",
            ),

            median_future_sales=(
                "future_12m_qualifying_sales_value",
                "median",
            ),
        )
        .reset_index()
    )

    summary["future_buyer_share_pct"] = (
        summary["future_buyers"]
        / summary["customers"] * 100
    ).round(2)

    summary["prior_order_customer_share_pct"] = (
        summary["customers_with_prior_orders"]
        / summary["customers"] * 100
    ).round(2)

    return summary.round(2)


# ============================================================
# MAIN
# ============================================================

def main():

    print("\n" + "=" * 65)
    print("AI CUSTOMER GROWTH ECOSYSTEM")
    print("PREDICTIVE CLV SNAPSHOT DATASET BUILDER")
    print("=" * 65)

    # Load source data.
    customers, orders, items = load_source_data()

    # Join items to parent orders.
    transactions = prepare_transactions(
        orders,
        items,
    )

    # Check complete prediction-window coverage.
    maximum_order_date = orders["created_at"].max()

    required_final_date = (
        pd.Timestamp(
            year=max(SNAPSHOT_YEARS),
            month=SNAPSHOT_MONTH,
            day=SNAPSHOT_DAY,
            tz="UTC",
        )
        + pd.DateOffset(years=1)
        + pd.Timedelta(days=1)
        - pd.Timedelta(nanoseconds=1)
    )

    print("\nTEMPORAL COVERAGE VALIDATION")
    print("-" * 65)
    print("Latest parent order:", maximum_order_date)
    print("Required target end:  ", required_final_date)

    if maximum_order_date < required_final_date:

        raise ValueError(
            "The final 12-month target window is not fully observed. "
            "Adjust snapshot years before training."
        )

    print("All six prediction windows are covered.")

    # Build six annual snapshots.
    snapshots = []

    for year in SNAPSHOT_YEARS:

        snapshot = build_one_snapshot(
            customers,
            orders,
            transactions,
            year,
        )

        snapshots.append(snapshot)

    # Combine all annual snapshots.
    dataset = pd.concat(
        snapshots,
        ignore_index=True,
    )

    # Final dataset checks.
    if dataset.duplicated(
        subset=["customer_id", "snapshot_year"]
    ).any():

        raise ValueError(
            "Duplicate customer/snapshot combinations detected."
        )

    if dataset["future_12m_qualifying_sales_value"].isna().any():

        raise ValueError(
            "Missing target values in final dataset."
        )

    # Build summary.
    summary = build_quality_summary(dataset)

    # Save outputs.
    DATA_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    REPORTS_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    dataset.to_parquet(
        OUTPUT_FILE,
        index=False,
        compression="snappy",
    )

    summary.to_csv(
        REPORTS_DIR / "clv_snapshot_quality_summary.csv",
        index=False,
    )

    # --------------------------------------------------------
    # FINAL RESULTS
    # --------------------------------------------------------

    print("\n" + "=" * 65)
    print("SNAPSHOT DATASET SUMMARY")
    print("=" * 65)

    print(summary.to_string(index=False))

    print("\nFINAL DATASET VALIDATION")
    print("-" * 65)

    print(
        "Total snapshot records:",
        f"{len(dataset):,}"
    )

    print(
        "Unique customers across all snapshots:",
        f"{dataset['customer_id'].nunique():,}"
    )

    print(
        "Unique snapshot years:",
        dataset["snapshot_year"].nunique()
    )

    print(
        "Duplicate customer/snapshot rows:",
        dataset.duplicated(
            subset=["customer_id", "snapshot_year"]
        ).sum()
    )

    print(
        "Missing future revenue targets:",
        dataset["future_12m_qualifying_sales_value"].isna().sum()
    )

    print(
        "Total future qualifying sales across snapshots:",
        f"${dataset['future_12m_qualifying_sales_value'].sum():,.2f}"
    )

    print("\nSAVED FILES")
    print("-" * 65)

    print(
        "1.",
        OUTPUT_FILE
    )

    print(
        "2.",
        REPORTS_DIR / "clv_snapshot_quality_summary.csv"
    )

    print("\n" + "=" * 65)
    print("PREDICTIVE CLV SNAPSHOT DATASET COMPLETED")
    print("=" * 65)


if __name__ == "__main__":
    main()
