
from pathlib import Path
import pandas as pd
import db_dtypes 

ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "data" / "raw"
REPORT_DIR = ROOT / "reports"

REPORT_DIR.mkdir(parents=True, exist_ok=True)

PRIMARY_KEYS = {
    "customers": ["customer_id"],
    "orders": ["order_id"],
    "order_items": ["order_item_id"],
    "products": ["product_id"],
    "inventory_items": ["inventory_item_id"],
    "distribution_centers": ["distribution_center_id"],
    "events_daily_summary": [
        "activity_date", "event_type", "traffic_source"
    ],
    "customer_event_features": ["user_id"],
}


def profile_dataset(name, df):
    key_columns = PRIMARY_KEYS[name]

    missing_key_columns = [
        col for col in key_columns if col not in df.columns
    ]

    if missing_key_columns:
        raise ValueError(
            f"{name}: Missing key columns: {missing_key_columns}"
        )

    key_nulls = int(df[key_columns].isna().any(axis=1).sum())
    duplicate_keys = int(df.duplicated(subset=key_columns).sum())

    summary = {
        "table": name,
        "rows": len(df),
        "columns": len(df.columns),
        "missing_cells": int(df.isna().sum().sum()),
        "duplicate_rows": int(df.duplicated().sum()),
        "null_key_rows": key_nulls,
        "duplicate_key_rows": duplicate_keys,
    }

    column_reports = []

    for column in df.columns:
        series = df[column]

        column_reports.append({
            "table": name,
            "column": column,
            "data_type": str(series.dtype),
            "null_count": int(series.isna().sum()),
            "null_percentage": round(
                series.isna().mean() * 100, 3
            ),
        })

    return summary, column_reports


def main():
    print("\nDATASET QUALITY PROFILING")
    print("=" * 65)

    summaries = []
    column_reports = []

    files = sorted(RAW_DIR.glob("*.parquet"))

    if not files:
        raise FileNotFoundError(
            f"No Parquet files found in {RAW_DIR}"
        )

    for file in files:
        name = file.stem

        if name not in PRIMARY_KEYS:
            continue

        print(f"\nInspecting: {name}")

        df = pd.read_parquet(file)

        summary, columns = profile_dataset(name, df)

        summaries.append(summary)
        column_reports.extend(columns)

        print(f"Rows: {summary['rows']:,}")
        print(f"Columns: {summary['columns']}")
        print(f"Missing cells: {summary['missing_cells']:,}")
        print(f"Duplicate rows: {summary['duplicate_rows']:,}")
        print(f"Null key rows: {summary['null_key_rows']:,}")
        print(f"Duplicate keys: {summary['duplicate_key_rows']:,}")

        del df

    summary_df = pd.DataFrame(summaries)
    columns_df = pd.DataFrame(column_reports)

    summary_path = REPORT_DIR / "table_profile.csv"
    columns_path = REPORT_DIR / "column_quality.csv"

    summary_df.to_csv(summary_path, index=False)
    columns_df.to_csv(columns_path, index=False)

    print("\n" + "=" * 65)
    print("PROFILING COMPLETED")
    print("=" * 65)

    print(summary_df.to_string(index=False))

    print(f"\nSaved: {summary_path}")
    print(f"Saved: {columns_path}")


if __name__ == "__main__":
    main()
