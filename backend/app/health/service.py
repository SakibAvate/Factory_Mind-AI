
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.models import AnomalyEvent, SensorReadingRecord
from backend.app.health.schemas import MachineHealthResponse


STALE_AFTER_MINUTES = 15
ANOMALY_WINDOW_MINUTES = 60
CRITICAL_ANOMALY_COUNT = 3


def get_machine_health(
    db: Session,
    entity_id: str,
) -> MachineHealthResponse:
    """Calculate a rule-based health assessment for one machine."""

    now = datetime.now(timezone.utc)
    stale_cutoff = now - timedelta(
        minutes=STALE_AFTER_MINUTES
    )
    anomaly_cutoff = now - timedelta(
        minutes=ANOMALY_WINDOW_MINUTES
    )

    # Find the latest sensor reading for this machine.
    latest_reading = db.scalar(
        select(SensorReadingRecord)
        .where(SensorReadingRecord.entity_id == entity_id)
        .order_by(
            SensorReadingRecord.timestamp.desc(),
            SensorReadingRecord.id.desc(),
        )
        .limit(1)
    )

    # Count confirmed anomaly events from the last hour.
    anomalies_last_hour = db.scalar(
        select(func.count(AnomalyEvent.id)).where(
            AnomalyEvent.entity_id == entity_id,
            AnomalyEvent.timestamp >= anomaly_cutoff,
            AnomalyEvent.timestamp <= now,
        )
    ) or 0

    # Count readings received during the last hour.
    readings_count = db.scalar(
        select(func.count(SensorReadingRecord.id)).where(
            SensorReadingRecord.entity_id == entity_id,
            SensorReadingRecord.timestamp >= anomaly_cutoff,
            SensorReadingRecord.timestamp <= now,
        )
    ) or 0

    # Missing or stale readings mean the machine cannot
    # be assessed reliably.
    if latest_reading is None:
        status = "unknown"
        message = "No sensor readings are available."

    else:
        latest_timestamp = latest_reading.timestamp

        # Some database drivers may return naive datetimes.
        if latest_timestamp.tzinfo is None:
            latest_timestamp = latest_timestamp.replace(
                tzinfo=timezone.utc
            )

        if latest_timestamp < stale_cutoff:
            status = "unknown"
            message = (
                "The latest sensor reading is stale. "
                "Check the sensor connection."
            )

        elif anomalies_last_hour >= CRITICAL_ANOMALY_COUNT:
            status = "critical"
            message = (
                "Three or more anomalies were detected "
                "in the last hour. Inspect the machine promptly."
            )

        elif anomalies_last_hour > 0:
            status = "warning"
            message = (
                "Recent anomalies require investigation."
            )

        else:
            status = "healthy"
            message = (
                "Recent readings are available and no "
                "anomaly events were recorded in the last hour."
            )

    return MachineHealthResponse(
        entity_id=entity_id,
        status=status,
        message=message,
        latest_reading_at=(
            latest_reading.timestamp
            if latest_reading is not None
            else None
        ),
        readings_count=int(readings_count),
        anomalies_last_hour=int(anomalies_last_hour),
        assessed_at=now,
    )
