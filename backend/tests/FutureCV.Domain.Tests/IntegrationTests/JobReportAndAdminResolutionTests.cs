using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Application.Features.Admin.Services;
using FutureCV.Application.Features.Job.DTOs;
using FutureCV.Application.Features.Job.Services;
using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class JobReportAndAdminResolutionTests
{
    private sealed class StubIdentityService : IIdentityService
    {
        public Task<string?> GetUserEmailAsync(Guid userId, CancellationToken cancellationToken = default)
            => Task.FromResult<string?>("reporter@example.com");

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
    public async Task ReportJobAsync_BlocksOwnJobAndDuplicates_AndAdminCanDismissOrBanJobWithAuditLog()
    {
        using var db = CreateDbContext();
        var posterId = Guid.NewGuid();
        var reporter1 = Guid.NewGuid();
        var reporter2 = Guid.NewGuid();
        var adminId = Guid.NewGuid();

        var company = new Company { Name = "Acme", TaxCode = "0102030405" };
        var job = new Job
        {
            CompanyId = company.Id,
            PostedById = posterId,
            Title = "Suspicious Job",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
        };
        db.Companies.Add(company);
        db.Jobs.Add(job);
        await db.SaveChangesAsync();

        var jobService = new JobService(db);
        var adminService = new AdminService(db, new StubIdentityService());

        // Cannot report own job
        var selfReport = await jobService.ReportJobAsync(posterId, job.Id, new CreateJobReportRequest("Spam"));
        Assert.False(selfReport.IsSuccess);
        Assert.Equal(ServiceErrorType.Validation, selfReport.ErrorType);

        // First report succeeds; duplicate pending report returns Conflict
        Assert.True((await jobService.ReportJobAsync(reporter1, job.Id, new CreateJobReportRequest("Scam", "Fake salary"))).IsSuccess);
        var dupReport = await jobService.ReportJobAsync(reporter1, job.Id, new CreateJobReportRequest("Scam", "Again"));
        Assert.False(dupReport.IsSuccess);
        Assert.Equal(ServiceErrorType.Conflict, dupReport.ErrorType);

        // Second reporter submits another pending report
        Assert.True((await jobService.ReportJobAsync(reporter2, job.Id, new CreateJobReportRequest("Misleading"))).IsSuccess);

        var reports = await db.JobReports.Where(r => r.JobId == job.Id).OrderBy(r => r.CreatedAt).ToListAsync();
        Assert.Equal(2, reports.Count);

        // Non-existent report returns NotFound
        var missing = await adminService.ResolveJobReportAsync(adminId, Guid.NewGuid(), new ResolveJobReportRequest("Dismiss"), "127.0.0.1");
        Assert.False(missing.IsSuccess);
        Assert.Equal(ServiceErrorType.NotFound, missing.ErrorType);

        // Dismiss first report writes AuditLog and leaves job active
        var dismissed = await adminService.ResolveJobReportAsync(adminId, reports[0].Id, new ResolveJobReportRequest("Dismiss", "Not spam"), "10.0.0.1");
        Assert.True(dismissed.IsSuccess);
        Assert.Equal(JobReportStatus.Dismissed, (await db.JobReports.SingleAsync(r => r.Id == reports[0].Id)).Status);
        Assert.False((await db.Jobs.SingleAsync(j => j.Id == job.Id)).IsBanned);

        // Cannot re-process an already handled report
        var alreadyProcessed = await adminService.ResolveJobReportAsync(adminId, reports[0].Id, new ResolveJobReportRequest("BanJob"), "10.0.0.1");
        Assert.False(alreadyProcessed.IsSuccess);
        Assert.Equal(ServiceErrorType.Validation, alreadyProcessed.ErrorType);

        // Resolving second report with BanJob bans the job and writes AuditLog
        var banned = await adminService.ResolveJobReportAsync(adminId, reports[1].Id, new ResolveJobReportRequest("BanJob", "Confirmed violation"), "10.0.0.2");
        Assert.True(banned.IsSuccess);

        var reloadedJob = await db.Jobs.SingleAsync(j => j.Id == job.Id);
        Assert.True(reloadedJob.IsBanned);
        Assert.False(reloadedJob.IsActive);

        var auditLogs = await db.AuditLogs.ToListAsync();
        Assert.Contains(auditLogs, l => l.Action == "JobReport.Dismissed" && l.EntityId == reports[0].Id.ToString());
        Assert.Contains(auditLogs, l => l.Action == "Job.BannedViaReport" && l.EntityId == job.Id.ToString());
    }
}
