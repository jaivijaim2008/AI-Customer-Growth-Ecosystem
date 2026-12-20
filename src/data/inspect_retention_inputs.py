
from pathlib import Path
import pandas as pd


ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "data" / "processed"

FILES = [
    "customers.parquet",
    "orders.parquet",
    "order_items.parquet",
    "customer_rfm_features.parquet",
    "customer_segments.parquet",
]


def main():

    print("\nCUSTOMER RETENTION DATA INSPECTION")
    print("=" * 70)

    for filename in FILES:

        filepath = DATA_DIR / filename

        print("\n" + "=" * 70)
        print(f"FILE: {filename}")
        print("=" * 70)

        if not filepath.exists():
            print("FILE NOT FOUND")
            continue

        df = pd.read_parquet(filepath)

        print("Shape:", df.shape)

        print("\nColumns:")
        print(df.columns.tolist())

        print("\nFirst 3 records:")
        print(df.head(3).to_string(index=False))

        print("\nMissing values:")
        missing = df.isna().sum()
        missing = missing[missing > 0]

        if missing.empty:
            print("No missing values.")
        else:
            print(missing.to_string())

    print("\n" + "=" * 70)
    print("DATA INSPECTION COMPLETED")
    print("=" * 70)


if __name__ == "__main__":
    main()
