
from pathlib import Path

import pandas as pd

from backend.app.detection.detector import detect_anomalies


def main() -> None:
    project_root = Path(__file__).resolve().parents[3]
    csv_path = project_root / "data" / "synthetic" / "readings.csv"

    if not csv_path.exists():
        raise FileNotFoundError(
            f"Dataset not found: {csv_path}"
        )

    df = pd.read_csv(csv_path)

    if df.empty:
        raise ValueError("Dataset is empty")

    if df["value"].isna().any():
        raise ValueError("Dataset contains missing values")

    predictions = detect_anomalies(
        df["value"].tolist(),
        threshold=3.5,
    )

    actual = df["is_anomaly"].astype(bool).tolist()
    predicted = [item["is_anomaly"] for item in predictions]

    tp = sum(a and p for a, p in zip(actual, predicted))
    fp = sum((not a) and p for a, p in zip(actual, predicted))
    fn = sum(a and (not p) for a, p in zip(actual, predicted))
    tn = sum((not a) and (not p) for a, p in zip(actual, predicted))

    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = (
        2 * precision * recall / (precision + recall)
        if precision + recall
        else 0.0
    )

    print("\nFactoryMind AI — Anomaly Detector Evaluation")
    print("-" * 48)
    print(f"Dataset rows:       {len(df)}")
    print(f"Actual anomalies:   {sum(actual)}")
    print(f"Detected anomalies: {sum(predicted)}")
    print(f"True positives:     {tp}")
    print(f"False positives:    {fp}")
    print(f"False negatives:    {fn}")
    print(f"True negatives:     {tn}")
    print(f"Precision:          {precision:.4f}")
    print(f"Recall:             {recall:.4f}")
    print(f"F1 score:           {f1:.4f}")

    print("\nFirst detected anomalies:")
    detected = df.loc[pd.Series(predicted, index=df.index)]

    if detected.empty:
        print("No anomalies detected.")
    else:
        print(
            detected[
                ["timestamp", "metric", "value", "is_anomaly"]
            ].head(10).to_string(index=False)
        )


if __name__ == "__main__":
    main()
