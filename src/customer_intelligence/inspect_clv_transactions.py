
from pathlib import Path
import pandas as pd


ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "processed"


def main():

    print("\nCLV TRANSACTION DATA VALIDATION")
    print("=" * 65)

    orders = pd.read_parquet(DATA / "orders.parquet")
    items = pd.read_parquet(DATA / "order_items.parquet")

    orders["created_at"] = pd.to_datetime(
        orders["created_at"], utc=True
    )

    items["created_at"] = pd.to_datetime(
        items["created_at"], utc=True
    )

    # Order status inspection
    print("\nORDER STATUS")
    print("-" * 65)
    print(orders["status"].value_counts().to_string())

    # Item status inspection
    print("\nORDER ITEM STATUS")
    print("-" * 65)
    print(items["status"].value_counts().to_string())

    # Revenue by item status
    items["sale_price"] = pd.to_numeric(
        items["sale_price"], errors="coerce"
    )

    print("\nITEM REVENUE BY STATUS")
    print("-" * 65)

    print(
        items.groupby("status")
        .agg(
            item_count=("order_item_id", "count"),
            unique_orders=("order_id", "nunique"),
            customers=("user_id", "nunique"),
            total_sale_value=("sale_price", "sum"),
            average_sale_price=("sale_price", "mean"),
        )
        .round(2)
        .to_string()
    )

    # Compare item status with parent order status
    parent = orders[
        ["order_id", "status", "created_at"]
    ].rename(
        columns={
            "status": "parent_order_status",
            "created_at": "parent_order_date",
        }
    )

    merged = items.merge(
        parent,
        on="order_id",
        how="left",
        validate="many_to_one",
        indicator=True,
    )

    print("\nORDER-ITEM TO PARENT-ORDER MATCHING")
    print("-" * 65)
    print(merged["_merge"].value_counts().to_string())

    print("\nITEM STATUS VS PARENT ORDER STATUS")
    print("-" * 65)

    print(
        pd.crosstab(
            merged["parent_order_status"],
            merged["status"],
            margins=True,
        ).to_string()
    )

    # Parent order date distribution
    matched = merged[
        merged["_merge"] == "both"
    ].copy()

    print("\nPARENT ORDER DATE RANGE")
    print("-" * 65)
    print("Start:", matched["parent_order_date"].min())
    print("End:  ", matched["parent_order_date"].max())

    print("\nFUTURE-DATED ITEM FLAGS")

    if "created_at_is_future" in items.columns:
        print(
            items["created_at_is_future"]
            .value_counts(dropna=False)
            .to_string()
        )

    print("\nFUTURE-DATED PARENT ORDER FLAGS")

    if "created_at_is_future" in orders.columns:
        print(
            orders["created_at_is_future"]
            .value_counts(dropna=False)
            .to_string()
        )

    print("\nCLV TRANSACTION INSPECTION COMPLETED.")


if __name__ == "__main__":
    main()
