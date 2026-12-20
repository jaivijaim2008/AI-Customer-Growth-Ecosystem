
from pathlib import Path

import pandas as pd


# ============================================================
# CONFIGURATION
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

INPUT = ROOT / "data" / "raw" / "session_events_v2.parquet"

REPORTS = ROOT / "reports"
PROCESSED = ROOT / "data" / "processed"

SINGLE_ITEM_PATTERN = (
    "home -> department -> product -> cart -> purchase"
)

ANONYMOUS_PATTERNS = {
    "product": "viewed_product",
    "department -> product": "viewed_department",
    "department -> product -> cart": "abandoned_cart",
    "product -> cart -> cancel": "cancelled_browsing",
}

MULTI_ITEM_REGEX = (
    r"^(?:department -> product -> cart)"
    r"(?: -> department -> product -> cart)*"
    r" -> purchase$"
)

INCOMPLETE_MULTI_REGEX = (
    r"^(?:department -> product -> cart)+$"
)


# ============================================================
# LOAD DATA
# ============================================================

def load_data():

    print("\nLOADING EVENT DATA")
    print("=" * 60)

    if not INPUT.exists():
        raise FileNotFoundError(INPUT)

    df = pd.read_parquet(INPUT)

    df["created_at"] = pd.to_datetime(
        df["created_at"],
        utc=True
    )

    df = df.sort_values(
        ["session_id", "sequence_number"],
        kind="mergesort"
    ).reset_index(drop=True)

    print(f"Total events: {len(df):,}")
    print(f"Unique IDs: {df['session_id'].nunique():,}")

    return df


# ============================================================
# BUILD SESSION PROFILES USING GROUPBY
# ============================================================

def build_profiles(df):

    print("\nBUILDING SESSION PROFILES")
    print("=" * 60)

    grouped = df.groupby(
        "session_id",
        sort=False,
        observed=True
    )

    print("Aggregating event counts, IDs and timestamps...")

    profiles = grouped.agg(
        user_id=("user_id", "first"),
        event_count=("event_type", "size"),
        first_event_at=("created_at", "min"),
        last_event_at=("created_at", "max"),
        first_sequence_number=("sequence_number", "min"),
        last_sequence_number=("sequence_number", "max"),
        unique_sequence_numbers=("sequence_number", "nunique"),
        traffic_source=("traffic_source", "first"),
        source_variants=("traffic_source", "nunique"),
    )

    print("Reconstructing ordered event paths...")

    paths = (
        grouped["event_type"]
        .agg(" -> ".join)
        .rename("event_path")
    )

    profiles = profiles.join(paths)

    print("Calculating sequence quality...")

    profiles["sequence_starts_at_one"] = (
        profiles["first_sequence_number"] == 1
    )

    profiles["sequence_is_continuous"] = (
        profiles["sequence_starts_at_one"]
        & (
            profiles["last_sequence_number"]
            == profiles["event_count"]
        )
        & (
            profiles["unique_sequence_numbers"]
            == profiles["event_count"]
        )
    )

    # Timestamp order check without iterating over sessions.
    differences = (
        df.groupby(
            "session_id",
            sort=False,
            observed=True
        )["created_at"]
        .diff()
    )

    monotonic_steps = (
        differences.isna()
        | differences.ge(pd.Timedelta(0))
    )

    timestamp_quality = (
        monotonic_steps.groupby(
            df["session_id"],
            sort=False,
            observed=True
        )
        .all()
        .rename("timestamps_monotonic_by_sequence")
    )

    profiles = profiles.join(timestamp_quality)

    # Session type
    profiles["session_origin"] = "identified"

    profiles.loc[
        profiles["user_id"].isna(),
        "session_origin"
    ] = "anonymous"

    # Duration
    profiles["duration_minutes"] = (
        profiles["last_event_at"]
        - profiles["first_event_at"]
    ).dt.total_seconds() / 60

    print(f"Profiles generated: {len(profiles):,}")

    return profiles


# ============================================================
# CLASSIFY EVENT PATTERNS VECTORIZED
# ============================================================

def classify_patterns(profiles):

    print("\nCLASSIFYING EVENT PATTERNS")
    print("=" * 60)

    path = profiles["event_path"]

    anonymous = profiles["session_origin"].eq("anonymous")
    identified = ~anonymous

    profiles["sequence_type"] = "other_sequence"

    # Anonymous visitor patterns
    profiles.loc[
        anonymous,
        "sequence_type"
    ] = (
        path.loc[anonymous]
        .map(ANONYMOUS_PATTERNS)
        .fillna("other_anonymous_pattern")
    )

    # Single-item pattern
    single_item = (
        identified
        & path.eq(SINGLE_ITEM_PATTERN)
    )

    profiles.loc[
        single_item,
        "sequence_type"
    ] = "single_item_sequence"

    # Multi-item patterns
    multi_item = (
        identified
        & path.str.fullmatch(
            MULTI_ITEM_REGEX,
            na=False
        )
    )

    profiles.loc[
        multi_item,
        "sequence_type"
    ] = "multi_item_sequence"

    # Incomplete multi-item patterns
    incomplete = (
        identified
        & profiles["sequence_type"].eq("other_sequence")
        & path.str.fullmatch(
            INCOMPLETE_MULTI_REGEX,
            na=False
        )
    )

    profiles.loc[
        incomplete,
        "sequence_type"
    ] = "incomplete_multi_item_sequence"

    profiles["ends_with_purchase"] = (
        path.str.endswith("purchase")
    )

    profiles["ends_with_cancel"] = (
        path.str.endswith("cancel")
    )

    print("Classification completed.")

    return profiles


