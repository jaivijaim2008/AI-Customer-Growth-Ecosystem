
from pathlib import Path

import pandas as pd
from google.cloud import bigquery


# ============================================================
# PROJECT CONFIGURATION
# ============================================================

PROJECT_ID = "zinc-fold-496614-m7"
DATASET = "bigquery-public-data.thelook_ecommerce"

ROOT_DIR = Path(__file__).resolve().parents[2]

OUTPUT_DIR = ROOT_DIR / "data" / "raw"

# Save as a new file. Do not overwrite the original export.
OUTPUT_FILE = OUTPUT_DIR / "session_events_v2.parquet"

# Maximum BigQuery query processing allowed: 5 GB
MAX_BYTES_BILLED = 5 * 1024**3


# ============================================================
# EVENT EXTRACTION QUERY
# ============================================================

QUERY = f"""
    SELECT
        session_id,
        sequence_number,
        user_id,
        event_type,
        created_at,
        traffic_source

    FROM `{DATASET}.events`

    WHERE
        event_type IN (
            'home',
            'department',
            'product',
            'cart',
            'purchase',
            'cancel'
        )

        AND created_at <= CURRENT_TIMESTAMP()
"""


# ============================================================
# BIGQUERY CONNECTION
# ============================================================

def get_client():

    print("\nConnecting to BigQuery...")

    client = bigquery.Client(
        project=PROJECT_ID
    )

    print("Connection successful.")

    return client


# ============================================================
# QUERY COST ESTIMATION
# ============================================================

def estimate_query_cost(client):

    print("\nESTIMATING BIGQUERY QUERY SIZE")
    print("=" * 60)

    config = bigquery.QueryJobConfig(
        dry_run=True,
        use_query_cache=False
    )

    job = client.query(
        QUERY,
        job_config=config
    )

    bytes_processed = job.total_bytes_processed or 0

    gb_processed = bytes_processed / (1024**3)

    print(f"Estimated data scanned: {gb_processed:.4f} GB")

    print(
        "Maximum allowed scan: "
        f"{MAX_BYTES_BILLED / (1024**3):.2f} GB"
    )

    if bytes_processed > MAX_BYTES_BILLED:

        raise RuntimeError(
            "Query exceeds the 5 GB limit. "
            "Extraction cancelled."
        )

    print("\nSTATUS: WITHIN THE 5 GB LIMIT")

    return bytes_processed


# ============================================================
# DOWNLOAD SESSION EVENTS
# ============================================================

def extract_events(client):

    print("\nSTARTING SESSION EVENT EXTRACTION")
    print("=" * 60)

    config = bigquery.QueryJobConfig(
        maximum_bytes_billed=MAX_BYTES_BILLED,
        use_query_cache=False
    )

    job = client.query(
        QUERY,
        job_config=config
    )

    print("Query submitted successfully.")
    print(f"Job ID: {job.job_id}")

    print("\nDownloading query results...")

    df = job.result().to_dataframe(
        create_bqstorage_client=False
    )

    print("Download completed.")

    return df


# ============================================================
# DATA VALIDATION
# ============================================================

def validate_events(df):

    print("\nVALIDATING EXTRACTED DATA")
    print("=" * 60)

    required_columns = [
        "session_id",
        "sequence_number",
        "user_id",
        "event_type",
        "created_at",
        "traffic_source"
    ]

    missing_columns = (
        set(required_columns) - set(df.columns)
    )

    if missing_columns:

        raise ValueError(
            f"Missing columns: {sorted(missing_columns)}"
        )

    # Convert timestamps to UTC
    df["created_at"] = pd.to_datetime(
        df["created_at"],
        utc=True,
        errors="coerce"
    )

    if df["session_id"].isna().any():

        raise ValueError(
            "Missing session IDs detected."
        )

    if df["sequence_number"].isna().any():

        raise ValueError(
            "Missing sequence numbers detected."
        )

    if df["created_at"].isna().any():

        raise ValueError(
            "Invalid timestamps detected."
        )

    # Convert sequence numbers to integer
    df["sequence_number"] = df[
        "sequence_number"
    ].astype("int64")

    # Sort using the generator's sequence number.
    # Timestamp is retained as a secondary sort field.
    df.sort_values(
        [
            "session_id",
            "sequence_number",
            "created_at"
        ],
        kind="mergesort",
        inplace=True
    )

    df.reset_index(
        drop=True,
        inplace=True
    )

    print(f"Total records: {len(df):,}")

    print(
        "Unique session IDs: "
        f"{df['session_id'].nunique():,}"
    )

    print(
        "Missing session IDs: "
        f"{df['session_id'].isna().sum():,}"
    )

    print(
        "Missing sequence numbers: "
        f"{df['sequence_number'].isna().sum():,}"
    )

    print(
        "Anonymous events: "
        f"{df['user_id'].isna().sum():,}"
    )

    print(
        "Duplicate complete rows: "
        f"{df.duplicated().sum():,}"
    )

    print(
        "Duplicate session/sequence pairs: "
        f"{df.duplicated(
            subset=['session_id', 'sequence_number']
        ).sum():,}"
    )

    print("\nEVENT DISTRIBUTION")
    print("-" * 60)

    print(
        df["event_type"]
        .value_counts()
        .to_string()
    )

    print("\nSEQUENCE NUMBER DISTRIBUTION")
    print("-" * 60)

    print(
        df["sequence_number"]
        .value_counts()
        .sort_index()
        .to_string()
    )

    print("\nDATE RANGE")

    print("Start:", df["created_at"].min())
    print("End:  ", df["created_at"].max())

    return df


# ============================================================
# SAVE PARQUET FILE
# ============================================================

def save_events(df):

    print("\nSAVING SESSION EVENTS")
    print("=" * 60)

    OUTPUT_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    df.to_parquet(
        OUTPUT_FILE,
        index=False,
        compression="snappy"
    )

    file_size = (
        OUTPUT_FILE.stat().st_size / (1024**2)
    )

    print("Records exported:", f"{len(df):,}")

    print(
        "Columns:",
        df.columns.tolist()
    )

    print(
        f"File size: {file_size:.2f} MB"
    )

    print(
        "Saved to:",
        OUTPUT_FILE
    )


# ============================================================
# MAIN
# ============================================================

def main():

    print("\n" + "=" * 60)
    print("AI CUSTOMER GROWTH ECOSYSTEM")
    print("SESSION EVENT EXTRACTION - VERSION 2")
    print("=" * 60)

    client = get_client()

    # Step 1: Estimate query processing
    estimate_query_cost(client)

    # Step 2: Extract data
    df = extract_events(client)

    # Step 3: Validate and sort
    df = validate_events(df)

    # Step 4: Save updated dataset
    save_events(df)

    print("\n" + "=" * 60)
    print("SESSION EVENT EXTRACTION COMPLETED")
    print("=" * 60)

    print("\nNew dataset:")
    print("data/raw/session_events_v2.parquet")

    print("\nSequence number is now available.")
    print("Extraction successful!")


if __name__ == "__main__":
    main()
