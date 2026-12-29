using System.Text.Json;
using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.AiMatching.DTOs;
using FutureCV.Infrastructure.Services;
using Xunit;

namespace FutureCV.Domain.Tests.ContractTests;

public class UnifiedAiMatchingAdapterTests
{
    private sealed class StubEvidenceClient : IEvidenceReviewClient
    {
        public bool Enabled { get; init; }
        public int ReviewCalls { get; private set; }
        public ServiceResult<JsonElement> NextResult { get; init; } =
            ServiceResult.InfrastructureError<JsonElement>("Unavailable");

        public Task<ServiceResult<JsonElement>> ReviewAsync(
            string cvText, string jdText, string jobTitle, CancellationToken cancellationToken)
        {
            ReviewCalls++;
            return Task.FromResult(NextResult);
        }
    }

    private sealed class StubAiMatchingClient : IAiMatchingClient
    {
        public int MatchCalls { get; private set; }
        public ServiceResult<AiMatchResultDto> NextResult { get; init; } =
            ServiceResult.InfrastructureError<AiMatchResultDto>("Unavailable");

        public Task<ServiceResult<AiMatchResultDto>> MatchAsync(
            AiMatchRequest request, string? correlationId = null, CancellationToken cancellationToken = default)
        {
            MatchCalls++;
            return Task.FromResult(NextResult);
        }
    }

    private static UnifiedMatchRequest CreateRequest(string? rawText = "Backend Developer .NET 8 PostgreSQL")
        => new(
            CvId: Guid.NewGuid(),
            JobId: Guid.NewGuid(),
            CvRawText: rawText,
            StructuredCv: new AiStructuredCvDto(Skills: ["C#", ".NET 8"]),
            JobTitle: "Backend Developer",
            JobRequirements: "Thành thạo .NET 8 và PostgreSQL.",
            JobDescription: "Xây dựng API.",
            RequiredSkills: ["C#", ".NET 8"],
            PreferredSkills: ["Redis"]);

    [Fact]
    public async Task EvaluateAsync_EvidenceEnabledAndOk_ReturnsReadyWithScoreAndPayload()
    {
        var payload = JsonSerializer.SerializeToElement(new
        {
            status = "ok",
            score = 78.4,
            engine_version = "retrieval-mlp-r2",
            review_policy_version = "jd-evidence-v2.1",
            score_scope = "recognized_skills_and_experience",
            summary = "Đáp ứng tốt nền tảng .NET 8.",
            assessments = new[]
            {
                new { criterion = ".NET 8", verdict = "met" },
                new { criterion = "Redis", verdict = "not_evidenced" },
            }
        });

        var evidence = new StubEvidenceClient { Enabled = true, NextResult = ServiceResult.Success(payload) };
        var backendAi = new StubAiMatchingClient();
        var adapter = new UnifiedAiMatchingAdapter(evidence, backendAi);

        var result = await adapter.EvaluateAsync(CreateRequest());

        Assert.Equal(UnifiedMatchStatuses.Ready, result.Status);
        Assert.Equal(78, result.MatchScore);
        Assert.Equal(UnifiedMatchSources.Evidence, result.MatchSource);
        Assert.Equal("retrieval-mlp-r2", result.EngineVersion);
        Assert.Equal("jd-evidence-v2.1", result.ReviewPolicyVersion);
        Assert.Equal("recognized_skills_and_experience", result.ScoreScope);
        Assert.Contains(".NET 8", result.MatchedSkills);
        Assert.Contains("Redis", result.MissingSkills);
        Assert.True(result.RawEvidencePayload.HasValue);
        Assert.Equal(1, evidence.ReviewCalls);
        Assert.Equal(0, backendAi.MatchCalls);
    }

    [Fact]
    public async Task EvaluateAsync_EvidenceReturnsNeedsReview_KeepsScoreNull()
    {
        var payload = JsonSerializer.SerializeToElement(new
        {
            status = "needs_review",
            score = (double?)null,
            summary = "Thiếu bằng chứng rõ ràng cho mốc thời gian."
        });

        var adapter = new UnifiedAiMatchingAdapter(
            new StubEvidenceClient { Enabled = true, NextResult = ServiceResult.Success(payload) },
            new StubAiMatchingClient());

        var result = await adapter.EvaluateAsync(CreateRequest());

        Assert.Equal(UnifiedMatchStatuses.NeedsReview, result.Status);
        Assert.Null(result.MatchScore);
        Assert.Equal(UnifiedMatchSources.Evidence, result.MatchSource);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("{\"skills\":[\"C#\"]}")]
    [InlineData("[\"item\"]")]
    public async Task EvaluateAsync_EvidenceEnabledWithInvalidRawText_ReturnsUnavailableWithoutCallingClient(string? rawText)
    {
        var evidence = new StubEvidenceClient { Enabled = true };
        var adapter = new UnifiedAiMatchingAdapter(evidence, new StubAiMatchingClient());

        var result = await adapter.EvaluateAsync(CreateRequest(rawText));

        Assert.Equal(UnifiedMatchStatuses.Unavailable, result.Status);
        Assert.Null(result.MatchScore);
        Assert.Equal(UnifiedMatchSources.Evidence, result.MatchSource);
        Assert.Equal(0, evidence.ReviewCalls);
    }

