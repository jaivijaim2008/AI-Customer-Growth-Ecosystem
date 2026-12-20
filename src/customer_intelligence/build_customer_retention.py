
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd


# ============================================================
# PROJECT CONFIGURATION
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

DATA_DIR = ROOT / "data" / "processed"
REPORTS_DIR = ROOT / "reports"

ORDERS_FILE = DATA_DIR / "orders.parquet"

# Use complete calendar months only.
# January 2019 is a partial starting month.
# December 2026 is incomplete.
START_MONTH = "2019-02"
END_MONTH = "2026-11"

QUALIFYING_STATUSES = [
    "Complete",
    "Shipped",
    "Processing",
]


# ============================================================
# LOAD AND VALIDATE ORDERS
# ============================================================

def load_orders():

    print("\nLOADING ORDER DATA")
    print("=" * 65)

    if not ORDERS_FILE.exists():
        raise FileNotFoundError(ORDERS_FILE)

    orders = pd.read_parquet(ORDERS_FILE)

    required = [
        "order_id",
        "user_id",
        "status",
        "created_at",
    ]

    missing = set(required) - set(orders.columns)

    if missing:
        raise ValueError(
            f"Missing columns: {sorted(missing)}"
        )

    orders["created_at"] = pd.to_datetime(
        orders["created_at"],
        utc=True,
        errors="coerce",
    )

    orders["status"] = (
        orders["status"].astype("string").str.strip().str.title()
    )

    print(f"Total source orders: {len(orders):,}")

    print("\nORDER STATUS DISTRIBUTION")
    print("-" * 65)

    print(
        orders["status"]
        .value_counts(dropna=False)
        .to_string()
    )

    # Exclude invalid records.
    orders = orders.dropna(
        subset=["order_id", "user_id", "created_at"]
    ).copy()

    # Remove future-dated records when the preparation flag exists.
    if "created_at_is_future" in orders.columns:

        orders = orders[
            ~orders["created_at_is_future"].fillna(True)
        ].copy()

    if orders["order_id"].duplicated().any():

        duplicate_count = int(
            orders["order_id"].duplicated().sum()
        )

        raise ValueError(
            f"Found {duplicate_count:,} duplicate order IDs. "
            "Resolve these before retention analysis."
        )

    # Only orders that are not cancelled or returned.
    orders = orders[
        orders["status"].isin(QUALIFYING_STATUSES)
    ].copy()

    # Use complete calendar months only.
    orders["order_month"] = (
        orders["created_at"]
        .dt.tz_convert(None)
        .dt.to_period("M")
    )

    start_period = pd.Period(START_MONTH, freq="M")
    end_period = pd.Period(END_MONTH, freq="M")

    orders = orders[
        orders["order_month"].between(
            start_period,
            end_period
        )
    ].copy()

    if orders.empty:
        raise ValueError(
            "No qualifying orders found in the selected period."
        )

    orders["num_of_item"] = pd.to_numeric(
        orders["num_of_item"],
        errors="coerce"
    ).fillna(0)

    print("\nQUALIFYING ORDER DATA")
    print("-" * 65)

    print(f"Qualifying orders: {len(orders):,}")
    print(f"Unique customers: {orders['user_id'].nunique():,}")
    print(f"First month: {orders['order_month'].min()}")
    print(f"Last month: {orders['order_month'].max()}")

    return orders


# ============================================================
# BUILD CUSTOMER COHORTS
# ============================================================

