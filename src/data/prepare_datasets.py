
from pathlib import Path

import pandas as pd
import db_dtypes

from google.cloud import bigquery


# ============================================
# CONFIGURATION
# ============================================

PROJECT_ID = "zinc-fold-496614-m7"
DATASET = "bigquery-public-data.thelook_ecommerce"

ROOT = Path(__file__).resolve().parents[2]

RAW_DIR = ROOT / "data" / "raw"
PROCESSED_DIR = ROOT / "data" / "processed"
REPORT_DIR = ROOT / "reports"

PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
REPORT_DIR.mkdir(parents=True, exist_ok=True)

AS_OF = pd.Timestamp.now(tz="UTC")


# ============================================
# TABLE CONFIGURATION
# ============================================

PRIMARY_KEYS = {
    "customers": ["customer_id"],
    "orders": ["order_id"],
    "order_items": ["order_item_id"],
    "products": ["product_id"],
    "inventory_items": ["inventory_item_id"],
    "distribution_centers": ["distribution_center_id"],
    "customer_event_features": ["user_id"],
}

DATETIME_COLUMNS = {
    "customers": ["created_at"],
    "orders": [
        "created_at", "shipped_at",
        "delivered_at", "returned_at"
    ],
    "order_items": [
        "created_at", "shipped_at",
        "delivered_at", "returned_at"
    ],
    "inventory_items": ["created_at", "sold_at"],
    "customer_event_features": ["last_activity_at"],
}


# ============================================
# REFRESH HISTORICAL EVENT SUMMARY
# ============================================

def build_event_summary():

    print("\nRefreshing historical event summary...")

    client = bigquery.Client(project=PROJECT_ID)

    query = f"""
        SELECT
            DATE(created_at) AS activity_date,
            event_type,
            traffic_source,

            COUNT(*) AS event_count,

            COUNT(DISTINCT session_id)
                AS unique_sessions,

            COUNT(DISTINCT user_id)
                AS identified_users,

            COUNTIF(user_id IS NULL)
                AS anonymous_events

        FROM `{DATASET}.events`

        WHERE created_at <= CURRENT_TIMESTAMP()

        GROUP BY
            activity_date,
            event_type,
            traffic_source
    """

    config = bigquery.QueryJobConfig(
        maximum_bytes_billed=2 * 1024**3
    )

    job = client.query(query, job_config=config)

    df = job.result().to_dataframe(
        create_bqstorage_client=False
    )

    # Convert BigQuery DATE into a normal pandas datetime.
    df["activity_date"] = pd.to_datetime(
        df["activity_date"].astype(str),
        errors="coerce"
    )

    output = PROCESSED_DIR / "events_daily_summary.parquet"

    df.to_parquet(
        output,
        index=False,
        compression="snappy"
    )

    print(f"Historical event groups: {len(df):,}")
    print(f"Saved: {output}")

    return df


# ============================================
# AUDIT A SINGLE DATASET
# ============================================

def process_table(name, df):

    key_columns = PRIMARY_KEYS[name]

    for column in key_columns:

        if column not in df.columns:
            raise ValueError(
                f"{name}: Missing key column: {column}"
            )

    original_rows = len(df)

    # Check primary-key quality.
    null_keys = int(
        df[key_columns].isna().any(axis=1).sum()
    )

    duplicate_keys = int(
        df.duplicated(subset=key_columns).sum()
    )

    # Do not delete or silently modify records.
    if null_keys or duplicate_keys:
        raise ValueError(
            f"{name}: Key validation failed. "
            f"Null keys={null_keys}, "
            f"Duplicate keys={duplicate_keys}"
        )

    # Normalize timestamps and flag future records.
    date_columns = DATETIME_COLUMNS.get(name, [])

    for column in date_columns:

        df[column] = pd.to_datetime(
            df[column],
            utc=True,
            errors="coerce"
        )

        future_column = f"{column}_is_future"

        df[future_column] = (
            df[column].notna()
            & (df[column] > AS_OF)
        )

    # Preserve original product fields.
    # These additional columns are for analysis only.
    if name == "products":

        df["name_for_analysis"] = (
            df["name"].fillna("Unknown product")
        )

        df["brand_for_analysis"] = (
            df["brand"].fillna("Unknown brand")
        )

        df["name_was_missing"] = df["name"].isna()
        df["brand_was_missing"] = df["brand"].isna()

    # Create useful inventory flag.
    if name == "inventory_items":

        df["has_sale_record"] = df["sold_at"].notna()

    # Save the processed table.
    output_path = PROCESSED_DIR / f"{name}.parquet"

    df.to_parquet(
        output_path,
        index=False,
        compression="snappy"
    )

    summary = {
        "table": name,
        "rows_before": original_rows,
        "rows_after": len(df),
        "columns_after": len(df.columns),
        "missing_cells": int(df.isna().sum().sum()),
        "duplicate_keys": duplicate_keys,
        "null_keys": null_keys,
    }

    print(f"\n{name}")
    print(f"  Records preserved: {len(df):,}")
    print(f"  Missing cells: {summary['missing_cells']:,}")
    print(f"  Future timestamp flags: "
          f"{sum(c.endswith('_is_future') for c in df.columns)}")
    print(f"  Saved: {output_path}")

    return summary


# ============================================
# MAIN PIPELINE
# ============================================

def main():

    print("=" * 60)
    print("AI CUSTOMER GROWTH ECOSYSTEM")
    print("DATA PREPARATION PIPELINE")
    print("=" * 60)

    print(f"Project: {PROJECT_ID}")
    print(f"UTC cutoff: {AS_OF}")

    summaries = []

    # Process six raw tables plus customer event features.
    table_names = list(PRIMARY_KEYS.keys())

    for name in table_names:

        input_path = RAW_DIR / f"{name}.parquet"

        if not input_path.exists():
            raise FileNotFoundError(
                f"Dataset not found: {input_path}"
            )

        print(f"\nLoading: {name}")

        df = pd.read_parquet(input_path)

        summary = process_table(name, df)

        summaries.append(summary)

        del df

    # Refresh the daily event summary separately.
    build_event_summary()

    # Save processing report.
    report = pd.DataFrame(summaries)

    report_path = REPORT_DIR / "cleaning_summary.csv"

    report.to_csv(report_path, index=False)

    print("\n" + "=" * 60)
    print("DATA PREPARATION COMPLETED")
    print("=" * 60)

    print(report.to_string(index=False))

    print(f"\nReport saved: {report_path}")


if __name__ == "__main__":
    main()
