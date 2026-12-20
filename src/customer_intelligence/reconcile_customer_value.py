
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "processed"
REPORTS = ROOT / "reports"

QUALIFYING_STATUSES = [
    "Complete",
    "Shipped",
    "Processing",
]


def main():

    print("\nCUSTOMER VALUE RECONCILIATION")
    print("=" * 65)

    orders = pd.read_parquet(DATA / "orders.parquet")
    rfm = pd.read_parquet(DATA / "customer_rfm_features.parquet")

    orders["created_at"] = pd.to_datetime(
        orders["created_at"],
        utc=True
    )

    orders["status"] = (
        orders["status"].astype("string").str.strip().str.title()
    )

    orders = orders.dropna(
        subset=["order_id", "user_id", "created_at"]
    ).copy()

    if "created_at_is_future" in orders.columns:
        orders = orders[
            ~orders["created_at_is_future"].fillna(True)
        ].copy()

    qualifying = orders[
        orders["status"].isin(QUALIFYING_STATUSES)
    ].copy()

    qualifying["order_month"] = (
        qualifying["created_at"]
        .dt.tz_convert(None)
        .dt.to_period("M")
    )

    # Compare the same window used in retention analysis.
    historical_window = qualifying[
        qualifying["order_month"].between(
            pd.Period("2019-02", freq="M"),
            pd.Period("2026-11", freq="M")
        )
    ]

    def customer_counts(data):

        counts = (
            data.groupby("user_id")["order_id"]
            .nunique()
        )

        return {
            "qualifying_customers": len(counts),
            "one_order_customers": int((counts == 1).sum()),
            "repeat_order_customers": int((counts >= 2).sum()),
            "total_orders": int(counts.sum()),
            "average_orders_per_customer": round(counts.mean(), 4),
        }

    full_metrics = customer_counts(qualifying)
    window_metrics = customer_counts(historical_window)

    print("\nORDER-BASED CUSTOMER COUNTS")
    print("-" * 65)

    print("Full observed period:")
    print(pd.Series(full_metrics).to_string())

    print("\nFebruary 2019 to November 2026:")
    print(pd.Series(window_metrics).to_string())

    # Compare RFM frequency to actual distinct parent orders.
    order_frequency = (
        qualifying.groupby("user_id")["order_id"]
        .nunique()
        .rename("order_frequency")
    )

    comparison = (
        rfm.set_index("customer_id")[
            ["frequency", "monetary", "has_purchased"]
        ]
        .join(order_frequency, how="outer")
    )

    comparison["frequency"] = (
        pd.to_numeric(comparison["frequency"], errors="coerce")
        .fillna(0)
    )

    comparison["order_frequency"] = (
        comparison["order_frequency"].fillna(0)
    )

    comparison["frequency_difference"] = (
        comparison["frequency"]
        - comparison["order_frequency"]
    )

    print("\nRFM VS DISTINCT ORDER FREQUENCY")
    print("-" * 65)

    print(
        "RFM buyers:",
        int((comparison["frequency"] > 0).sum())
    )

    print(
        "Order-based buyers:",
        int((comparison["order_frequency"] > 0).sum())
    )

    print(
        "RFM repeat buyers:",
        int((comparison["frequency"] >= 2).sum())
    )

    print(
        "Order-based repeat buyers:",
        int((comparison["order_frequency"] >= 2).sum())
    )

    print(
        "Customers with exact frequency match:",
        int(
            (
                comparison["frequency_difference"].abs()
                < 0.000001
            ).sum()
        )
    )

    print(
        "Average absolute frequency difference:",
        round(
            comparison["frequency_difference"].abs().mean(),
            4
        )
    )

    print("\nFREQUENCY DIFFERENCE DISTRIBUTION")
    print("-" * 65)

    print(
        comparison["frequency_difference"]
        .value_counts()
        .sort_index()
        .to_string()
    )

    print("\nMONTHLY QUALIFYING ORDER DISTRIBUTION")
    print("-" * 65)

    monthly = (
        qualifying.groupby("order_month")
        .agg(
            orders=("order_id", "nunique"),
            customers=("user_id", "nunique")
        )
        .tail(15)
    )

    print(monthly.to_string())

    # Save the reconciliation outputs.
    REPORTS.mkdir(parents=True, exist_ok=True)

    monthly.to_csv(
        REPORTS / "customer_value_monthly_order_audit.csv"
    )

    comparison.reset_index().to_parquet(
        DATA / "customer_value_frequency_audit.parquet",
        index=False
    )

    print("\nSaved:")
    print("reports/customer_value_monthly_order_audit.csv")
    print("data/processed/customer_value_frequency_audit.parquet")

    print("\nRECONCILIATION COMPLETED.")


if __name__ == "__main__":
    main()
