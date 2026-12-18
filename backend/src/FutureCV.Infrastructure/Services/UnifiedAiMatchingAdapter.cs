using System.Text.Json;
using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Features.AiMatching.DTOs;

namespace FutureCV.Infrastructure.Services;

/// <summary>
/// Adapter that routes matching evaluations to either the offline CPU evidence service
/// or backend-ai FastAPI service behind one normalized contract.
/// </summary>
public sealed class UnifiedAiMatchingAdapter : IUnifiedAiMatchingService
{
    private const int MaxCvRawTextLength = 30_000;
    private const string DefaultEvidenceEngineVersion = "retrieval-mlp-r2";
    private const string DefaultBackendAiEngineVersion = "backend-ai-v1";

    private readonly IEvidenceReviewClient _evidenceClient;
    private readonly IAiMatchingClient _aiMatchingClient;

    public UnifiedAiMatchingAdapter(
        IEvidenceReviewClient evidenceClient,
        IAiMatchingClient aiMatchingClient)
    {
        _evidenceClient = evidenceClient;
        _aiMatchingClient = aiMatchingClient;
    }

    public async Task<UnifiedMatchResult> EvaluateAsync(
        UnifiedMatchRequest request,
        string? correlationId = null,
        CancellationToken cancellationToken = default)
    {
        if (_evidenceClient.Enabled)
        {
            return await EvaluateWithEvidenceAsync(request, cancellationToken);
        }

        return await EvaluateWithBackendAiAsync(request, correlationId, cancellationToken);
    }

    private async Task<UnifiedMatchResult> EvaluateWithEvidenceAsync(
        UnifiedMatchRequest request,
        CancellationToken cancellationToken)
    {
        var rawText = request.CvRawText;
        if (!IsValidRawCvText(rawText))
        {
            return new UnifiedMatchResult(
                Status: UnifiedMatchStatuses.Unavailable,
                MatchScore: null,
                MatchSource: UnifiedMatchSources.Evidence,
                EngineVersion: DefaultEvidenceEngineVersion,
                ReviewPolicyVersion: null,
                ScoreScope: null,
                MatchedSkills: [],
                MissingSkills: [],
                ImprovementSuggestions: [],
                Explanation: "CV chưa có văn bản gốc hợp lệ để đối chiếu.",
                RawEvidencePayload: null);
        }

        var jdText = string.IsNullOrWhiteSpace(request.JobRequirements)
            ? request.JobDescription
            : request.JobRequirements;

        var response = await _evidenceClient.ReviewAsync(rawText!, jdText ?? string.Empty, request.JobTitle, cancellationToken);
        if (!response.IsSuccess)
        {
            return new UnifiedMatchResult(
                Status: UnifiedMatchStatuses.Unavailable,
                MatchScore: null,
                MatchSource: UnifiedMatchSources.Evidence,
                EngineVersion: DefaultEvidenceEngineVersion,
                ReviewPolicyVersion: null,
                ScoreScope: null,
                MatchedSkills: [],
                MissingSkills: [],
                ImprovementSuggestions: [],
                Explanation: response.ErrorMessage ?? "Dịch vụ AI đối chiếu tạm thời không khả dụng.",
                RawEvidencePayload: null);
        }

        return MapEvidencePayload(response.Data);
    }

    private async Task<UnifiedMatchResult> EvaluateWithBackendAiAsync(
        UnifiedMatchRequest request,
        string? correlationId,
        CancellationToken cancellationToken)
    {
        var aiRequest = new AiMatchRequest(
            Cv: request.StructuredCv ?? new AiStructuredCvDto(),
            Job: new AiStructuredJobDto(
                Title: request.JobTitle,
                Description: string.IsNullOrWhiteSpace(request.JobRequirements)
                    ? (request.JobDescription ?? string.Empty)
                    : request.JobRequirements,
                RequiredSkills: request.RequiredSkills.ToList(),
                PreferredSkills: request.PreferredSkills.ToList()));

        var response = await _aiMatchingClient.MatchAsync(aiRequest, correlationId, cancellationToken);
        if (!response.IsSuccess || response.Data is null)
        {
            return new UnifiedMatchResult(
                Status: UnifiedMatchStatuses.Unavailable,
                MatchScore: null,
                MatchSource: UnifiedMatchSources.BackendAi,
                EngineVersion: DefaultBackendAiEngineVersion,
                ReviewPolicyVersion: null,
                ScoreScope: null,
                MatchedSkills: [],
                MissingSkills: [],
                ImprovementSuggestions: [],
                Explanation: response.ErrorMessage ?? "Dịch vụ AI đối chiếu tạm thời không khả dụng.",
                RawEvidencePayload: null);
        }

        var dto = response.Data;
        var engineVersion = string.IsNullOrWhiteSpace(dto.Meta.AlgorithmVersion)
            ? DefaultBackendAiEngineVersion
            : $"backend-ai-{dto.Meta.AlgorithmVersion}";

        var isNeedsReview = string.Equals(dto.Status, UnifiedMatchStatuses.NeedsReview, StringComparison.OrdinalIgnoreCase);
        var explanation = dto.MatchExplanation
            ?? dto.ExplanationDetails?.Summary
            ?? dto.Warning
            ?? string.Empty;

        return new UnifiedMatchResult(
            Status: isNeedsReview ? UnifiedMatchStatuses.NeedsReview : UnifiedMatchStatuses.Ready,
            MatchScore: isNeedsReview ? null : Math.Clamp(dto.MatchScore, 0, 100),
            MatchSource: UnifiedMatchSources.BackendAi,
            EngineVersion: engineVersion,
            ReviewPolicyVersion: null,
            ScoreScope: null,
            MatchedSkills: dto.MatchedSkills,
            MissingSkills: dto.MissingSkills,
            ImprovementSuggestions: dto.ExplanationDetails?.Recommendations ?? [],
            Explanation: explanation,
            RawEvidencePayload: null);
    }

