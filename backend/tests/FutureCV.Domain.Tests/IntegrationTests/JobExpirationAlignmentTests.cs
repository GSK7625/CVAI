using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Application.Features.AiMatching.DTOs;
using FutureCV.Application.Features.Job.DTOs;
using FutureCV.Application.Features.Job.Services;
using FutureCV.Application.Features.JobApplication.DTOs;
using FutureCV.Application.Features.JobApplication.Services;
using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class JobExpirationAlignmentTests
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

    private sealed class StubAiMatchingClient : IAiMatchingClient
    {
        public Task<ServiceResult<AiMatchResultDto>> MatchAsync(
            AiMatchRequest request,
            string? correlationId = null,
            CancellationToken cancellationToken = default)
            => Task.FromResult(ServiceResult.InfrastructureError<AiMatchResultDto>("Unavailable"));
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
    public async Task SearchJobsAsync_ExcludesJobsWithIsExpiredTrue_AndPastDeadline()
    {
        using var db = CreateDbContext();
        var company = new Company { Name = "Acme Corp", VerifiedStatus = CompanyVerificationStatus.Verified };
        var employerUserId = Guid.NewGuid();

        var openJob = new Job
        {
            CompanyId = company.Id,
            PostedById = employerUserId,
            Title = "Open Job",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsExpired = false,
            Deadline = DateTime.UtcNow.AddDays(5)
        };
        var flaggedExpiredJob = new Job
        {
            CompanyId = company.Id,
            PostedById = employerUserId,
            Title = "Flagged Expired Job",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsExpired = true,
            Deadline = DateTime.UtcNow.AddDays(5)
        };
        var pastDeadlineJob = new Job
        {
            CompanyId = company.Id,
            PostedById = employerUserId,
            Title = "Past Deadline Job",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsExpired = false,
            Deadline = DateTime.UtcNow.AddDays(-1)
        };

        db.Companies.Add(company);
        db.Jobs.AddRange(openJob, flaggedExpiredJob, pastDeadlineJob);
        await db.SaveChangesAsync();

        var jobService = new JobService(db);
        var result = await jobService.SearchJobsAsync(new JobFilterRequest());

        Assert.True(result.IsSuccess);
        Assert.NotNull(result.Data);
        var item = Assert.Single(result.Data!.Items);
        Assert.Equal(openJob.Id, item.Id);
        Assert.False(item.IsExpired);
    }

    [Fact]
    public async Task GetAdminJobsAsync_ApprovedTab_ExcludesPastDeadlineJobs_AndBannedJobs()
    {
        using var db = CreateDbContext();
        var company = new Company { Name = "Acme Corp", VerifiedStatus = CompanyVerificationStatus.Verified };
        var employerUserId = Guid.NewGuid();

        var openJob = new Job
        {
            CompanyId = company.Id,
            PostedById = employerUserId,
            Title = "Active Recruiting",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsBanned = false,
            IsExpired = false,
            Deadline = DateTime.UtcNow.AddDays(3)
        };
        var pastDeadlineJob = new Job
        {
            CompanyId = company.Id,
            PostedById = employerUserId,
            Title = "Past Deadline Approved",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsBanned = false,
            IsExpired = false,
            Deadline = DateTime.UtcNow.AddHours(-2)
        };
        var bannedJob = new Job
        {
            CompanyId = company.Id,
            PostedById = employerUserId,
            Title = "Banned Approved",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsBanned = true,
            IsExpired = false,
            Deadline = DateTime.UtcNow.AddDays(3)
        };

        db.Companies.Add(company);
        db.Jobs.AddRange(openJob, pastDeadlineJob, bannedJob);
        await db.SaveChangesAsync();

        var jobService = new JobService(db);
        var approvedResult = await jobService.GetAdminJobsAsync(new AdminJobFilterRequest(ApprovalStatus: "Approved"));
        var allResult = await jobService.GetAdminJobsAsync(new AdminJobFilterRequest());

        Assert.True(approvedResult.IsSuccess);
        var item = Assert.Single(approvedResult.Data!.Items);
        Assert.Equal(openJob.Id, item.Id);

        Assert.True(allResult.IsSuccess);
        var pastItem = Assert.Single(allResult.Data!.Items, j => j.Id == pastDeadlineJob.Id);
        Assert.True(pastItem.IsExpired);
    }

    [Fact]
    public async Task ApplyJobAsync_And_PreviewJobMatchAsync_RejectExpiredJobs()
    {
        using var db = CreateDbContext();
        var company = new Company { Name = "Acme Corp", VerifiedStatus = CompanyVerificationStatus.Verified };
        var employerUserId = Guid.NewGuid();
        var candidateUserId = Guid.NewGuid();
        var candidate = new Candidate { UserId = candidateUserId, FullName = "Candidate One" };
        var cv = new CandidateCv
        {
            CandidateId = candidate.Id,
            Title = "CV.pdf",
            FileUrl = "https://res.cloudinary.com/test/raw/upload/cv.pdf",
            PublicId = "cv-pub-1",
            FileType = "PDF",
            Source = "Upload",
            ParseStatus = "Completed",
            IsPrimary = true
        };

        var flaggedExpiredJob = new Job
        {
            CompanyId = company.Id,
            PostedById = employerUserId,
            Title = "Flagged Expired",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsExpired = true,
            Deadline = DateTime.UtcNow.AddDays(5)
        };
        var pastDeadlineJob = new Job
        {
            CompanyId = company.Id,
            PostedById = employerUserId,
            Title = "Past Deadline",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsExpired = false,
            Deadline = DateTime.UtcNow.AddDays(-1)
        };

        db.Companies.Add(company);
        db.Candidates.Add(candidate);
        db.CandidateCvs.Add(cv);
        db.Jobs.AddRange(flaggedExpiredJob, pastDeadlineJob);
        await db.SaveChangesAsync();

        var appService = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient());

        var applyFlagged = await appService.ApplyJobAsync(candidateUserId, flaggedExpiredJob.Id, new ApplyJobRequest(cv.Id));
        var applyPast = await appService.ApplyJobAsync(candidateUserId, pastDeadlineJob.Id, new ApplyJobRequest(cv.Id));
        var previewFlagged = await appService.PreviewJobMatchAsync(candidateUserId, flaggedExpiredJob.Id, new PreviewJobMatchRequest(cv.Id));
        var previewPast = await appService.PreviewJobMatchAsync(candidateUserId, pastDeadlineJob.Id, new PreviewJobMatchRequest(cv.Id));

        Assert.False(applyFlagged.IsSuccess);
        Assert.False(applyPast.IsSuccess);
        Assert.False(previewFlagged.IsSuccess);
        Assert.False(previewPast.IsSuccess);
    }

    [Fact]
    public async Task UpdateJobAsync_ExtendingDeadline_ClearsIsExpiredFlag()
    {
        using var db = CreateDbContext();
        var company = new Company { Name = "Acme Corp", VerifiedStatus = CompanyVerificationStatus.Verified };
        var employerUserId = Guid.NewGuid();
        var employer = new Employer { UserId = employerUserId, CompanyId = company.Id, FullName = "HR One" };
        var job = new Job
        {
            CompanyId = company.Id,
            PostedById = employerUserId,
            Title = "Backend Engineer",
            Description = "Build APIs",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsExpired = true,
            Deadline = DateTime.UtcNow.AddDays(-2)
        };

        db.Companies.Add(company);
        db.Employers.Add(employer);
        db.Jobs.Add(job);
        await db.SaveChangesAsync();

        var jobService = new JobService(db);
        var updateRequest = new UpdateJobRequest(
            Title: "Backend Engineer",
            Description: "Build APIs",
            Requirements: null,
            Benefits: null,
            CategoryId: null,
            LevelId: null,
            EmploymentTypeId: null,
            LocationId: null,
            SalaryMin: null,
            SalaryMax: null,
            Deadline: DateTime.UtcNow.AddDays(10));

        var result = await jobService.UpdateJobAsync(employerUserId, job.Id, updateRequest);

        Assert.True(result.IsSuccess);
        Assert.NotNull(result.Data);
        Assert.False(result.Data!.IsExpired);

        var reloaded = await db.Jobs.AsNoTracking().SingleAsync(j => j.Id == job.Id);
        Assert.False(reloaded.IsExpired);
    }
}