# ============================================================
# SEQUENCE SUMMARY
# ============================================================

def build_summary(profiles):

    summary = (
        profiles.groupby(
            ["session_origin", "sequence_type"],
            observed=True
        )
        .agg(
            sequence_count=("event_count", "size"),
            average_events=("event_count", "mean"),
            median_duration_minutes=(
                "duration_minutes",
                "median"
            ),
            purchase_sequences=(
                "ends_with_purchase",
                "sum"
            ),
            cancellation_sequences=(
                "ends_with_cancel",
                "sum"
            ),
        )
        .reset_index()
    )

    summary["share_within_origin_pct"] = (
        summary["sequence_count"]
        / summary.groupby("session_origin")[
            "sequence_count"
        ].transform("sum")
        * 100
    )

    return summary.round(2).sort_values(
        ["session_origin", "sequence_count"],
        ascending=[True, False]
    )


# ============================================================
# EXACT EVENT PATTERNS
# ============================================================

def build_pattern_report(profiles):

    report = (
        profiles.groupby(
            [
                "session_origin",
                "sequence_type",
                "event_path",
            ],
            observed=True
        )
        .agg(
            sequence_count=("event_count", "size"),
            average_events=("event_count", "mean"),
        )
        .reset_index()
    )

    return report.round(2).sort_values(
        "sequence_count",
        ascending=False
    )


# ============================================================
# SEQUENCE QUALITY
# ============================================================

def build_quality_report(profiles):

    quality = (
        profiles.groupby(
            "session_origin",
            observed=True
        )
        .agg(
            total_sequences=("event_count", "size"),
            starts_at_one=("sequence_starts_at_one", "sum"),
            continuous_sequences=("sequence_is_continuous", "sum"),
            unique_sequence_numbers=("unique_sequence_numbers", "count"),
            monotonic_timestamps=(
                "timestamps_monotonic_by_sequence",
                "sum"
            ),
            other_sequences=(
                "sequence_type",
                lambda values: values.str.startswith(
                    "other"
                ).sum()
            ),
        )
        .reset_index()
    )

    quality["continuous_sequence_pct"] = (
        quality["continuous_sequences"]
        / quality["total_sequences"]
        * 100
    ).round(2)

    return quality


# ============================================================
# EVENT POSITION DISTRIBUTION
# ============================================================

def build_position_report(df):

    return (
        df.groupby(
            ["sequence_number", "event_type"],
            observed=True
        )
        .size()
        .reset_index(name="event_count")
        .sort_values(
            ["sequence_number", "event_count"],
            ascending=[True, False]
        )
    )


# ============================================================
# SAVE REPORTS
# ============================================================

def save_reports(
    profiles,
    summary,
    patterns,
    quality,
    positions
):

    REPORTS.mkdir(
        parents=True,
        exist_ok=True
    )

    PROCESSED.mkdir(
        parents=True,
        exist_ok=True
    )

    print("\nSAVING REPORTS")
    print("=" * 60)

    profiles.reset_index().to_parquet(
        PROCESSED / "ordered_event_sequence_profiles.parquet",
        index=False,
        compression="snappy"
    )

    summary.to_csv(
        REPORTS / "ordered_sequence_summary.csv",
        index=False
    )

    patterns.to_csv(
        REPORTS / "exact_event_patterns.csv",
        index=False
    )

    quality.to_csv(
        REPORTS / "event_sequence_quality.csv",
        index=False
    )

    positions.to_csv(
        REPORTS / "event_position_distribution.csv",
        index=False
    )

    print("All five report files saved.")


# ============================================================
# MAIN
# ============================================================

def main():

    print("\n" + "=" * 60)
    print("AI CUSTOMER GROWTH ECOSYSTEM")
    print("OPTIMIZED ORDERED EVENT ANALYSIS")
    print("=" * 60)

    df = load_data()

    profiles = build_profiles(df)

    profiles = classify_patterns(profiles)

    summary = build_summary(profiles)

    patterns = build_pattern_report(profiles)

    quality = build_quality_report(profiles)

    positions = build_position_report(df)

    save_reports(
        profiles,
        summary,
        patterns,
        quality,
        positions
    )

    print("\nSEQUENCE SUMMARY")
    print("-" * 60)
    print(summary.to_string(index=False))

    print("\nSEQUENCE QUALITY")
    print("-" * 60)
    print(quality.to_string(index=False))

    print("\nTOP 20 EVENT PATTERNS")
    print("-" * 60)
    print(patterns.head(20).to_string(index=False))

    print("\nEVENT POSITION DISTRIBUTION")
    print("-" * 60)
    print(positions.to_string(index=False))

    print("\nGENERATED REPORTS")
    print("-" * 60)

    print("1. reports/ordered_sequence_summary.csv")
    print("2. reports/exact_event_patterns.csv")
    print("3. reports/event_sequence_quality.csv")
    print("4. reports/event_position_distribution.csv")
    print("5. data/processed/ordered_event_sequence_profiles.parquet")

    print("\nORDERED EVENT SEQUENCE ANALYSIS COMPLETED.")


if __name__ == "__main__":
    main()
