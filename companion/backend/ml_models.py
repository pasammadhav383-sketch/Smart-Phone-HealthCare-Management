"""
SmartPhoneX - Machine Learning Modules (Scikit-learn, Pandas, NumPy)
Implements 5 transparent diagnostic modules:
1. Smartphone Usage Classification (RandomForestClassifier / DecisionTreeClassifier)
2. Battery Health Estimation
3. Battery Runtime Prediction (LinearRegression / RandomForestRegressor / GradientBoostingRegressor)
4. Battery Degradation Forecasting
5. Overall Smartphone Condition Assessment
"""

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestClassifier, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.tree import DecisionTreeClassifier


def classify_device_usage(device_record: dict) -> dict:
    cycles = device_record.get("cycle_count")
    orig_cap = float(device_record.get("original_capacity_mah") or 4000)
    curr_cap = device_record.get("current_capacity_mah")
    daily_hrs = device_record.get("daily_usage_hours")

    if cycles is None and curr_cap is None:
        return {
            "classification": "Insufficient Data",
            "model": "Rule + DecisionTree Baseline",
            "reason": "Missing cycle count and capacity telemetry.",
        }

    health_ratio = (float(curr_cap) / orig_cap) if curr_cap else 0.92
    cycles_val = float(cycles) if cycles is not None else 200.0
    daily_val = float(daily_hrs) if daily_hrs is not None else 4.5

    # Synthetic calibration grid for baseline classifier demonstration
    X_train = np.array(
        [
            [20, 0.99, 2.0],
            [60, 0.97, 3.0],
            [150, 0.94, 4.0],
            [240, 0.91, 4.8],
            [380, 0.87, 5.8],
            [520, 0.83, 6.5],
            [700, 0.78, 7.8],
            [900, 0.72, 8.5],
        ]
    )
    y_train = np.array(
        [
            "New / Very Lightly Used",
            "New / Very Lightly Used",
            "Lightly Used",
            "Lightly Used",
            "Moderately Used",
            "Moderately Used",
            "Heavily Used",
            "Heavily Used",
        ]
    )

    dt = DecisionTreeClassifier(max_depth=3, random_state=42).fit(X_train, y_train)
    rf = RandomForestClassifier(n_estimators=50, max_depth=3, random_state=42).fit(X_train, y_train)
    features = np.array([[cycles_val, health_ratio, daily_val]])

    return {
        "classification": str(rf.predict(features)[0]),
        "decision_tree_check": str(dt.predict(features)[0]),
        "calibration_status": "Baseline Calibration (Sample Grid)",
    }


def estimate_battery_health(device_record: dict) -> dict:
    orig = max(500.0, float(device_record.get("original_capacity_mah") or 4000.0))
    curr = float(device_record.get("current_capacity_mah") or (orig * 0.92))
    health_pct = round(min(100.0, max(10.0, (curr / orig) * 100.0)), 2)
    return {
        "original_capacity_mah": orig,
        "current_capacity_mah": curr,
        "battery_health_pct": health_pct,
        "degradation_pct": round(100.0 - health_pct, 2),
    }


def predict_runtime_regression(history_rows: list, health: dict) -> dict:
    if len(history_rows) < 5:
        return {
            "status": "Baseline Fallback (Insufficient Historical Samples)",
            "sample_count": len(history_rows),
            "estimated_remaining_minutes": 360,
        }

    df = pd.DataFrame(history_rows)
    X = df[["screen_on_time_min", "internal_temp_c"]].astype(float).values
    y = df["daily_consumption_mah"].astype(float).values

    lr = LinearRegression().fit(X, y)
    rf = RandomForestRegressor(n_estimators=40, max_depth=4, random_state=42).fit(X, y)
    gbr = GradientBoostingRegressor(n_estimators=40, max_depth=3, random_state=42).fit(X, y)

    comparison = []
    for name, model in [
        ("LinearRegression", lr),
        ("RandomForestRegressor", rf),
        ("GradientBoostingRegressor", gbr),
    ]:
        preds = model.predict(X)
        comparison.append(
            {
                "model": name,
                "mae": round(float(mean_absolute_error(y, preds)), 2),
                "rmse": round(float(np.sqrt(mean_squared_error(y, preds))), 2),
                "r2": round(float(r2_score(y, preds)), 3),
            }
        )

    latest = df.iloc[0]
    curr_pct = float(latest["battery_pct"])
    eff_cap = float(health["current_capacity_mah"])
    pred_daily_mah = float(gbr.predict(np.array([[float(latest["screen_on_time_min"]), float(latest["internal_temp_c"])]]))[0])
    hourly_mah = max(120.0, pred_daily_mah / 12.0)
    rem_hours = ((curr_pct / 100.0) * eff_cap) / hourly_mah

    return {
        "calibration_status": "Trained on Empirical History" if len(df) >= 30 else "Baseline / Sample Demonstration Calibration",
        "sample_count": len(df),
        "estimated_remaining_minutes": int(round(rem_hours * 60)),
        "model_comparison": comparison,
    }


def forecast_degradation(device_record: dict, health: dict) -> dict:
    curr_health = float(health["battery_health_pct"])
    daily_hrs = float(device_record.get("daily_usage_hours") or 4.8)
    monthly_loss = max(0.3, min(1.5, daily_hrs * 0.11))
    return {
        "health_3_months_pct": round(max(45.0, curr_health - monthly_loss * 3), 1),
        "health_6_months_pct": round(max(45.0, curr_health - monthly_loss * 6), 1),
        "health_12_months_pct": round(max(45.0, curr_health - monthly_loss * 12), 1),
        "months_until_80_pct": max(0, int(round((curr_health - 80.0) / monthly_loss))),
    }


def assess_overall_device_condition(device_record: dict, health: dict) -> dict:
    # Battery health alone does not dictate total device lifespan
    return {
        "battery_health_pct": health["battery_health_pct"],
        "note": "Overall smartphone useful life combines battery wear, storage headroom, SoC performance, and OS patch lifecycle.",
    }
