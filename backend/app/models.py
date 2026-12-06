
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.database import Base


class SensorReadingRecord(Base):
    """Persisted sensor measurement."""

    __tablename__ = "sensor_readings"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, index=True
    )
    entity_id: Mapped[str] = mapped_column(
        String(100), index=True, nullable=False
    )
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), index=True, nullable=False
    )
    metric: Mapped[str] = mapped_column(
        String(100), nullable=False
    )
    value: Mapped[float] = mapped_column(
        Float, nullable=False
    )
    unit: Mapped[str] = mapped_column(
        String(30), nullable=False
    )
    is_anomaly: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


class AnomalyEvent(Base):
    """Persisted record of a detected anomaly."""

    __tablename__ = "anomaly_events"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, index=True
    )
    sensor_reading_id: Mapped[int] = mapped_column(
        ForeignKey("sensor_readings.id"),
        index=True,
        nullable=False,
    )
    entity_id: Mapped[str] = mapped_column(
        String(100), index=True, nullable=False
    )
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), index=True, nullable=False
    )
    metric: Mapped[str] = mapped_column(
        String(100), nullable=False
    )
    value: Mapped[float] = mapped_column(
        Float, nullable=False
    )
    unit: Mapped[str] = mapped_column(
        String(30), nullable=False
    )
    anomaly_score: Mapped[float] = mapped_column(
        Float, nullable=False
    )
    history_count: Mapped[int] = mapped_column(
        Integer, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
