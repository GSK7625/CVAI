"""Contract tests for internal Evidence AI server error responses."""

import asyncio
import base64
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException
from pydantic import ValidationError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lightweight_cv"))
import server


TEST_API_KEY = "test-evidence-internal-api-key-1234567890"


class _DummyReviewer:
    def review(self, sample):
        return {"status": "ready", "score": 100, "assessments": []}


class ServerErrorContractTests(unittest.TestCase):
    def setUp(self):
        server.app.state.key = TEST_API_KEY
        server.app.state.reviewer = _DummyReviewer()
        server.app.state.busy = False

    def test_health_is_public_and_returns_ok(self):
        res = asyncio.run(server.health())
        self.assertEqual(res, {"status": "ok"})

    def test_missing_or_wrong_api_key_returns_401_without_leaking_key(self):
        body = server.PDFTextRequest(pdf_base64=base64.b64encode(b"%PDF-1.4 test").decode())
        for key in ["", "wrong-key"]:
            with self.assertRaises(HTTPException) as ctx:
                asyncio.run(server.extract_pdf(body, x_internal_api_key=key))
            self.assertEqual(ctx.exception.status_code, 401)
            self.assertNotIn(TEST_API_KEY, str(ctx.exception.detail))

    def test_extract_pdf_invalid_base64_and_oversized_payload_return_422(self):
        bad_body = server.PDFTextRequest(pdf_base64="not!!!valid-base64")
        with self.assertRaises(HTTPException) as bad_ctx:
            asyncio.run(server.extract_pdf(bad_body, x_internal_api_key=TEST_API_KEY))
        self.assertEqual(bad_ctx.exception.status_code, 422)

        # Oversized base64 string (>5 MB) is rejected at request schema validation (FastAPI HTTP 422)
        oversized = base64.b64encode(b"%PDF-1.4" + (b"x" * (5 * 1024 * 1024))).decode()
        with self.assertRaises(ValidationError):
            server.PDFTextRequest(pdf_base64=oversized)

        # Handler also rejects decoded payload exceeding 5 MB if validation limit is bypassed
        big_body = server.PDFTextRequest.model_construct(pdf_base64=oversized)
        with self.assertRaises(HTTPException) as big_ctx:
            asyncio.run(server.extract_pdf(big_body, x_internal_api_key=TEST_API_KEY))
        self.assertEqual(big_ctx.exception.status_code, 422)

    def test_extract_pdf_worker_failure_returns_503(self):
        body = server.PDFTextRequest(pdf_base64=base64.b64encode(b"%PDF-1.4\nhello").decode())
        with patch.object(server, "run_pdf_worker", side_effect=RuntimeError("PDF reader unavailable")):
            with self.assertRaises(HTTPException) as ctx:
                asyncio.run(server.extract_pdf(body, x_internal_api_key=TEST_API_KEY))
        self.assertEqual(ctx.exception.status_code, 503)
        self.assertNotIn(TEST_API_KEY, str(ctx.exception.detail))

    def test_review_unparseable_jd_returns_422_and_busy_returns_429(self):
        req = server.Request(cv_text="Python dev", jd_text="Python required.")
        server.app.state.busy = True
        with self.assertRaises(HTTPException) as busy_ctx:
            asyncio.run(server.review(req, x_internal_api_key=TEST_API_KEY))
        self.assertEqual(busy_ctx.exception.status_code, 429)

        server.app.state.busy = False
        unparseable_req = server.Request(cv_text="Python dev", jd_text="   ")
        with self.assertRaises(HTTPException) as unp_ctx:
            asyncio.run(server.review(unparseable_req, x_internal_api_key=TEST_API_KEY))
        self.assertEqual(unp_ctx.exception.status_code, 422)
        self.assertNotIn(TEST_API_KEY, str(unp_ctx.exception.detail))


if __name__ == "__main__":
    unittest.main()
