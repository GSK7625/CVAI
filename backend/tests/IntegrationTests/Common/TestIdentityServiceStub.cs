using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;

namespace FutureCV.IntegrationTests.Common;

public sealed class TestIdentityServiceStub : IIdentityService
{
    private readonly string? _defaultEmail;
    private readonly IReadOnlyDictionary<Guid, string?>? _emailsByUserId;

    public TestIdentityServiceStub(
        string? defaultEmail = "user@example.com",
        IReadOnlyDictionary<Guid, string?>? emailsByUserId = null)
    {
        _defaultEmail = defaultEmail;
        _emailsByUserId = emailsByUserId;
    }

    public int SingleCalls { get; private set; }
    public int BatchCalls { get; private set; }

    public Task<string?> GetUserEmailAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        SingleCalls++;
        if (_emailsByUserId is not null)
        {
            return Task.FromResult(_emailsByUserId.GetValueOrDefault(userId));
        }

        return Task.FromResult(_defaultEmail);
    }

    public Task<IReadOnlyDictionary<Guid, string?>> GetUserEmailsAsync(
        IEnumerable<Guid> userIds,
        CancellationToken cancellationToken = default)
    {
        BatchCalls++;
        IReadOnlyDictionary<Guid, string?> map = userIds
            .Distinct()
            .ToDictionary(
                id => id,
                id => _emailsByUserId is not null
                    ? _emailsByUserId.GetValueOrDefault(id)
                    : _defaultEmail);

        return Task.FromResult(map);
    }

    public Task<PagedResult<IdentityUserInfo>> GetUsersAsync(
        UserQueryFilter filter,
        CancellationToken cancellationToken = default)
        => Task.FromResult(new PagedResult<IdentityUserInfo>([], 0, 1, 10));

    public Task<ServiceResult<bool>> LockUserAsync(
        Guid targetUserId,
        CancellationToken cancellationToken = default)
        => Task.FromResult(ServiceResult.Success(true));

    public Task<ServiceResult<bool>> UnlockUserAsync(
        Guid targetUserId,
        CancellationToken cancellationToken = default)
        => Task.FromResult(ServiceResult.Success(true));

    public Task<AdminUserStatsDto> GetUserStatsAsync(CancellationToken cancellationToken = default)
        => Task.FromResult(new AdminUserStatsDto(0, 0, 0, 0, 0));
}
