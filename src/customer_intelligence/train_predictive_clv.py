
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    mean_absolute_error,
    mean_squared_error,
    r2_score,
    roc_auc_score,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder


# ============================================================
# CONFIGURATION
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

DATA_DIR = ROOT / "data" / "processed"
REPORTS_DIR = ROOT / "reports"
MODELS_DIR = ROOT / "models"

INPUT_FILE = DATA_DIR / "clv_training_snapshots.parquet"

TARGET = "future_12m_qualifying_sales_value"

TRAIN_YEARS = [2020, 2021, 2022, 2023]
VALIDATION_YEAR = 2024
TEST_YEAR = 2025

CATEGORICAL_FEATURES = [
    "gender",
    "traffic_source",
    "country",
]

NUMERIC_FEATURES = [
    "snapshot_year",
    "customer_tenure_days",
    "lifetime_order_count",
    "lifetime_active_months",
    "prior_12m_order_count",
    "prior_12m_active_months",
    "lifetime_item_count",
    "prior_12m_item_count",
    "lifetime_gross_ordered_value",
    "prior_12m_gross_ordered_value",
    "days_since_last_order",
    "never_ordered_before",
    "lifetime_average_ordered_value",
    "prior_12m_average_ordered_value",
]

FEATURES = CATEGORICAL_FEATURES + NUMERIC_FEATURES

RANDOM_STATE = 42


# ============================================================
# LOAD AND VALIDATE DATA
# ============================================================

def load_data():

    print("\nLOADING CLV TRAINING DATA")
    print("=" * 65)

    if not INPUT_FILE.exists():
        raise FileNotFoundError(INPUT_FILE)

    df = pd.read_parquet(INPUT_FILE)

    required = FEATURES + [
        "customer_id",
        "snapshot_year",
        TARGET,
    ]

    missing = set(required) - set(df.columns)

    if missing:
        raise ValueError(
            f"Missing required columns: {sorted(missing)}"
        )

    if df.duplicated(
        subset=["customer_id", "snapshot_year"]
    ).any():

        raise ValueError(
            "Duplicate customer/snapshot observations found."
        )

    df[TARGET] = pd.to_numeric(
        df[TARGET],
        errors="coerce"
    )

    if df[TARGET].isna().any():
        raise ValueError("Missing target values detected.")

    if (df[TARGET] < 0).any():
        raise ValueError("Negative target values detected.")

    for col in NUMERIC_FEATURES:

        df[col] = pd.to_numeric(
            df[col],
            errors="coerce"
        )

        df[col] = df[col].replace(
            [np.inf, -np.inf],
            np.nan
        )

    for col in CATEGORICAL_FEATURES:

        df[col] = (
            df[col]
            .astype("object")
            .where(df[col].notna(), "Unknown")
            .astype(str)
        )

    print("Total records:", f"{len(df):,}")
    print("Unique customers:", f"{df['customer_id'].nunique():,}")

    print("\nSNAPSHOT DISTRIBUTION")
    print("-" * 65)

    print(
        df.groupby("snapshot_year")
        .agg(
            customers=("customer_id", "count"),
            future_buyers=(
                TARGET,
                lambda x: (x > 0).sum()
            ),
            average_future_sales=(TARGET, "mean"),
        )
        .round(2)
        .to_string()
    )

    return df


# ============================================================
# PREPROCESSING
# ============================================================

def build_preprocessor():

    numeric_pipeline = Pipeline(
        steps=[
            (
                "imputer",
                SimpleImputer(strategy="median")
            ),
        ]
    )

    categorical_pipeline = Pipeline(
        steps=[
            (
                "imputer",
                SimpleImputer(strategy="most_frequent")
            ),
            (
                "onehot",
                OneHotEncoder(handle_unknown="ignore")
            ),
        ]
    )

    preprocessor = ColumnTransformer(
        transformers=[
            (
                "numeric",
                numeric_pipeline,
                NUMERIC_FEATURES,
            ),
            (
                "categorical",
                categorical_pipeline,
                CATEGORICAL_FEATURES,
            ),
        ],
        remainder="drop",
    )

    return preprocessor


