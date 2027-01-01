import assert from "node:assert/strict";
import test from "node:test";
import {
  mapApiJobSuggestion,
  mapApiJobSuggestionsPage,
} from "./jobSuggestionsMapper.ts";

test("converts VND salary to millions and trims matched and missing skills", () => {
  const mapped = mapApiJobSuggestion({
    jobId: "job-1",
    companyId: "comp-1",
    companyName: " FutureCV Corp ",
    companyLogoUrl: " https://cdn.example.com/logo.png ",
    title: "Backend Developer (.NET)",
    categoryName: " Công nghệ thông tin ",
    levelName: " Middle ",
    locationName: " TP. Hồ Chí Minh ",
    salaryMin: 20_000_000,
    salaryMax: 35_500_000,
    salaryCurrency: "VND",
    deadline: "2027-02-01T00:00:00Z",
    matchScore: 82.4,
    matchExplanation: " Phù hợp nền tảng .NET 8 và PostgreSQL. ",
    matchedSkills: [" C# ", "", "PostgreSQL"],
    missingSkills: [" Redis ", "   "],
  });

  assert.equal(mapped.companyName, "FutureCV Corp");
  assert.equal(mapped.companyLogo, "https://cdn.example.com/logo.png");
  assert.equal(mapped.location, "TP. Hồ Chí Minh");
  assert.equal(mapped.salaryMin, 20);
  assert.equal(mapped.salaryMax, 35.5);
  assert.equal(mapped.matchScore, 82);
  assert.equal(mapped.matchExplanation, "Phù hợp nền tảng .NET 8 và PostgreSQL.");
  assert.deepEqual(mapped.matchedSkills, ["C#", "PostgreSQL"]);
  assert.deepEqual(mapped.missingSkills, ["Redis"]);
});

test("preserves null matchScore as needs-review instead of coercing to zero", () => {
  const needsReview = mapApiJobSuggestion({
    jobId: "job-2",
    companyId: "comp-2",
    companyName: "Tech Lab",
    title: "Data Engineer",
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: "VND",
    matchScore: null,
    matchExplanation: null,
    matchedSkills: [],
    missingSkills: [],
  });

  const realZero = mapApiJobSuggestion({
    jobId: "job-3",
    companyId: "comp-3",
    companyName: "Tech Lab",
    title: "Mobile Developer",
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: "VND",
    matchScore: 0,
    matchExplanation: "Chưa khớp kỹ năng bắt buộc.",
    matchedSkills: [],
    missingSkills: ["Flutter"],
  });

  assert.equal(needsReview.matchScore, null);
  assert.equal(needsReview.matchExplanation, "");
  assert.equal(realZero.matchScore, 0);
});

test("falls back location to Toàn quốc and maps pagination metadata", () => {
  const page = mapApiJobSuggestionsPage({
    items: [
      {
        jobId: "job-4",
        companyId: "comp-4",
        companyName: "Acme",
        title: "QA Engineer",
        locationName: "   ",
        salaryMin: 1500,
        salaryMax: 2000,
        salaryCurrency: "USD",
        matchScore: 68,
        matchExplanation: "Khớp kinh nghiệm kiểm thử.",
        matchedSkills: ["Playwright"],
        missingSkills: [],
      },
    ],
    totalCount: 12,
    pageIndex: 2,
    pageSize: 3,
    totalPages: 4,
    hasPreviousPage: true,
    hasNextPage: true,
  });

  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].location, "Toàn quốc");
  assert.equal(page.items[0].salaryMin, 1500);
  assert.equal(page.items[0].salaryMax, 2000);
  assert.equal(page.total, 12);
  assert.equal(page.page, 2);
  assert.equal(page.pageSize, 3);
  assert.equal(page.totalPages, 4);
  assert.equal(page.hasPreviousPage, true);
  assert.equal(page.hasNextPage, true);
});
