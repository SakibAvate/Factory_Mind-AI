from datetime import datetime, timezone

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.database import SessionLocal
from backend.app.models import AnomalyEvent, SensorReadingRecord


def test_get_anomaly_detail_and_not_found():
    with SessionLocal() as db:
        reading = SensorReadingRecord(
            entity_id="phase3_investigation_test",
            timestamp=datetime.now(timezone.utc),
            metric="temperature",
            value=145.0,
            unit="celsius",
            is_anomaly=True,
        )
        db.add(reading)
        db.flush()
        event = AnomalyEvent(
            sensor_reading_id=reading.id,
            entity_id=reading.entity_id,
            timestamp=reading.timestamp,
            metric=reading.metric,
            value=reading.value,
            unit=reading.unit,
            anomaly_score=8.7,
            history_count=20,
        )
        db.add(event)
        db.commit()
        event_id = event.id

    with TestClient(app) as client:
        response = client.get(f"/api/v1/anomalies/{event_id}")
        missing = client.get("/api/v1/anomalies/2147483647")

    assert response.status_code == 200
    assert response.json()["id"] == event_id
    assert response.json()["entity_id"] == "phase3_investigation_test"
    assert response.json()["history_count"] == 20
    assert missing.status_code == 404
