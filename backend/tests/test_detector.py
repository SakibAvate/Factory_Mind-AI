
import pytest

from backend.app.detection.detector import detect_anomalies


def test_detects_extreme_outlier():
    values = [50, 51, 49, 50, 52, 48, 51, 50, 150]

    results = detect_anomalies(values)

    assert results[-1]["is_anomaly"] is True
    assert results[-1]["value"] == 150


def test_normal_values_are_not_flagged():
    values = [50, 51, 49, 50, 52, 48, 51, 50]

    results = detect_anomalies(values)

    assert all(not item["is_anomaly"] for item in results)


def test_identical_values_are_handled():
    results = detect_anomalies([10, 10, 10, 10, 10])

    assert all(not item["is_anomaly"] for item in results)


def test_invalid_threshold_is_rejected():
    with pytest.raises(ValueError):
        detect_anomalies([1, 2, 3], threshold=0)


def test_non_finite_values_are_rejected():
    with pytest.raises(ValueError):
        detect_anomalies([1, 2, float("nan")])


def test_empty_input_returns_empty_results():
    assert detect_anomalies([]) == []
