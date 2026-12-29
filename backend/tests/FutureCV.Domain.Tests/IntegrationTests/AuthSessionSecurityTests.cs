using FluentValidation;
using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Auth.DTOs;
using FutureCV.Application.Features.Auth.Interfaces;
using FutureCV.Infrastructure.Identity;
using FutureCV.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class AuthSessionSecurityTests
{
    private sealed class StubEmailService : IEmailService
    {
        public Task SendEmailAsync(string toEmail, string subject, string bodyHtml, CancellationToken cancellationToken = default)
            => Task.CompletedTask;
    }

    private sealed class StubGoogleTokenValidator : IGoogleTokenValidator
    {
        public Task<GoogleTokenPayload?> ValidateAsync(string idToken) => Task.FromResult<GoogleTokenPayload?>(null);
    }

    private sealed class StubTokenCookieService : ITokenCookieService
    {
        public string? CookieValue { get; private set; }

        public void SetRefreshToken(string refreshToken) => CookieValue = refreshToken;
        public void DeleteRefreshToken() => CookieValue = null;
        public string? GetRefreshToken() => CookieValue;
    }

    private static (ServiceProvider Provider, StubTokenCookieService Cookies) BuildTestProvider()
    {
        var services = new ServiceCollection();
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Key"] = "TEST_ONLY_JWT_SIGNING_KEY_AT_LEAST_32_CHARS!",
                ["Jwt:Issuer"] = "FutureCV.Test",
                ["Jwt:Audience"] = "FutureCV.Test",
                ["Jwt:AccessTokenExpiryMinutes"] = "15",
                ["Jwt:RefreshTokenExpiryDays"] = "7",
            })
            .Build();

        var dbName = Guid.NewGuid().ToString();
        services.AddSingleton<IConfiguration>(config);
        services.AddLogging();
        services.AddDataProtection();
        services.AddDbContext<ApplicationDbContext>(o => o
            .UseInMemoryDatabase(dbName)
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning)));
        services.AddScoped<IApplicationDbContext>(sp => sp.GetRequiredService<ApplicationDbContext>());

        services.AddIdentityCore<AppUser>(o =>
            {
                o.Password.RequireDigit = true;
                o.Password.RequiredLength = 6;
                o.Password.RequireUppercase = true;
                o.Password.RequireLowercase = true;
                o.Password.RequireNonAlphanumeric = false;
            })
            .AddRoles<IdentityRole<Guid>>()
            .AddEntityFrameworkStores<ApplicationDbContext>()
            .AddDefaultTokenProviders();

        services.AddValidatorsFromAssembly(typeof(FutureCV.Application.DependencyInjection).Assembly);
        services.AddScoped<IJwtTokenService, JwtTokenService>();
        var cookies = new StubTokenCookieService();
        services.AddSingleton(cookies);
        services.AddSingleton<ITokenCookieService>(cookies);
        services.AddSingleton<IEmailService, StubEmailService>();
        services.AddSingleton<IGoogleTokenValidator, StubGoogleTokenValidator>();
        services.AddScoped<IAuthService, AuthService>();

        return (services.BuildServiceProvider(), cookies);
    }

    [Fact]
    public async Task RefreshTokenAsync_RotatesToken_AndReuseOfRevokedTokenRevokesAllSessions()
    {
        var (provider, cookies) = BuildTestProvider();
        using var _ = provider;
        using var scope = provider.CreateScope();

        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        await roleManager.CreateAsync(new IdentityRole<Guid>("Candidate"));

        var auth = scope.ServiceProvider.GetRequiredService<IAuthService>();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var reg = await auth.RegisterCandidateAsync(new RegisterCandidateRequest
        {
            Email = "rotation-user@example.com",
            Password = "Password123",
            ConfirmPassword = "Password123",
            FullName = "Rotation User"
        });
        Assert.True(reg.IsSuccess);
        var token1 = cookies.CookieValue;
        Assert.False(string.IsNullOrWhiteSpace(token1));

        // Rotate token1 -> token2
        var refresh1 = await auth.RefreshTokenAsync(new RefreshTokenRequest { RefreshToken = token1 });
        Assert.True(refresh1.IsSuccess);
        var token2 = cookies.CookieValue;
        Assert.False(string.IsNullOrWhiteSpace(token2));
        Assert.NotEqual(token1, token2);

        var tokensAfterRotate = await db.RefreshTokens.AsNoTracking().ToListAsync();
        Assert.Equal(2, tokensAfterRotate.Count);
        var revokedFirst = Assert.Single(tokensAfterRotate, t => t.RevokedAt != null);
        Assert.NotNull(revokedFirst.ReplacedByTokenId);

        // Reuse revoked token1 -> must fail and revoke ALL sessions (including token2)
        var reuseAttempt = await auth.RefreshTokenAsync(new RefreshTokenRequest { RefreshToken = token1 });
        Assert.False(reuseAttempt.IsSuccess);
        Assert.Equal(ServiceErrorType.Unauthorized, reuseAttempt.ErrorType);

        var tokensAfterReuse = await db.RefreshTokens.AsNoTracking().ToListAsync();
        Assert.All(tokensAfterReuse, t => Assert.NotNull(t.RevokedAt));

        // token2 is now also revoked and cannot be used
        var refresh2 = await auth.RefreshTokenAsync(new RefreshTokenRequest { RefreshToken = token2 });
        Assert.False(refresh2.IsSuccess);
        Assert.Equal(ServiceErrorType.Unauthorized, refresh2.ErrorType);
    }

    [Fact]
    public async Task ChangePasswordAsync_RevokesPreviousRefreshTokens_AndAllowsLoginWithNewPassword()
    {
        var (provider, cookies) = BuildTestProvider();
        using var _ = provider;
        using var scope = provider.CreateScope();

        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        await roleManager.CreateAsync(new IdentityRole<Guid>("Candidate"));

        var auth = scope.ServiceProvider.GetRequiredService<IAuthService>();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var reg = await auth.RegisterCandidateAsync(new RegisterCandidateRequest
        {
            Email = "changepw-user@example.com",
            Password = "OldPassword123",
            ConfirmPassword = "OldPassword123",
            FullName = "Change PW User"
        });
        Assert.True(reg.IsSuccess);
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
        var user = await userManager.FindByEmailAsync("changepw-user@example.com");
        Assert.NotNull(user);
        var userId = user!.Id;
        var token1 = cookies.CookieValue;

        var changeResult = await auth.ChangePasswordAsync(
            userId,
            new ChangePasswordRequest("OldPassword123", "NewPassword456", "NewPassword456"));
        Assert.True(changeResult.IsSuccess);
        var token2 = cookies.CookieValue;
        Assert.NotEqual(token1, token2);

        var storedTokens = await db.RefreshTokens.AsNoTracking().Where(t => t.UserId == userId).ToListAsync();
        Assert.True(storedTokens.Count >= 2);
        Assert.Contains(storedTokens, t => t.RevokedAt != null);
        Assert.Single(storedTokens, t => t.RevokedAt == null);

        var oldLogin = await auth.LoginAsync(new LoginRequest("changepw-user@example.com", "OldPassword123"));
        Assert.False(oldLogin.IsSuccess);

        var newLogin = await auth.LoginAsync(new LoginRequest("changepw-user@example.com", "NewPassword456"));
        Assert.True(newLogin.IsSuccess);
    }

    [Fact]
    public async Task LogoutAllAsync_RevokesAllActiveRefreshTokens()
    {
        var (provider, _) = BuildTestProvider();
        using var _ = provider;
        using var scope = provider.CreateScope();

        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        await roleManager.CreateAsync(new IdentityRole<Guid>("Candidate"));

        var auth = scope.ServiceProvider.GetRequiredService<IAuthService>();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var reg = await auth.RegisterCandidateAsync(new RegisterCandidateRequest
        {
            Email = "logoutall-user@example.com",
            Password = "Password123",
            ConfirmPassword = "Password123",
            FullName = "Logout All User"
        });
        Assert.True(reg.IsSuccess);
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
        var user = await userManager.FindByEmailAsync("logoutall-user@example.com");
        Assert.NotNull(user);
        var userId = user!.Id;

        var login2 = await auth.LoginAsync(new LoginRequest("logoutall-user@example.com", "Password123"));
        Assert.True(login2.IsSuccess);

        var activeBefore = await db.RefreshTokens.AsNoTracking()
            .CountAsync(t => t.UserId == userId && t.RevokedAt == null);
        Assert.Equal(2, activeBefore);

        var logoutAll = await auth.LogoutAllAsync(userId);
        Assert.True(logoutAll.IsSuccess);

        var activeAfter = await db.RefreshTokens.AsNoTracking()
            .CountAsync(t => t.UserId == userId && t.RevokedAt == null);
        Assert.Equal(0, activeAfter);
    }
}
