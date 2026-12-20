
from pathlib import Path

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt


# ============================================================
# CONFIGURATION
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

DATA_DIR = ROOT / "data" / "processed"
REPORTS_DIR = ROOT / "reports"

INPUT_FILE = DATA_DIR / "customer_segments.parquet"


# ============================================================
# LOAD CUSTOMER DATA
# ============================================================

def load_customers():

    print("\nLOADING CUSTOMER VALUE DATA")
    print("=" * 65)

    if not INPUT_FILE.exists():
        raise FileNotFoundError(INPUT_FILE)

    df = pd.read_parquet(INPUT_FILE)

    required = [
        "customer_id",
        "frequency",
        "monetary",
        "average_order_value",
        "recency",
        "return_rate",
        "has_purchased",
        "cluster",
        "customer_segment_status",
    ]

    missing = set(required) - set(df.columns)

    if missing:
        raise ValueError(
            f"Missing columns: {sorted(missing)}"
        )

    if df["customer_id"].duplicated().any():
        raise ValueError("Duplicate customer IDs found.")

    for col in [
        "frequency",
        "monetary",
        "average_order_value",
        "recency",
        "return_rate",
    ]:

        df[col] = pd.to_numeric(
            df[col],
            errors="coerce"
        )

    print(f"Total customers: {len(df):,}")

    print(
        "Customers with qualifying retained purchases:",
        f"{df['has_purchased'].sum():,}"
    )

    print(
        "Customers without qualifying retained purchases:",
        f"{(~df['has_purchased']).sum():,}"
    )

    return df


# ============================================================
# BUILD CUSTOMER VALUE PROFILES
# ============================================================

def build_value_profiles(df):

    print("\nBUILDING CUSTOMER VALUE PROFILES")
    print("=" * 65)

    profiles = df.copy()

    profiles["historical_customer_value"] = (
        profiles["monetary"]
    )

    profiles["observed_order_frequency"] = (
        profiles["frequency"].fillna(0)
    )

    profiles["historical_average_order_value"] = (
        profiles["average_order_value"]
    )

    profiles["is_repeat_customer"] = (
        profiles["frequency"].fillna(0) >= 2
    )

    # Customer value is available only for qualifying buyers.
    buyers = profiles[
        profiles["has_purchased"].fillna(False)
        & profiles["monetary"].notna()
        & profiles["monetary"].ge(0)
    ].copy()

    if buyers.empty:
        raise ValueError("No qualifying buyers found.")

    # Rank customers into ten value groups.
    buyers["value_decile"] = np.ceil(
        buyers["monetary"]
        .rank(method="first", pct=True) * 10
    ).clip(1, 10).astype(int)

    profiles["value_decile"] = pd.Series(
        pd.NA,
        index=profiles.index,
        dtype="Int64"
    )

    profiles.loc[
        buyers.index,
        "value_decile"
    ] = buyers["value_decile"]

    print(f"Value profiles created: {len(profiles):,}")
    print(f"Qualifying buyers analysed: {len(buyers):,}")

    return profiles, buyers


# ============================================================
# OVERALL CUSTOMER VALUE SUMMARY
# ============================================================

def build_overall_summary(profiles, buyers):

    print("\nCALCULATING OVERALL CUSTOMER VALUE")
    print("=" * 65)

    total_customers = len(profiles)

    buyer_count = len(buyers)

    total_value = buyers["monetary"].sum()

    repeat_customers = int(
        buyers["is_repeat_customer"].sum()
    )

    top_10_threshold = buyers["monetary"].quantile(0.90)

    top_20_threshold = buyers["monetary"].quantile(0.80)

    top_10 = buyers[
        buyers["monetary"] >= top_10_threshold
    ]

    top_20 = buyers[
        buyers["monetary"] >= top_20_threshold
    ]

    metrics = [
        ("total_customers", total_customers),
        ("qualifying_buyers", buyer_count),
        ("customers_without_qualifying_purchases",
         total_customers - buyer_count),
        ("buyer_penetration_pct",
         buyer_count / total_customers * 100),
        ("total_historical_customer_value", total_value),
        ("average_historical_value_per_buyer",
         buyers["monetary"].mean()),
        ("median_historical_value_per_buyer",
         buyers["monetary"].median()),
        ("repeat_buyers", repeat_customers),
        ("repeat_buyer_share_pct",
         repeat_customers / buyer_count * 100),
        ("average_observed_order_frequency",
         buyers["frequency"].mean()),
        ("average_order_value",
         buyers["average_order_value"].mean()),
        ("average_return_rate",
         buyers["return_rate"].mean()),
        ("top_10_pct_customer_value_share",
         top_10["monetary"].sum() / total_value * 100),
        ("top_20_pct_customer_value_share",
         top_20["monetary"].sum() / total_value * 100),
    ]

    summary = pd.DataFrame(
        metrics,
        columns=["metric", "value"]
    )

    summary["value"] = summary["value"].round(2)

    return summary