def build_cohort_data(orders):

    print("\nBUILDING CUSTOMER COHORTS")
    print("=" * 65)

    # One row per customer per active purchase month.
    customer_months = (
        orders[
            ["user_id", "order_id", "order_month"]
        ]
        .drop_duplicates(
            subset=["user_id", "order_month"]
        )
        .copy()
    )

    # First qualifying purchase month per customer.
    first_purchase = (
        customer_months.groupby("user_id")["order_month"]
        .min()
        .rename("cohort_month")
        .reset_index()
    )

    # Attach the cohort month to every customer activity month.
    activity = customer_months.merge(
        first_purchase,
        on="user_id",
        how="left",
        validate="many_to_one",
    )

    # Month index:
    # 0 = first purchase month
    # 1 = following calendar month
    # 2 = second calendar month after acquisition

    activity["cohort_index"] = (
        (activity["order_month"].dt.year
         - activity["cohort_month"].dt.year) * 12
        + activity["order_month"].dt.month
        - activity["cohort_month"].dt.month
    )

    # Count unique active customers in each cohort/month.
    cohort_counts = (
        activity.groupby(
            ["cohort_month", "cohort_index"],
            observed=True
        )
        .agg(
            active_customers=("user_id", "nunique")
        )
        .reset_index()
    )

    # Original cohort size.
    cohort_sizes = (
        first_purchase.groupby("cohort_month")
        .agg(
            cohort_size=("user_id", "nunique")
        )
        .reset_index()
    )

    retention = cohort_counts.merge(
        cohort_sizes,
        on="cohort_month",
        how="left",
        validate="many_to_one",
    )

    retention["retention_pct"] = (
        retention["active_customers"]
        / retention["cohort_size"]
        * 100
    ).round(2)

    retention = retention.sort_values(
        ["cohort_month", "cohort_index"]
    )

    # Retention matrix.
    matrix = retention.pivot(
        index="cohort_month",
        columns="cohort_index",
        values="retention_pct"
    )

    matrix.index = matrix.index.astype(str)
    matrix.columns.name = "months_since_first_purchase"

    print(f"Cohorts created: {len(cohort_sizes):,}")
    print(f"Qualifying customers: {len(first_purchase):,}")

    return retention, matrix, first_purchase, activity


# ============================================================
# REPEAT PURCHASE ANALYSIS
# ============================================================

def build_repeat_purchase_analysis(orders):

    print("\nANALYZING REPEAT PURCHASES")
    print("=" * 65)

    customer_behavior = (
        orders.groupby("user_id")
        .agg(
            qualifying_orders=("order_id", "nunique"),
            total_items=("num_of_item", "sum"),
            first_order_at=("created_at", "min"),
            last_order_at=("created_at", "max"),
            active_months=("order_month", "nunique"),
        )
        .reset_index()
    )

    customer_behavior["is_repeat_customer"] = (
        customer_behavior["qualifying_orders"] >= 2
    )

    buyer_count = len(customer_behavior)

    repeat_customers = int(
        customer_behavior["is_repeat_customer"].sum()
    )

    one_time_customers = (
        buyer_count - repeat_customers
    )

    summary = pd.DataFrame([
        {
            "metric": "qualifying_customers",
            "value": buyer_count,
        },
        {
            "metric": "one_time_customers",
            "value": one_time_customers,
        },
        {
            "metric": "repeat_customers",
            "value": repeat_customers,
        },
        {
            "metric": "repeat_purchase_rate_pct",
            "value": round(
                repeat_customers / buyer_count * 100,
                2
            ) if buyer_count else 0,
        },
        {
            "metric": "average_orders_per_customer",
            "value": round(
                customer_behavior["qualifying_orders"].mean(),
                2
            ),
        },
        {
            "metric": "median_orders_per_customer",
            "value": customer_behavior[
                "qualifying_orders"
            ].median(),
        },
    ])

    # Distribution of number of orders per customer.
    frequency = (
        customer_behavior["qualifying_orders"]
        .value_counts()
        .sort_index()
        .rename_axis("qualifying_orders")
        .reset_index(name="customer_count")
    )

    frequency["customer_share_pct"] = (
        frequency["customer_count"]
        / buyer_count * 100
    ).round(2)

    return customer_behavior, summary, frequency


# ============================================================
# TIME BETWEEN PURCHASES
# ============================================================

