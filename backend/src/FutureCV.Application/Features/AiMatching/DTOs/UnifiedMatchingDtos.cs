using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace FutureCV.Application.Features.AiMatching.DTOs;

public static class UnifiedMatchStatuses
{
    public const string Ready = "ready";
    public const string NeedsReview = "needs_review";
    public const string Unavailable = "unavailable";
}

public static class UnifiedMatchSources
{
    public const string Evidence = "evidence";
    public const string BackendAi = "backend-ai";
}

public sealed record UnifiedMatchRequest(
    Guid CvId,
    Guid JobId,
    string? CvRawText,
    AiStructuredCvDto? StructuredCv,
    string JobTitle,
    string? JobRequirements,
    string? JobDescription,
    IReadOnlyList<string> RequiredSkills,
    IReadOnlyList<string> PreferredSkills);

public sealed record UnifiedMatchResult(
    string Status,
    int? MatchScore,
    string MatchSource,
    string EngineVersion,
    string? ReviewPolicyVersion,
    string? ScoreScope,
    IReadOnlyList<string> MatchedSkills,
    IReadOnlyList<string> MissingSkills,
    IReadOnlyList<string> ImprovementSuggestions,
    string Explanation,
    JsonElement? RawEvidencePayload = null);

public static class UnifiedMatchHash
{
    public static string ComputeCvContentHash(string? rawText, string? parsedDataJson)
    {
        var canonical = $"{Normalize(rawText)}\n---\n{Normalize(parsedDataJson)}";
        return ComputeSha256Hex(canonical);
    }

    public static string ComputeJdContentHash(
        string title,
        string? requirements,
        string? description,
        IEnumerable<string> skills)
    {
        var normalizedSkills = string.Join(
            ",",
            skills
                .Where(s => !string.IsNullOrWhiteSpace(s))
                .Select(s => s.Trim().ToLowerInvariant())
                .Distinct(StringComparer.Ordinal)
                .OrderBy(s => s, StringComparer.Ordinal));

        var canonical = $"{Normalize(title)}\n---\n{Normalize(requirements)}\n---\n{Normalize(description)}\n---\n{normalizedSkills}";
        return ComputeSha256Hex(canonical);
    }

    private static string Normalize(string? value) => (value ?? string.Empty).Trim();

    private static string ComputeSha256Hex(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }
}
