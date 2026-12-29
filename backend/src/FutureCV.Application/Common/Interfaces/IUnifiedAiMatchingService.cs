using FutureCV.Application.Features.AiMatching.DTOs;

namespace FutureCV.Application.Common.Interfaces;

/// <summary>
/// Unified application port abstracting the active AI Matching Engine
/// (offline CPU evidence service or backend-ai FastAPI service).
/// </summary>
public interface IUnifiedAiMatchingService
{
    Task<UnifiedMatchResult> EvaluateAsync(
        UnifiedMatchRequest request,
        string? correlationId = null,
        CancellationToken cancellationToken = default);
}
