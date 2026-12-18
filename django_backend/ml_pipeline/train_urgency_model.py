"""Scikit-learn training and prediction pipeline for ResQLink AI urgency classification.

Important safeguard:
AI output is decision support only. It does not diagnose injuries or determine
actual medical severity. Unknown/missing values are never treated as low urgency.
"""
import json
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.tree import DecisionTreeClassifier

BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "sample_urgency_dataset.csv"
RF_MODEL_PATH = BASE_DIR / "urgency_rf_model.joblib"
DT_MODEL_PATH = BASE_DIR / "urgency_dt_model.joblib"
METRICS_PATH = BASE_DIR / "urgency_metrics.json"

SAFEGUARD_NOTE = (
    "Decision support only: AI cannot diagnose injuries or confirm medical severity. "
    "Unknown information is never interpreted as LOW urgency. Authorized coordinator review is mandatory."
)
PRELIMINARY_NOTE = (
    "Preliminary benchmark evaluated on a small 24-row sample dataset (12-row stratified holdout). "
    "Not a clinically validated triage or severity classifier."
)


def _format_summary(name, y_test, preds, dataset_size, test_size):
    rep = classification_report(y_test, preds, output_dict=True, zero_division=0)
    macro = rep.get("macro avg", {})
    return {
        "algorithm": name,
        "accuracy": round(float(accuracy_score(y_test, preds)), 2),
        "precision": round(float(macro.get("precision", 0.0)), 2),
        "recall": round(float(macro.get("recall", 0.0)), 2),
        "f1_score": round(float(macro.get("f1-score", 0.0)), 2),
        "confusion_matrix": confusion_matrix(
            y_test, preds, labels=["HIGH", "MEDIUM", "LOW"]
        ).tolist(),
        "dataset_size": int(dataset_size),
        "test_size": int(test_size),
        "is_preliminary": True,
        "evaluation_note": PRELIMINARY_NOTE,
    }


def train_and_evaluate():
    df = pd.read_csv(DATA_PATH)
    df["vehicles_involved"] = df["vehicles_involved"].fillna(-1).astype(int)

    features = ["source", "event_type", "impact_indicator", "vehicles_involved", "road_type"]
    X = df[features]
    y = df["urgency_label"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.50, random_state=42, stratify=y
    )

    preprocessor = ColumnTransformer(
        transformers=[
            (
                "cat",
                OneHotEncoder(handle_unknown="ignore"),
                ["source", "event_type", "impact_indicator", "road_type"],
            ),
            ("num", "passthrough", ["vehicles_involved"]),
        ]
    )

    rf_pipeline = Pipeline(
        steps=[
            ("prep", preprocessor),
            ("clf", RandomForestClassifier(n_estimators=50, random_state=42)),
        ]
    )
    dt_pipeline = Pipeline(
        steps=[
            ("prep", preprocessor),
            ("clf", DecisionTreeClassifier(max_depth=5, random_state=42)),
        ]
    )

    rf_pipeline.fit(X_train, y_train)
    dt_pipeline.fit(X_train, y_train)

    rf_preds = rf_pipeline.predict(X_test)
    dt_preds = dt_pipeline.predict(X_test)

    summaries = [
        _format_summary("Random Forest Classifier", y_test, rf_preds, len(df), len(y_test)),
        _format_summary("Decision Tree Classifier", y_test, dt_preds, len(df), len(y_test)),
    ]

    joblib.dump(rf_pipeline, RF_MODEL_PATH)
    joblib.dump(dt_pipeline, DT_MODEL_PATH)
    METRICS_PATH.write_text(json.dumps(summaries, indent=2), encoding="utf-8")
    return summaries


def load_metrics():
    if METRICS_PATH.exists():
        data = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        if isinstance(data, list) and data and "is_preliminary" in data[0]:
            return data
    return train_and_evaluate()


def predict_urgency(
    source,
    event_type,
    impact_indicator,
    vehicles_involved,
    road_type,
    additional_info="",
):
    if not RF_MODEL_PATH.exists() or not DT_MODEL_PATH.exists():
        train_and_evaluate()
    rf_model = joblib.load(RF_MODEL_PATH)
    dt_model = joblib.load(DT_MODEL_PATH)

    veh_clean = None
    if vehicles_involved is not None:
        try:
            parsed = int(vehicles_involved)
            if parsed > 0:
                veh_clean = min(parsed, 50)
        except (TypeError, ValueError):
            veh_clean = None

    veh_val = veh_clean if veh_clean is not None else -1
    row = pd.DataFrame(
        [
            {
                "source": str(source or "PUBLIC_REPORT"),
                "event_type": str(event_type or "Road Collision"),
                "impact_indicator": str(impact_indicator or "UNKNOWN"),
                "vehicles_involved": veh_val,
                "road_type": str(road_type or "INTERSECTION"),
            }
        ]
    )

    probs_arr = rf_model.predict_proba(row)[0]
    classes = list(rf_model.classes_)
    probs = {cls: round(float(p), 2) for cls, p in zip(classes, probs_arr)}
    for k in ("HIGH", "MEDIUM", "LOW"):
        probs.setdefault(k, 0.0)

    rf_pred = str(rf_model.predict(row)[0])
    dt_pred = str(dt_model.predict(row)[0])

    # Safeguard: missing/unknown information must never be auto-downgraded to LOW
    missing_fields = []
    if veh_clean is None:
        missing_fields.append("Number of vehicles involved")
    if not impact_indicator or impact_indicator == "UNKNOWN":
        missing_fields.append("Impact / injury confirmation")

    if missing_fields and rf_pred == "LOW":
        rf_pred = "MEDIUM"
    if missing_fields and dt_pred == "LOW":
        dt_pred = "MEDIUM"

    conf = round(max(0.42, float(np.max(probs_arr)) - len(missing_fields) * 0.08), 2)

    factors = [
        f"Source channel: {(source or 'PUBLIC_REPORT').replace('_', ' ')} ({event_type or 'Road Collision'})",
        f"Road type: {(road_type or 'INTERSECTION').replace('_', ' ')}",
        f"Impact indicator: {impact_indicator or 'UNKNOWN'}",
        f"Vehicles involved: {veh_clean if veh_clean is not None else 'Unknown (treated cautiously, not downgraded to LOW)'}",
    ]

    return {
        "suggested_priority": rf_pred,
        "confidence": conf,
        "decision_tree_priority": dt_pred,
        "random_forest_priority": rf_pred,
        "probabilities": probs,
        "missing_fields": missing_fields,
        "factors": factors,
        "safeguard_note": SAFEGUARD_NOTE,
    }


if __name__ == "__main__":
    result = train_and_evaluate()
    print(json.dumps(result, indent=2))