# ============================================================
# VALUE DECILE ANALYSIS
# ============================================================

def build_decile_summary(buyers):

    report = (
        buyers.groupby("value_decile")
        .agg(
            customers=("customer_id", "count"),
            total_historical_value=("monetary", "sum"),
            average_customer_value=("monetary", "mean"),
            median_customer_value=("monetary", "median"),
            average_order_frequency=("frequency", "mean"),
            average_order_value=("average_order_value", "mean"),
            repeat_customers=("is_repeat_customer", "sum"),
        )
        .reset_index()
    )

    total_value = report["total_historical_value"].sum()

    report["historical_value_share_pct"] = (
        report["total_historical_value"]
        / total_value * 100
    ).round(2)

    report["repeat_customer_share_pct"] = (
        report["repeat_customers"]
        / report["customers"] * 100
    ).round(2)

    return report.round(2)


# ============================================================
# CUSTOMER SEGMENT VALUE
# ============================================================

def build_segment_summary(buyers):

    report = (
        buyers.groupby(
            ["cluster", "customer_segment_status"],
            dropna=False
        )
        .agg(
            customers=("customer_id", "count"),
            total_historical_value=("monetary", "sum"),
            average_value=("monetary", "mean"),
            median_value=("monetary", "median"),
            average_frequency=("frequency", "mean"),
            average_order_value=("average_order_value", "mean"),
            repeat_customers=("is_repeat_customer", "sum"),
        )
        .reset_index()
    )

    total_value = report[
        "total_historical_value"
    ].sum()

    report["historical_value_share_pct"] = (
        report["total_historical_value"]
        / total_value * 100
    ).round(2)

    report["repeat_customer_share_pct"] = (
        report["repeat_customers"]
        / report["customers"] * 100
    ).round(2)

    return report.round(2)


# ============================================================
# REVENUE CONCENTRATION
# ============================================================

def build_value_concentration(buyers):

    ranked = buyers.sort_values(
        "monetary",
        ascending=False
    ).copy()

    ranked["customer_rank"] = range(
        1,
        len(ranked) + 1
    )

    ranked["cumulative_value"] = (
        ranked["monetary"].cumsum()
    )

    total_value = ranked["monetary"].sum()

    ranked["cumulative_value_share_pct"] = (
        ranked["cumulative_value"]
        / total_value * 100
    )

    ranked["cumulative_customer_share_pct"] = (
        ranked["customer_rank"]
        / len(ranked) * 100
    )

    thresholds = []

    for target in [50, 60, 70, 80, 90, 95]:

        reached = ranked[
            ranked["cumulative_value_share_pct"] >= target
        ]

        if reached.empty:
            continue

        row = reached.iloc[0]

        thresholds.append({

            "target_value_share_pct": target,

            "customers_required": int(
                row["customer_rank"]
            ),

            "customer_population_share_pct": round(
                row["cumulative_customer_share_pct"],
                2
            ),

        })

    concentration = pd.DataFrame(thresholds)

    return ranked, concentration


# ============================================================
# VALIDATE EXISTING AVERAGE ORDER VALUE
# ============================================================

def build_aov_validation(buyers):

    validation = buyers[
        [
            "customer_id",
            "frequency",
            "monetary",
            "average_order_value",
        ]
    ].copy()

    validation = validation[
        validation["frequency"] > 0
    ]

    validation["recalculated_aov"] = (
        validation["monetary"]
        / validation["frequency"]
    )

    validation["aov_difference"] = (
        validation["average_order_value"]
        - validation["recalculated_aov"]
    )

    report = pd.DataFrame([{
        "customers_checked": len(validation),

        "average_existing_aov": (
            validation["average_order_value"].mean()
        ),

        "average_recalculated_aov": (
            validation["recalculated_aov"].mean()
        ),

        "mean_absolute_difference": (
            validation["aov_difference"].abs().mean()
        ),

        "correlation": (
            validation[
                [
                    "average_order_value",
                    "recalculated_aov",
                ]
            ].corr().iloc[0, 1]
        ),
    }])

    return report.round(4), validation


