using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Application.Features.AiMatching.DTOs;
using FutureCV.Application.Features.JobApplication.DTOs;
using FutureCV.Application.Features.JobApplication.Services;
using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class EmployerApplicationPipelineTests
{
    private sealed class StubIdentityService : IIdentityService
    {
        public Task<string?> GetUserEmailAsync(Guid userId, CancellationToken cancellationToken = default)
            => Task.FromResult<string?>("cand@example.com");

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
        public Task<ServiceResult<AiMatchResultDto>> MatchAsync(AiMatchRequest request, string? correlationId = null, CancellationToken cancellationToken = default)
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
    public async Task GetJobApplicationsAsync_OrdersByMatchScoreDescNullsLast_AndEnforcesOwnership()
    {
        using var db = CreateDbContext();
        var ownerUserId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();
        var company = new Company { Name = "Acme", TaxCode = "111" };
        var otherCompany = new Company { Name = "Other", TaxCode = "222" };
        var job = new Job { CompanyId = company.Id, PostedById = ownerUserId, Title = "Backend", Description = "Desc", ApprovalStatus = JobApprovalStatus.Approved };

        var c1 = new Candidate { UserId = Guid.NewGuid(), FullName = "Needs Review" };
        var c2 = new Candidate { UserId = Guid.NewGuid(), FullName = "High Fit" };
        var c3 = new Candidate { UserId = Guid.NewGuid(), FullName = "Mid Fit" };
        var cv1 = new CandidateCv { CandidateId = c1.Id, Title = "CV1.pdf", IsPrimary = true };
        var cv2 = new CandidateCv { CandidateId = c2.Id, Title = "CV2.pdf", IsPrimary = true };
        var cv3 = new CandidateCv { CandidateId = c3.Id, Title = "CV3.pdf", IsPrimary = true };

        db.Companies.AddRange(company, otherCompany);
        db.Employers.AddRange(
            new Employer { UserId = ownerUserId, FullName = "Owner", CompanyId = company.Id },
            new Employer { UserId = otherUserId, FullName = "Other", CompanyId = otherCompany.Id });
        db.Jobs.Add(job);
        db.Candidates.AddRange(c1, c2, c3);
        db.CandidateCvs.AddRange(cv1, cv2, cv3);
        db.Applications.AddRange(
            new JobApplication { CandidateId = c1.Id, JobId = job.Id, CvId = cv1.Id, MatchScore = null, AppliedAt = DateTime.UtcNow },
            new JobApplication { CandidateId = c2.Id, JobId = job.Id, CvId = cv2.Id, MatchScore = 92, AppliedAt = DateTime.UtcNow.AddHours(-1) },
            new JobApplication { CandidateId = c3.Id, JobId = job.Id, CvId = cv3.Id, MatchScore = 64, AppliedAt = DateTime.UtcNow.AddHours(-2) });
        await db.SaveChangesAsync();

        var service = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient());

        var forbidden = await service.GetJobApplicationsAsync(otherUserId, job.Id, new RecruiterApplicationFilterRequest());
        Assert.False(forbidden.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, forbidden.ErrorType);

        var ranked = await service.GetJobApplicationsAsync(ownerUserId, job.Id, new RecruiterApplicationFilterRequest());
        Assert.True(ranked.IsSuccess);
        Assert.Equal(3, ranked.Data!.TotalCount);
        Assert.Equal([92, 64, null], ranked.Data.Items.Select(x => x.MatchScore).ToArray());
    }

    [Fact]
    public async Task UpdateStatusAndEvaluate_RecordsHistory_AndBlocksInvalidTransitions()
    {
        using var db = CreateDbContext();
        var ownerUserId = Guid.NewGuid();
        var company = new Company { Name = "Acme", TaxCode = "111" };
        var job = new Job { CompanyId = company.Id, PostedById = ownerUserId, Title = "Backend", Description = "Desc", ApprovalStatus = JobApprovalStatus.Approved };
        var candidate = new Candidate { UserId = Guid.NewGuid(), FullName = "Candidate A" };
        var cv = new CandidateCv { CandidateId = candidate.Id, Title = "CV.pdf", IsPrimary = true };
        var app = new JobApplication { CandidateId = candidate.Id, JobId = job.Id, CvId = cv.Id, Status = ApplicationStatus.Applied };

        db.Companies.Add(company);
        db.Employers.Add(new Employer { UserId = ownerUserId, FullName = "Owner", CompanyId = company.Id });
        db.Jobs.Add(job);
        db.Candidates.Add(candidate);
        db.CandidateCvs.Add(cv);
        db.Applications.Add(app);
        await db.SaveChangesAsync();

        var service = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient());

        // Employer cannot set Withdrawn or skip straight to Hired from Applied
        var badWithdrawn = await service.UpdateApplicationStatusAsync(ownerUserId, app.Id, new UpdateApplicationStatusRequest("Withdrawn"));
        Assert.False(badWithdrawn.IsSuccess);
        Assert.Equal(ServiceErrorType.Validation, badWithdrawn.ErrorType);

        var badJump = await service.UpdateApplicationStatusAsync(ownerUserId, app.Id, new UpdateApplicationStatusRequest("Hired"));
        Assert.False(badJump.IsSuccess);
        Assert.Equal(ServiceErrorType.Validation, badJump.ErrorType);

        // Valid chain: Applied -> Screening -> Interview -> Offer -> Hired
        Assert.True((await service.UpdateApplicationStatusAsync(ownerUserId, app.Id, new UpdateApplicationStatusRequest("Screening", "Good CV"))).IsSuccess);
        Assert.True((await service.UpdateApplicationStatusAsync(ownerUserId, app.Id, new UpdateApplicationStatusRequest("Interview", "Tech screen"))).IsSuccess);
        Assert.True((await service.UpdateApplicationStatusAsync(ownerUserId, app.Id, new UpdateApplicationStatusRequest("Offer", "Strong hire"))).IsSuccess);
        Assert.True((await service.UpdateApplicationStatusAsync(ownerUserId, app.Id, new UpdateApplicationStatusRequest("Hired", "Accepted"))).IsSuccess);

        // Cannot transition out of terminal state Hired
        var afterHired = await service.UpdateApplicationStatusAsync(ownerUserId, app.Id, new UpdateApplicationStatusRequest("Rejected"));
        Assert.False(afterHired.IsSuccess);

        var histories = await db.ApplicationStatusHistories.Where(h => h.ApplicationId == app.Id).ToListAsync();
        Assert.Equal(4, histories.Count);

        // Evaluation updates rating, label, and private notes
        var eval = await service.EvaluateApplicationAsync(ownerUserId, app.Id, new EvaluateApplicationRequest(5, "Top Candidate", "Strong architecture skills"));
        Assert.True(eval.IsSuccess);

        var detail = await service.GetApplicationDetailAsync(ownerUserId, app.Id);
        Assert.True(detail.IsSuccess);
        Assert.Equal(5, detail.Data!.Rating);
        Assert.Equal("Top Candidate", detail.Data.EvaluationLabel);
        Assert.Equal("Strong architecture skills", detail.Data.PrivateNotes);
        Assert.Equal("Hired", detail.Data.Status);
    }
}
