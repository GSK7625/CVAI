using System.Security.Cryptography;
using System.Text;

namespace FutureCV.Application.Common.Security;

/// <summary>
/// Validates internal service API keys using fail-closed rules and constant-time comparison.
/// </summary>
public static class InternalApiKeyValidator
{
    public static bool IsValid(string? configuredApiKey, string? providedApiKey)
    {
        if (string.IsNullOrWhiteSpace(configuredApiKey) || string.IsNullOrWhiteSpace(providedApiKey))
        {
            return false;
        }

        var configuredBytes = Encoding.UTF8.GetBytes(configuredApiKey);
        var providedBytes = Encoding.UTF8.GetBytes(providedApiKey);
        return CryptographicOperations.FixedTimeEquals(configuredBytes, providedBytes);
    }
}
