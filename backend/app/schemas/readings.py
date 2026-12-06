
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class SensorReading(BaseModel):
    """One timestamped measurement from a monitored entity."""

    model_config = ConfigDict(extra="forbid")

    entity_id: str = Field(min_length=1, max_length=100)
    timestamp: datetime
    metric: str = Field(min_length=1, max_length=100)
    value: float
    unit: str = Field(min_length=1, max_length=30)
    is_anomaly: bool = False