    private static bool IsValidRawCvText(string? rawText)
    {
        if (string.IsNullOrWhiteSpace(rawText) || rawText.Length > MaxCvRawTextLength)
        {
            return false;
        }

        var trimmed = rawText.TrimStart();
        return !trimmed.StartsWith('{') && !trimmed.StartsWith('[');
    }

    private static UnifiedMatchResult MapEvidencePayload(JsonElement payload)
    {
        var rawStatus = ReadString(payload, "status")?.Trim().ToLowerInvariant();
        var engineVersion = ReadString(payload, "engine_version") ?? DefaultEvidenceEngineVersion;
        var reviewPolicyVersion = ReadString(payload, "review_policy_version");
        var scoreScope = ReadString(payload, "score_scope");
        var summary = ReadString(payload, "summary") ?? ReadString(payload, "explanation") ?? string.Empty;
        var parsedScore = ReadRoundedScore(payload, "score");

        var (matchedSkills, missingSkills) = ExtractAssessmentSkills(payload);

        string normalizedStatus;
        int? normalizedScore;

        if (rawStatus == UnifiedMatchStatuses.Unavailable)
        {
            normalizedStatus = UnifiedMatchStatuses.Unavailable;
            normalizedScore = null;
        }
        else if (rawStatus == UnifiedMatchStatuses.NeedsReview || parsedScore is null)
        {
            normalizedStatus = UnifiedMatchStatuses.NeedsReview;
            normalizedScore = null;
        }
        else
        {
            normalizedStatus = UnifiedMatchStatuses.Ready;
            normalizedScore = parsedScore;
        }

        return new UnifiedMatchResult(
            Status: normalizedStatus,
            MatchScore: normalizedScore,
            MatchSource: UnifiedMatchSources.Evidence,
            EngineVersion: engineVersion,
            ReviewPolicyVersion: reviewPolicyVersion,
            ScoreScope: scoreScope,
            MatchedSkills: matchedSkills,
            MissingSkills: missingSkills,
            ImprovementSuggestions: [],
            Explanation: summary,
            RawEvidencePayload: payload);
    }

    private static (List<string> Matched, List<string> Missing) ExtractAssessmentSkills(JsonElement payload)
    {
        var matched = new List<string>();
        var missing = new List<string>();

        if (payload.ValueKind != JsonValueKind.Object ||
            !payload.TryGetProperty("assessments", out var assessments) ||
            assessments.ValueKind != JsonValueKind.Array)
        {
            return (matched, missing);
        }

        foreach (var item in assessments.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object)
            {
                continue;
            }

            var label = ReadString(item, "criterion") ?? ReadString(item, "skill") ?? ReadString(item, "requirement");
            if (string.IsNullOrWhiteSpace(label))
            {
                continue;
            }

            var verdict = (ReadString(item, "verdict") ?? ReadString(item, "status"))?.Trim().ToLowerInvariant();
            if (verdict is "met" or "matched" or "supported")
            {
                matched.Add(label);
            }
            else if (verdict is "not_evidenced" or "missing" or "unmet")
            {
                missing.Add(label);
            }
        }

        return (matched, missing);
    }

    private static string? ReadString(JsonElement element, string propertyName)
    {
        if (element.ValueKind != JsonValueKind.Object ||
            !element.TryGetProperty(propertyName, out var prop) ||
            prop.ValueKind != JsonValueKind.String)
        {
            return null;
        }

        return prop.GetString();
    }

    private static int? ReadRoundedScore(JsonElement element, string propertyName)
    {
        if (element.ValueKind != JsonValueKind.Object ||
            !element.TryGetProperty(propertyName, out var prop) ||
            prop.ValueKind != JsonValueKind.Number ||
            !prop.TryGetDouble(out var score))
        {
            return null;
        }

        return Math.Clamp((int)Math.Round(score, MidpointRounding.AwayFromZero), 0, 100);
    }
}
