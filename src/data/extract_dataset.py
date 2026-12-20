
from pathlib import Path

from google.cloud import bigquery


# ==========================================
# PROJECT CONFIGURATION
# ==========================================

PROJECT_ID = "zinc-fold-496614-m7"
DATASET = "bigquery-public-data.thelook_ecommerce"

ROOT_DIR = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT_DIR / "data" / "raw"

# Start with dry-run mode.
# This estimates query size without downloading data.
DRY_RUN_ONLY = False

# Maximum query processing allowed when we enable extraction.
MAX_BYTES_BILLED = 5 * 1024**3


# ==========================================
# DATA EXTRACTION QUERIES
# ==========================================

QUERIES = {

    "customers": f"""
        SELECT
            id AS customer_id,
            age,
            gender,
            city,
            state,
            country,
            traffic_source,
            created_at
        FROM `{DATASET}.users`
    """,

    "orders": f"""
        SELECT
            order_id,
            user_id,
            status,
            created_at,
            shipped_at,
            delivered_at,
            returned_at,
            num_of_item
        FROM `{DATASET}.orders`
    """,

    "order_items": f"""
        SELECT
            id AS order_item_id,
            order_id,
            user_id,
            product_id,
            inventory_item_id,
            status,
            created_at,
            shipped_at,
            delivered_at,
            returned_at,
            sale_price
        FROM `{DATASET}.order_items`
    """,

    "products": f"""
        SELECT
            id AS product_id,
            cost,
            category,
            name,
            brand,
            retail_price,
            department,
            distribution_center_id
        FROM `{DATASET}.products`
    """,

    "inventory_items": f"""
        SELECT
            id AS inventory_item_id,
            product_id,
            created_at,
            sold_at,
            cost,
            product_distribution_center_id
        FROM `{DATASET}.inventory_items`
    """,

    "distribution_centers": f"""
        SELECT
            id AS distribution_center_id,
            name,
            latitude,
            longitude
        FROM `{DATASET}.distribution_centers`
    """,

    # Aggregate website events by day and event type.
    # This avoids downloading the entire raw events table.

    "events_daily_summary": f"""
        SELECT
            DATE(created_at) AS activity_date,
            event_type,
            traffic_source,
            COUNT(*) AS event_count,
            COUNT(DISTINCT session_id) AS unique_sessions,
            COUNT(DISTINCT user_id) AS identified_users,
            COUNTIF(user_id IS NULL) AS anonymous_events,
            COUNTIF(
                created_at > CURRENT_TIMESTAMP()
            ) AS future_dated_events
        FROM `{DATASET}.events`
        GROUP BY
            activity_date,
            event_type,
            traffic_source
    """,

    # Customer-level website engagement features.
    # Anonymous visitors are deliberately excluded here.

    "customer_event_features": f"""
        SELECT
            user_id,

            COUNTIF(
                created_at <= CURRENT_TIMESTAMP()
            ) AS total_events,

            COUNT(DISTINCT IF(
                created_at <= CURRENT_TIMESTAMP(),
                session_id,
                NULL
            )) AS total_sessions,

            COUNTIF(
                event_type = 'product'
                AND created_at <= CURRENT_TIMESTAMP()
            ) AS product_views,

            COUNTIF(
                event_type = 'cart'
                AND created_at <= CURRENT_TIMESTAMP()
            ) AS cart_events,

            COUNTIF(
                event_type = 'purchase'
                AND created_at <= CURRENT_TIMESTAMP()
            ) AS purchase_events,

            COUNTIF(
                created_at > CURRENT_TIMESTAMP()
            ) AS future_event_count,

            MAX(IF(
                created_at <= CURRENT_TIMESTAMP(),
                created_at,
                NULL
            )) AS last_activity_at

        FROM `{DATASET}.events`
        WHERE user_id IS NOT NULL
        GROUP BY user_id
    """
}


# ==========================================
# BIGQUERY CONNECTION
# ==========================================

def get_client():
    return bigquery.Client(project=PROJECT_ID)


# ==========================================
# QUERY COST ESTIMATION
# ==========================================

def estimate_queries(client):

    total_bytes = 0

    print("\nBIGQUERY QUERY COST ESTIMATION")
    print("=" * 55)

    for name, sql in QUERIES.items():

        config = bigquery.QueryJobConfig(
            dry_run=True,
            use_query_cache=False
        )

        job = client.query(
            sql,
            job_config=config
        )

        bytes_processed = job.total_bytes_processed or 0
        gb_processed = bytes_processed / (1024**3)

        total_bytes += bytes_processed

        print(
            f"{name:28} "
            f"{gb_processed:.4f} GB"
        )

    print("=" * 55)

    print(
        f"Total estimated scan: "
        f"{total_bytes / (1024**3):.4f} GB"
    )

    print("\nNo data was downloaded.")
    print("Dry-run completed successfully.")


# ==========================================
# MAIN
# ==========================================

def main():

    client = get_client()

    print("Connected to BigQuery.")
    print(f"Project: {PROJECT_ID}")

    if DRY_RUN_ONLY:

        estimate_queries(client)

        return

    RAW_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    for name, sql in QUERIES.items():

        print(f"\nExtracting: {name}")

        config = bigquery.QueryJobConfig(
            maximum_bytes_billed=MAX_BYTES_BILLED
        )

        job = client.query(
            sql,
            job_config=config
        )

        df = job.result().to_dataframe(
            create_bqstorage_client=False
        )

        output_path = RAW_DIR / f"{name}.parquet"

        df.to_parquet(
            output_path,
            index=False,
            compression="snappy"
        )

        print(f"Records: {len(df):,}")
        print(f"Saved: {output_path}")

    print("\nALL DATA EXPORTS COMPLETED!")


if __name__ == "__main__":
    main()
