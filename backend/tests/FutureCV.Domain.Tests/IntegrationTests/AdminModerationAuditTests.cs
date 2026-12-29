using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Application.Features.Admin.Services;
using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class AdminModerationAuditTests
{
    private sealed class StubIdentityService : IIdentityService
    {
        public Task<string?> GetUserEmailAsync(Guid userId, CancellationToken cancellationToken = default)
            => Task.FromResult<string?>("user@example.com");

        public Task<PagedResult<IdentityUserInfo>> GetUsersAsync(UserQueryFilter filter, CancellationToken cancellationToken = default)
            => Task.FromResult(new PagedResult<IdentityUserInfo>([], 0, 1, 10));

        public Task<ServiceResult<bool>> LockUserAsync(Guid targetUserId, CancellationToken cancellationToken = default)
            => Task.FromResult(ServiceResult.Success(true));

        public Task<ServiceResult<bool>> UnlockUserAsync(Guid targetUserId, CancellationToken cancellationToken = default)
            => Task.FromResult(ServiceResult.Success(true));

        public Task<AdminUserStatsDto> GetUserStatsAsync(CancellationToken cancellationToken = default)
            => Task.FromResult(new AdminUserStatsDto(0, 0, 0, 0, 0));
    }

    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task ApproveCompanyAsync_And_RejectCompanyAsync_UpdateStatus_AndWriteAuditLogs()
    {
        using var db = CreateDbContext();
        var adminId = Guid.NewGuid();
        var companyToApprove = new Company { Name = "Approve Co", VerifiedStatus = CompanyVerificationStatus.Pending };
        var companyToReject = new Company { Name = "Reject Co", VerifiedStatus = CompanyVerificationStatus.Pending };

        db.Companies.AddRange(companyToApprove, companyToReject);
        await db.SaveChangesAsync();

        var service = new AdminService(db, new StubIdentityService());

        var approveResult = await service.ApproveCompanyAsync(adminId, companyToApprove.Id, "127.0.0.1");
        var rejectResult = await service.RejectCompanyAsync(adminId, companyToReject.Id, "Missing tax code", "127.0.0.1");

        Assert.True(approveResult.IsSuccess);
        Assert.True(rejectResult.IsSuccess);

        var approved = await db.Companies.AsNoTracking().SingleAsync(c => c.Id == companyToApprove.Id);
        Assert.Equal(CompanyVerificationStatus.Verified, approved.VerifiedStatus);
        Assert.NotNull(approved.VerifiedAt);

        var rejected = await db.Companies.AsNoTracking().SingleAsync(c => c.Id == companyToReject.Id);
        Assert.Equal(CompanyVerificationStatus.Rejected, rejected.VerifiedStatus);
        Assert.Null(rejected.VerifiedAt);

        var approveLog = await db.AuditLogs.AsNoTracking()
            .SingleAsync(a => a.EntityType == "Company" && a.EntityId == companyToApprove.Id.ToString());
        Assert.Equal(adminId, approveLog.UserId);

        var rejectLog = await db.AuditLogs.AsNoTracking()
            .SingleAsync(a => a.EntityType == "Company" && a.EntityId == companyToReject.Id.ToString());
        Assert.Equal(adminId, rejectLog.UserId);
    }

    [Fact]
    public async Task ResolveJobReportAsync_BanJobAndDismiss_UpdateStatuses_AndWriteAuditLogs()
    {
        using var db = CreateDbContext();
        var adminId = Guid.NewGuid();
        var company = new Company { Name = "Co", VerifiedStatus = CompanyVerificationStatus.Verified };
        var job = new Job
        {
            CompanyId = company.Id,
            PostedById = Guid.NewGuid(),
            Title = "Suspicious Job",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true
        };
        var reportToBan = new JobReport
        {
            JobId = job.Id,
            ReporterUserId = Guid.NewGuid(),
            Reason = "Spam",
            Status = JobReportStatus.Pending
        };
        var secondaryReport = new JobReport
        {
            JobId = job.Id,
            ReporterUserId = Guid.NewGuid(),
            Reason = "Duplicate spam report",
            Status = JobReportStatus.Pending
        };
        var jobForDismiss = new Job
        {
            CompanyId = company.Id,
            PostedById = Guid.NewGuid(),
            Title = "Legit Job",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true
        };
        var reportToDismiss = new JobReport
        {
            JobId = jobForDismiss.Id,
            ReporterUserId = Guid.NewGuid(),
            Reason = "False alarm",
            Status = JobReportStatus.Pending
        };

        db.Companies.Add(company);
        db.Jobs.AddRange(job, jobForDismiss);
        db.JobReports.AddRange(reportToBan, secondaryReport, reportToDismiss);
        await db.SaveChangesAsync();

        var service = new AdminService(db, new StubIdentityService());

        var banResult = await service.ResolveJobReportAsync(
            adminId, reportToBan.Id, new ResolveJobReportRequest("BanJob", "Confirmed spam"), "127.0.0.1");
        var dismissResult = await service.ResolveJobReportAsync(
            adminId, reportToDismiss.Id, new ResolveJobReportRequest("Dismiss", "Not a violation"), "127.0.0.1");

        Assert.True(banResult.IsSuccess);
        Assert.True(dismissResult.IsSuccess);

        var reloadedJob = await db.Jobs.AsNoTracking().SingleAsync(j => j.Id == job.Id);
        Assert.True(reloadedJob.IsBanned);
        Assert.False(reloadedJob.IsActive);

        var reloadedBanReport = await db.JobReports.AsNoTracking().SingleAsync(r => r.Id == reportToBan.Id);
        Assert.Equal(JobReportStatus.Resolved, reloadedBanReport.Status);
        Assert.Equal(adminId, reloadedBanReport.ResolvedByAdminId);
        Assert.NotNull(reloadedBanReport.ResolvedAt);

        var reloadedSecondary = await db.JobReports.AsNoTracking().SingleAsync(r => r.Id == secondaryReport.Id);
        Assert.Equal(JobReportStatus.Resolved, reloadedSecondary.Status);

        var reloadedDismissed = await db.JobReports.AsNoTracking().SingleAsync(r => r.Id == reportToDismiss.Id);
        Assert.Equal(JobReportStatus.Dismissed, reloadedDismissed.Status);

        var logs = await db.AuditLogs.AsNoTracking().ToListAsync();
        Assert.Contains(logs, l => l.Action == "Job.BannedViaReport" && l.EntityId == job.Id.ToString() && l.UserId == adminId);
        Assert.Contains(logs, l => l.Action == "JobReport.Dismissed" && l.EntityId == reportToDismiss.Id.ToString() && l.UserId == adminId);
    }

    [Fact]
    public async Task BanJobAsync_And_UnbanJobAsync_ToggleBanState_AndWriteAuditLogs()
    {
        using var db = CreateDbContext();
        var adminId = Guid.NewGuid();
        var company = new Company { Name = "Co", VerifiedStatus = CompanyVerificationStatus.Verified };
        var job = new Job
        {
            CompanyId = company.Id,
            PostedById = Guid.NewGuid(),
            Title = "Normal Job",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true
        };

        db.Companies.Add(company);
        db.Jobs.Add(job);
        await db.SaveChangesAsync();

        var service = new AdminService(db, new StubIdentityService());

        var banResult = await service.BanJobAsync(adminId, job.Id, "Policy violation", "127.0.0.1");
        Assert.True(banResult.IsSuccess);

        var bannedJob = await db.Jobs.AsNoTracking().SingleAsync(j => j.Id == job.Id);
        Assert.True(bannedJob.IsBanned);
        Assert.Equal("Policy violation", bannedJob.BannedReason);

        var unbanResult = await service.UnbanJobAsync(adminId, job.Id, "127.0.0.1");
        Assert.True(unbanResult.IsSuccess);

        var unbannedJob = await db.Jobs.AsNoTracking().SingleAsync(j => j.Id == job.Id);
        Assert.False(unbannedJob.IsBanned);
        Assert.Null(unbannedJob.BannedReason);

        var logs = await db.AuditLogs.AsNoTracking()
            .Where(l => l.EntityType == "Job" && l.EntityId == job.Id.ToString())
            .ToListAsync();
        Assert.Equal(2, logs.Count);
        Assert.All(logs, l => Assert.Equal(adminId, l.UserId));
    }
}
