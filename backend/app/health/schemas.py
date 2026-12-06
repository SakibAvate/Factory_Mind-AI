
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


MachineHealthStatus = Literal[
    "healthy",
    "warning",
    "critical",
    "unknown",
]


class MachineHealthResponse(BaseModel):
    """Current health assessment for one machine."""

    model_config = ConfigDict(from_attributes=True)

    entity_id: str
    status: MachineHealthStatus
    message: str
    latest_reading_at: datetime | None
    readings_count: int
    anomalies_last_hour: int
    assessed_at: datetime
