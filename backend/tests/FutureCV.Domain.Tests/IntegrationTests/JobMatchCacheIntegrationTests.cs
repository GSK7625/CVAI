using System.Text.Json;
using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Application.Features.AiMatching.DTOs;
using FutureCV.Application.Features.JobApplication.DTOs;
using FutureCV.Application.Features.JobApplication.Services;
using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class JobMatchCacheIntegrationTests
{
    private sealed class StubIdentityService : IIdentityService
    {
        public Task<string?> GetUserEmailAsync(Guid userId, CancellationToken cancellationToken = default)
            => Task.FromResult<string?>("candidate@example.com");

        public Task<PagedResult<IdentityUserInfo>> GetUsersAsync(
            UserQueryFilter filter, CancellationToken cancellationToken = default)
            => Task.FromResult(new PagedResult<IdentityUserInfo>([], 0, 1, 10));

        public Task<ServiceResult<bool>> LockUserAsync(Guid targetUserId, CancellationToken cancellationToken = default)
            => Task.FromResult(ServiceResult.Success(true));

        public Task<ServiceResult<bool>> UnlockUserAsync(Guid targetUserId, CancellationToken cancellationToken = default)
            => Task.FromResult(ServiceResult.Success(true));

        public Task<AdminUserStatsDto> GetUserStatsAsync(CancellationToken cancellationToken = default)
            => Task.FromResult(new AdminUserStatsDto(0, 0, 0, 0, 0));
    }

    private sealed class StubAiMatchingClient : IAiMatchingClient
    {
        public Task<ServiceResult<AiMatchResultDto>> MatchAsync(
            AiMatchRequest request, string? correlationId = null, CancellationToken cancellationToken = default)
            => throw new InvalidOperationException("Legacy AI matcher should not be invoked when Evidence AI is enabled.");
    }

    private sealed class StubEvidenceClient : IEvidenceReviewClient
    {
        public bool Enabled => true;
        public int ReviewCalls { get; private set; }
        public Func<string, string, string, ServiceResult<JsonElement>> Handler { get; set; } = (_, _, _) =>
            ServiceResult.Success(JsonSerializer.SerializeToElement(new
            {
                status = "ready",
                score = 84m,
                engine_version = "retrieval-mlp-r2",
                review_policy_version = "jd-evidence-v2.1",
                score_scope = "recognized_skills_and_experience",
                summary = "Phù hợp tốt với .NET 8.",
                assessments = new[]
                {
                    new { criterion = ".NET 8", status = "met" },
                    new { criterion = "Redis", status = "not_evidenced" },
                }
            }));

        public Task<ServiceResult<JsonElement>> ReviewAsync(
            string cvText, string jdText, string jobTitle, CancellationToken cancellationToken)
        {
            ReviewCalls++;
            return Task.FromResult(Handler(cvText, jdText, jobTitle));
        }
    }

    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new ApplicationDbContext(options);
    }

    private static async Task<(Guid UserId, Candidate Candidate, CandidateCv Cv, Job Job)> SeedAsync(
        ApplicationDbContext db,
        string requirements = "Thành thạo .NET 8 và PostgreSQL.")
    {
        var userId = Guid.NewGuid();
        var company = new Company { Name = "Acme Tech", TaxCode = "0102030405" };
        var candidate = new Candidate { UserId = userId, FullName = "Nguyen Van Cache" };
        var cv = new CandidateCv
        {
            CandidateId = candidate.Id,
            Title = "CV Backend",
            FileUrl = "https://res.cloudinary.com/test/raw/upload/cv.pdf",
            PublicId = "cv-cache-id",
            FileType = "PDF",
            FileSizeBytes = 1024,
            Source = "Upload",
            ParseStatus = "TextExtracted",
            IsPrimary = true,
        };
        var parser = new CvParser
        {
            CvId = cv.Id,
            RawText = "Nguyen Van Cache - Backend Developer .NET 8 PostgreSQL Docker",
            ModelVersion = "pdf-text-v1",
            ParsedAt = DateTime.UtcNow,
        };
        var skill = new Skill { Name = ".NET 8" };
        var job = new Job
        {
            CompanyId = company.Id,
            Company = company,
            PostedById = Guid.NewGuid(),
            Title = "Backend Engineer",
            Description = "Xây dựng API.",
            Requirements = requirements,
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsBanned = false,
            IsDeleted = false,
        };
        var jobSkill = new JobSkill { JobId = job.Id, Job = job, SkillId = skill.Id, Skill = skill, IsRequired = true };

        db.Companies.Add(company);
        db.Candidates.Add(candidate);
        db.CandidateCvs.Add(cv);
        db.CvParsers.Add(parser);
        db.Skills.Add(skill);
        db.Jobs.Add(job);
        db.JobSkills.Add(jobSkill);
        await db.SaveChangesAsync();

        return (userId, candidate, cv, job);
    }

    [Fact]
    public async Task PreviewJobMatchAsync_WritesCache_AndSecondCallReusesCacheWithoutCallingAi()
    {
        using var db = CreateDbContext();
        var (userId, _, cv, job) = await SeedAsync(db);
        var evidence = new StubEvidenceClient();
        var service = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient(), evidenceClient: evidence);

        var first = await service.PreviewJobMatchAsync(userId, job.Id, new PreviewJobMatchRequest(cv.Id));
        var second = await service.PreviewJobMatchAsync(userId, job.Id, new PreviewJobMatchRequest(cv.Id));

        Assert.True(first.IsSuccess);
        Assert.True(second.IsSuccess);
        Assert.Equal(1, evidence.ReviewCalls);
        Assert.Equal(1, await db.JobMatchCaches.CountAsync());
        Assert.Equal(first.Data!.EvidenceReview!.Value.GetRawText(), second.Data!.EvidenceReview!.Value.GetRawText());
    }

    [Fact]
    public async Task ApplyJobAsync_AfterPreviewMatch_ReusesCachedEvidenceWithoutCallingAiAgain()
    {
        using var db = CreateDbContext();
        var (userId, _, cv, job) = await SeedAsync(db);
        var evidence = new StubEvidenceClient();
        var service = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient(), evidenceClient: evidence);

        var preview = await service.PreviewJobMatchAsync(userId, job.Id, new PreviewJobMatchRequest(cv.Id));
        var apply = await service.ApplyJobAsync(userId, job.Id, new ApplyJobRequest(cv.Id, "Cover letter"));

        Assert.True(preview.IsSuccess);
        Assert.True(apply.IsSuccess);
        Assert.Equal(1, evidence.ReviewCalls);

        var app = await db.Applications.SingleAsync(a => a.JobId == job.Id && a.CvId == cv.Id);
        Assert.Equal(84, app.MatchScore);
    }

    [Fact]
    public async Task PreviewJobMatchAsync_WhenJobRequirementsChange_InvalidatesCacheAndRecalculates()
    {
        using var db = CreateDbContext();
        var (userId, _, cv, job) = await SeedAsync(db, "Thành thạo .NET 8.");
        var evidence = new StubEvidenceClient();
        var service = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient(), evidenceClient: evidence);

        var first = await service.PreviewJobMatchAsync(userId, job.Id, new PreviewJobMatchRequest(cv.Id));
        Assert.True(first.IsSuccess);
        Assert.Equal(1, evidence.ReviewCalls);

        var trackedJob = await db.Jobs.SingleAsync(j => j.Id == job.Id);
        trackedJob.Requirements = "Thành thạo .NET 8 và Kubernetes.";
        await db.SaveChangesAsync();

        var second = await service.PreviewJobMatchAsync(userId, job.Id, new PreviewJobMatchRequest(cv.Id));
        Assert.True(second.IsSuccess);
        Assert.Equal(2, evidence.ReviewCalls);
        Assert.Equal(2, await db.JobMatchCaches.CountAsync());
    }

    [Fact]
    public async Task PreviewJobMatchAsync_WhenNeedsReviewOrUnavailable_CachesOnlyNeedsReviewAndNeverCachesUnavailable()
    {
        using var db = CreateDbContext();
        var (userId, _, cv, job1) = await SeedAsync(db, "Yêu cầu chứng chỉ ngoài phạm vi.");
        var job2 = new Job
        {
            CompanyId = job1.CompanyId,
            PostedById = Guid.NewGuid(),
            Title = "SRE Engineer",
            Description = "Vận hành hệ thống.",
            Requirements = "Kubernetes, Terraform.",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsBanned = false,
            IsDeleted = false,
        };
        db.Jobs.Add(job2);
        await db.SaveChangesAsync();

        var evidence = new StubEvidenceClient
        {
            Handler = (_, _, title) => title == "SRE Engineer"
                ? ServiceResult.InfrastructureError<JsonElement>("503 Service Unavailable")
                : ServiceResult.Success(JsonSerializer.SerializeToElement(new
                {
                    status = "needs_review",
                    score = (decimal?)null,
                    summary = "Cần kiểm tra thủ công.",
                    assessments = Array.Empty<object>()
                }))
        };
        var service = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient(), evidenceClient: evidence);

        var needsReviewRes = await service.PreviewJobMatchAsync(userId, job1.Id, new PreviewJobMatchRequest(cv.Id));
        var unavailableRes = await service.PreviewJobMatchAsync(userId, job2.Id, new PreviewJobMatchRequest(cv.Id));

        Assert.True(needsReviewRes.IsSuccess);
        Assert.True(unavailableRes.IsSuccess);

        var caches = await db.JobMatchCaches.ToListAsync();
        Assert.Single(caches);
        Assert.Equal(job1.Id, caches[0].JobId);
        Assert.Equal(JobMatchCache.StatusNeedsReview, caches[0].Status);
        Assert.Null(caches[0].MatchScore);
    }

    [Fact]
    public async Task GetJobSuggestionsAsync_PrefersValidCachedMatchScore_AndExcludesBannedJobs()
    {
        using var db = CreateDbContext();
        var (userId, _, cv, job) = await SeedAsync(db);
        var bannedJob = new Job
        {
            CompanyId = job.CompanyId,
            PostedById = Guid.NewGuid(),
            Title = "Banned Job",
            Description = "Hidden",
            Requirements = "Hidden",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsBanned = true,
            IsDeleted = false,
        };
        db.Jobs.Add(bannedJob);
        await db.SaveChangesAsync();

        var evidence = new StubEvidenceClient();
        var service = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient(), evidenceClient: evidence);

        var preview = await service.PreviewJobMatchAsync(userId, job.Id, new PreviewJobMatchRequest(cv.Id));
        Assert.True(preview.IsSuccess);

        var suggestions = await service.GetJobSuggestionsAsync(userId, new JobSuggestionFilterRequest(PageIndex: 1, PageSize: 10));
        Assert.True(suggestions.IsSuccess);
        Assert.Single(suggestions.Data!.Items);
        Assert.Equal(job.Id, suggestions.Data.Items[0].Id);
        Assert.Equal(84, suggestions.Data.Items[0].MatchScore);
        Assert.Equal("Phù hợp tốt với .NET 8.", suggestions.Data.Items[0].MatchExplanation);
        Assert.Contains(".NET 8", suggestions.Data.Items[0].MatchedSkills);
        Assert.Contains("Redis", suggestions.Data.Items[0].MissingSkills);
    }
}
