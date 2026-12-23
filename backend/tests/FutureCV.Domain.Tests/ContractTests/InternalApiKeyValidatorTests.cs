using FutureCV.Application.Common.Security;
using Xunit;

namespace FutureCV.Domain.Tests.ContractTests;

public class InternalApiKeyValidatorTests
{
    [Theory]
    [InlineData(null, "secret-key-at-least-32-chars-long")]
    [InlineData("", "")]
    [InlineData("", "secret-key-at-least-32-chars-long")]
    [InlineData("   ", "   ")]
    [InlineData("   ", "secret-key-at-least-32-chars-long")]
    public void IsValid_MissingOrWhitespaceConfiguredKey_ReturnsFalse(string? configuredKey, string? providedKey)
    {
        Assert.False(InternalApiKeyValidator.IsValid(configuredKey, providedKey));
    }

    [Theory]
    [InlineData("secret-key-at-least-32-chars-long", null)]
    [InlineData("secret-key-at-least-32-chars-long", "")]
    [InlineData("secret-key-at-least-32-chars-long", "   ")]
    public void IsValid_MissingOrWhitespaceProvidedKey_ReturnsFalse(string configuredKey, string? providedKey)
    {
        Assert.False(InternalApiKeyValidator.IsValid(configuredKey, providedKey));
    }

    [Theory]
    [InlineData("secret-key-at-least-32-chars-long", "wrong-key-at-least-32-chars-long!")]
    [InlineData("secret-key-at-least-32-chars-long", "secret-key-at-least-32-chars")]
    [InlineData("secret-key-at-least-32-chars-long", "SECRET-KEY-AT-LEAST-32-CHARS-LONG")]
    [InlineData("secret-key-at-least-32-chars-long", "secret-key-at-least-32-chars-long ")]
    public void IsValid_MismatchedKeyOrLengthOrCase_ReturnsFalse(string configuredKey, string providedKey)
    {
        Assert.False(InternalApiKeyValidator.IsValid(configuredKey, providedKey));
    }

    [Fact]
    public void IsValid_ExactMatch_ReturnsTrue()
    {
        const string key = "futurecv-internal-key-0123456789abcdef";
        Assert.True(InternalApiKeyValidator.IsValid(key, key));
    }
}
