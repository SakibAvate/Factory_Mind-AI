
import argparse
from pathlib import Path

import numpy as np
import pandas as pd


def generate_readings(
    rows: int = 1000,
    seed: int = 42,
) -> pd.DataFrame:
    """Generate reproducible temperature readings and labeled anomalies."""

    if rows < 10:
        raise ValueError("rows must be at least 10")

    rng = np.random.default_rng(seed)

    timestamps = pd.date_range(
        start="2026-01-01",
        periods=rows,
        freq="min",
        tz="UTC",
    )

    temperature = (
        60
        + 2 * np.sin(np.arange(rows) / 50)
        + rng.normal(0, 1.2, rows)
    )

    is_anomaly = np.zeros(rows, dtype=bool)

    # Inject a small, reproducible set of abnormal readings.
    anomaly_count = max(1, rows // 100)
    anomaly_indices = rng.choice(
        rows,
        size=anomaly_count,
        replace=False,
    )

    temperature[anomaly_indices] += rng.choice(
        [-12.0, 15.0],
        size=anomaly_count,
    )

    is_anomaly[anomaly_indices] = True

    return pd.DataFrame(
        {
            "entity_id": "machine_01",
            "timestamp": timestamps,
            "metric": "temperature",
            "value": np.round(temperature, 3),
            "unit": "celsius",
            "is_anomaly": is_anomaly,
        }
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate FactoryMind AI synthetic readings."
    )

    parser.add_argument("--rows", type=int, default=1000)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--output",
        default="data/synthetic/readings.csv",
    )

    args = parser.parse_args()

    df = generate_readings(rows=args.rows, seed=args.seed)

    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(output_path, index=False)

    print(f"Generated {len(df)} readings.")
    print(f"Injected anomalies: {int(df['is_anomaly'].sum())}")
    print(f"Saved to: {output_path.resolve()}")


if __name__ == "__main__":
    main()
