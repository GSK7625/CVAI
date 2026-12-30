"""Contract tests for internal Evidence AI server error responses via FastAPI TestClient."""

import base64
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lightweight_cv"))
import server


TEST_API_KEY = "test-evidence-internal-api-key-1234567890"


class _DummyReviewer:
    def review(self, sample):
        return {"status": "ready", "score": 100, "assessments": []}


class ServerErrorContractTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(server.app)
        server.app.state.key = TEST_API_KEY
        server.app.state.reviewer = _DummyReviewer()
        server.app.state.busy = False

    def test_health_is_public_and_returns_ok(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), {"status": "ok"})

    def test_missing_or_wrong_api_key_returns_401_without_leaking_key(self):
        for headers in [{}, {"X-Internal-API-Key": "wrong-key"}]:
            res = self.client.post(
                "/extract-pdf",
                json={"pdf_base64": base64.b64encode(b"%PDF-1.4 test").decode()},
                headers=headers,
            )
            self.assertEqual(res.status_code, 401)
            self.assertNotIn(TEST_API_KEY, res.text)

    def test_extract_pdf_invalid_base64_and_oversized_payload_return_422(self):
        bad_b64 = self.client.post(
            "/extract-pdf",
            json={"pdf_base64": "not!!!valid-base64"},
            headers={"X-Internal-API-Key": TEST_API_KEY},
        )
        self.assertEqual(bad_b64.status_code, 422)

        oversized = base64.b64encode(b"%PDF-1.4" + (b"x" * (5 * 1024 * 1024))).decode()
        too_big = self.client.post(
            "/extract-pdf",
            json={"pdf_base64": oversized},
            headers={"X-Internal-API-Key": TEST_API_KEY},
        )
        self.assertEqual(too_big.status_code, 422)

    def test_extract_pdf_worker_failure_returns_503(self):
        payload = base64.b64encode(b"%PDF-1.4\nhello").decode()
        with patch.object(server, "run_pdf_worker", side_effect=RuntimeError("PDF reader unavailable")):
            res = self.client.post(
                "/extract-pdf",
                json={"pdf_base64": payload},
                headers={"X-Internal-API-Key": TEST_API_KEY},
            )
        self.assertEqual(res.status_code, 503)
        self.assertNotIn(TEST_API_KEY, res.text)

    def test_review_unparseable_jd_returns_422_and_busy_returns_429(self):
        server.app.state.busy = True
        busy_res = self.client.post(
            "/review",
            json={"cv_text": "Python dev", "jd_text": "Python required."},
            headers={"X-Internal-API-Key": TEST_API_KEY},
        )
        self.assertEqual(busy_res.status_code, 429)

        server.app.state.busy = False
        unparseable = self.client.post(
            "/review",
            json={"cv_text": "Python dev", "jd_text": "   "},
            headers={"X-Internal-API-Key": TEST_API_KEY},
        )
        self.assertEqual(unparseable.status_code, 422)
        self.assertNotIn(TEST_API_KEY, unparseable.text)


if __name__ == "__main__":
    unittest.main()
