"""Unit tests for MVP matching edge cases and Vietnamese skill normalization."""

from app.contracts.cv import StructuredCv
from app.contracts.job import StructuredJob
from app.domain.matching.skill_match import calculate_skill_match


def test_empty_required_and_preferred_skills_yields_neutral_score():
    result = calculate_skill_match(
        candidate_skills=["Python", "SQL"],
        required_skills=[],
        preferred_skills=[],
    )
    assert result.skill_score == 100.0
    assert result.matched_required_skills == []
    assert result.missing_required_skills == []


def test_empty_candidate_skills_against_required_skills_reports_all_missing():
    result = calculate_skill_match(
        candidate_skills=[],
        required_skills=["Python", "PostgreSQL", "Docker"],
    )
    assert result.skill_score == 0.0
    assert result.matched_required_count == 0
    assert result.total_required_count == 3
    assert result.missing_required_skills == ["Python", "PostgreSQL", "Docker"]


def test_case_whitespace_and_alias_normalization_deduplicates_skills():
    result = calculate_skill_match(
        candidate_skills=["  react.js ", "POSTGRES", "python"],
        required_skills=["React", "react", "PostgreSQL", "Docker"],
        preferred_skills=["Python", "React"],  # React overlaps required and must be dropped from preferred
    )
    assert result.matched_required_count == 2
    assert result.total_required_count == 3
    assert "Docker" in result.missing_required_skills
    assert "Python" in result.matched_preferred_skills


def test_sparse_job_and_cv_contracts_construct_safely():
    empty_cv = StructuredCv()
    sparse_job = StructuredJob(title="Generalist Role")
    result = calculate_skill_match(
        candidate_skills=empty_cv.skills,
        required_skills=sparse_job.required_skills,
        preferred_skills=sparse_job.preferred_skills,
    )
    assert result.matched_skills == []
    assert result.missing_skills == []


def test_vietnamese_diacriticless_and_mixed_case_skill_matching():
    result = calculate_skill_match(
        candidate_skills=["phan tich du lieu", "SQL"],
        required_skills=["phan tich du lieu", "SQL", "Machine Learning"],
    )
    assert result.matched_required_count == 2
    assert result.total_required_count == 3
    assert result.missing_required_skills == ["Machine Learning"]
    assert round(result.skill_score, 2) == 66.67
