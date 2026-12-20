
from pathlib import Path

import pandas as pd


# ==========================================
# PROJECT PATHS
# ==========================================

ROOT = Path(__file__).resolve().parents[2]

INPUT = ROOT / "data" / "raw" / "session_events.parquet"

REPORTS = ROOT / "reports"
PROCESSED = ROOT / "data" / "processed"


# ==========================================
# LOAD AND PREPARE EVENTS
# ==========================================

def load_events():

    print("\nLOADING SYNTHETIC EVENT DATA")
    print("=" * 65)

    df = pd.read_parquet(INPUT)

    df["created_at"] = pd.to_datetime(
        df["created_at"],
        utc=True
    )

    df = df.sort_values(
        ["session_id", "created_at"],
        kind="mergesort"
    )

    print(f"Total events: {len(df):,}")
    print(f"Unique sessions: {df['session_id'].nunique():,}")

    return df


# ==========================================
# BUILD SESSION PROFILES
# ==========================================

def build_session_profiles(df):

    print("\nBUILDING SESSION PROFILES")

    sessions = (
        df.groupby("session_id", sort=False)
        .agg(
            user_id=("user_id", "first"),
            event_count=("event_type", "size"),
            event_path=(
                "event_type",
                lambda x: " -> ".join(x)
            ),
            first_event_at=("created_at", "first"),
            last_event_at=("created_at", "last"),
            unique_event_types=("event_type", "nunique"),
        )
        .reset_index()
    )

    sessions["duration_minutes"] = (
        sessions["last_event_at"]
        - sessions["first_event_at"]
    ).dt.total_seconds() / 60

    sessions["session_origin"] = (
        sessions["user_id"]
        .isna()
        .map({
            True: "anonymous_synthetic_visitor",
            False: "identified_order_sequence",
        })
    )

    sessions["contains_purchase"] = (
        sessions["event_path"].str.contains(
            "purchase",
            regex=False
        )
    )

    sessions["contains_cancel"] = (
        sessions["event_path"].str.contains(
            "cancel",
            regex=False
        )
    )

    return sessions


# ==========================================
# SESSION ORIGIN SUMMARY
# ==========================================

def build_origin_summary(sessions):

    report = (
        sessions.groupby("session_origin")
        .agg(
            sessions=("session_id", "count"),
            total_events=("event_count", "sum"),
            average_events_per_session=("event_count", "mean"),
            purchase_sessions=("contains_purchase", "sum"),
            cancellation_sessions=("contains_cancel", "sum"),
            median_duration_minutes=("duration_minutes", "median"),
            p90_duration_minutes=(
                "duration_minutes",
                lambda x: x.quantile(0.90)
            ),
        )
        .reset_index()
    )

    report["sessions"] = report["sessions"].astype(int)

    return report.round(2)


# ==========================================
# ANONYMOUS VISITOR PATTERNS
# ==========================================

def build_anonymous_patterns(sessions):

    anonymous = sessions[
        sessions["session_origin"]
        == "anonymous_synthetic_visitor"
    ].copy()

    report = (
        anonymous.groupby("event_path")
        .agg(
            session_count=("session_id", "count"),
            average_events=("event_count", "mean"),
        )
        .reset_index()
        .sort_values(
            "session_count",
            ascending=False
        )
    )

    report["share_pct"] = (
        report["session_count"]
        / len(anonymous) * 100
    ).round(2)

    return report.round(2)


# ==========================================
# IDENTIFIED ORDER-SEQUENCE PATTERNS
# ==========================================

