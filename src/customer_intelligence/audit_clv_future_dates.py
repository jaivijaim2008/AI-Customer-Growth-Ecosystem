
from pathlib import Path
import pandas as pd


ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "processed"
REPORTS = ROOT / "reports"

def main():

    print("\nCLV FUTURE-DATE AUDIT")
    print("=" * 65)

    orders = pd.read_parquet(DATA / "orders.parquet")
    items = pd.read_parquet(DATA / "order_items.parquet")

    orders["created_at"] = pd.to_datetime(
        orders["created_at"], utc=True
    )

    items["created_at"] = pd.to_datetime(
        items["created_at"], utc=True
    )

    parent = orders[
        [
            "order_id",
            "user_id",
            "created_at",
            "status",
            "created_at_is_future",
        ]
    ].rename(
        columns={
            "created_at": "parent_order_date",
            "status": "parent_status",
            "created_at_is_future": "parent_future_flag",
        }
    )

    merged = items.merge(
        parent,
        on="order_id",
        how="left",
        validate="many_to_one",
        suffixes=("_item", "_parent"),
    )

    # Future item rows
    future = merged[
        merged["created_at_is_future"].fillna(False)
    ].copy()

    print("Total order items:", f"{len(merged):,}")
    print("Future-dated items:", f"{len(future):,}")

    print("\nFUTURE ITEM COUNTS AND VALUE BY STATUS")
    print("-" * 65)

    print(
        future.groupby("status")
        .agg(
            future_items=("order_item_id", "count"),
            future_sale_value=("sale_price", "sum"),
            earliest_item_date=("created_at", "min"),
            latest_item_date=("created_at", "max"),
            earliest_parent_date=("parent_order_date", "min"),
            latest_parent_date=("parent_order_date", "max"),
        )
        .to_string()
    )

    print("\nFUTURE ITEMS BY PARENT ORDER DATE")
    print("-" * 65)

    print(
        "Parent orders marked future:",
        int(future["parent_future_flag"].fillna(False).sum())
    )

    print(
        "Parent orders dated before item creation:",
        int(
            (
                future["parent_order_date"]
                < future["created_at"]
            ).sum()
        )
    )

    print("\nQUALIFYING FUTURE ITEM RECORDS")
    print("-" * 65)

    qualifying = future[
        future["status"].isin(
            ["Complete", "Shipped", "Processing"]
        )
    ]

    print("Qualifying future items:", len(qualifying))
    print(
        "Qualifying future item value:",
        round(qualifying["sale_price"].sum(), 2)
    )

    print("\nSAMPLE FUTURE ITEM RECORDS")
    print("-" * 65)

    print(
        future[
            [
                "order_item_id",
                "order_id",
                "user_id_item",
                "status",
                "created_at",
                "parent_order_date",
                "parent_status",
                "sale_price",
            ]
        ].head(15).to_string(index=False)
    )

    REPORTS.mkdir(parents=True, exist_ok=True)

    future.to_csv(
        REPORTS / "clv_future_item_date_audit.csv",
        index=False
    )

    print("\nSaved:")
    print("reports/clv_future_item_date_audit.csv")

    print("\nFUTURE-DATE AUDIT COMPLETED.")


if __name__ == "__main__":
    main()
