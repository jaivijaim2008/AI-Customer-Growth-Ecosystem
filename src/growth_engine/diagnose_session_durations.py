
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]

FILE = ROOT / "data" / "raw" / "session_events.parquet"

df = pd.read_parquet(FILE)

df["created_at"] = pd.to_datetime(
    df["created_at"],
    utc=True
)

# Calculate each session's time span
sessions = (
    df.groupby("session_id")
    .agg(
        event_count=("event_type", "size"),
        first_event=("created_at", "min"),
        last_event=("created_at", "max"),
        user_id=("user_id", "first"),
        event_types=(
            "event_type",
            lambda x: " -> ".join(x)
        ),
        unique_event_types=("event_type", "nunique"),
    )
    .reset_index()
)

sessions["duration_minutes"] = (
    sessions["last_event"] - sessions["first_event"]
).dt.total_seconds() / 60

print("\nSESSION DURATION DISTRIBUTION")
print("=" * 60)

print(
    sessions["duration_minutes"]
    .describe(
        percentiles=[0.50, 0.75, 0.90, 0.95, 0.99]
    )
    .to_string()
)

print("\nSESSIONS EXCEEDING TIME THRESHOLDS")
print("-" * 60)

for limit in [30, 60, 180, 1440]:
    count = int(
        (sessions["duration_minutes"] > limit).sum()
    )

    print(f"Above {limit:>4} minutes: {count:,}")

print("\nTOP 10 LONGEST SESSIONS")
print("-" * 60)

top = sessions.nlargest(10, "duration_minutes")

print(
    top[
        [
            "session_id",
            "event_count",
            "duration_minutes",
            "unique_event_types",
            "event_types",
        ]
    ].to_string(index=False)
)

print("\nEVENT DETAILS FOR THE THREE LONGEST SESSIONS")
print("-" * 60)

top_ids = top.head(3)["session_id"]

details = (
    df[df["session_id"].isin(top_ids)]
    .sort_values(["session_id", "created_at"])
)

print(
    details[
        [
            "session_id",
            "user_id",
            "event_type",
            "created_at",
            "traffic_source",
        ]
    ].to_string(index=False)
)

print("\nSESSION DIAGNOSTICS COMPLETED.")
