
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[2]

INPUT = ROOT / "data" / "raw" / "session_events.parquet"
REPORTS = ROOT / "reports"


def main():

    REPORTS.mkdir(parents=True, exist_ok=True)

    print("\nCART JOURNEY TIMING ANALYSIS")
    print("=" * 65)

    df = pd.read_parquet(INPUT)

    df["created_at"] = pd.to_datetime(
        df["created_at"],
        utc=True
    )

    # First product event per session
    product = (
        df[df["event_type"] == "product"]
        .groupby("session_id")["created_at"]
        .min()
        .rename("product_at")
    )

    # Find cart events occurring AFTER the first product event
    carts = (
        df[df["event_type"] == "cart"][
            ["session_id", "created_at"]
        ]
        .merge(
            product.rename("product_at"),
            on="session_id",
            how="inner"
        )
    )

    carts = carts[
        carts["created_at"] > carts["product_at"]
    ]

    cart = (
        carts.groupby("session_id")["created_at"]
        .min()
        .rename("cart_at")
    )

    # Find purchase events occurring AFTER the qualifying cart event
    purchases = (
        df[df["event_type"] == "purchase"][
            ["session_id", "created_at"]
        ]
        .merge(
            cart.rename("cart_at"),
            on="session_id",
            how="inner"
        )
    )

    purchases = purchases[
        purchases["created_at"] > purchases["cart_at"]
    ]

    purchase = (
        purchases.groupby("session_id")["created_at"]
        .min()
        .rename("purchase_at")
    )

    # Build session-level journey table
    sessions = product.to_frame()

    sessions = sessions.join(cart, how="left")
    sessions = sessions.join(purchase, how="left")

    # First observed traffic source for each session
    ordered = df.sort_values(
        ["session_id", "created_at"],
        kind="mergesort"
    )

    source = (
        ordered.groupby("session_id")
        .agg(
            traffic_source=("traffic_source", "first"),
            source_variants=("traffic_source", "nunique")
        )
    )

    sessions = sessions.join(source, how="left")

    sessions["has_cart_after_product"] = (
        sessions["cart_at"].notna()
    )

    sessions["has_purchase_after_cart"] = (
        sessions["purchase_at"].notna()
    )

    sessions["journey_status"] = "product_no_cart"

    sessions.loc[
        sessions["has_cart_after_product"],
        "journey_status"
    ] = "cart_no_purchase_same_session"

    sessions.loc[
        sessions["has_purchase_after_cart"],
        "journey_status"
    ] = "purchase_after_cart"

    # Calculate stage durations
    sessions["product_to_cart_minutes"] = (
        sessions["cart_at"] - sessions["product_at"]
    ).dt.total_seconds() / 60

    sessions["cart_to_purchase_minutes"] = (
        sessions["purchase_at"] - sessions["cart_at"]
    ).dt.total_seconds() / 60

    sessions["product_to_purchase_minutes"] = (
        sessions["purchase_at"] - sessions["product_at"]
    ).dt.total_seconds() / 60

    # ======================================
    # OVERALL JOURNEY SUMMARY
    # ======================================

    total = len(sessions)

    cart_sessions = int(
        sessions["has_cart_after_product"].sum()
    )

    purchase_sessions = int(
        sessions["has_purchase_after_cart"].sum()
    )

    no_cart = total - cart_sessions
    no_purchase_after_cart = cart_sessions - purchase_sessions

    summary = pd.DataFrame([
        {
            "stage": "Product",
            "sessions": total,
            "conversion_from_previous_pct": 100.0
        },
        {
            "stage": "Cart after product",
            "sessions": cart_sessions,
            "conversion_from_previous_pct":
                round(cart_sessions / total * 100, 2)
                if total else 0
        },
        {
            "stage": "Purchase after cart",
            "sessions": purchase_sessions,
            "conversion_from_previous_pct":
                round(purchase_sessions / cart_sessions * 100, 2)
                if cart_sessions else 0
        }
    ])

    print("\nSESSION JOURNEY SUMMARY")
    print("-" * 65)
    print(summary.to_string(index=False))

    print("\nJOURNEY OUTCOMES")
    print("-" * 65)

    print(f"Product sessions: {total:,}")
    print(f"Product sessions without later cart: {no_cart:,}")
    print(f"Cart sessions without later purchase: {no_purchase_after_cart:,}")
    print(f"Sessions with complete ordered journey: {purchase_sessions:,}")

    # ======================================
    # TIME BETWEEN STAGES
    # ======================================

    duration_rows = []

    duration_columns = {
        "product_to_cart": "product_to_cart_minutes",
        "cart_to_purchase": "cart_to_purchase_minutes",
        "product_to_purchase": "product_to_purchase_minutes"
    }

    for stage, column in duration_columns.items():

        values = sessions[column].dropna()

        if len(values) == 0:
            continue

        duration_rows.append({
            "transition": stage,
            "sessions_with_timing": len(values),
            "mean_minutes": round(values.mean(), 2),
            "median_minutes": round(values.median(), 2),
            "p75_minutes": round(values.quantile(0.75), 2),
            "p90_minutes": round(values.quantile(0.90), 2)
        })

    timing = pd.DataFrame(duration_rows)

    print("\nTIME BETWEEN JOURNEY STAGES")
    print("-" * 65)
    print(timing.to_string(index=False))

    # ======================================
    # TRAFFIC SOURCE PERFORMANCE
    # ======================================

    source_report = (
        sessions.groupby("traffic_source", dropna=False)
        .agg(
            product_sessions=("product_at", "size"),
            cart_sessions=("has_cart_after_product", "sum"),
            purchase_sessions=("has_purchase_after_cart", "sum"),
            sessions_with_multiple_sources=(
                "source_variants",
                lambda x: (x > 1).sum()
            )
        )
        .reset_index()
    )

    source_report["product_to_cart_pct"] = (
        source_report["cart_sessions"]
        / source_report["product_sessions"] * 100
    )

    source_report["cart_to_purchase_pct"] = (
        source_report["purchase_sessions"]
        / source_report["cart_sessions"].replace(0, pd.NA) * 100
    )

    source_report["product_to_purchase_pct"] = (
        source_report["purchase_sessions"]
        / source_report["product_sessions"] * 100
    )

    source_report = source_report.round(2)

    print("\nTRAFFIC SOURCE DIAGNOSTICS")
    print("-" * 65)
    print(source_report.to_string(index=False))

    # ======================================
    # SAVE REPORTS
    # ======================================

    summary.to_csv(
        REPORTS / "cart_journey_summary.csv",
        index=False
    )

    timing.to_csv(
        REPORTS / "cart_journey_timing.csv",
        index=False
    )

    source_report.to_csv(
        REPORTS / "cart_journey_source_diagnostics.csv",
        index=False
    )

    print("\nGENERATED REPORTS")
    print("-" * 65)
    print("1. reports/cart_journey_summary.csv")
    print("2. reports/cart_journey_timing.csv")
    print("3. reports/cart_journey_source_diagnostics.csv")

    print("\nCART JOURNEY ANALYSIS COMPLETED.")


if __name__ == "__main__":
    main()
