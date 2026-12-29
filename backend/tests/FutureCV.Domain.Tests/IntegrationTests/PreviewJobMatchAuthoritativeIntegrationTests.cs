using System.Text.Json;
using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.AiMatching.Configurations;
using FutureCV.Application.Features.AiMatching.DTOs;
using FutureCV.Application.Features.Candidate.DTOs;
using FutureCV.Application.Features.JobApplication.DTOs;
using FutureCV.Application.Features.JobApplication.Services;
using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class PreviewJobMatchAuthoritativeIntegrationTests
{
    private sealed class EvidenceClient : IEvidenceReviewClient
    {
        public bool Enabled => true;
        public int Calls;
        public int ExtractCalls;
        public Task<ServiceResult<string>> ExtractPdfFromUrlAsync(string url, CancellationToken token, string? publicId = null)
        {
            ExtractCalls++;
            Assert.StartsWith("https://res.cloudinary.com/", url);
            return Task.FromResult(ServiceResult.Success("Paid work: used Python to parse logs."));
        }
        public Task<ServiceResult<JsonElement>> ReviewAsync(string cvText, string jdText, string title, CancellationToken token)
        {
            Calls++;
            Assert.Equal("Paid work: used Python to parse logs.", cvText);
            return Task.FromResult(ServiceResult.Success(JsonSerializer.SerializeToElement(new { status = "needs_review", score = (decimal?)null, assessments = Array.Empty<object>() })));
        }
    }

    [Fact]
    public async Task EvidencePreview_PreservesNullAndChecksCvOwnership()
    {
        using var db = CreateDbContext();
        var (userId, jobId, cvId) = SeedStandardScenario(db);
        var parser = await db.CvParsers.FirstAsync(p => p.CvId == cvId);
        parser.RawText = "Paid work: used Python to parse logs.";
        await db.SaveChangesAsync();
        var evidence = new EvidenceClient();
        var service = new ApplicationService(db, new TestIdentityService(), new TestAiMatchingClient(), evidenceClient: evidence);
        var denied = await service.PreviewJobMatchAsync(userId, jobId, new PreviewJobMatchRequest(Guid.NewGuid()));
        Assert.False(denied.IsSuccess);
        Assert.Equal(0, evidence.Calls);
        var result = await service.PreviewJobMatchAsync(userId, jobId, new PreviewJobMatchRequest(cvId));
        Assert.True(result.IsSuccess);
        Assert.Equal("evidence", result.Data!.MatchSource);
        Assert.Equal(JsonValueKind.Null, result.Data.EvidenceReview!.Value.GetProperty("score").ValueKind);
        Assert.Equal(1, evidence.Calls);
        parser.RawText = "{\"skills\": [\"Python\"]}";
        await db.SaveChangesAsync();
        var invalid = await service.PreviewJobMatchAsync(userId, jobId, new PreviewJobMatchRequest(cvId));
        Assert.Equal("unavailable", invalid.Data!.EvidenceReview!.Value.GetProperty("status").GetString());
        Assert.Equal(1, evidence.Calls);
    }

    [Fact]
    public async Task EvidencePreview_ExtractsPreviouslyUploadedPdfOnceAndCachesOriginalText()
    {
        using var db = CreateDbContext();
        var (userId, jobId, cvId) = SeedStandardScenario(db);
        var parser = await db.CvParsers.FirstAsync(p => p.CvId == cvId);
        parser.RawText = null;
        var cv = await db.CandidateCvs.FirstAsync(c => c.Id == cvId);
        cv.Source = "Upload";
        cv.FileUrl = "https://res.cloudinary.com/test/raw/upload/cv.pdf";
        await db.SaveChangesAsync();
        var client = new EvidenceClient();
        var service = new ApplicationService(db, new TestIdentityService(), new TestAiMatchingClient(), evidenceClient: client);
        Assert.True((await service.PreviewJobMatchAsync(userId, jobId, new PreviewJobMatchRequest(cvId))).IsSuccess);
        Assert.True((await service.PreviewJobMatchAsync(userId, jobId, new PreviewJobMatchRequest(cvId))).IsSuccess);
        Assert.Equal(1, client.ExtractCalls);
        Assert.Equal(2, client.Calls);
        Assert.Equal("TextExtracted", cv.ParseStatus);
        Assert.Equal("Paid work: used Python to parse logs.", parser.RawText);
    }

    private sealed class StubEvidenceClient(Func<string, string, string, ServiceResult<JsonElement>> handler) : IEvidenceReviewClient
    {
        public bool Enabled => true;
        public int Calls { get; private set; }
        public Task<ServiceResult<JsonElement>> ReviewAsync(string cvText, string jdText, string title, CancellationToken token)
        {
            Calls++;
            return Task.FromResult(handler(cvText, jdText, title));
        }
    }

    [Fact]
    public async Task ApplyJob_UsesEvidenceAiScoreAndSkillsWhenReady()
    {
        using var db = CreateDbContext();
        var (userId, jobId, cvId) = SeedStandardScenario(db);
        var parser = await db.CvParsers.FirstAsync(p => p.CvId == cvId);
        parser.RawText = "Backend dev with .NET 8 and PostgreSQL experience.";
        await db.SaveChangesAsync();

        var evidence = new StubEvidenceClient((_, _, _) =>
            ServiceResult.Success(JsonSerializer.SerializeToElement(new
            {
                status = "ready",
                score = 84.6m,
                summary = "Đáp ứng tốt .NET 8 và PostgreSQL; thiếu Redis.",
                assessments = new[]
                {
                    new { requirement_text = "Kinh nghiệm .NET 8", status = "met" },
                    new { requirement_text = "Kinh nghiệm Redis", status = "not_evidenced" }
                }
            })));

        var service = new ApplicationService(db, new TestIdentityService(), new TestAiMatchingClient(), evidenceClient: evidence);
        var result = await service.ApplyJobAsync(userId, jobId, new ApplyJobRequest(cvId, "Interested"));

        Assert.True(result.IsSuccess);
        Assert.Equal(1, evidence.Calls);
        Assert.Equal(85, result.Data!.MatchScore);

        var app = await db.Applications.FirstAsync(a => a.Id == result.Data.ApplicationId);
        Assert.Equal(85, app.MatchScore);
        Assert.Equal("Đáp ứng tốt .NET 8 và PostgreSQL; thiếu Redis.", app.MatchExplanation);
        Assert.Contains(".NET 8", app.MatchedSkillsJson);
        Assert.Contains("Redis", app.MissingSkillsJson);
    }

    [Fact]
    public async Task ApplyJob_StoresNullScoreAndSucceedsWhenEvidenceNeedsReviewOrUnavailable()
    {
        using var db = CreateDbContext();
        var (userId, jobId, cvId) = SeedStandardScenario(db);
        var parser = await db.CvParsers.FirstAsync(p => p.CvId == cvId);
        parser.RawText = "Backend dev with .NET 8 experience.";
        await db.SaveChangesAsync();

        var needsReviewClient = new StubEvidenceClient((_, _, _) =>
            ServiceResult.Success(JsonSerializer.SerializeToElement(new
            {
                status = "needs_review",
                score = (decimal?)null,
                summary = "Cần kiểm tra thêm yêu cầu kinh nghiệm.",
                assessments = Array.Empty<object>()
            })));

        var service = new ApplicationService(db, new TestIdentityService(), new TestAiMatchingClient(), evidenceClient: needsReviewClient);
        var result = await service.ApplyJobAsync(userId, jobId, new ApplyJobRequest(cvId, "Cover"));

        Assert.True(result.IsSuccess);
        Assert.Null(result.Data!.MatchScore);
        var app = await db.Applications.FirstAsync(a => a.Id == result.Data.ApplicationId);
        Assert.Null(app.MatchScore);
        Assert.Equal("Cần kiểm tra thêm yêu cầu kinh nghiệm.", app.MatchExplanation);

        // Unavailable scenario also allows applying with null score
        using var db2 = CreateDbContext();
        var (userId2, jobId2, cvId2) = SeedStandardScenario(db2);
        var parser2 = await db2.CvParsers.FirstAsync(p => p.CvId == cvId2);
        parser2.RawText = "Backend dev with .NET 8 experience.";
        await db2.SaveChangesAsync();

        var unavailableClient = new StubEvidenceClient((_, _, _) =>
            ServiceResult.InfrastructureError<JsonElement>("Dịch vụ đánh giá đang bận."));

        var service2 = new ApplicationService(db2, new TestIdentityService(), new TestAiMatchingClient(), evidenceClient: unavailableClient);
        var result2 = await service2.ApplyJobAsync(userId2, jobId2, new ApplyJobRequest(cvId2, "Cover"));

        Assert.True(result2.IsSuccess);
        Assert.Null(result2.Data!.MatchScore);
        var app2 = await db2.Applications.FirstAsync(a => a.Id == result2.Data.ApplicationId);
        Assert.Null(app2.MatchScore);
        Assert.Equal("Dịch vụ đánh giá đang bận.", app2.MatchExplanation);
    }

    private sealed class TestAiMatchingClient : IAiMatchingClient
    {
        public int CallCount { get; private set; }
        public AiMatchRequest? LastRequest { get; private set; }
        public Func<AiMatchRequest, Task<ServiceResult<AiMatchResultDto>>>? Handler { get; set; }

        public async Task<ServiceResult<AiMatchResultDto>> MatchAsync(
            AiMatchRequest request,
            string? correlationId = null,
            CancellationToken cancellationToken = default)
        {
            CallCount++;
            LastRequest = request;

            if (Handler != null)
            {
                return await Handler(request);
            }

            return ServiceResult.Success(new AiMatchResultDto(
                MatchScore: 92,
                MatchedSkills: ["C#", ".NET"],
                MissingSkills: ["GraphQL"],
                ExperienceComparison: "5 years experience matches requirement.",
                EducationComparison: "BS Computer Science meets degree requirement.",
                ProjectDomainRelevance: "Relevant fintech background.",
                MatchExplanation: "Candidate is a strong match with solid .NET background.",
                Meta: new AiResponseMetaDto(
                    AlgorithmVersion: "authoritative-v1",
                    ContractVersion: "match-result-v1",
                    CorrelationId: "test-auth-corr-id"
                )
            ));
        }
    }

    private sealed class TestIdentityService : IIdentityService
    {
        public Task<string?> GetUserEmailAsync(Guid userId, CancellationToken cancellationToken = default)
            => Task.FromResult<string?>("candidate@example.com");

        public Task<PagedResult<IdentityUserInfo>> GetUsersAsync(
            FutureCV.Application.Features.Admin.DTOs.UserQueryFilter filter, CancellationToken cancellationToken = default)
            => Task.FromResult(new PagedResult<IdentityUserInfo>([], 0, 1, 10));

        public Task<ServiceResult<bool>> LockUserAsync(Guid targetUserId, CancellationToken cancellationToken = default)
            => Task.FromResult(ServiceResult.Success(true));

        public Task<ServiceResult<bool>> UnlockUserAsync(Guid targetUserId, CancellationToken cancellationToken = default)
            => Task.FromResult(ServiceResult.Success(true));

        public Task<FutureCV.Application.Features.Admin.DTOs.AdminUserStatsDto> GetUserStatsAsync(CancellationToken cancellationToken = default)
            => Task.FromResult(new FutureCV.Application.Features.Admin.DTOs.AdminUserStatsDto(0, 0, 0, 0, 0));
    }

    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
            .Options;
        return new ApplicationDbContext(options);
    }

    private static (Guid userId, Guid jobId, Guid cvId) SeedStandardScenario(
        ApplicationDbContext db,
        string? parsedDataJson = null,
        bool createParser = true)
    {
        var userId = Guid.NewGuid();
        var candidateId = Guid.NewGuid();
        var jobId = Guid.NewGuid();
        var cvId = Guid.NewGuid();
        var companyId = Guid.NewGuid();

        var skillCSharp = new Skill { Id = Guid.NewGuid(), Name = "C#" };
        var skillDotNet = new Skill { Id = Guid.NewGuid(), Name = ".NET" };
        var skillSql = new Skill { Id = Guid.NewGuid(), Name = "SQL" };
        db.Skills.AddRange(skillCSharp, skillDotNet, skillSql);

        var candidate = new Candidate
        {
            Id = candidateId,
            UserId = userId,
            FullName = "Nguyen Van A",
            Summary = "Profile Summary",
            CVs =
            [
                new CandidateCv
                {
                    Id = cvId,
                    CandidateId = candidateId,
                    Title = "Backend CV",
                    IsDeleted = false,
                    CreatedAt = DateTime.UtcNow
                }
            ],
            Skills =
            [
                new CandidateSkill { CandidateId = candidateId, SkillId = skillCSharp.Id, Skill = skillCSharp }
            ]
        };
        db.Candidates.Add(candidate);

        var job = new Job
        {
            Id = jobId,
            CompanyId = companyId,
            PostedById = Guid.NewGuid(),
            Title = "Senior .NET Developer",
            Description = "We are hiring a senior .NET dev",
            IsActive = true,
            ApprovalStatus = JobApprovalStatus.Approved,
            JobSkills =
            [
                new JobSkill { JobId = jobId, SkillId = skillCSharp.Id, Skill = skillCSharp, IsRequired = true },
                new JobSkill { JobId = jobId, SkillId = skillDotNet.Id, Skill = skillDotNet, IsRequired = true }
            ]
        };
        db.Jobs.Add(job);

        if (createParser)
        {
            var defaultStructuredCv = new StructuredCvDataDto(
                FullName: "Nguyen Van A",
                Email: "a@example.com",
                Phone: "0901234567",
                Summary: "CV Summary",
                Skills: ["C#", ".NET"],
                Experiences: [
                    new CvExperienceDto("Tech Corp", "Software Engineer", new DateOnly(2022, 1, 1), null, true, "Dev")
                ],
                Educations: [
                    new CvEducationDto("Univ", "Bachelor", "CS", 2018, 2022, null)
                ],
                Projects: [
                    new CvProjectDto("Core API", "Backend", null, null, false, "Desc", "C#")
                ]
            );

            var parser = new CvParser
            {
                CvId = cvId,
                ParsedDataJson = parsedDataJson ?? JsonSerializer.Serialize(defaultStructuredCv)
            };
            db.CvParsers.Add(parser);
        }

        db.SaveChanges();
        return (userId, jobId, cvId);
    }

    // TEST 1: PreviewAiEnabled=false, PreviewShadowEnabled=false -> legacy response, AI client not called
    [Fact]
    public async Task Test1_PreviewAiDisabled_And_ShadowDisabled_ReturnsLegacyResponse_AiNotCalled()
    {
        using var db = CreateDbContext();
        var (userId, jobId, cvId) = SeedStandardScenario(db);

        var aiClient = new TestAiMatchingClient();
        var options = Options.Create(new AiMatchingFeatureOptions
        {
            PreviewAiEnabled = false,
            PreviewShadowEnabled = false
        });
        var service = new ApplicationService(db, new TestIdentityService(), aiClient, options, NullLogger<ApplicationService>.Instance);

        var result = await service.PreviewJobMatchAsync(userId, jobId, new PreviewJobMatchRequest(cvId));

        Assert.True(result.IsSuccess);
        Assert.NotNull(result.Data);
        Assert.Equal(0, aiClient.CallCount);
        Assert.Equal(50, result.Data.MatchScore); // Legacy score
    }

    // TEST 2: PreviewAiEnabled=true, AI success -> AI client called exactly once, AI score, matchedSkills, missingSkills, explanation
    [Fact]
    public async Task Test2_PreviewAiEnabled_OnAiSuccess_ReturnsAiResultAuthoritatively()
    {
        using var db = CreateDbContext();
        var (userId, jobId, cvId) = SeedStandardScenario(db);

        var aiClient = new TestAiMatchingClient();
        var options = Options.Create(new AiMatchingFeatureOptions
        {
            PreviewAiEnabled = true,
            PreviewShadowEnabled = false
        });
        var service = new ApplicationService(db, new TestIdentityService(), aiClient, options, NullLogger<ApplicationService>.Instance);

        var result = await service.PreviewJobMatchAsync(userId, jobId, new PreviewJobMatchRequest(cvId));

        Assert.True(result.IsSuccess);
        Assert.NotNull(result.Data);
        Assert.Equal(1, aiClient.CallCount);
        Assert.Equal(92, result.Data.MatchScore); // AI score replaces legacy score
        Assert.Equal(["C#", ".NET"], result.Data.MatchedSkills);
        Assert.Equal(["GraphQL"], result.Data.MissingSkills);
        Assert.Equal("Candidate is a strong match with solid .NET background.", result.Data.Explanation);
        Assert.Equal(jobId, result.Data.JobId);
        Assert.Equal(cvId, result.Data.CvId);
        Assert.True(result.Data.LocationMatched);
        Assert.True(result.Data.SalaryMatched);
    }

    // TEST 3: PreviewAiEnabled=true, AI failure -> preview still succeeds, legacy result returned
    [Fact]
    public async Task Test3_PreviewAiEnabled_OnAiFailure_FallsBackToLegacyResult()
    {
        using var db = CreateDbContext();
        var (userId, jobId, cvId) = SeedStandardScenario(db);

        var aiClient = new TestAiMatchingClient
        {
            Handler = _ => Task.FromResult(ServiceResult.Failure<AiMatchResultDto>(
                "Service Unavailable", ServiceErrorType.Infrastructure))
        };
        var options = Options.Create(new AiMatchingFeatureOptions
        {
            PreviewAiEnabled = true,
            PreviewShadowEnabled = false
        });
        var service = new ApplicationService(db, new TestIdentityService(), aiClient, options, NullLogger<ApplicationService>.Instance);

        var result = await service.PreviewJobMatchAsync(userId, jobId, new PreviewJobMatchRequest(cvId));

        Assert.True(result.IsSuccess);
        Assert.NotNull(result.Data);
        Assert.Equal(1, aiClient.CallCount);
        Assert.Equal(50, result.Data.MatchScore); // Falls back to legacy score
    }

    // TEST 4: PreviewAiEnabled=true, CV not parsed -> AI not called, legacy result returned
    [Fact]
    public async Task Test4_PreviewAiEnabled_WhenCvNotParsed_SkipsAiCall_ReturnsLegacyResult()
    {
        using var db = CreateDbContext();
        var (userId, jobId, cvId) = SeedStandardScenario(db, createParser: false);

        var aiClient = new TestAiMatchingClient();
        var options = Options.Create(new AiMatchingFeatureOptions
        {
            PreviewAiEnabled = true,
            PreviewShadowEnabled = false
        });
        var service = new ApplicationService(db, new TestIdentityService(), aiClient, options, NullLogger<ApplicationService>.Instance);

        var result = await service.PreviewJobMatchAsync(userId, jobId, new PreviewJobMatchRequest(cvId));

        Assert.True(result.IsSuccess);
        Assert.NotNull(result.Data);
        Assert.Equal(0, aiClient.CallCount); // Never called
        Assert.Equal(50, result.Data.MatchScore); // Legacy score
    }

    // TEST 5: PreviewAiEnabled=true, malformed ParsedDataJson -> legacy result returned
    [Fact]
    public async Task Test5_PreviewAiEnabled_WhenParsedDataJsonMalformed_SkipsAiCall_ReturnsLegacyResult()
    {
        using var db = CreateDbContext();
        var (userId, jobId, cvId) = SeedStandardScenario(db, parsedDataJson: "{ MALFORMED JSON !!!");

        var aiClient = new TestAiMatchingClient();
        var options = Options.Create(new AiMatchingFeatureOptions
        {
            PreviewAiEnabled = true,
            PreviewShadowEnabled = false
        });
        var service = new ApplicationService(db, new TestIdentityService(), aiClient, options, NullLogger<ApplicationService>.Instance);

        var result = await service.PreviewJobMatchAsync(userId, jobId, new PreviewJobMatchRequest(cvId));

        Assert.True(result.IsSuccess);
        Assert.NotNull(result.Data);
        Assert.Equal(0, aiClient.CallCount);
        Assert.Equal(50, result.Data.MatchScore); // Legacy score
    }

    // TEST 6: PreviewAiEnabled=true + PreviewShadowEnabled=true -> AI authoritative mode wins, exactly one call
    [Fact]
    public async Task Test6_PreviewAiEnabled_TakesPrecedenceOver_PreviewShadowEnabled_CallsAiOnce()
    {
        using var db = CreateDbContext();
        var (userId, jobId, cvId) = SeedStandardScenario(db);

        var aiClient = new TestAiMatchingClient();
        var options = Options.Create(new AiMatchingFeatureOptions
        {
            PreviewAiEnabled = true,
            PreviewShadowEnabled = true
        });
        var service = new ApplicationService(db, new TestIdentityService(), aiClient, options, NullLogger<ApplicationService>.Instance);

        var result = await service.PreviewJobMatchAsync(userId, jobId, new PreviewJobMatchRequest(cvId));

        Assert.True(result.IsSuccess);
        Assert.NotNull(result.Data);
        Assert.Equal(1, aiClient.CallCount); // Exactly 1 AI call (no duplicate shadow call)
        Assert.Equal(92, result.Data.MatchScore); // AI score returned
    }

    // TEST 7: ApplyJobAsync -> AI client never called
    [Fact]
    public async Task Test7_ApplyJobAsync_NeverCallsAiMatchingClient_EvenWhenPreviewAiEnabled()
    {
        using var db = CreateDbContext();
        var (userId, jobId, cvId) = SeedStandardScenario(db);

        var aiClient = new TestAiMatchingClient();
        var options = Options.Create(new AiMatchingFeatureOptions
        {
            PreviewAiEnabled = true,
            PreviewShadowEnabled = true
        });
        var service = new ApplicationService(db, new TestIdentityService(), aiClient, options, NullLogger<ApplicationService>.Instance);

        var applyRequest = new ApplyJobRequest(cvId, "Cover letter text");
        var result = await service.ApplyJobAsync(userId, jobId, applyRequest);

        Assert.True(result.IsSuccess);
        Assert.Equal(0, aiClient.CallCount); // AI client NEVER called
    }

    // TEST 8: GetJobSuggestionsAsync -> AI client never called
    [Fact]
    public async Task Test8_GetJobSuggestionsAsync_NeverCallsAiMatchingClient_EvenWhenPreviewAiEnabled()
    {
        using var db = CreateDbContext();
        var (userId, jobId, cvId) = SeedStandardScenario(db);

        var aiClient = new TestAiMatchingClient();
        var options = Options.Create(new AiMatchingFeatureOptions
        {
            PreviewAiEnabled = true,
            PreviewShadowEnabled = true
        });
        var service = new ApplicationService(db, new TestIdentityService(), aiClient, options, NullLogger<ApplicationService>.Instance);

        var filter = new JobSuggestionFilterRequest();
        var result = await service.GetJobSuggestionsAsync(userId, filter);

        Assert.True(result.IsSuccess);
        Assert.Equal(0, aiClient.CallCount); // AI client NEVER called
    }
}

