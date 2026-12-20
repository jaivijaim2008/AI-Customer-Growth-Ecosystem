
from pathlib import Path

import pandas as pd


# ==========================================
# PROJECT PATHS
# ==========================================

ROOT_DIR = Path(__file__).resolve().parents[2]

INPUT_FILE = ROOT_DIR / "data" / "raw" / "session_events.parquet"
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
REPORTS_DIR = ROOT_DIR / "reports"

EVENT_TYPES = [
    "home",
    "department",
    "product",
    "cart",
    "purchase",
    "cancel",
]

# Ordered journeys. Events between stages are allowed.
PATHS = {
    "full_site_journey": [
        "home", "department", "product", "cart", "purchase"
    ],
    "department_entry_journey": [
        "department", "product", "cart", "purchase"
    ],
    "commerce_journey": [
        "product", "cart", "purchase"
    ],
}


def percentage(numerator, denominator):
    if denominator == 0:
        return 0.0
    return round(numerator / denominator * 100, 2)


# ==========================================
# LOAD AND VALIDATE DATA
# ==========================================

def load_events():

    print("\nLOADING SESSION EVENT DATA")
    print("=" * 60)

    if not INPUT_FILE.exists():
        raise FileNotFoundError(
            f"Input file not found: {INPUT_FILE}"
        )

    df = pd.read_parquet(INPUT_FILE)

    required = [
        "session_id",
        "user_id",
        "event_type",
        "created_at",
        "traffic_source",
    ]

    missing_columns = set(required) - set(df.columns)

    if missing_columns:
        raise ValueError(
            f"Missing columns: {sorted(missing_columns)}"
        )

    df["created_at"] = pd.to_datetime(
        df["created_at"],
        errors="coerce",
        utc=True,
    )

    if df["session_id"].isna().any():
        raise ValueError("Missing session IDs detected.")

    if df["created_at"].isna().any():
        raise ValueError("Invalid event timestamps detected.")

    if df["event_type"].isna().any():
        raise ValueError("Missing event types detected.")

    unexpected = set(df["event_type"].unique()) - set(EVENT_TYPES)

    if unexpected:
        raise ValueError(
            f"Unexpected event types: {sorted(unexpected)}"
        )

    print(f"Event records: {len(df):,}")
    print(f"Unique sessions: {df['session_id'].nunique():,}")
    print(f"Anonymous events: {df['user_id'].isna().sum():,}")
    print(f"Duplicate rows: {df.duplicated().sum():,}")

    return df


# ==========================================
# BUILD SESSION FEATURES
# ==========================================

def build_session_features(df):

    print("\nBUILDING SESSION FEATURES")
    print("=" * 60)

    df = df.sort_values(
        ["session_id", "created_at"],
        kind="mergesort",
    )

    session_meta = (
        df.groupby("session_id", sort=False)
        .agg(
            user_id=("user_id", "first"),
            session_traffic_source=("traffic_source", "first"),
            first_event_at=("created_at", "min"),
            last_event_at=("created_at", "max"),
            total_events=("event_type", "size"),
            traffic_source_variants=("traffic_source", "nunique"),
        )
    )

    event_counts = (
        df.groupby(
            ["session_id", "event_type"],
            sort=False,
        )
        .size()
        .unstack(fill_value=0)
        .reindex(columns=EVENT_TYPES, fill_value=0)
    )

    features = session_meta.join(event_counts, how="left")

    for event in EVENT_TYPES:
        features[event] = features[event].fillna(0).astype("int32")
        features[f"has_{event}"] = features[event] > 0

    features["is_anonymous_session"] = features["user_id"].isna()

    features["source_varies_within_session"] = (
        features["traffic_source_variants"] > 1
    )

    return df, features


# ==========================================
# DETECT CHRONOLOGICAL JOURNEYS
# ==========================================

def calculate_ordered_journeys(df, features):

    print("\nCALCULATING CHRONOLOGICAL JOURNEYS")
    print("=" * 60)

    progress_columns = {
        name: f"{name}_steps"
        for name in PATHS
    }

    records = []

    current_session = None
    active = False

    progress = {}
    last_stage_time = {}

    for session_id, event_type, event_time in df[
        ["session_id", "event_type", "created_at"]
    ].itertuples(index=False, name=None):

        if not active or session_id != current_session:

            if active:
                records.append({
                    "session_id": current_session,
                    **{
                        progress_columns[name]: progress[name]
                        for name in PATHS
                    },
                })

            current_session = session_id
            active = True

            progress = {
                name: 0 for name in PATHS
            }

            last_stage_time = {
                name: None for name in PATHS
            }

        for name, stages in PATHS.items():

            step = progress[name]

            if step >= len(stages):
                continue

            expected_event = stages[step]

            if event_type != expected_event:
                continue

            previous_time = last_stage_time[name]

            # Require strictly increasing timestamps.
            if previous_time is None or event_time > previous_time:

                progress[name] += 1
                last_stage_time[name] = event_time

    if active:
        records.append({
            "session_id": current_session,
            **{
                progress_columns[name]: progress[name]
                for name in PATHS
            },
        })

    progress_df = (
        pd.DataFrame(records)
        .set_index("session_id")
    )

    features = features.join(progress_df, how="left")

    print(f"Journeys processed: {len(progress_df):,}")

    return features


