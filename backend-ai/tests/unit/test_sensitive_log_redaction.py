"""Tests verifying internal AI endpoints do not leak secrets or raw CV text in logs."""

import logging
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.api.deps import verify_internal_api_key as dep_verify
from app.core.config import Settings
from app.main import app


def test_logs_never_expose_api_key_or_raw_cv_text_and_propagate_correlation_id(caplog):
    api_key_fixture = "super-secret-internal-key-for-log-test-123456"
    raw_cv_marker = "CONFIDENTIAL_CANDIDATE_CV_MARKER_98765"
    correlation_id = "corr-mvp-audit-001"

    test_settings = Settings(
        INTERNAL_API_KEY=api_key_fixture,
        ENV="development",
        LLM_PROVIDER="mock",
    )

    app.dependency_overrides.pop(dep_verify, None)
    client = TestClient(app)

    with (
        caplog.at_level(logging.DEBUG),
        patch("app.api.middleware.internal_auth.get_settings", return_value=test_settings),
    ):
        unauthorized = client.post(
            "/api/v1/cv/analyze-text",
            json={"raw_text": raw_cv_marker, "candidate_id": "c-audit"},
            headers={"X-Internal-API-Key": "wrong-key-value-xyz", "X-Correlation-Id": correlation_id},
        )
        assert unauthorized.status_code == 401
        assert unauthorized.headers.get("X-Correlation-Id") == correlation_id

        authorized = client.post(
            "/api/v1/cv/analyze-text",
            json={"raw_text": raw_cv_marker, "candidate_id": "c-audit"},
            headers={"X-Internal-API-Key": api_key_fixture, "X-Correlation-Id": correlation_id},
        )
        assert authorized.status_code == 200
        assert authorized.headers.get("X-Correlation-Id") == correlation_id

    combined_logs = "\n".join(record.getMessage() for record in caplog.records)
    assert api_key_fixture not in combined_logs
    assert "wrong-key-value-xyz" not in combined_logs
    assert raw_cv_marker not in combined_logs
    assert api_key_fixture not in unauthorized.text
    assert raw_cv_marker not in unauthorized.text


def test_invalid_correlation_id_is_replaced_with_safe_uuid():
    test_settings = Settings(INTERNAL_API_KEY="valid-key-for-cid-test-1234567890", ENV="development")
    client = TestClient(app)

    with patch("app.api.middleware.internal_auth.get_settings", return_value=test_settings):
        res = client.get("/health", headers={"X-Correlation-Id": "bad header value\nwith newline"})

    assert res.status_code == 200
    cid = res.headers.get("X-Correlation-Id")
    assert cid is not None
    assert "\n" not in cid
    assert "bad header" not in cid
