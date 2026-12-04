"""Edge-case tests for jd-evidence-v2.1 parsing and review rules."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lightweight_cv"))
from evidence_features import requirement_spec
from jd_parser_v2 import prepare_jd
from jd_review import review_with_diagnostics


class _StubReviewer:
    def __init__(self, labels=None):
        self.labels = labels or {}

    def review(self, sample):
        assessments = []
        for req in sample["requirements"]:
            spec = requirement_spec(req["text"])
            label = self.labels.get(spec.get("skill", spec.get("role")), "met")
            assessments.append({
                "id": req["id"],
                "status": label or "met",
                "evidence_signals": {
                    "contexts": [],
                    "review_reasons": [] if label else ["unresolved_skill_context"],
                },
            })
        return {"status": "ready", "score": 100, "assessments": assessments}


class EvidenceMvpEdgeCasesTests(unittest.TestCase):
    def test_vietnamese_approximate_duration_requires_exact_evidence_or_review(self):
        jd = "Kinh nghiệm khoảng 6 tháng làm việc ở vị trí backend developer."
        parsed = prepare_jd(jd, "Backend Developer")
        self.assertEqual(parsed["status"], "ready")
        duration_items = [c for c in parsed["criteria"] if c.get("duration")]
        self.assertEqual(len(duration_items), 1)
        self.assertEqual(duration_items[0]["duration"]["relation"], "approximate")
        self.assertEqual(duration_items[0]["duration"]["months"], 6)

        ambiguous = review_with_diagnostics(
            _StubReviewer(),
            {"cv_text": "Worked on backend tasks during university.", "jd_text": jd},
        )
        self.assertIsNone(ambiguous["score"])
        self.assertEqual(ambiguous["assessments"][0]["status"], "needs_review")

    def test_vietnamese_optional_and_negated_requirements_do_not_penalize(self):
        jd = "Yêu cầu bắt buộc: Python.\nKhông yêu cầu Kubernetes.\nKhông bắt buộc Airflow."
        parsed = prepare_jd(jd)
        subjects = {c["subject"] for c in parsed["criteria"]}
        self.assertIn("Python", subjects)
        self.assertNotIn("Kubernetes", subjects)
        self.assertNotIn("Airflow", subjects)

    def test_and_group_scores_lowest_alternative(self):
        result = review_with_diagnostics(
            _StubReviewer({"Python": "met", "SQL": "not_evidenced"}),
            {"cv_text": "Skills: Python", "jd_text": "Python and SQL required."},
        )
        self.assertEqual(result["score"], 50)

    def test_or_group_accepts_met_alternative_over_unmet(self):
        result = review_with_diagnostics(
            _StubReviewer({"Python": "not_evidenced", "Java": "met"}),
            {"cv_text": "Skills: Java", "jd_text": "Python or Java required."},
        )
        self.assertEqual(result["score"], 100)

    def test_unresolved_soft_skill_keeps_total_score_null(self):
        result = review_with_diagnostics(
            _StubReviewer(),
            {"cv_text": "Skills: Python", "jd_text": "Python required and strong leadership mandatory."},
        )
        self.assertIsNone(result["score"])
        self.assertEqual(result["jd_profile"]["status"], "needs_review")


if __name__ == "__main__":
    unittest.main()