def make_features(df):

    return df[FEATURES].copy()


# ============================================================
# BUILD MODELS
# ============================================================

def build_classifier():

    return Pipeline(
        steps=[
            (
                "preprocessor",
                build_preprocessor()
            ),
            (
                "model",
                RandomForestClassifier(
                    n_estimators=160,
                    max_depth=14,
                    min_samples_leaf=30,
                    max_features=0.8,
                    class_weight=None,
                    random_state=RANDOM_STATE,
                    n_jobs=-1,
                )
            ),
        ]
    )


def build_amount_regressor():

    return Pipeline(
        steps=[
            (
                "preprocessor",
                build_preprocessor()
            ),
            (
                "model",
                RandomForestRegressor(
                    n_estimators=160,
                    max_depth=14,
                    min_samples_leaf=12,
                    max_features=0.8,
                    random_state=RANDOM_STATE,
                    n_jobs=-1,
                )
            ),
        ]
    )


# ============================================================
# METRICS
# ============================================================

def calculate_revenue_metrics(y_true, y_pred):

    y_true = np.asarray(y_true, dtype=float)
    y_pred = np.asarray(y_pred, dtype=float)

    actual_total = y_true.sum()
    predicted_total = y_pred.sum()

    wape = (
        np.abs(y_true - y_pred).sum() / actual_total * 100
        if actual_total > 0
        else np.nan
    )

    bias = (
        (predicted_total - actual_total)
        / actual_total * 100
        if actual_total > 0
        else np.nan
    )

    rmse = np.sqrt(
        mean_squared_error(y_true, y_pred)
    )

    return {
        "customers": len(y_true),
        "actual_total_sales": actual_total,
        "predicted_total_sales": predicted_total,
        "mae": mean_absolute_error(y_true, y_pred),
        "rmse": rmse,
        "wape_pct": wape,
        "total_prediction_bias_pct": bias,
        "r2": r2_score(y_true, y_pred),
    }


def calculate_classification_metrics(y_true, probabilities):

    y_true = np.asarray(y_true, dtype=int)
    probabilities = np.asarray(probabilities, dtype=float)

    return {
        "customers": len(y_true),
        "actual_future_buyer_share_pct": (
            y_true.mean() * 100
        ),
        "predicted_future_buyer_probability_pct": (
            probabilities.mean() * 100
        ),
        "roc_auc": roc_auc_score(
            y_true,
            probabilities
        ),
        "average_precision": average_precision_score(
            y_true,
            probabilities
        ),
        "brier_score": brier_score_loss(
            y_true,
            probabilities
        ),
    }


# ============================================================
# FEATURE IMPORTANCE
# ============================================================

def build_feature_importance(pipeline, model_name):

    preprocessor = pipeline.named_steps["preprocessor"]
    model = pipeline.named_steps["model"]

    names = preprocessor.get_feature_names_out()

    importance = pd.DataFrame({
        "feature": names,
        "importance": model.feature_importances_,
        "model": model_name,
    })

    return importance.sort_values(
        "importance",
        ascending=False
    )


# ============================================================
# MAIN TRAINING
# ============================================================

