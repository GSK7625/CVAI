using FluentValidation;
using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.Interfaces;
using FutureCV.Application.Features.Admin.Services;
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

public class UserLockoutSessionRevocationTests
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
        public int DeleteCount { get; private set; }

        public void SetRefreshToken(string refreshToken) => CookieValue = refreshToken;

        public void DeleteRefreshToken()
        {
            CookieValue = null;
            DeleteCount++;
        }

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
        services.AddScoped<IIdentityService, IdentityService>();
        services.AddScoped<IAdminService, AdminService>();

        return (services.BuildServiceProvider(), cookies);
    }

    [Fact]
    public async Task LockUserAsync_SetsLockout_RotatesSecurityStamp_RevokesRefreshTokens_AndWritesAuditLog()
    {
        var (provider, cookies) = BuildTestProvider();
        using var _ = provider;
        using var scope = provider.CreateScope();

        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        await roleManager.CreateAsync(new IdentityRole<Guid>("Candidate"));

        var auth = scope.ServiceProvider.GetRequiredService<IAuthService>();
        var adminService = scope.ServiceProvider.GetRequiredService<IAdminService>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var reg = await auth.RegisterCandidateAsync(new RegisterCandidateRequest
        {
            Email = "locked-candidate@example.com",
            Password = "Password123",
            ConfirmPassword = "Password123",
            FullName = "Locked Candidate",
        });
        Assert.True(reg.IsSuccess);

        var secondLogin = await auth.LoginAsync(new LoginRequest("locked-candidate@example.com", "Password123"));
        Assert.True(secondLogin.IsSuccess);
        var refreshTokenValue = secondLogin.Data!.RefreshToken;

        var user = await userManager.FindByEmailAsync("locked-candidate@example.com");
        Assert.NotNull(user);
        var originalStamp = user!.SecurityStamp;
        var adminId = Guid.NewGuid();

        var lockResult = await adminService.LockUserAsync(adminId, user.Id, "Vi pham quy dinh", "127.0.0.1");
        Assert.True(lockResult.IsSuccess);

        var reloadedUser = await userManager.FindByIdAsync(user.Id.ToString());
        Assert.NotNull(reloadedUser);
        Assert.True(reloadedUser!.LockoutEnabled);
        Assert.NotNull(reloadedUser.LockoutEnd);
        Assert.True(reloadedUser.LockoutEnd > DateTimeOffset.UtcNow);
        Assert.NotEqual(originalStamp, reloadedUser.SecurityStamp);

        var userTokens = await db.RefreshTokens.Where(t => t.UserId == user.Id).ToListAsync();
        Assert.NotEmpty(userTokens);
        Assert.All(userTokens, t => Assert.NotNull(t.RevokedAt));

        var auditLog = await db.AuditLogs.SingleOrDefaultAsync(a =>
            a.UserId == adminId &&
            a.Action == "User.Locked" &&
            a.EntityType == "User" &&
            a.EntityId == user.Id.ToString());
        Assert.NotNull(auditLog);

        var deleteCountBefore = cookies.DeleteCount;
        var refreshAttempt = await auth.RefreshTokenAsync(new RefreshTokenRequest { RefreshToken = refreshTokenValue });
        Assert.False(refreshAttempt.IsSuccess);
        Assert.True(cookies.DeleteCount > deleteCountBefore);

        var loginAttempt = await auth.LoginAsync(new LoginRequest("locked-candidate@example.com", "Password123"));
        Assert.False(loginAttempt.IsSuccess);
    }

    [Fact]
    public async Task RefreshTokenAsync_WhenUserIsLocked_ReturnsForbiddenEvenIfTokenNotRevoked()
    {
        var (provider, cookies) = BuildTestProvider();
        using var _ = provider;
        using var scope = provider.CreateScope();

        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        await roleManager.CreateAsync(new IdentityRole<Guid>("Candidate"));

        var auth = scope.ServiceProvider.GetRequiredService<IAuthService>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();

        var reg = await auth.RegisterCandidateAsync(new RegisterCandidateRequest
        {
            Email = "direct-lock@example.com",
            Password = "Password123",
            ConfirmPassword = "Password123",
            FullName = "Direct Lock User",
        });
        Assert.True(reg.IsSuccess);
        var activeRefreshToken = reg.Data!.RefreshToken;

        var user = await userManager.FindByEmailAsync("direct-lock@example.com");
        Assert.NotNull(user);
        await userManager.SetLockoutEnabledAsync(user!, true);
        await userManager.SetLockoutEndDateAsync(user!, DateTimeOffset.MaxValue);

        var deleteCountBefore = cookies.DeleteCount;
        var refreshResult = await auth.RefreshTokenAsync(new RefreshTokenRequest { RefreshToken = activeRefreshToken });

        Assert.False(refreshResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, refreshResult.ErrorType);
        Assert.True(cookies.DeleteCount > deleteCountBefore);
    }

    [Fact]
    public async Task LockUserAsync_WhenTargetIsAdmin_IsRejected_WithoutLockingOrAuditLog()
    {
        var (provider, _) = BuildTestProvider();
        using var _ = provider;
        using var scope = provider.CreateScope();

        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        await roleManager.CreateAsync(new IdentityRole<Guid>("Admin"));

        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
        var adminService = scope.ServiceProvider.GetRequiredService<IAdminService>();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var targetAdmin = new AppUser
        {
            Id = Guid.NewGuid(),
            UserName = "target-admin@example.com",
            Email = "target-admin@example.com",
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow,
            IsDeleted = false,
        };
        var createResult = await userManager.CreateAsync(targetAdmin, "Password123");
        Assert.True(createResult.Succeeded);
        await userManager.AddToRoleAsync(targetAdmin, "Admin");

        var actingAdminId = Guid.NewGuid();
        var lockResult = await adminService.LockUserAsync(actingAdminId, targetAdmin.Id, "Test", "127.0.0.1");

        Assert.False(lockResult.IsSuccess);

        var reloadedTarget = await userManager.FindByIdAsync(targetAdmin.Id.ToString());
        Assert.NotNull(reloadedTarget);
        Assert.Null(reloadedTarget!.LockoutEnd);

        var lockAudit = await db.AuditLogs.AnyAsync(a =>
            a.Action == "User.Locked" &&
            a.EntityType == "User" &&
            a.EntityId == targetAdmin.Id.ToString());
        Assert.False(lockAudit);
    }

    [Fact]
    public async Task DisableUserAsync_And_EnableUserAsync_RotateSecurityStamp_AndWriteAuditLogs()
    {
        var (provider, _) = BuildTestProvider();
        using var _ = provider;
        using var scope = provider.CreateScope();

        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        await roleManager.CreateAsync(new IdentityRole<Guid>("Candidate"));

        var auth = scope.ServiceProvider.GetRequiredService<IAuthService>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var reg = await auth.RegisterCandidateAsync(new RegisterCandidateRequest
        {
            Email = "disable-enable@example.com",
            Password = "Password123",
            ConfirmPassword = "Password123",
            FullName = "Disable Enable User",
        });
        Assert.True(reg.IsSuccess);

        var user = await userManager.FindByEmailAsync("disable-enable@example.com");
        Assert.NotNull(user);
        var originalStamp = user!.SecurityStamp;
        var adminId = Guid.NewGuid();

        var disableResult = await auth.DisableUserAsync(user.Id, adminId);
        Assert.True(disableResult.IsSuccess);

        var disabledUser = await userManager.FindByIdAsync(user.Id.ToString());
        Assert.NotNull(disabledUser);
        Assert.True(disabledUser!.IsDeleted);
        Assert.NotEqual(originalStamp, disabledUser.SecurityStamp);

        var tokens = await db.RefreshTokens.Where(t => t.UserId == user.Id).ToListAsync();
        Assert.NotEmpty(tokens);
        Assert.All(tokens, t => Assert.NotNull(t.RevokedAt));

        var disableAudit = await db.AuditLogs.SingleOrDefaultAsync(a =>
            a.UserId == adminId &&
            a.Action == "User.Disabled" &&
            a.EntityType == "User" &&
            a.EntityId == user.Id.ToString());
        Assert.NotNull(disableAudit);

        var enableResult = await auth.EnableUserAsync(user.Id, adminId);
        Assert.True(enableResult.IsSuccess);

        var enabledUser = await userManager.FindByIdAsync(user.Id.ToString());
        Assert.NotNull(enabledUser);
        Assert.False(enabledUser!.IsDeleted);

        var enableAudit = await db.AuditLogs.SingleOrDefaultAsync(a =>
            a.UserId == adminId &&
            a.Action == "User.Enabled" &&
            a.EntityType == "User" &&
            a.EntityId == user.Id.ToString());
        Assert.NotNull(enableAudit);
    }

    [Fact]
    public async Task IdentityService_GetUsersAndStats_FilterByRoleAndCountWithoutNPlusOne()
    {
        var (provider, _) = BuildTestProvider();
        using var _ = provider;
        using var scope = provider.CreateScope();

        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        await roleManager.CreateAsync(new IdentityRole<Guid>("Candidate"));
        await roleManager.CreateAsync(new IdentityRole<Guid>("Employer"));

        var auth = scope.ServiceProvider.GetRequiredService<IAuthService>();
        var identityService = scope.ServiceProvider.GetRequiredService<IIdentityService>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();

        Assert.True((await auth.RegisterCandidateAsync(new RegisterCandidateRequest
        {
            Email = "cand1@example.com",
            Password = "Password123",
            ConfirmPassword = "Password123",
            FullName = "Cand 1",
        })).IsSuccess);
        Assert.True((await auth.RegisterCandidateAsync(new RegisterCandidateRequest
        {
            Email = "cand2@example.com",
            Password = "Password123",
            ConfirmPassword = "Password123",
            FullName = "Cand 2",
        })).IsSuccess);
        Assert.True((await auth.RegisterEmployerAsync(new RegisterEmployerRequest
        {
            Email = "emp1@example.com",
            Password = "Password123",
            ConfirmPassword = "Password123",
            FullName = "Emp 1",
            Gender = "Male",
            Phone = "0912345678",
            CompanyName = "Test Co",
        })).IsSuccess);

        var cand1 = await userManager.FindByEmailAsync("cand1@example.com");
        Assert.NotNull(cand1);
        Assert.True((await identityService.LockUserAsync(cand1!.Id)).IsSuccess);

        var filtered = await identityService.GetUsersAsync(
            new FutureCV.Application.Features.Admin.DTOs.UserQueryFilter(Role: "Candidate"));
        Assert.Equal(2, filtered.TotalCount);
        Assert.All(filtered.Items, u => Assert.Contains("Candidate", u.Roles));

        var stats = await identityService.GetUserStatsAsync();
        Assert.Equal(3, stats.TotalUsers);
        Assert.Equal(2, stats.TotalCandidates);
        Assert.Equal(1, stats.TotalEmployers);
        Assert.Equal(1, stats.LockedUsersCount);
        Assert.Equal(3, stats.NewUsersLast30Days);
    }
}
