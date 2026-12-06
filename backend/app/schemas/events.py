
from datetime import datetime, timezone
from typing import Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, ConfigDict, Field


class EvidenceItem(BaseModel):
    """A measurable fact supporting an event."""

    model_config = ConfigDict(extra="forbid")

    metric: str = Field(min_length=1, max_length=100)
    observed_value: float
    unit: str = Field(min_length=1, max_length=30)


class FactoryMindEvent(BaseModel):
    """Common event format shared by all FactoryMind AI modules."""

    model_config = ConfigDict(extra="forbid")

    event_id: UUID = Field(default_factory=uuid4)
    domain: str = Field(min_length=1, max_length=100)
    entity_id: str = Field(min_length=1, max_length=100)

    event_type: Literal[
        "anomaly_detected",
        "failure_predicted",
        "health_warning",
        "information"
    ]

    severity: Literal["low", "medium", "high", "critical"]

    timestamp: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc)
    )

    evidence: list[EvidenceItem] = Field(default_factory=list)
    anomaly_score: float | None = Field(default=None, ge=0, le=1)
    description: str = Field(default="", max_length=2000)
