
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class SensorReadingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    entity_id: str
    timestamp: datetime
    metric: str
    value: float
    unit: str
    is_anomaly: bool


class ReadingIngestionResponse(BaseModel):
    """Sensor reading plus the result of the anomaly analysis."""

    reading: SensorReadingResponse
    detection_status: str
    detected_anomaly: bool | None
    anomaly_score: float | None
    history_count: int
