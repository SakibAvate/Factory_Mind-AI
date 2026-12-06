
from unittest.mock import MagicMock

from backend.app.detection.service import analyze_reading
from backend.app.schemas.readings import SensorReading


def make_reading(value: float = 72.5) -> SensorReading:
    return SensorReading(
        entity_id="machine_service_test",
        timestamp="2026-10-15T12:00:00Z",
        metric="temperature",
        value=value,
        unit="celsius",
    )


def test_insufficient_history_withholds_prediction():
    db = MagicMock()
    db.scalars.return_value.all.return_value = [50.0] * 5

    result = analyze_reading(db, make_reading())

    assert result["status"] == "insufficient_history"
    assert result["is_anomaly"] is None
    assert result["anomaly_score"] is None
    assert result["history_count"] == 5


def test_anomalous_reading_is_detected():
    db = MagicMock()
    db.scalars.return_value.all.return_value = [
        50.0, 51.0, 49.0, 50.0, 52.0,
        48.0, 51.0, 50.0, 49.0, 52.0,
    ]

    result = analyze_reading(db, make_reading(value=150.0))

    assert result["status"] == "evaluated"
    assert result["is_anomaly"] is True
    assert result["history_count"] == 10


def test_normal_reading_is_not_flagged():
    db = MagicMock()
    db.scalars.return_value.all.return_value = [
        50.0, 51.0, 49.0, 50.0, 52.0,
        48.0, 51.0, 50.0, 49.0, 52.0,
    ]

    result = analyze_reading(db, make_reading(value=50.5))

    assert result["status"] == "evaluated"
    assert result["is_anomaly"] is False