def build_purchase_intervals(orders):

    print("\nCALCULATING PURCHASE INTERVALS")
    print("=" * 65)

    ordered = orders.sort_values(
        ["user_id", "created_at", "order_id"],
        kind="mergesort"
    ).copy()

    ordered["days_since_previous_order"] = (
        ordered.groupby("user_id")["created_at"]
        .diff()
        .dt.total_seconds()
        / 86400
    )

    intervals = ordered[
        ordered["days_since_previous_order"].notna()
    ].copy()

    intervals["days_since_previous_order"] = (
        intervals["days_since_previous_order"].clip(lower=0)
    )

    if intervals.empty:

        summary = pd.DataFrame(
            columns=["metric", "value"]
        )

    else:

        values = intervals["days_since_previous_order"]

        summary = pd.DataFrame([
            {
                "metric": "repeat_order_intervals",
                "value": len(values),
            },
            {
                "metric": "mean_days_between_orders",
                "value": round(values.mean(), 2),
            },
            {
                "metric": "median_days_between_orders",
                "value": round(values.median(), 2),
            },
            {
                "metric": "p75_days_between_orders",
                "value": round(values.quantile(0.75), 2),
            },
            {
                "metric": "p90_days_between_orders",
                "value": round(values.quantile(0.90), 2),
            },
        ])

    return intervals, summary


# ============================================================
# NEW VS RETURNING CUSTOMER ACTIVITY
# ============================================================

def build_monthly_customer_activity(activity):

    monthly = (
        activity.assign(
            is_new_customer=(
                activity["order_month"]
                == activity["cohort_month"]
            )
        )
        .groupby("order_month")
        .agg(
            active_customers=("user_id", "nunique"),
            new_customers=(
                "is_new_customer",
                "sum"
            ),
        )
        .reset_index()
    )

    monthly["returning_customers"] = (
        monthly["active_customers"]
        - monthly["new_customers"]
    )

    monthly["returning_customer_share_pct"] = (
        monthly["returning_customers"]
        / monthly["active_customers"]
        * 100
    ).round(2)

    return monthly


# ============================================================
# COHORT RETENTION HEATMAP
# ============================================================

def create_retention_heatmap(matrix):

    print("\nCREATING COHORT RETENTION HEATMAP")

    values = matrix.to_numpy(dtype=float)

    masked_values = np.ma.masked_invalid(values)

    fig_height = max(8, len(matrix.index) * 0.24)

    fig, ax = plt.subplots(
        figsize=(16, fig_height)
    )

    image = ax.imshow(
        masked_values,
        aspect="auto",
        interpolation="nearest",
        cmap="YlGnBu",
        vmin=0,
        vmax=100,
    )

    ax.set_title(
        "Monthly Customer Cohort Retention",
        fontsize=16,
        fontweight="bold",
        pad=16,
    )

    ax.set_xlabel("Months Since First Qualifying Purchase")
    ax.set_ylabel("Customer Acquisition Cohort")

    ax.set_yticks(
        range(len(matrix.index))
    )

    ax.set_yticklabels(
        matrix.index,
        fontsize=7,
    )

    tick_positions = list(
        range(0, len(matrix.columns), 6)
    )

    ax.set_xticks(tick_positions)

    ax.set_xticklabels(
        [str(x) for x in tick_positions]
    )

    colorbar = fig.colorbar(
        image,
        ax=ax
    )

    colorbar.set_label("Customer retention (%)")

    fig.tight_layout()

    output = REPORTS_DIR / "customer_cohort_retention_heatmap.png"

    fig.savefig(
        output,
        dpi=180,
        bbox_inches="tight"
    )

    plt.close(fig)

    print(f"Saved: {output}")


# ============================================================
# SAVE REPORTS
# ============================================================

