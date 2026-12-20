
from pathlib import Path
import warnings

import numpy as np
import pandas as pd
import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import joblib

from statsmodels.tsa.holtwinters import ExponentialSmoothing
from statsmodels.tsa.statespace.sarimax import SARIMAX


# ============================================================
# 1. PROJECT PATHS
# ============================================================

ROOT = Path(__file__).resolve().parents[2]

DATA_DIR = ROOT / "data" / "processed"
REPORT_DIR = ROOT / "reports"
MODEL_DIR = ROOT / "models"

REPORT_DIR.mkdir(parents=True, exist_ok=True)
MODEL_DIR.mkdir(parents=True, exist_ok=True)

INPUT_FILE = DATA_DIR / "daily_sales.parquet"

COMPARISON_FILE = REPORT_DIR / "forecast_model_comparison.csv"
FORECAST_FILE = REPORT_DIR / "monthly_sales_forecast_next_6_months.csv"
PLOT_FILE = REPORT_DIR / "monthly_sales_forecast.png"

MODEL_FILE = MODEL_DIR / "best_monthly_sales_forecast_model.joblib"


print("=" * 70)
print("AI CUSTOMER GROWTH ECOSYSTEM")
print("MONTHLY SALES FORECASTING")
print("=" * 70)


# ============================================================
# 2. LOAD DAILY DATA
# ============================================================

if not INPUT_FILE.exists():
    raise FileNotFoundError(INPUT_FILE)

daily = pd.read_parquet(INPUT_FILE)

daily["date"] = pd.to_datetime(daily["date"], errors="coerce")

if daily["date"].isna().any():
    raise ValueError("Invalid dates found.")

required_columns = {
    "gross_completed_revenue"
}

missing = required_columns - set(daily.columns)

if missing:
    raise ValueError(f"Missing columns: {missing}")

daily = daily.sort_values("date").copy()

if daily["date"].duplicated().any():
    raise ValueError("Duplicate daily dates found.")

print("\nDaily records loaded:", f"{len(daily):,}")


# ============================================================
# 3. AGGREGATE MONTHLY REVENUE
# ============================================================

monthly = (
    daily.set_index("date")
    .resample("MS")
    .agg(
        gross_completed_revenue=(
            "gross_completed_revenue",
            "sum"
        ),
        recorded_days=(
            "gross_completed_revenue",
            "count"
        )
    )
    .reset_index()
)

monthly["days_in_month"] = monthly["date"].dt.days_in_month

# Only use complete calendar months.
monthly["is_complete_month"] = (
    monthly["recorded_days"] == monthly["days_in_month"]
)

excluded_months = monthly.loc[
    ~monthly["is_complete_month"],
    ["date", "recorded_days", "days_in_month"]
]

print("\nINCOMPLETE MONTHS EXCLUDED")
print("-" * 70)

if excluded_months.empty:
    print("None")
else:
    print(excluded_months.to_string(index=False))

monthly = monthly[
    monthly["is_complete_month"]
].copy()

monthly = monthly.sort_values("date").reset_index(drop=True)

if len(monthly) < 48:
    raise ValueError(
        "At least 48 complete monthly observations are required."
    )

# Monthly time series with monthly-start frequency.
y = pd.Series(
    monthly["gross_completed_revenue"].to_numpy(dtype=float),
    index=pd.DatetimeIndex(monthly["date"], freq="MS"),
    name="gross_completed_revenue"
)

if (y < 0).any():
    raise ValueError("Negative completed revenue found.")

expected_dates = pd.date_range(
    start=y.index.min(),
    end=y.index.max(),
    freq="MS"
)

if not y.index.equals(expected_dates):
    raise ValueError("Missing months found in monthly time series.")

print("\nMONTHLY DATASET")
print("-" * 70)

print("Complete months:", len(y))
print("Start:", y.index.min().date())
print("End:", y.index.max().date())
print("Average monthly revenue:", round(y.mean(), 2))


# ============================================================
# 4. CHRONOLOGICAL TRAIN / TEST SPLIT
# ============================================================

split_index = int(len(y) * 0.80)

train = y.iloc[:split_index]
test = y.iloc[split_index:]

if len(train) < 36 or len(test) < 1:
    raise ValueError("Insufficient train/test observations.")

print("\nTRAIN / TEST SPLIT")
print("-" * 70)

