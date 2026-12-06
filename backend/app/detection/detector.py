
import numpy as np
import pandas as pd


def detect_anomalies(
    values: list[float],
    threshold: float = 3.5,
) -> list[dict]:
    """
    Detect outliers using the modified robust Z-score.

    This is a baseline detector, not a failure predictor.
    It does not use the synthetic is_anomaly labels.
    """

    if not values:
        return []

    if threshold <= 0:
        raise ValueError("threshold must be positive")

    series = pd.Series(values, dtype="float64")

    if not np.isfinite(series.to_numpy()).all():
        raise ValueError("values must all be finite numbers")

    median = float(series.median())
    mad = float((series - median).abs().median())

    if mad == 0:
        # A zero MAD means most observations are identical.
        # Flag deviations from the median without dividing by zero.
        scores = np.where(
            series.to_numpy() == median,
            0.0,
            np.inf,
        )
    else:
        scores = (
            0.6745 * (series.to_numpy() - median) / mad
        )

    results = []

    for index, (value, score) in enumerate(
        zip(series.to_numpy(), scores)
    ):
        results.append(
            {
                "index": index,
                "value": float(value),
                "anomaly_score": float(abs(score)),
                "is_anomaly": bool(abs(score) > threshold),
            }
        )

    return results