# ============================================================
# VALUE DECILE CHART
# ============================================================

def create_decile_chart(deciles):

    fig, ax = plt.subplots(figsize=(12, 6))

    ax.bar(
        deciles["value_decile"].astype(str),
        deciles["average_customer_value"],
    )

    ax.set_title(
        "Average Historical Customer Value by Decile",
        fontsize=15,
        fontweight="bold"
    )

    ax.set_xlabel("Customer Value Decile (10 = Highest)")
    ax.set_ylabel("Average Historical Customer Value")

    ax.grid(
        axis="y",
        alpha=0.25
    )

    fig.tight_layout()

    output = (
        REPORTS_DIR
        / "historical_customer_value_by_decile.png"
    )

    fig.savefig(
        output,
        dpi=180,
        bbox_inches="tight"
    )

    plt.close(fig)

    print(f"Saved: {output}")


# ============================================================
# SAVE OUTPUTS
# ============================================================

def save_outputs(
    profiles,
    summary,
    deciles,
    segments,
    concentration,
    ranked,
    aov_report,
    aov_details,
):

    REPORTS_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    DATA_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    profiles.to_parquet(
        DATA_DIR / "customer_historical_value_profiles.parquet",
        index=False,
        compression="snappy"
    )

    summary.to_csv(
        REPORTS_DIR / "historical_customer_value_summary.csv",
        index=False
    )

    deciles.to_csv(
        REPORTS_DIR / "customer_value_deciles.csv",
        index=False
    )

    segments.to_csv(
        REPORTS_DIR / "customer_value_by_segment.csv",
        index=False
    )

    concentration.to_csv(
        REPORTS_DIR / "customer_value_concentration.csv",
        index=False
    )

    ranked.head(100).to_csv(
        REPORTS_DIR / "top_100_customers_by_historical_value.csv",
        index=False
    )

    aov_report.to_csv(
        REPORTS_DIR / "customer_aov_validation.csv",
        index=False
    )

    aov_details.to_csv(
        REPORTS_DIR / "customer_aov_validation_details.csv",
        index=False
    )


# ============================================================
# MAIN
# ============================================================

def main():

    print("\n" + "=" * 65)
    print("AI CUSTOMER GROWTH ECOSYSTEM")
    print("HISTORICAL CUSTOMER VALUE ANALYSIS")
    print("=" * 65)

    customers = load_customers()

    profiles, buyers = build_value_profiles(customers)

    summary = build_overall_summary(
        profiles,
        buyers
    )

    deciles = build_decile_summary(buyers)

    segments = build_segment_summary(buyers)

    ranked, concentration = build_value_concentration(
        buyers
    )

    aov_report, aov_details = build_aov_validation(
        buyers
    )

    create_decile_chart(deciles)

    save_outputs(
        profiles,
        summary,
        deciles,
        segments,
        concentration,
        ranked,
        aov_report,
        aov_details,
    )

    print("\nOVERALL HISTORICAL CUSTOMER VALUE")
    print("-" * 65)
    print(summary.to_string(index=False))

    print("\nCUSTOMER VALUE DECILES")
    print("-" * 65)
    print(deciles.to_string(index=False))

    print("\nVALUE BY CUSTOMER SEGMENT")
    print("-" * 65)
    print(segments.to_string(index=False))

    print("\nCUSTOMER VALUE CONCENTRATION")
    print("-" * 65)
    print(concentration.to_string(index=False))

    print("\nAVERAGE ORDER VALUE VALIDATION")
    print("-" * 65)
    print(aov_report.to_string(index=False))

    print("\nGENERATED REPORTS")
    print("-" * 65)

    print("1. reports/historical_customer_value_summary.csv")
    print("2. reports/customer_value_deciles.csv")
    print("3. reports/customer_value_by_segment.csv")
    print("4. reports/customer_value_concentration.csv")
    print("5. reports/top_100_customers_by_historical_value.csv")
    print("6. reports/customer_aov_validation.csv")
    print("7. reports/customer_aov_validation_details.csv")
    print("8. reports/historical_customer_value_by_decile.png")
    print("9. data/processed/customer_historical_value_profiles.parquet")

    print("\n" + "=" * 65)
    print("HISTORICAL CUSTOMER VALUE ANALYSIS COMPLETED")
    print("=" * 65)


if __name__ == "__main__":
    main()
