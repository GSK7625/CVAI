using FutureCV.Application.Common.Security;
using FutureCV.Application.Features.Candidate.DTOs;
using FutureCV.Application.Features.Candidate.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FutureCV.Api.Controllers;

/// <summary>
/// Internal endpoints for AI microservice webhooks and asynchronous callbacks.
/// Protected via mandatory X-Internal-Api-Key header using constant-time comparison.
/// </summary>
[ApiController]
[Route("api/internal/cvs")]
[AllowAnonymous]
public class InternalAiController : ApiControllerBase
{
    private readonly ICandidateService _candidateService;
    private readonly IConfiguration _configuration;

    public InternalAiController(ICandidateService candidateService, IConfiguration configuration)
    {
        _candidateService = candidateService;
        _configuration = configuration;
    }

    /// <summary>
    /// Webhook called by the Python AI microservice when CV parsing is complete.
    /// Updates CVParsers in PostgreSQL.
    /// </summary>
    [HttpPost("{cvId:guid}/ai-callback")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ProcessAiCallback(
        Guid cvId,
        [FromBody] AiCvCallbackRequest request,
        CancellationToken cancellationToken)
    {
        // Fail-closed: always require configured "InternalAi:ApiKey" and constant-time match.
        var configuredApiKey = _configuration["InternalAi:ApiKey"];
        if (!Request.Headers.TryGetValue("X-Internal-Api-Key", out var providedKeyValues) ||
            providedKeyValues.Count != 1 ||
            !InternalApiKeyValidator.IsValid(configuredApiKey, providedKeyValues[0]))
        {
            return Unauthorized(new { message = "Invalid or missing internal API key." });
        }

        var result = await _candidateService.ProcessAiCvCallbackAsync(cvId, request, cancellationToken);
        return ToHttpResult(result);
    }
}
