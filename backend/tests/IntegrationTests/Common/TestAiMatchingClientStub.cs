using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.AiMatching.DTOs;

namespace FutureCV.IntegrationTests.Common;

public sealed class TestAiMatchingClientStub : IAiMatchingClient
{
    private readonly Func<AiMatchRequest, ServiceResult<AiMatchResultDto>>? _handler;

    public TestAiMatchingClientStub(Func<AiMatchRequest, ServiceResult<AiMatchResultDto>>? handler = null)
    {
        _handler = handler;
    }

    public int CallCount { get; private set; }

    public Task<ServiceResult<AiMatchResultDto>> MatchAsync(
        AiMatchRequest request,
        string? correlationId = null,
        CancellationToken cancellationToken = default)
    {
        CallCount++;
        var result = _handler is not null
            ? _handler(request)
            : ServiceResult.InfrastructureError<AiMatchResultDto>("Unavailable");

        return Task.FromResult(result);
    }
}