def save_reports(
    orders,
    retention,
    matrix,
    first_purchase,
    customer_behavior,
    repeat_summary,
    frequency,
    intervals,
    interval_summary,
    monthly_activity,
):

    REPORTS_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    DATA_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    # Customer-level cohort assignments.
    first_purchase.to_parquet(
        DATA_DIR / "customer_cohort_assignments.parquet",
        index=False,
        compression="snappy"
    )

    # Detailed cohort retention table.
    retention.to_csv(
        REPORTS_DIR / "customer_cohort_retention_long.csv",
        index=False
    )

    # Cohort retention matrix.
    matrix.to_csv(
        REPORTS_DIR / "customer_cohort_retention_matrix.csv"
    )

    # Repeat purchase behaviour.
    customer_behavior.to_parquet(
        DATA_DIR / "customer_purchase_behavior.parquet",
        index=False,
        compression="snappy"
    )

    repeat_summary.to_csv(
        REPORTS_DIR / "repeat_purchase_summary.csv",
        index=False
    )

    frequency.to_csv(
        REPORTS_DIR / "customer_order_frequency.csv",
        index=False
    )

    # Purchase interval analysis.
    intervals.to_csv(
        REPORTS_DIR / "customer_purchase_intervals.csv",
        index=False
    )

    interval_summary.to_csv(
        REPORTS_DIR / "purchase_interval_summary.csv",
        index=False
    )

    # Monthly new and returning customers.
    monthly_activity.to_csv(
        REPORTS_DIR / "monthly_new_returning_customers.csv",
        index=False
    )

    print("\nALL REPORTS SAVED SUCCESSFULLY.")


# ============================================================
# MAIN
# ============================================================

def main():

    print("\n" + "=" * 65)
    print("AI CUSTOMER GROWTH ECOSYSTEM")
    print("CUSTOMER RETENTION AND REPEAT PURCHASE ANALYSIS")
    print("=" * 65)

    orders = load_orders()

    retention, matrix, first_purchase, activity = (
        build_cohort_data(orders)
    )

    (
        customer_behavior,
        repeat_summary,
        frequency,
    ) = build_repeat_purchase_analysis(orders)

    intervals, interval_summary = (
        build_purchase_intervals(orders)
    )

    monthly_activity = (
        build_monthly_customer_activity(activity)
    )

    create_retention_heatmap(matrix)

    save_reports(
        orders,
        retention,
        matrix,
        first_purchase,
        customer_behavior,
        repeat_summary,
        frequency,
        intervals,
        interval_summary,
        monthly_activity,
    )

    print("\nREPEAT PURCHASE SUMMARY")
    print("-" * 65)
    print(repeat_summary.to_string(index=False))

    print("\nPURCHASE INTERVAL SUMMARY")
    print("-" * 65)
    print(interval_summary.to_string(index=False))

    print("\nLATEST COHORT RETENTION RECORDS")
    print("-" * 65)
    print(
        retention.tail(15).to_string(index=False)
    )

    print("\nMONTHLY NEW VS RETURNING CUSTOMERS")
    print("-" * 65)
    print(
        monthly_activity.tail(15).to_string(index=False)
    )

    print("\nGENERATED OUTPUTS")
    print("-" * 65)

    print("1. reports/customer_cohort_retention_long.csv")
    print("2. reports/customer_cohort_retention_matrix.csv")
    print("3. reports/customer_cohort_retention_heatmap.png")
    print("4. reports/repeat_purchase_summary.csv")
    print("5. reports/customer_order_frequency.csv")
    print("6. reports/customer_purchase_intervals.csv")
    print("7. reports/purchase_interval_summary.csv")
    print("8. reports/monthly_new_returning_customers.csv")
    print("9. data/processed/customer_cohort_assignments.parquet")
    print("10. data/processed/customer_purchase_behavior.parquet")

    print("\n" + "=" * 65)
    print("CUSTOMER RETENTION ANALYSIS COMPLETED")
    print("=" * 65)


if __name__ == "__main__":
    main()
