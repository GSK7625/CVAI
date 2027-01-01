using System.Globalization;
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

    private sealed class RecordingIdentityService(IReadOnlyDictionary<Guid, string?> emails) : IIdentityService
    {
        public int SingleCalls { get; private set; }
        public int BatchCalls { get; private set; }

        public Task<string?> GetUserEmailAsync(Guid userId, CancellationToken cancellationToken = default)
        {
            SingleCalls++;
            return Task.FromResult(emails.GetValueOrDefault(userId));
        }

        public Task<IReadOnlyDictionary<Guid, string?>> GetUserEmailsAsync(
            IEnumerable<Guid> userIds, CancellationToken cancellationToken = default)
        {
            BatchCalls++;
            IReadOnlyDictionary<Guid, string?> map = userIds
                .Distinct()
                .ToDictionary(id => id, id => emails.GetValueOrDefault(id));
            return Task.FromResult(map);
        }

        public Task<PagedResult<IdentityUserInfo>> GetUsersAsync(UserQueryFilter filter, CancellationToken cancellationToken = default)
            => Task.FromResult(new PagedResult<IdentityUserInfo>([], 0, 1, 10));

        public Task<ServiceResult<bool>> LockUserAsync(Guid targetUserId, CancellationToken cancellationToken = default)
            => Task.FromResult(ServiceResult.Success(true));

        public Task<ServiceResult<bool>> UnlockUserAsync(Guid targetUserId, CancellationToken cancellationToken = default)
            => Task.FromResult(ServiceResult.Success(true));

        public Task<AdminUserStatsDto> GetUserStatsAsync(CancellationToken cancellationToken = default)
            => Task.FromResult(new AdminUserStatsDto(0, 0, 0, 0, 0));
    }

    [Fact]
    public async Task GetCompaniesAndJobReports_UseBatchEmailLookup_WithoutNPlusOne()
    {
        using var db = CreateDbContext();
        var emp1UserId = Guid.NewGuid();
        var emp2UserId = Guid.NewGuid();
        var rep1UserId = Guid.NewGuid();
        var rep2UserId = Guid.NewGuid();

        var company1 = new Company { Name = "Co One", TaxCode = "0100000001", VerifiedStatus = CompanyVerificationStatus.Verified };
        var company2 = new Company { Name = "Co Two", TaxCode = "0100000002", VerifiedStatus = CompanyVerificationStatus.Pending };
        var job = new Job { CompanyId = company1.Id, PostedById = emp1UserId, Title = "Dev", Description = "Desc", ApprovalStatus = JobApprovalStatus.Approved };

        db.Companies.AddRange(company1, company2);
        db.Employers.AddRange(
            new Employer { UserId = emp1UserId, FullName = "HR1", CompanyId = company1.Id },
            new Employer { UserId = emp2UserId, FullName = "HR2", CompanyId = company2.Id });
        db.Jobs.Add(job);
        db.JobReports.AddRange(
            new JobReport { JobId = job.Id, ReporterUserId = rep1UserId, Reason = "Spam 1", Status = JobReportStatus.Pending },
            new JobReport { JobId = job.Id, ReporterUserId = rep2UserId, Reason = "Spam 2", Status = JobReportStatus.Pending });
        await db.SaveChangesAsync();

        var identity = new RecordingIdentityService(new Dictionary<Guid, string?>
        {
            [emp1UserId] = "hr1@example.com",
            [emp2UserId] = "hr2@example.com",
            [rep1UserId] = "rep1@example.com",
            [rep2UserId] = "rep2@example.com",
        });
        var service = new AdminService(db, identity);

        var companies = await service.GetCompaniesAsync(new CompanyQueryFilter());
        Assert.True(companies.IsSuccess);
        Assert.Equal(2, companies.Data!.Items.Count);
        Assert.Contains(companies.Data.Items, c => c.Email == "hr1@example.com");
        Assert.Contains(companies.Data.Items, c => c.Email == "hr2@example.com");
        Assert.Equal(1, identity.BatchCalls);
        Assert.Equal(0, identity.SingleCalls);

        var reports = await service.GetJobReportsAsync(new JobReportFilterRequest());
        Assert.True(reports.IsSuccess);
        Assert.Equal(2, reports.Data!.Items.Count);
        Assert.Contains(reports.Data.Items, r => r.ReporterEmail == "rep1@example.com");
        Assert.Contains(reports.Data.Items, r => r.ReporterEmail == "rep2@example.com");
        Assert.Equal(2, identity.BatchCalls);
        Assert.Equal(0, identity.SingleCalls);
    }

    [Fact]
    public async Task GetDashboardStatsAsync_AggregatesCountsAndSixMonthTrendsAccurately()
    {
        using var db = CreateDbContext();
        var now = DateTime.UtcNow;
        var currentMonthStart = new DateTime(now.Year, now.Month, 1, 12, 0, 0, DateTimeKind.Utc);
        var twoMonthsAgo = currentMonthStart.AddMonths(-2);

        var cVerified = new Company { Name = "V", TaxCode = "1", VerifiedStatus = CompanyVerificationStatus.Verified };
        var cPending = new Company { Name = "P", TaxCode = "2", VerifiedStatus = CompanyVerificationStatus.Pending };
        var cRejected = new Company { Name = "R", TaxCode = "3", VerifiedStatus = CompanyVerificationStatus.Rejected };
        db.Companies.AddRange(cVerified, cPending, cRejected);

        var activeJob = new Job { CompanyId = cVerified.Id, PostedById = Guid.NewGuid(), Title = "Active", Description = "D", ApprovalStatus = JobApprovalStatus.Approved, IsActive = true, CreatedAt = currentMonthStart };
        var pendingJob = new Job { CompanyId = cPending.Id, PostedById = Guid.NewGuid(), Title = "Pending", Description = "D", ApprovalStatus = JobApprovalStatus.Pending, IsActive = true, CreatedAt = twoMonthsAgo };
        var rejectedJob = new Job { CompanyId = cRejected.Id, PostedById = Guid.NewGuid(), Title = "Rejected", Description = "D", ApprovalStatus = JobApprovalStatus.Rejected, IsActive = false, CreatedAt = twoMonthsAgo };
        var bannedJob = new Job { CompanyId = cVerified.Id, PostedById = Guid.NewGuid(), Title = "Banned", Description = "D", ApprovalStatus = JobApprovalStatus.Approved, IsBanned = true, IsActive = false, CreatedAt = currentMonthStart };
        var expiredJob = new Job { CompanyId = cVerified.Id, PostedById = Guid.NewGuid(), Title = "Expired", Description = "D", ApprovalStatus = JobApprovalStatus.Approved, IsActive = true, Deadline = now.AddDays(-2), CreatedAt = currentMonthStart };
        db.Jobs.AddRange(activeJob, pendingJob, rejectedJob, bannedJob, expiredJob);

        var cand = new Candidate { UserId = Guid.NewGuid(), FullName = "Cand", CreatedAt = currentMonthStart };
        var emp = new Employer { UserId = Guid.NewGuid(), FullName = "Emp", CompanyId = cVerified.Id, CreatedAt = twoMonthsAgo };
        var cv = new CandidateCv { CandidateId = cand.Id, Title = "CV", IsPrimary = true };
        db.Candidates.Add(cand);
        db.Employers.Add(emp);
        db.CandidateCvs.Add(cv);

        db.Applications.AddRange(
            new JobApplication { CandidateId = cand.Id, JobId = activeJob.Id, CvId = cv.Id, Status = ApplicationStatus.Applied, AppliedAt = currentMonthStart },
            new JobApplication { CandidateId = cand.Id, JobId = pendingJob.Id, CvId = cv.Id, Status = ApplicationStatus.Interview, AppliedAt = twoMonthsAgo },
            new JobApplication { CandidateId = cand.Id, JobId = expiredJob.Id, CvId = cv.Id, Status = ApplicationStatus.Hired, AppliedAt = currentMonthStart });

        db.JobReports.Add(new JobReport { JobId = activeJob.Id, ReporterUserId = Guid.NewGuid(), Reason = "Check", Status = JobReportStatus.Pending });
        await db.SaveChangesAsync();

        var service = new AdminService(db, new StubIdentityService());
        var result = await service.GetDashboardStatsAsync();

        Assert.True(result.IsSuccess);
        var stats = result.Data!;
        Assert.Equal(3, stats.Companies.TotalCompanies);
        Assert.Equal(1, stats.Companies.VerifiedCompaniesCount);
        Assert.Equal(1, stats.Companies.PendingVerificationCount);
        Assert.Equal(1, stats.Companies.RejectedCompaniesCount);

        Assert.Equal(5, stats.Jobs.TotalJobs);
        Assert.Equal(2, stats.Jobs.ActiveJobsCount);
        Assert.Equal(1, stats.Jobs.PendingApprovalCount);
        Assert.Equal(1, stats.Jobs.RejectedJobsCount);
        Assert.Equal(1, stats.Jobs.BannedJobsCount);
        Assert.Equal(1, stats.Jobs.ExpiredJobsCount);

        Assert.Equal(3, stats.Applications.TotalApplications);
        Assert.Equal(1, stats.Applications.AppliedCount);
        Assert.Equal(1, stats.Applications.InterviewCount);
        Assert.Equal(1, stats.Applications.HiredCount);
        Assert.Equal(1, stats.PendingReportsCount);

        Assert.Equal(6, stats.MonthlyTrends.Count);
        var thisMonthTrend = stats.MonthlyTrends.Single(t => t.Month == currentMonthStart.ToString("yyyy-MM", CultureInfo.InvariantCulture));
        Assert.Equal(1, thisMonthTrend.NewUsers);
        Assert.Equal(3, thisMonthTrend.NewJobs);
        Assert.Equal(2, thisMonthTrend.NewApplications);

        var twoMonthsAgoTrend = stats.MonthlyTrends.Single(t => t.Month == twoMonthsAgo.ToString("yyyy-MM", CultureInfo.InvariantCulture));
        Assert.Equal(1, twoMonthsAgoTrend.NewUsers);
        Assert.Equal(2, twoMonthsAgoTrend.NewJobs);
        Assert.Equal(1, twoMonthsAgoTrend.NewApplications);
    }
}
