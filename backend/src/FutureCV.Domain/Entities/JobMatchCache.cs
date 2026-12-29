using FutureCV.Domain.Common;
using FutureCV.Domain.Exceptions;

namespace FutureCV.Domain.Entities;

/// <summary>
/// Cached AI Matching result for a versioned (CV, JD, EngineVersion) pair.
/// Only "ready" and "needs_review" outcomes are persisted; transient "unavailable" errors are never cached.
/// </summary>
public class JobMatchCache : BaseEntity
{
    public const string StatusReady = "ready";
    public const string StatusNeedsReview = "needs_review";

    public Guid CvId { get; private set; }
    public Guid JobId { get; private set; }
    public string CvContentHash { get; private set; } = string.Empty;
    public string JdContentHash { get; private set; } = string.Empty;
    public string EngineVersion { get; private set; } = string.Empty;
    public string MatchSource { get; private set; } = string.Empty;
    public string Status { get; private set; } = string.Empty;
    public int? MatchScore { get; private set; }
    public string? ReviewPolicyVersion { get; private set; }
    public string? ScoreScope { get; private set; }
    public string? CriteriaEvidenceJson { get; private set; }
    public string? MatchedSkillsJson { get; private set; }
    public string? MissingSkillsJson { get; private set; }
    public string? ImprovementSuggestionsJson { get; private set; }
    public string? Explanation { get; private set; }
    public DateTime ComputedAt { get; private set; }

    public CandidateCv Cv { get; private set; } = null!;
    public Job Job { get; private set; } = null!;

    private JobMatchCache()
    {
    }

    public static JobMatchCache Create(
        Guid cvId,
        Guid jobId,
        string cvContentHash,
        string jdContentHash,
        string engineVersion,
        string matchSource,
        string status,
        int? matchScore,
        string? reviewPolicyVersion = null,
        string? scoreScope = null,
        string? criteriaEvidenceJson = null,
        string? matchedSkillsJson = null,
        string? missingSkillsJson = null,
        string? improvementSuggestionsJson = null,
        string? explanation = null,
        DateTime? computedAt = null)
    {
        if (cvId == Guid.Empty)
            throw new DomainException("CvId must not be empty.");

        if (jobId == Guid.Empty)
            throw new DomainException("JobId must not be empty.");

        if (string.IsNullOrWhiteSpace(cvContentHash))
            throw new DomainException("CvContentHash is required.");

        if (string.IsNullOrWhiteSpace(jdContentHash))
            throw new DomainException("JdContentHash is required.");

        if (string.IsNullOrWhiteSpace(engineVersion))
            throw new DomainException("EngineVersion is required.");

        if (string.IsNullOrWhiteSpace(matchSource))
            throw new DomainException("MatchSource is required.");

        var normalizedStatus = status?.Trim().ToLowerInvariant();
        if (normalizedStatus is not (StatusReady or StatusNeedsReview))
            throw new DomainException($"JobMatchCache status must be '{StatusReady}' or '{StatusNeedsReview}'.");

        if (normalizedStatus == StatusNeedsReview && matchScore.HasValue)
            throw new DomainException("MatchScore must be null when status is 'needs_review'.");

        if (matchScore is < 0 or > 100)
            throw new DomainException("MatchScore must be between 0 and 100.");

        return new JobMatchCache
        {
            CvId = cvId,
            JobId = jobId,
            CvContentHash = cvContentHash.Trim(),
            JdContentHash = jdContentHash.Trim(),
            EngineVersion = engineVersion.Trim(),
            MatchSource = matchSource.Trim(),
            Status = normalizedStatus,
            MatchScore = matchScore,
            ReviewPolicyVersion = string.IsNullOrWhiteSpace(reviewPolicyVersion) ? null : reviewPolicyVersion.Trim(),
            ScoreScope = string.IsNullOrWhiteSpace(scoreScope) ? null : scoreScope.Trim(),
            CriteriaEvidenceJson = criteriaEvidenceJson,
            MatchedSkillsJson = matchedSkillsJson,
            MissingSkillsJson = missingSkillsJson,
            ImprovementSuggestionsJson = improvementSuggestionsJson,
            Explanation = explanation,
            ComputedAt = computedAt ?? DateTime.UtcNow,
        };
    }
}