print("Training observations:", len(train))
print("Testing observations:", len(test))

print("Training period:", train.index.min().date(), "to", train.index.max().date())
print("Testing period:", test.index.min().date(), "to", test.index.max().date())


# ============================================================
# 5. FORECASTING FUNCTIONS
# ============================================================

def forecast_model(name, series, horizon):
    """
    Generate a multi-step forecast for a selected model.
    Returns:
        forecast_values, fitted_model
    """

    values = np.asarray(series, dtype=float)

    if horizon <= 0:
        raise ValueError("Forecast horizon must be positive.")

    if name == "Naive":

        predictions = np.repeat(
            values[-1],
            horizon
        )

        return predictions, None

    if name == "Seasonal Naive":

        if len(values) < 12:
            raise ValueError(
                "Seasonal naive requires at least 12 observations."
            )

        last_season = values[-12:]

        predictions = np.array([
            last_season[i % 12]
            for i in range(horizon)
        ])

        return predictions, None

    if name == "3-Month Moving Average":

        history = list(values)
        predictions = []

        for _ in range(horizon):

            prediction = float(
                np.mean(history[-3:])
            )

            predictions.append(prediction)
            history.append(prediction)

        return np.asarray(predictions), None

    if name == "Exponential Smoothing":

        model = ExponentialSmoothing(
            series.astype(float),
            trend="add",
            damped_trend=True,
            seasonal="add",
            seasonal_periods=12,
            initialization_method="estimated"
        )

        fitted = model.fit(
            optimized=True
        )

        predictions = np.asarray(
            fitted.forecast(horizon),
            dtype=float
        )

        return predictions, fitted

    if name == "SARIMA":

        model = SARIMAX(
            series.astype(float),
            order=(1, 1, 1),
            seasonal_order=(1, 1, 1, 12),
            trend="n",
            enforce_stationarity=False,
            enforce_invertibility=False
        )

        fitted = model.fit(
            disp=False,
            maxiter=200
        )

        predictions = np.asarray(
            fitted.get_forecast(steps=horizon).predicted_mean,
            dtype=float
        )

        return predictions, fitted

    raise ValueError(f"Unknown model: {name}")


# ============================================================
# 6. EVALUATION METRICS
# ============================================================

def calculate_metrics(actual, predicted):

    actual = np.asarray(actual, dtype=float)
    predicted = np.asarray(predicted, dtype=float)

    errors = actual - predicted

    mae = np.mean(np.abs(errors))

    rmse = np.sqrt(np.mean(errors ** 2))

    denominator = np.sum(np.abs(actual))

    wape = (
        np.sum(np.abs(errors)) / denominator * 100
        if denominator > 0
        else np.nan
    )

    return {
        "MAE": float(mae),
        "RMSE": float(rmse),
        "WAPE_pct": float(wape)
    }


# ============================================================
# 7. COMPARE FORECASTING MODELS
# ============================================================

model_names = [
    "Naive",
    "Seasonal Naive",
    "3-Month Moving Average",
    "Exponential Smoothing",
    "SARIMA"
]

results = []
successful_models = []

print("\nMODEL EVALUATION")
print("=" * 70)

for name in model_names:

    print(f"\nEvaluating: {name}")

    try:

        with warnings.catch_warnings():
            warnings.simplefilter("ignore")

            predictions, fitted = forecast_model(
                name,
                train,
                len(test)
            )

        # Revenue cannot be negative.
        predictions = np.maximum(predictions, 0)

        if not np.isfinite(predictions).all():
            raise ValueError("Non-finite forecast values.")

        metrics = calculate_metrics(
            test.to_numpy(),
            predictions
        )

        results.append({
            "model": name,
            **metrics,
            "training_observations": len(train),
            "testing_observations": len(test),
            "test_start": test.index.min(),
            "test_end": test.index.max()
        })

        successful_models.append(name)

        print("MAE:", round(metrics["MAE"], 2))
        print("RMSE:", round(metrics["RMSE"], 2))
        print("WAPE:", round(metrics["WAPE_pct"], 2), "%")

    except Exception as error:

        print("Model failed:", str(error))


if not results:
    raise RuntimeError("All forecasting models failed.")

comparison = pd.DataFrame(results)

comparison = comparison.sort_values(
    ["WAPE_pct", "RMSE"]
).reset_index(drop=True)

