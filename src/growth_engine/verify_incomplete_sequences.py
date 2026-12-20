
from pathlib import Path

import pandas as pd
from google.cloud import bigquery


# ============================================================
# CONFIGURATION
# ============================================================

PROJECT_ID = "zinc-fold-496614-m7"
DATASET = "bigquery-public-data.thelook_ecommerce"

ROOT = Path(__file__).resolve().parents[2]

PROFILE_FILE = (
    ROOT / "data" / "processed"
    / "ordered_event_sequence_profiles.parquet"
)

REPORT_FILE = (
    ROOT / "reports"
    / "future_purchase_completion_check.csv"
)

MAX_BYTES_BILLED = 5 * 1024**3


# ============================================================
# MAIN
# ============================================================

def main():

    print("\nVERIFYING INCOMPLETE EVENT SEQUENCES")
    print("=" * 60)

    profiles = pd.read_parquet(PROFILE_FILE)

    incomplete = profiles[
        profiles["sequence_type"] == "other_sequence"
    ]

    session_ids = (
        incomplete["session_id"]
        .dropna()
        .astype(str)
        .unique()
        .tolist()
    )

    print(f"Incomplete sequences: {len(session_ids):,}")

    if not session_ids:
        print("No incomplete sequences found.")
        return

    print("\nConnecting to BigQuery...")

    client = bigquery.Client(project=PROJECT_ID)

    query = f"""
        SELECT
            session_id,
            sequence_number,
            user_id,
            event_type,
            created_at,
            traffic_source

        FROM `{DATASET}.events`

        WHERE
            session_id IN UNNEST(@session_ids)
            AND event_type = 'purchase'
            AND created_at > CURRENT_TIMESTAMP()
    """

    parameters = [
        bigquery.ArrayQueryParameter(
            "session_ids",
            "STRING",
            session_ids
        )
    ]

    # First estimate query cost
    dry_config = bigquery.QueryJobConfig(
        dry_run=True,
        use_query_cache=False,
        query_parameters=parameters
    )

    dry_job = client.query(
        query,
        job_config=dry_config
    )

    bytes_processed = dry_job.total_bytes_processed or 0

    print(
        f"\nEstimated scan: "
        f"{bytes_processed / (1024**3):.4f} GB"
    )

    if bytes_processed > MAX_BYTES_BILLED:
        raise RuntimeError(
            "Query exceeds the 5 GB limit. Cancelled."
        )

    # Run verification query
    config = bigquery.QueryJobConfig(
        maximum_bytes_billed=MAX_BYTES_BILLED,
        query_parameters=parameters
    )

    print("\nChecking future-dated purchase events...")

    job = client.query(
        query,
        job_config=config
    )

    future_purchases = job.result().to_dataframe(
        create_bqstorage_client=False
    )

    matched = (
        future_purchases["session_id"]
        .nunique()
    )

    unmatched = len(session_ids) - matched

    print("\n" + "=" * 60)
    print("VERIFICATION RESULTS")
    print("=" * 60)

    print(f"Incomplete sequences checked: {len(session_ids):,}")
    print(f"Future purchase events found: {len(future_purchases):,}")
    print(f"Sequences with future purchases: {matched:,}")
    print(f"Sequences without matching future purchases: {unmatched:,}")

    if matched == len(session_ids):

        print(
            "\nRESULT: ALL INCOMPLETE SEQUENCES "
            "HAVE FUTURE PURCHASE EVENTS."
        )

    elif matched > 0:

        print(
            "\nRESULT: PARTIAL FUTURE PURCHASE "
            "MATCHES FOUND."
        )

    else:

        print(
            "\nRESULT: NO FUTURE PURCHASE MATCHES FOUND."
        )

    REPORT_FILE.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    future_purchases.to_csv(
        REPORT_FILE,
        index=False
    )

    print("\nSample future purchase events:")

    if not future_purchases.empty:

        print(
            future_purchases.head(10).to_string(
                index=False
            )
        )

    print("\nSaved report:")
    print(REPORT_FILE)

    print("\nVERIFICATION COMPLETED.")


if __name__ == "__main__":
    main()
