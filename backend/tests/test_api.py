
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from backend.app.main import app


def test_api_and_database_health():
    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "database": "connected",
    }


def test_create_and_retrieve_reading():
    payload = {
        "entity_id": "test_machine_stage3",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "metric": "temperature",
        "value": 72.5,
        "unit": "celsius",
        "is_anomaly": False,
    }

    with TestClient(app) as client:
        create_response = client.post(
            "/api/v1/readings",
            json=payload,
        )

        assert create_response.status_code == 201
        created = create_response.json()
        assert created["reading"]["id"] > 0
        assert created["reading"]["entity_id"] == payload["entity_id"]
        assert created["reading"]["value"] == 72.5

        read_response = client.get(
            "/api/v1/readings",
            params={"entity_id": "test_machine_stage3"},
        )

        assert read_response.status_code == 200
        records = read_response.json()
        assert any(
            record["id"] == created["reading"]["id"]
            for record in records
        )


def test_invalid_reading_is_rejected():
    payload = {
        "entity_id": "test_machine_stage3",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "metric": "temperature",
        "value": 72.5,
        "unit": "celsius",
        "unexpected_field": "should fail",
    }

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/readings",
            json=payload,
        )

    assert response.status_code == 422


def test_readings_limit_validation():
    with TestClient(app) as client:
        response = client.get(
            "/api/v1/readings",
            params={"limit": 0},
        )

    assert response.status_code == 422
