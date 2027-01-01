/**
 * @file jobSuggestionsMapper.ts
 * @description Pure mapper functions converting /api/candidate/jobs/suggestions DTOs into UI models.
 */

import type {
  ApiJobSuggestion,
  ApiPaged,
  JobSuggestion,
  JobSuggestionsResult,
} from "../types/index.ts";

export function toSalaryMillions(vnd: number): number {
  return Math.round((vnd / 1_000_000) * 10) / 10;
}

function normalizeSkills(skills: readonly string[] | null | undefined): string[] {
  if (!Array.isArray(skills)) return [];
  return skills
    .map((skill) => (typeof skill === "string" ? skill.trim() : ""))
    .filter((skill) => skill.length > 0);
}

function normalizeSalary(
  amount: number | null | undefined,
  currency: string | null | undefined,
): number | null {
  if (amount == null || !Number.isFinite(amount)) return null;
  const normalizedCurrency = (currency ?? "VND").trim().toUpperCase();
  return normalizedCurrency === "VND" ? toSalaryMillions(amount) : amount;
}

function normalizeMatchScore(score: number | null | undefined): number | null {
  if (score == null || !Number.isFinite(score)) return null;
  return Math.min(100, Math.max(0, Math.round(score)));
}

export function mapApiJobSuggestion(raw: ApiJobSuggestion): JobSuggestion {
  return {
    jobId: raw.jobId,
    companyId: raw.companyId,
    companyName: raw.companyName?.trim() || "Doanh nghiệp",
    companyLogo: raw.companyLogoUrl?.trim() || undefined,
    title: raw.title,
    categoryName: raw.categoryName?.trim() || undefined,
    levelName: raw.levelName?.trim() || undefined,
    location: raw.locationName?.trim() || "Toàn quốc",
    salaryMin: normalizeSalary(raw.salaryMin, raw.salaryCurrency),
    salaryMax: normalizeSalary(raw.salaryMax, raw.salaryCurrency),
    deadline: raw.deadline ?? undefined,
    matchScore: normalizeMatchScore(raw.matchScore),
    matchExplanation: raw.matchExplanation?.trim() ?? "",
    matchedSkills: normalizeSkills(raw.matchedSkills),
    missingSkills: normalizeSkills(raw.missingSkills),
  };
}

export function mapApiJobSuggestionsPage(
  res: ApiPaged<ApiJobSuggestion>,
): JobSuggestionsResult {
  return {
    items: (res.items ?? []).map(mapApiJobSuggestion),
    total: res.totalCount,
    page: res.pageIndex,
    pageSize: res.pageSize,
    totalPages: res.totalPages,
    hasPreviousPage: res.hasPreviousPage,
    hasNextPage: res.hasNextPage,
  };
}