comparison.to_csv(
    COMPARISON_FILE,
    index=False
)


# ============================================================
# 8. SELECT THE BEST VALIDATED MODEL
# ============================================================

best_model_name = comparison.iloc[0]["model"]

print("\n" + "=" * 70)
print("FORECAST MODEL COMPARISON")
print("=" * 70)

print(comparison.to_string(index=False))

print("\nSELECTED MODEL:", best_model_name)


# ============================================================
# 9. REFIT THE SELECTED MODEL ON ALL COMPLETE MONTHS
# ============================================================

# December 2026 is a partial month in the source data.
# It is excluded from training.
#
# The final complete month is November 2026.
# Forecast December separately as a discarded bridge period,
# then produce January-June 2027 forecasts.

forecast_steps = 7

with warnings.catch_warnings():
    warnings.simplefilter("ignore")

    final_predictions, final_fitted_model = forecast_model(
        best_model_name,
        y,
        forecast_steps
    )

final_predictions = np.maximum(
    final_predictions,
    0
)

# First forecast corresponds to December 2026.
# Keep the following six complete future months.

future_dates = pd.date_range(
    start=y.index[-1] + pd.offsets.MonthBegin(1),
    periods=forecast_steps,
    freq="MS"
)

future_forecast = pd.DataFrame({
    "date": future_dates,
    "forecasted_gross_completed_revenue": final_predictions,
    "model": best_model_name
})

future_forecast = future_forecast.iloc[1:].copy()

future_forecast["forecasted_gross_completed_revenue"] = (
    future_forecast["forecasted_gross_completed_revenue"]
    .round(2)
)

future_forecast["forecast_month"] = (
    future_forecast["date"].dt.strftime("%B %Y")
)

future_forecast.to_csv(
    FORECAST_FILE,
    index=False
)


# ============================================================
# 10. SAVE FINAL MODEL
# ============================================================

joblib.dump(
    {
        "model_name": best_model_name,
        "fitted_model": final_fitted_model,
        "target": "gross_completed_revenue",
        "frequency": "Monthly",
        "seasonal_periods": 12,
        "training_start": str(y.index.min().date()),
        "training_end": str(y.index.max().date()),
        "validation_mae": float(
            comparison.iloc[0]["MAE"]
        ),
        "validation_rmse": float(
            comparison.iloc[0]["RMSE"]
        ),
        "validation_wape_pct": float(
            comparison.iloc[0]["WAPE_pct"]
        ),
    },
    MODEL_FILE
)


# ============================================================
# 11. FORECAST VISUALIZATION
# ============================================================

plt.figure(figsize=(15, 7))

plt.plot(
    y.index,
    y.values,
    label="Historical Completed Revenue",
    linewidth=2
)

plt.plot(
    future_forecast["date"],
    future_forecast["forecasted_gross_completed_revenue"],
    marker="o",
    linestyle="--",
    linewidth=2.5,
    label=f"Forecast - {best_model_name}"
)

plt.axvline(
    y.index[-1],
    linestyle=":",
    linewidth=1.5,
    label="Last Complete Historical Month"
)

plt.title(
    "Monthly Sales Revenue Forecast - January to June 2027",
    fontsize=15
)

plt.xlabel("Month")
plt.ylabel("Completed Revenue")

plt.legend()
plt.grid(alpha=0.25)

plt.tight_layout()

plt.savefig(
    PLOT_FILE,
    dpi=200,
    bbox_inches="tight"
)

plt.close()


# ============================================================
# 12. DISPLAY FINAL RESULTS
# ============================================================

print("\n" + "=" * 70)
print("NEXT SIX MONTHS SALES FORECAST")
print("=" * 70)

print(
    future_forecast[
        [
            "forecast_month",
            "forecasted_gross_completed_revenue",
            "model"
        ]
    ].to_string(index=False)
)

print(
    "\nTotal forecast revenue:",
    f"{future_forecast['forecasted_gross_completed_revenue'].sum():,.2f}"
)

print("\nGENERATED FILES")
print("-" * 70)

print("1.", COMPARISON_FILE)
print("2.", FORECAST_FILE)
print("3.", PLOT_FILE)
print("4.", MODEL_FILE)

print("\nFORECASTING COMPLETED SUCCESSFULLY.")