def build_identified_patterns(sessions):

    identified = sessions[
        sessions["session_origin"]
        == "identified_order_sequence"
    ].copy()

    # The generator creates a home-entry path
    # for single-item orders. Multi-item paths
    # start with department events.

    identified["sequence_type"] = "other_identified_sequence"

    identified.loc[
        identified["event_path"].str.startswith("home ->"),
        "sequence_type"
    ] = "single_item_style"

    identified.loc[
        identified["event_path"].str.startswith("department ->"),
        "sequence_type"
    ] = "multi_item_style"

    report = (
        identified.groupby(
            ["sequence_type", "event_path"]
        )
        .agg(
            session_count=("session_id", "count"),
            average_events=("event_count", "mean"),
            median_duration_minutes=(
                "duration_minutes",
                "median"
            ),
            purchase_sessions=("contains_purchase", "sum"),
        )
        .reset_index()
        .sort_values(
            "session_count",
            ascending=False
        )
    )

    return report.round(2)


# ==========================================
# IDENTIFIED SEQUENCE TIMING
# ==========================================

def build_timing_summary(sessions):

    identified = sessions[
        sessions["session_origin"]
        == "identified_order_sequence"
    ].copy()

    identified["sequence_type"] = "other"

    identified.loc[
        identified["event_path"].str.startswith("home ->"),
        "sequence_type"
    ] = "single_item_style"

    identified.loc[
        identified["event_path"].str.startswith("department ->"),
        "sequence_type"
    ] = "multi_item_style"

    report = (
        identified.groupby("sequence_type")
        .agg(
            sessions=("session_id", "count"),
            mean_duration_minutes=("duration_minutes", "mean"),
            median_duration_minutes=("duration_minutes", "median"),
            p90_duration_minutes=(
                "duration_minutes",
                lambda x: x.quantile(0.90)
            ),
            purchase_sequences=("contains_purchase", "sum"),
        )
        .reset_index()
    )

    return report.round(2)


# ==========================================
# SAVE OUTPUTS
# ==========================================

def save_reports(
    sessions,
    origin,
    anonymous,
    identified,
    timing
):

    REPORTS.mkdir(parents=True, exist_ok=True)
    PROCESSED.mkdir(parents=True, exist_ok=True)

    sessions.to_parquet(
        PROCESSED / "synthetic_session_profiles.parquet",
        index=False,
        compression="snappy"
    )

    origin.to_csv(
        REPORTS / "synthetic_session_origin_summary.csv",
        index=False
    )

    anonymous.to_csv(
        REPORTS / "anonymous_visitor_patterns.csv",
        index=False
    )

    identified.to_csv(
        REPORTS / "identified_order_sequence_patterns.csv",
        index=False
    )

    timing.to_csv(
        REPORTS / "identified_sequence_timing.csv",
        index=False
    )


# ==========================================
# MAIN
# ==========================================

def main():

    print("\n" + "=" * 65)
    print("AI CUSTOMER GROWTH ECOSYSTEM")
    print("SYNTHETIC EVENT PATTERN ANALYSIS")
    print("=" * 65)

    df = load_events()

    sessions = build_session_profiles(df)

    origin = build_origin_summary(sessions)

    anonymous = build_anonymous_patterns(sessions)

    identified = build_identified_patterns(sessions)

    timing = build_timing_summary(sessions)

    save_reports(
        sessions,
        origin,
        anonymous,
        identified,
        timing
    )

    print("\nSESSION ORIGIN SUMMARY")
    print("-" * 65)
    print(origin.to_string(index=False))

    print("\nANONYMOUS VISITOR PATTERNS")
    print("-" * 65)
    print(anonymous.to_string(index=False))

    print("\nIDENTIFIED ORDER-SEQUENCE PATTERNS")
    print("-" * 65)
    print(identified.to_string(index=False))

    print("\nIDENTIFIED SEQUENCE TIMING")
    print("-" * 65)
    print(timing.to_string(index=False))

    print("\nGENERATED REPORTS")
    print("-" * 65)

    print("1. reports/synthetic_session_origin_summary.csv")
    print("2. reports/anonymous_visitor_patterns.csv")
    print("3. reports/identified_order_sequence_patterns.csv")
    print("4. reports/identified_sequence_timing.csv")
    print("5. data/processed/synthetic_session_profiles.parquet")

    print("\nSYNTHETIC EVENT PATTERN ANALYSIS COMPLETED.")


if __name__ == "__main__":
    main()