def main():

    print("\n" + "=" * 65)
    print("AI CUSTOMER GROWTH ECOSYSTEM")
    print("PREDICTIVE 12-MONTH CUSTOMER VALUE MODEL")
    print("=" * 65)

    # --------------------------------------------------------
    # STEP 1: Load dataset
    # --------------------------------------------------------

    df = load_data()

    train = df[
        df["snapshot_year"].isin(TRAIN_YEARS)
    ].copy()

    validation = df[
        df["snapshot_year"] == VALIDATION_YEAR
    ].copy()

    test = df[
        df["snapshot_year"] == TEST_YEAR
    ].copy()

    if train.empty or validation.empty or test.empty:
        raise ValueError(
            "Training, validation or test split is empty."
        )

    print("\nTEMPORAL MODEL SPLIT")
    print("-" * 65)

    print("Training years:", TRAIN_YEARS)
    print("Training records:", f"{len(train):,}")

    print("Validation year:", VALIDATION_YEAR)
    print("Validation records:", f"{len(validation):,}")

    print("Test year:", TEST_YEAR)
    print("Test records:", f"{len(test):,}")

    print("\nTarget definition:")
    print("Future qualifying sales over the following 12 months.")

    # --------------------------------------------------------
    # STEP 2: Prepare data
    # --------------------------------------------------------

    X_train = make_features(train)
    X_validation = make_features(validation)
    X_test = make_features(test)

    y_train = train[TARGET].astype(float)
    y_validation = validation[TARGET].astype(float)
    y_test = test[TARGET].astype(float)

    buyer_train = (y_train > 0).astype(int)
    buyer_validation = (y_validation > 0).astype(int)
    buyer_test = (y_test > 0).astype(int)

    positive_train = buyer_train == 1
    positive_validation = buyer_validation == 1

    if buyer_train.nunique() < 2:
        raise ValueError(
            "Training target contains only one buyer class."
        )

    # --------------------------------------------------------
    # STEP 3: Train purchase-propensity classifier
    # --------------------------------------------------------

    print("\nTRAINING PURCHASE-PROPENSITY CLASSIFIER")
    print("-" * 65)

    classifier = build_classifier()

    classifier.fit(
        X_train,
        buyer_train
    )

    print("Classifier training completed.")

    validation_probability = classifier.predict_proba(
        X_validation
    )[:, 1]

    validation_class_metrics = (
        calculate_classification_metrics(
            buyer_validation,
            validation_probability,
        )
    )

    # --------------------------------------------------------
    # STEP 4: Train conditional sales-value model
    # --------------------------------------------------------

    print("\nTRAINING CONDITIONAL SALES-VALUE REGRESSOR")
    print("-" * 65)

    if positive_train.sum() < 100:
        raise ValueError(
            "Insufficient positive training observations."
        )

    amount_regressor = build_amount_regressor()

    # Log1p handles the positive-value skew.
    amount_regressor.fit(
        X_train.loc[positive_train],
        np.log1p(
            y_train.loc[positive_train]
        )
    )

    print("Conditional amount model training completed.")

    # --------------------------------------------------------
    # STEP 5: Validation and retransformation calibration
    # --------------------------------------------------------

    print("\nVALIDATING CONDITIONAL SALES-VALUE MODEL")
    print("-" * 65)

    validation_positive_features = X_validation.loc[
        positive_validation
    ]

    validation_log_prediction = amount_regressor.predict(
        validation_positive_features
    )

    validation_actual_positive = y_validation.loc[
        positive_validation
    ]

    validation_log_actual = np.log1p(
        validation_actual_positive
    )

    # Duan-style smearing correction for log retransformation.
    residuals = (
        validation_log_actual.to_numpy()
        - validation_log_prediction
    )

    smearing_factor = float(
        np.exp(
            np.clip(
                residuals,
                -10,
                10
            )
        ).mean()
    )

    print(
        f"Estimated smearing factor: {smearing_factor:.4f}"
    )

    # Calculate validation conditional amounts.
    validation_log_all = amount_regressor.predict(
        X_validation
    )

    validation_conditional_amount = np.maximum(
        0,
        np.exp(
            np.clip(
                validation_log_all,
                -10,
                20
            )
        ) * smearing_factor - 1
    )

    validation_expected_sales = (
        validation_probability
        * validation_conditional_amount
    )

    validation_revenue_metrics = (
        calculate_revenue_metrics(
            y_validation,
            validation_expected_sales,
        )
    )

    # --------------------------------------------------------
    # STEP 6: Evaluate simple historical-average baseline
    # --------------------------------------------------------

    baseline_validation_value = float(
        y_train.mean()
    )

    baseline_validation_predictions = np.full(
        len(validation),
        baseline_validation_value,
    )

    baseline_validation_metrics = (
        calculate_revenue_metrics(
            y_validation,
            baseline_validation_predictions,
        )
    )

    # --------------------------------------------------------
    # STEP 7: Retrain on training + validation
    # --------------------------------------------------------

    print("\nREFITTING FINAL MODELS")
    print("-" * 65)

    development = pd.concat(
        [train, validation],
        ignore_index=True,
    )

    X_development = make_features(development)

    y_development = development[TARGET].astype(float)

    buyer_development = (
        y_development > 0
    ).astype(int)

    positive_development = (
        buyer_development == 1
    )

    final_classifier = build_classifier()

    final_classifier.fit(
        X_development,
        buyer_development
    )

    final_regressor = build_amount_regressor()

    final_regressor.fit(
        X_development.loc[positive_development],
        np.log1p(
            y_development.loc[positive_development]
        )
    )

    print("Final classifier and regressor trained.")

    # --------------------------------------------------------
    # STEP 8: Evaluate untouched 2025 test snapshot
    # --------------------------------------------------------

    print("\nFINAL OUT-OF-TIME TEST")
    print("-" * 65)

    test_probability = final_classifier.predict_proba(
        X_test
    )[:, 1]

    test_log_prediction = final_regressor.predict(
        X_test
    )

    test_conditional_amount = np.maximum(
        0,
        np.exp(
            np.clip(
                test_log_prediction,
                -10,
                20
            )
        ) * smearing_factor - 1
    )

    test_expected_sales = (
        test_probability
        * test_conditional_amount
    )

    test_class_metrics = (
        calculate_classification_metrics(
            buyer_test,
            test_probability,
        )
    )

    test_revenue_metrics = (
        calculate_revenue_metrics(
            y_test,
            test_expected_sales,
        )
    )

    # Simple baseline trained on development data.
    baseline_test_value = float(
        y_development.mean()
    )

    baseline_test_predictions = np.full(
        len(test),
        baseline_test_value
    )

    baseline_test_metrics = (
        calculate_revenue_metrics(
            y_test,
            baseline_test_predictions,
        )
    )

    # --------------------------------------------------------
    # STEP 9: Positive-customer conditional regression metrics
    # --------------------------------------------------------

    positive_test = buyer_test == 1

    conditional_metrics = calculate_revenue_metrics(
        y_test.loc[positive_test],
        test_conditional_amount[positive_test.to_numpy()],
    )

    # --------------------------------------------------------
    # STEP 10: Assemble metrics
    # --------------------------------------------------------

    metric_rows = []

    for split, metrics in [
        ("Validation_2024", validation_class_metrics),
        ("Test_2025", test_class_metrics),
    ]:

        metric_rows.append({
            "split": split,
            "model": "Purchase classifier",
            **metrics,
        })

    for split, model_name, metrics in [
        (
            "Validation_2024",
            "Two-stage expected sales model",
            validation_revenue_metrics,
        ),
        (
            "Validation_2024",
            "Historical mean baseline",
            baseline_validation_metrics,
        ),
        (
            "Test_2025",
            "Two-stage expected sales model",
            test_revenue_metrics,
        ),
        (
            "Test_2025",
            "Historical mean baseline",
            baseline_test_metrics,
        ),
        (
            "Test_2025",
            "Conditional amount model - actual buyers only",
            conditional_metrics,
        ),
    ]:

        metric_rows.append({
            "split": split,
            "model": model_name,
            **metrics,
        })

    metrics_df = pd.DataFrame(metric_rows)

    # --------------------------------------------------------
    # STEP 11: Generate customer predictions
    # --------------------------------------------------------

    predictions = test[
        [
            "customer_id",
            "snapshot_year",
            "snapshot_date",
            "gender",
            "traffic_source",
            "country",
            "lifetime_order_count",
            "prior_12m_order_count",
            "days_since_last_order",
        ]
    ].copy()

    predictions["actual_future_12m_sales"] = y_test.to_numpy()

    predictions["actual_future_buyer"] = (
        buyer_test.to_numpy()
    )

    predictions["predicted_purchase_probability"] = (
        test_probability
    )

    predictions["predicted_sales_if_buyer"] = (
        test_conditional_amount
    )

    predictions["predicted_expected_12m_sales"] = (
        test_expected_sales
    )

    predictions = predictions.sort_values(
        "predicted_expected_12m_sales",
        ascending=False
    )

    # --------------------------------------------------------
    # STEP 12: Feature importance
    # --------------------------------------------------------

    classifier_importance = build_feature_importance(
        final_classifier,
        "Purchase classifier"
    )

    regressor_importance = build_feature_importance(
        final_regressor,
        "Conditional sales regressor"
    )

    feature_importance = pd.concat(
        [
            classifier_importance,
            regressor_importance,
        ],
        ignore_index=True,
    )

    # --------------------------------------------------------
    # STEP 13: Save outputs
    # --------------------------------------------------------

    MODELS_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    REPORTS_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    metrics_df.to_csv(
        REPORTS_DIR / "predictive_clv_model_metrics.csv",
        index=False
    )

    predictions.to_csv(
        REPORTS_DIR / "customer_clv_predictions_2025.csv",
        index=False
    )

    predictions.head(100).to_csv(
        REPORTS_DIR / "top_100_predicted_clv_customers.csv",
        index=False
    )

    feature_importance.to_csv(
        REPORTS_DIR / "predictive_clv_feature_importance.csv",
        index=False
    )

    # Save fitted pipelines and modelling metadata.
    joblib.dump(
        {
            "classifier": final_classifier,
            "amount_regressor": final_regressor,
            "features": FEATURES,
            "target": TARGET,
            "smearing_factor": smearing_factor,
            "prediction_horizon_months": 12,
            "training_years": TRAIN_YEARS,
            "validation_year": VALIDATION_YEAR,
            "test_year": TEST_YEAR,
        },
        MODELS_DIR / "predictive_clv_model.joblib"
    )

    # --------------------------------------------------------
    # STEP 14: Print evaluation
    # --------------------------------------------------------

    print("\nCLASSIFICATION PERFORMANCE")
    print("-" * 65)

    print(
        pd.DataFrame([
            {
                "split": "Validation 2024",
                **validation_class_metrics,
            },
            {
                "split": "Test 2025",
                **test_class_metrics,
            },
        ]).round(4).to_string(index=False)
    )

    print("\nREVENUE PREDICTION PERFORMANCE")
    print("-" * 65)

    display_columns = [
        "split",
        "model",
        "actual_total_sales",
        "predicted_total_sales",
        "mae",
        "rmse",
        "wape_pct",
        "total_prediction_bias_pct",
        "r2",
    ]

    print(
        metrics_df[
            metrics_df["model"].isin([
                "Two-stage expected sales model",
                "Historical mean baseline",
            ])
        ][display_columns]
        .round(2)
        .to_string(index=False)
    )

    print("\nTOP 15 PREDICTED CUSTOMERS")
    print("-" * 65)

    print(
        predictions[
            [
                "customer_id",
                "predicted_purchase_probability",
                "predicted_sales_if_buyer",
                "predicted_expected_12m_sales",
                "actual_future_12m_sales",
            ]
        ].head(15)
        .round(2)
        .to_string(index=False)
    )

    print("\nTOP MODEL FEATURES")
    print("-" * 65)

    print(
        feature_importance.sort_values(
            "importance",
            ascending=False
        ).head(20).round(5).to_string(index=False)
    )

    print("\nGENERATED OUTPUTS")
    print("-" * 65)

    print("1. reports/predictive_clv_model_metrics.csv")
    print("2. reports/customer_clv_predictions_2025.csv")
    print("3. reports/top_100_predicted_clv_customers.csv")
    print("4. reports/predictive_clv_feature_importance.csv")
    print("5. models/predictive_clv_model.joblib")

    print("\n" + "=" * 65)
    print("PREDICTIVE CUSTOMER VALUE MODELLING COMPLETED")
    print("=" * 65)


if __name__ == "__main__":
    main()
