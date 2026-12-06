
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class AnomalyEventResponse(BaseModel):
    """API representation of a persisted anomaly event."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    sensor_reading_id: int
    entity_id: str
    timestamp: datetime
    metric: str
    value: float
    unit: str
    anomaly_score: float
    history_count: int
    created_at: datetime