# ==========================================
# INDEPENDENT EVENT REACH
# ==========================================

def build_stage_summary(df, features):

    total_sessions = len(features)

    event_totals = df["event_type"].value_counts()

    rows = []

    for event in EVENT_TYPES:

        sessions = int(features[event].gt(0).sum())

        rows.append({
            "event_type": event,
            "total_events": int(event_totals.get(event, 0)),
            "unique_sessions": sessions,
            "percentage_of_all_sessions": percentage(
                sessions,
                total_sessions,
            ),
        })

    return pd.DataFrame(rows)


# ==========================================
# ORDERED FUNNEL REPORT
# ==========================================

def build_ordered_funnel(features):

    rows = []

    total_sessions = len(features)

    for name, stages in PATHS.items():

        progress_column = f"{name}_steps"

        entry_sessions = int(
            features[progress_column].ge(1).sum()
        )

        for step, event in enumerate(stages, start=1):

            reached = int(
                features[progress_column].ge(step).sum()
            )

            if step == 1:
                previous_sessions = total_sessions
            else:
                previous_sessions = int(
                    features[progress_column].ge(step - 1).sum()
                )

            rows.append({
                "journey": name,
                "stage_number": step,
                "stage": event,
                "sessions_reached_in_order": reached,
                "previous_ordered_stage_sessions": previous_sessions,
                "conversion_from_previous_pct": percentage(
                    reached,
                    previous_sessions,
                ),
                "conversion_from_entry_stage_pct": percentage(
                    reached,
                    entry_sessions,
                ),
            })

    return pd.DataFrame(rows)


# ==========================================
# TRAFFIC SOURCE PERFORMANCE
# ==========================================

def build_source_report(features):

    rows = []

    for source, group in features.groupby(
        "session_traffic_source",
        dropna=False,
    ):

        sessions = len(group)

        product_sessions = int(group["product"].gt(0).sum())
        cart_sessions = int(group["cart"].gt(0).sum())
        purchase_sessions = int(group["purchase"].gt(0).sum())

        commerce_cart = int(
            group["commerce_journey_steps"].ge(2).sum()
        )

        commerce_purchase = int(
            group["commerce_journey_steps"].ge(3).sum()
        )

        rows.append({
            "traffic_source": source,
            "total_sessions": sessions,
            "sessions_with_product": product_sessions,
            "sessions_with_cart": cart_sessions,
            "sessions_with_purchase": purchase_sessions,
            "ordered_product_then_cart": commerce_cart,
            "ordered_product_cart_purchase": commerce_purchase,
            "product_to_cart_conversion_pct": percentage(
                commerce_cart,
                product_sessions,
            ),
            "cart_to_purchase_conversion_pct": percentage(
                commerce_purchase,
                commerce_cart,
            ),
            "product_to_purchase_conversion_pct": percentage(
                commerce_purchase,
                product_sessions,
            ),
            "purchase_session_share_pct": percentage(
                purchase_sessions,
                sessions,
            ),
        })

    return (
        pd.DataFrame(rows)
        .sort_values("total_sessions", ascending=False)
    )


# ==========================================
# SAVE REPORTS
# ==========================================

def save_outputs(features, stage_report, funnel_report, source_report):

    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    features.reset_index().to_parquet(
        PROCESSED_DIR / "session_funnel_features.parquet",
        index=False,
        compression="snappy",
    )

    stage_report.to_csv(
        REPORTS_DIR / "shopping_funnel_stage_summary.csv",
        index=False,
    )

    funnel_report.to_csv(
        REPORTS_DIR / "shopping_funnel_ordered_paths.csv",
        index=False,
    )

    source_report.to_csv(
        REPORTS_DIR / "shopping_funnel_by_traffic_source.csv",
        index=False,
    )


# ==========================================
# MAIN
# ==========================================

def main():

    print("\n" + "=" * 60)
    print("AI CUSTOMER GROWTH ECOSYSTEM")
    print("SESSION-LEVEL SHOPPING FUNNEL ANALYSIS")
    print("=" * 60)

    df = load_events()

    df, features = build_session_features(df)

    features = calculate_ordered_journeys(df, features)

    stage_report = build_stage_summary(df, features)

    funnel_report = build_ordered_funnel(features)

    source_report = build_source_report(features)

    save_outputs(
        features,
        stage_report,
        funnel_report,
        source_report,
    )

    print("\nINDEPENDENT EVENT REACH")
    print("-" * 60)
    print(stage_report.to_string(index=False))

    print("\nCHRONOLOGICAL FUNNEL RESULTS")
    print("-" * 60)
    print(funnel_report.to_string(index=False))

    print("\nTRAFFIC SOURCE PERFORMANCE")
    print("-" * 60)
    print(source_report.to_string(index=False))

    print("\n" + "=" * 60)
    print("SHOPPING FUNNEL ANALYSIS COMPLETED")
    print("=" * 60)

    print("\nGenerated reports:")
    print("1. reports/shopping_funnel_stage_summary.csv")
    print("2. reports/shopping_funnel_ordered_paths.csv")
    print("3. reports/shopping_funnel_by_traffic_source.csv")
    print("4. data/processed/session_funnel_features.parquet")


if __name__ == "__main__":
    main()