    [Fact]
    public async Task EvaluateAsync_EvidenceFails_DegradesGracefullyToUnavailable()
    {
        var evidence = new StubEvidenceClient
        {
            Enabled = true,
            NextResult = ServiceResult.InfrastructureError<JsonElement>("503 Service Unavailable")
        };
        var adapter = new UnifiedAiMatchingAdapter(evidence, new StubAiMatchingClient());

        var result = await adapter.EvaluateAsync(CreateRequest());

        Assert.Equal(UnifiedMatchStatuses.Unavailable, result.Status);
        Assert.Null(result.MatchScore);
        Assert.Equal(UnifiedMatchSources.Evidence, result.MatchSource);
    }

    [Fact]
    public async Task EvaluateAsync_EvidenceDisabledAndBackendAiSucceeds_ReturnsReady()
    {
        var backendResult = new AiMatchResultDto(
            MatchScore: 85,
            MatchedSkills: ["C#", ".NET 8"],
            MissingSkills: ["Redis"],
            MatchExplanation: "Phù hợp tốt.",
            ExplanationDetails: new AiMatchExplanationDto(
                Summary: "Phù hợp tốt.",
                Recommendations: ["Bổ sung kinh nghiệm Redis."]),
            Status: "ready",
            Meta: new AiResponseMetaDto(AlgorithmVersion: "1.0.0"));

        var evidence = new StubEvidenceClient { Enabled = false };
        var backendAi = new StubAiMatchingClient { NextResult = ServiceResult.Success(backendResult) };
        var adapter = new UnifiedAiMatchingAdapter(evidence, backendAi);

        var result = await adapter.EvaluateAsync(CreateRequest());

        Assert.Equal(UnifiedMatchStatuses.Ready, result.Status);
        Assert.Equal(85, result.MatchScore);
        Assert.Equal(UnifiedMatchSources.BackendAi, result.MatchSource);
        Assert.Equal("backend-ai-1.0.0", result.EngineVersion);
        Assert.Equal(["C#", ".NET 8"], result.MatchedSkills);
        Assert.Equal(["Redis"], result.MissingSkills);
        Assert.Equal(["Bổ sung kinh nghiệm Redis."], result.ImprovementSuggestions);
        Assert.Equal(0, evidence.ReviewCalls);
        Assert.Equal(1, backendAi.MatchCalls);
    }

    [Fact]
    public async Task EvaluateAsync_EvidenceDisabledAndBackendAiFails_DegradesGracefullyToUnavailable()
    {
        var adapter = new UnifiedAiMatchingAdapter(
            new StubEvidenceClient { Enabled = false },
            new StubAiMatchingClient { NextResult = ServiceResult.InfrastructureError<AiMatchResultDto>("Timeout") });

        var result = await adapter.EvaluateAsync(CreateRequest());

        Assert.Equal(UnifiedMatchStatuses.Unavailable, result.Status);
        Assert.Null(result.MatchScore);
        Assert.Equal(UnifiedMatchSources.BackendAi, result.MatchSource);
    }

    [Fact]
    public void UnifiedMatchHash_ReturnsStableSha256HexAndChangesWithContent()
    {
        var cvHash1 = UnifiedMatchHash.ComputeCvContentHash("CV text A", "{\"skills\":[\"C#\"]}");
        var cvHash2 = UnifiedMatchHash.ComputeCvContentHash("CV text A", "{\"skills\":[\"C#\"]}");
        var cvHashChanged = UnifiedMatchHash.ComputeCvContentHash("CV text B", "{\"skills\":[\"C#\"]}");

        Assert.Equal(64, cvHash1.Length);
        Assert.Equal(cvHash1, cvHash2);
        Assert.NotEqual(cvHash1, cvHashChanged);
        Assert.Matches("^[0-9a-f]{64}$", cvHash1);

        var jdHash1 = UnifiedMatchHash.ComputeJdContentHash("Backend", ".NET 8", "API", ["PostgreSQL", "C#"]);
        var jdHashReordered = UnifiedMatchHash.ComputeJdContentHash("Backend", ".NET 8", "API", ["c#", "postgresql"]);
        var jdHashChanged = UnifiedMatchHash.ComputeJdContentHash("Backend", ".NET 8, Redis", "API", ["PostgreSQL", "C#"]);

        Assert.Equal(64, jdHash1.Length);
        Assert.Equal(jdHash1, jdHashReordered);
        Assert.NotEqual(jdHash1, jdHashChanged);
    }
}
