
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from backend.app.database import SessionLocal
from backend.app.main import app
from backend.app.models import SensorReadingRecord
from uuid import uuid4


def test_new_machine_returns_insufficient_history():
    entity_id = f"api_detection_new_machine_{uuid4().hex}"

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/readings",
            json={
                "entity_id": entity_id,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "metric": "temperature",
                "value": 70.0,
                "unit": "celsius",
                "is_anomaly": False,
            },
        )

    assert response.status_code == 201

    result = response.json()
    assert result["reading"]["entity_id"] == entity_id
    assert result["detection_status"] == "insufficient_history"
    assert result["detected_anomaly"] is None
    assert result["anomaly_score"] is None
    assert result["history_count"] == 0


def test_api_detects_anomaly_after_sufficient_history():
    entity_id = f"api_detection_outlier_machine_{uuid4().hex}"
    now = datetime.now(timezone.utc)

    # Insert isolated historical test data directly into the database.
    # Use a unique entity so unrelated readings cannot affect this test.
    with SessionLocal() as db:
        for index, value in enumerate(
            [50.0, 51.0, 49.0, 50.0, 52.0,
             48.0, 51.0, 50.0, 49.0, 52.0]
        ):
            db.add(
                SensorReadingRecord(
                    entity_id=entity_id,
                    timestamp=now - timedelta(minutes=10 - index),
                    metric="temperature",
                    value=value,
                    unit="celsius",
                    is_anomaly=False,
                )
            )
        db.commit()

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/readings",
            json={
                "entity_id": entity_id,
                "timestamp": now.isoformat(),
                "metric": "temperature",
                "value": 150.0,
                "unit": "celsius",
                "is_anomaly": False,
            },
        )

    assert response.status_code == 201

    result = response.json()
    assert result["detection_status"] == "evaluated"
    assert result["detected_anomaly"] is True
    assert result["history_count"] == 10
    assert result["reading"]["value"] == 150.0


def test_submitted_anomaly_flag_does_not_control_prediction():
    entity_id = f"api_detection_untrusted_flag_{uuid4().hex}"

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/readings",
            json={
                "entity_id": entity_id,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "metric": "temperature",
                "value": 70.0,
                "unit": "celsius",
                "is_anomaly": True,
            },
        )

    assert response.status_code == 201
    result = response.json()

    # With no historical data, the model cannot make a prediction.
    assert result["detection_status"] == "insufficient_history"
    assert result["detected_anomaly"] is None
