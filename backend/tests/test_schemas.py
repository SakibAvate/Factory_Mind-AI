
from datetime import datetime, timezone

import pytest
from pydantic import ValidationError

from backend.app.schemas.events import (
    EvidenceItem,
    FactoryMindEvent,
)
from backend.app.schemas.readings import SensorReading


def test_valid_event():
    event = FactoryMindEvent(
        domain="machine_health",
        entity_id="machine_01",
        event_type="anomaly_detected",
        severity="high",
        evidence=[
            EvidenceItem(
                metric="temperature",
                observed_value=85.2,
                unit="celsius",
            )
        ],
        anomaly_score=0.94,
    )

    assert event.entity_id == "machine_01"
    assert event.severity == "high"
    assert event.anomaly_score == 0.94


def test_anomaly_score_out_of_range_is_rejected():
    with pytest.raises(ValidationError):
        FactoryMindEvent(
            domain="machine_health",
            entity_id="machine_01",
            event_type="anomaly_detected",
            severity="high",
            anomaly_score=1.5,
        )


def test_invalid_severity_is_rejected():
    with pytest.raises(ValidationError):
        FactoryMindEvent(
            domain="machine_health",
            entity_id="machine_01",
            event_type="anomaly_detected",
            severity="extreme",
        )


def test_valid_sensor_reading():
    reading = SensorReading(
        entity_id="machine_01",
        timestamp=datetime.now(timezone.utc),
        metric="temperature",
        value=85.2,
        unit="celsius",
    )

    assert reading.metric == "temperature"
    assert reading.is_anomaly is False
