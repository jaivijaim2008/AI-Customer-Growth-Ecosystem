
from pathlib import Path
import joblib

import numpy as np
import pandas as pd

from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import silhouette_score


# ============================================================
# 1. PROJECT PATHS
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

INPUT_FILE = ROOT / "data" / "processed" / "customer_rfm_features.parquet"
OUTPUT_DIR = ROOT / "data" / "processed"
REPORT_DIR = ROOT / "reports"
MODEL_DIR = ROOT / "models"

for folder in [OUTPUT_DIR, REPORT_DIR, MODEL_DIR]:
    folder.mkdir(parents=True, exist_ok=True)


print("=" * 65)
print("AI CUSTOMER GROWTH ECOSYSTEM")
print("CUSTOMER INTELLIGENCE - K-MEANS SEGMENTATION")
print("=" * 65)


# ============================================================
# 2. LOAD RFM DATA
# ============================================================

df = pd.read_parquet(INPUT_FILE)

print("\nLoaded customers:", f"{len(df):,}")

features = ["recency", "frequency", "monetary"]

# Select customers with qualifying retained purchases.
buyers = df.loc[
    (df["frequency"] > 0) &
    df[features].notna().all(axis=1)
].copy()

print("Eligible customers:", f"{len(buyers):,}")

if len(buyers) < 100:
    raise ValueError("Not enough eligible customers for clustering.")


# ============================================================
# 3. VALIDATE FEATURES
# ============================================================

for col in features:
    if (buyers[col] < 0).any():
        raise ValueError(f"Negative values found in {col}.")

if not np.isfinite(buyers[features].to_numpy(dtype=float)).all():
    raise ValueError("Infinite or invalid values found in RFM features.")

print("\nFeature validation completed.")


# ============================================================
# 4. LOG TRANSFORMATION
# ============================================================

X = buyers[features].astype(float).copy()

for col in features:
    X[col] = np.log1p(X[col])

print("Log transformation completed.")


# ============================================================
# 5. FEATURE STANDARDIZATION
# ============================================================

scaler = StandardScaler()

X_scaled = scaler.fit_transform(X)

print("Feature standardization completed.")


# ============================================================
# 6. EVALUATE DIFFERENT CLUSTER COUNTS
# ============================================================

print("\nEvaluating cluster counts...")

results = []

for k in range(2, 7):

    model = KMeans(
        n_clusters=k,
        random_state=42,
        n_init=20
    )

    labels = model.fit_predict(X_scaled)

    score = silhouette_score(
        X_scaled,
        labels,
        sample_size=min(10000, len(X_scaled)),
        random_state=42
    )

    results.append({
        "k": k,
        "silhouette_score": score,
        "inertia": model.inertia_
    })

    print(
        f"K={k} | "
        f"Silhouette Score={score:.4f} | "
        f"Inertia={model.inertia_:.2f}"
    )


# ============================================================
# 7. SELECT BEST K
# ============================================================

results_df = pd.DataFrame(results)

best_k = int(
    results_df.loc[
        results_df["silhouette_score"].idxmax(),
        "k"
    ]
)

print(f"\nSelected K: {best_k}")


# ============================================================
# 8. TRAIN FINAL K-MEANS MODEL
# ============================================================

final_model = KMeans(
    n_clusters=best_k,
    random_state=42,
    n_init=20
)

buyers["cluster"] = final_model.fit_predict(X_scaled)

print("\nFinal K-Means model trained.")


# ============================================================
# 9. SAVE MODEL AND SCALER
# ============================================================

model_artifact = {
    "model": final_model,
    "scaler": scaler,
    "features": features,
    "transformation": "log1p",
    "n_clusters": best_k,
    "random_state": 42
}

MODEL_FILE = MODEL_DIR / "customer_segmentation_model.joblib"

joblib.dump(model_artifact, MODEL_FILE)

print("\nSaved model:", MODEL_FILE)


# ============================================================
# 10. GENERATE CLUSTER PROFILES
# ============================================================

profile = buyers.groupby("cluster").agg(
    customer_count=("customer_id", "count"),
    avg_recency=("recency", "mean"),
    median_recency=("recency", "median"),
    avg_frequency=("frequency", "mean"),
    median_frequency=("frequency", "median"),
    avg_monetary=("monetary", "mean"),
    median_monetary=("monetary", "median")
).reset_index()

profile["customer_percentage"] = (
    profile["customer_count"] / len(buyers) * 100
).round(2)


# ============================================================
# 11. ADD CLUSTERS TO ALL CUSTOMERS
# ============================================================

df["cluster"] = pd.Series(
    pd.NA,
    index=df.index,
    dtype="Int64"
)

df.loc[buyers.index, "cluster"] = (
    buyers["cluster"].astype("int64")
)

df["customer_segment_status"] = np.where(
    df["frequency"].fillna(0) > 0,
    "Clustered buyer",
    "No qualifying retained purchase"
)


# ============================================================
# 12. SAVE OUTPUT FILES
# ============================================================

SEGMENT_FILE = OUTPUT_DIR / "customer_segments.parquet"

PROFILE_FILE = REPORT_DIR / "customer_cluster_profiles.csv"

EVALUATION_FILE = REPORT_DIR / "kmeans_evaluation.csv"

df.to_parquet(
    SEGMENT_FILE,
    index=False
)

profile.to_csv(
    PROFILE_FILE,
    index=False
)

results_df.to_csv(
    EVALUATION_FILE,
    index=False
)


# ============================================================
# 13. DISPLAY FINAL RESULTS
# ============================================================

print("\n" + "=" * 65)
print("CUSTOMER SEGMENTATION COMPLETED SUCCESSFULLY")
print("=" * 65)

print("\nTotal customers:", f"{len(df):,}")
print("Customers clustered:", f"{len(buyers):,}")
print("Customers not clustered:", f"{len(df) - len(buyers):,}")
print("Selected clusters:", best_k)

print("\nCLUSTER PROFILES")
print("-" * 65)

print(profile.to_string(index=False))

print("\nMODEL EVALUATION")
print("-" * 65)

print(results_df.to_string(index=False))

print("\nGENERATED FILES")
print("-" * 65)

print("1.", SEGMENT_FILE)
print("2.", PROFILE_FILE)
print("3.", EVALUATION_FILE)
print("4.", MODEL_FILE)

print("\nALL CUSTOMER SEGMENTATION TASKS COMPLETED.")
