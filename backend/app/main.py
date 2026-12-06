
from contextlib import asynccontextmanager
from datetime import timezone

from fastapi import Depends, FastAPI, HTTPException, Query
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from backend.app.database import Base, engine, get_db
from backend.app.models import AnomalyEvent, SensorReadingRecord
from backend.app.schemas.anomalies import AnomalyEventResponse
from backend.app.schemas.readings import SensorReading
from backend.app.schemas.responses import (
    ReadingIngestionResponse,
    SensorReadingResponse,
)
from backend.app.detection.service import analyze_reading
from backend.app.health.service import get_machine_health


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Development bootstrap: create missing tables.
    # Use Alembic migrations for production schema changes.
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="FactoryMind AI API",
    version="0.1.0",
    description="Monitoring data ingestion and retrieval API.",
    lifespan=lifespan,
)


@app.get("/health")
def health():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "status": "ok",
            "database": "connected",
        }

    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=503,
            detail="Database unavailable",
        ) from exc


@app.post(
    "/api/v1/readings",
    response_model=ReadingIngestionResponse,
    status_code=201,
)
def create_reading(
    reading: SensorReading,
    db: Session = Depends(get_db),
):
    values = reading.model_dump()

    # Normalize naive timestamps to UTC.
    if values["timestamp"].tzinfo is None:
        values["timestamp"] = values["timestamp"].replace(
            tzinfo=timezone.utc
        )

    try:
        # Analyze against existing history before saving this reading.
        detection = analyze_reading(db, reading)

        # Preserve None when the detector has insufficient history.
        detected_anomaly = detection["is_anomaly"]

        # The database column is Boolean, so persist False when
        # the detector cannot make a prediction yet.
        # Never trust the anomaly flag submitted by the client.
        values["is_anomaly"] = detected_anomaly is True

        # Persist every reading, including anomalous readings.
        record = SensorReadingRecord(**values)
        db.add(record)

        # Obtain the reading ID before creating its anomaly event.
        db.flush()

        # Persist an event only for a confirmed anomaly.
        if detected_anomaly is True:
            score = detection["anomaly_score"]

            event = AnomalyEvent(
                sensor_reading_id=record.id,
                entity_id=record.entity_id,
                timestamp=record.timestamp,
                metric=record.metric,
                value=record.value,
                unit=record.unit,
                anomaly_score=(
                    float(score) if score is not None else 0.0
                ),
                history_count=int(detection["history_count"]),
            )
            db.add(event)

        # Save the reading and event atomically.
        db.commit()
        db.refresh(record)

        return {
            "reading": record,
            "detection_status": detection["status"],
            "detected_anomaly": detected_anomaly,
            "anomaly_score": detection["anomaly_score"],
            "history_count": detection["history_count"],
        }

    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not save or analyze sensor reading",
        ) from exc


@app.get(
    "/api/v1/readings",
    response_model=list[SensorReadingResponse],
)
def list_readings(
    entity_id: str | None = Query(
        default=None,
        max_length=100,
    ),
    limit: int = Query(
        default=100,
        ge=1,
        le=1000,
    ),
    db: Session = Depends(get_db),
):
    statement = select(SensorReadingRecord)

    if entity_id:
        statement = statement.where(
            SensorReadingRecord.entity_id == entity_id
        )

    statement = statement.order_by(
        SensorReadingRecord.timestamp.desc(),
        SensorReadingRecord.id.desc(),
    ).limit(limit)

    return list(db.scalars(statement).all())


@app.get(
    "/api/v1/anomalies",
    response_model=list[AnomalyEventResponse],
)
def list_anomalies(
    entity_id: str | None = Query(
        default=None,
        max_length=100,
    ),
    limit: int = Query(
        default=100,
        ge=1,
        le=1000,
    ),
    db: Session = Depends(get_db),
):
    """Retrieve persisted anomaly events, newest first."""

    statement = select(AnomalyEvent)

    if entity_id:
        statement = statement.where(
            AnomalyEvent.entity_id == entity_id
        )

    statement = statement.order_by(
        AnomalyEvent.timestamp.desc(),
        AnomalyEvent.id.desc(),
    ).limit(limit)

    return list(db.scalars(statement).all())


@app.get(
    "/api/v1/anomalies/{anomaly_id}",
    response_model=AnomalyEventResponse,
)
def get_anomaly(
    anomaly_id: int,
    db: Session = Depends(get_db),
):
    """Retrieve one confirmed anomaly event for investigation."""
    event = db.get(AnomalyEvent, anomaly_id)
    if event is None:
        raise HTTPException(
            status_code=404,
            detail="Anomaly event not found",
        )
    return event


@app.get("/api/v1/machines/{entity_id}/health")
def machine_health(
    entity_id: str,
    db: Session = Depends(get_db),
):
    return get_machine_health(db, entity_id)
