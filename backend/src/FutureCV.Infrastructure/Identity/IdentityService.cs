using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace FutureCV.Infrastructure.Identity;

/// <summary>
/// Infrastructure implementation of <see cref="IIdentityService"/> using ASP.NET Core Identity's <see cref="UserManager{TUser}"/>.
/// </summary>
public class IdentityService : IIdentityService
{
    private readonly UserManager<AppUser> _userManager;
    private readonly ApplicationDbContext _context;

    public IdentityService(UserManager<AppUser> userManager, ApplicationDbContext context)
    {
        _userManager = userManager;
        _context = context;
    }

    public async Task<string?> GetUserEmailAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await _userManager.FindByIdAsync(userId.ToString());
        return user?.Email;
    }

    public async Task<IReadOnlyDictionary<Guid, string?>> GetUserEmailsAsync(
        IEnumerable<Guid> userIds,
        CancellationToken cancellationToken = default)
    {
        var distinctIds = userIds.Distinct().ToList();
        if (distinctIds.Count == 0)
        {
            return new Dictionary<Guid, string?>();
        }

        return await _userManager.Users
            .AsNoTracking()
            .Where(u => distinctIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.Email, cancellationToken);
    }

    public async Task<PagedResult<IdentityUserInfo>> GetUsersAsync(
        UserQueryFilter filter, CancellationToken cancellationToken = default)
    {
        var pageIndex = filter.PageIndex < 1 ? 1 : filter.PageIndex;
        var pageSize  = filter.PageSize is < 1 or > 100 ? 10 : filter.PageSize;

        var query = _userManager.Users.AsNoTracking();

        // 1. Search filter (Email or Phone)
        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var search = filter.Search.Trim().ToLower();
            query = query.Where(u =>
                (u.Email != null && u.Email.ToLower().Contains(search)) ||
                (u.PhoneNumber != null && u.PhoneNumber.Contains(search)));
        }

        // 2. Lock status filter
        if (filter.IsLocked.HasValue)
        {
            var now = DateTimeOffset.UtcNow;
            query = filter.IsLocked.Value
                ? query.Where(u => u.LockoutEnd != null && u.LockoutEnd > now)
                : query.Where(u => u.LockoutEnd == null || u.LockoutEnd <= now);
        }

        // 3. Role filter (SQL subquery instead of loading all role members into memory)
        if (!string.IsNullOrWhiteSpace(filter.Role))
        {
            var normalizedRole = filter.Role.Trim().ToUpperInvariant();
            var userIdsInRole = from ur in _context.UserRoles.AsNoTracking()
                                join r in _context.Roles.AsNoTracking() on ur.RoleId equals r.Id
                                where r.NormalizedName == normalizedRole
                                select ur.UserId;

            query = query.Where(u => userIdsInRole.Contains(u.Id));
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var users = await query
            .OrderByDescending(u => u.CreatedAt)
            .Skip((pageIndex - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        // Fetch roles for the current page in a single join query (avoids N+1 GetRolesAsync calls)
        var pageUserIds = users.Select(u => u.Id).ToList();
        var userRoleRows = pageUserIds.Count == 0
            ? []
            : await (from ur in _context.UserRoles.AsNoTracking()
                     join r in _context.Roles.AsNoTracking() on ur.RoleId equals r.Id
                     where pageUserIds.Contains(ur.UserId) && r.Name != null
                     select new { ur.UserId, RoleName = r.Name! })
                .ToListAsync(cancellationToken);

        var rolesByUserId = userRoleRows
            .GroupBy(x => x.UserId)
            .ToDictionary(g => g.Key, g => (IReadOnlyList<string>)g.Select(x => x.RoleName).ToList());

        var items = new List<IdentityUserInfo>(users.Count);
        var nowCheck = DateTimeOffset.UtcNow;

        foreach (var u in users)
        {
            var roles = rolesByUserId.GetValueOrDefault(u.Id) ?? [];
            var isLocked = u.LockoutEnd.HasValue && u.LockoutEnd.Value > nowCheck;

            items.Add(new IdentityUserInfo(
                u.Id,
                u.Email ?? string.Empty,
                u.PhoneNumber,
                roles,
                isLocked,
                u.LockoutEnd,
                u.CreatedAt
            ));
        }

        return new PagedResult<IdentityUserInfo>(items, totalCount, pageIndex, pageSize);
    }

    public async Task<ServiceResult<bool>> LockUserAsync(
        Guid targetUserId, CancellationToken cancellationToken = default)
    {
        var targetUser = await _userManager.FindByIdAsync(targetUserId.ToString());
        if (targetUser is null)
            return ServiceResult.NotFound<bool>("Target user not found.");

        if (await _userManager.IsInRoleAsync(targetUser, "Admin"))
            return ServiceResult.Failure<bool>("Cannot lock a system Admin account.");

        if (!targetUser.LockoutEnabled)
        {
            var enableLockoutResult = await _userManager.SetLockoutEnabledAsync(targetUser, true);
            if (!enableLockoutResult.Succeeded)
            {
                var enableErr = string.Join("; ", enableLockoutResult.Errors.Select(e => e.Description));
                return ServiceResult.Failure<bool>($"Failed to enable lockout for user: {enableErr}");
            }
        }

        var lockResult = await _userManager.SetLockoutEndDateAsync(targetUser, DateTimeOffset.MaxValue);
        if (!lockResult.Succeeded)
        {
            var errorMsg = string.Join("; ", lockResult.Errors.Select(e => e.Description));
            return ServiceResult.Failure<bool>($"Failed to lock user: {errorMsg}");
        }

        await _userManager.UpdateSecurityStampAsync(targetUser);

        return ServiceResult.Success(true);
    }

    public async Task<ServiceResult<bool>> UnlockUserAsync(
        Guid targetUserId, CancellationToken cancellationToken = default)
    {
        var targetUser = await _userManager.FindByIdAsync(targetUserId.ToString());
        if (targetUser is null)
            return ServiceResult.NotFound<bool>("Target user not found.");

        var unlockResult = await _userManager.SetLockoutEndDateAsync(targetUser, null);
        if (!unlockResult.Succeeded)
        {
            var errorMsg = string.Join("; ", unlockResult.Errors.Select(e => e.Description));
            return ServiceResult.Failure<bool>($"Failed to unlock user: {errorMsg}");
        }

        await _userManager.ResetAccessFailedCountAsync(targetUser);
        return ServiceResult.Success(true);
    }

    public async Task<AdminUserStatsDto> GetUserStatsAsync(CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var thirtyDaysAgo = now.AddDays(-30);

        var userAgg = await _userManager.Users
            .AsNoTracking()
            .GroupBy(_ => 1)
            .Select(g => new
            {
                TotalUsers = g.Count(),
                LockedUsersCount = g.Count(u => u.LockoutEnd != null && u.LockoutEnd > now),
                NewUsersLast30Days = g.Count(u => u.CreatedAt >= thirtyDaysAgo),
            })
            .FirstOrDefaultAsync(cancellationToken);

        var roleCounts = await (from ur in _context.UserRoles.AsNoTracking()
                                join r in _context.Roles.AsNoTracking() on ur.RoleId equals r.Id
                                where r.NormalizedName == "CANDIDATE" || r.NormalizedName == "EMPLOYER"
                                group ur by r.NormalizedName! into g
                                select new { NormalizedName = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.NormalizedName, x => x.Count, cancellationToken);

        return new AdminUserStatsDto(
            userAgg?.TotalUsers ?? 0,
            roleCounts.GetValueOrDefault("CANDIDATE"),
            roleCounts.GetValueOrDefault("EMPLOYER"),
            userAgg?.LockedUsersCount ?? 0,
            userAgg?.NewUsersLast30Days ?? 0);
    }
}
