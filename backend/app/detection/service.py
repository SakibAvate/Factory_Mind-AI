
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.detection.detector import detect_anomalies
from backend.app.models import SensorReadingRecord
from backend.app.schemas.readings import SensorReading


WINDOW_SIZE = 50
MIN_HISTORY = 10
ANOMALY_THRESHOLD = 3.5


def analyze_reading(
    db: Session,
    reading: SensorReading,
) -> dict:
    """
    Compare a new reading with recent historical readings
    for the same entity and metric.

    A prediction is withheld until sufficient history exists.
    The incoming is_anomaly field is not used as model input.
    """

    statement = (
        select(SensorReadingRecord.value)
        .where(
            SensorReadingRecord.entity_id == reading.entity_id,
            SensorReadingRecord.metric == reading.metric,
        )
        .order_by(
            SensorReadingRecord.timestamp.desc(),
            SensorReadingRecord.id.desc(),
        )
        .limit(WINDOW_SIZE)
    )

    history = list(db.scalars(statement).all())

    if len(history) < MIN_HISTORY:
        return {
            "status": "insufficient_history",
            "is_anomaly": None,
            "anomaly_score": None,
            "history_count": len(history),
        }

    # Include the new observation in the comparison.
    # Its submitted is_anomaly flag is deliberately ignored.
    values = history + [reading.value]

    results = detect_anomalies(
        values,
        threshold=ANOMALY_THRESHOLD,
    )

    prediction = results[-1]

    return {
        "status": "evaluated",
        "is_anomaly": prediction["is_anomaly"],
        "anomaly_score": prediction["anomaly_score"],
        "history_count": len(history),
    }
