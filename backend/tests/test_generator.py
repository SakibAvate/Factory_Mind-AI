
import pandas as pd
import pytest

from backend.app.simulation.generate_data import generate_readings


def test_generator_creates_expected_columns():
    df = generate_readings(rows=100, seed=42)

    expected = {
        "entity_id",
        "timestamp",
        "metric",
        "value",
        "unit",
        "is_anomaly",
    }

    assert set(df.columns) == expected
    assert len(df) == 100


def test_generator_injects_anomalies():
    df = generate_readings(rows=1000, seed=42)

    assert df["is_anomaly"].sum() == 10
    assert df["value"].notna().all()


def test_generator_is_reproducible():
    first = generate_readings(rows=100, seed=42)
    second = generate_readings(rows=100, seed=42)

    pd.testing.assert_frame_equal(first, second)


def test_too_few_rows_are_rejected():
    with pytest.raises(ValueError):
        generate_readings(rows=5)
