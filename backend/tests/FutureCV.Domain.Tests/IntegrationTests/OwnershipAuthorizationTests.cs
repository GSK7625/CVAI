using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Application.Features.AiMatching.DTOs;
using FutureCV.Application.Features.Candidate.Services;
using FutureCV.Application.Features.JobApplication.DTOs;
using FutureCV.Application.Features.JobApplication.Services;
using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class OwnershipAuthorizationTests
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

    private sealed class StubFileStorage : IFileStorage
    {
        public int PreviewUrlCalls { get; private set; }

        public Task<(string PublicUrl, string PublicId)> UploadAsync(Stream fileStream, string fileName, string folder, CancellationToken cancellationToken = default)
            => Task.FromResult(("https://res.cloudinary.com/test/image.png", "img-1"));

        public Task<(string PublicUrl, string PublicId)> UploadDocumentAsync(Stream fileStream, string fileName, string folder, CancellationToken cancellationToken = default)
            => Task.FromResult(("https://res.cloudinary.com/test/cv.pdf", "cv-1"));

        public Task DeleteAsync(string publicId, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task DeleteDocumentAsync(string publicId, CancellationToken cancellationToken = default) => Task.CompletedTask;

        public string GetDocumentPreviewUrl(string publicId)
        {
            PreviewUrlCalls++;
            return $"https://api.cloudinary.com/signed/{publicId}";
        }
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
    public async Task CandidateCvOperations_CrossCandidateAccess_ReturnsForbidden_AndNeverIssuesPreviewUrl()
    {
        using var db = CreateDbContext();
        var storage = new StubFileStorage();
        var candidateAUserId = Guid.NewGuid();
        var candidateBUserId = Guid.NewGuid();

        var candidateA = new Candidate { UserId = candidateAUserId, FullName = "Candidate A" };
        var candidateB = new Candidate { UserId = candidateBUserId, FullName = "Candidate B" };
        var cvA = new CandidateCv
        {
            CandidateId = candidateA.Id,
            Title = "CandidateA_Original.pdf",
            FileUrl = "https://res.cloudinary.com/test/raw/upload/cv-a.pdf",
            PublicId = "cv-a-private",
            FileType = "PDF",
            Source = "Upload",
            ParseStatus = "Completed",
            IsPrimary = true
        };

        db.Candidates.AddRange(candidateA, candidateB);
        db.CandidateCvs.Add(cvA);
        await db.SaveChangesAsync();

        var service = new CandidateService(db, storage, new StubIdentityService());

        var getResult = await service.GetCvByIdAsync(candidateBUserId, cvA.Id);
        var previewResult = await service.GetCvPreviewUrlAsync(candidateBUserId, cvA.Id);
        var updateResult = await service.UpdateCvTitleAsync(candidateBUserId, cvA.Id, "Hacked.pdf");
        var deleteResult = await service.DeleteCvAsync(candidateBUserId, cvA.Id);
        var analyzeResult = await service.AnalyzeCvAsync(candidateBUserId, cvA.Id);

        Assert.False(getResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, getResult.ErrorType);

        Assert.False(previewResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, previewResult.ErrorType);
        Assert.Null(previewResult.Data);
        Assert.Equal(0, storage.PreviewUrlCalls);

        Assert.False(updateResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, updateResult.ErrorType);

        Assert.False(deleteResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, deleteResult.ErrorType);

        Assert.False(analyzeResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, analyzeResult.ErrorType);

        var reloaded = await db.CandidateCvs.AsNoTracking().SingleAsync(c => c.Id == cvA.Id);
        Assert.False(reloaded.IsDeleted);
        Assert.Equal("CandidateA_Original.pdf", reloaded.Title);
    }

    [Fact]
    public async Task EmployerApplicationOperations_CrossCompanyAccess_ReturnsForbidden_AndNeverIssuesPreviewUrl()
    {
        using var db = CreateDbContext();
        var storage = new StubFileStorage();

        var companyA = new Company { Name = "Company A", VerifiedStatus = CompanyVerificationStatus.Verified };
        var companyB = new Company { Name = "Company B", VerifiedStatus = CompanyVerificationStatus.Verified };
        var employerAUserId = Guid.NewGuid();
        var employerBUserId = Guid.NewGuid();
        var candidateUserId = Guid.NewGuid();

        var employerA = new Employer { UserId = employerAUserId, CompanyId = companyA.Id, FullName = "HR A" };
        var employerB = new Employer { UserId = employerBUserId, CompanyId = companyB.Id, FullName = "HR B" };
        var candidate = new Candidate { UserId = candidateUserId, FullName = "Candidate One" };
        var cv = new CandidateCv
        {
            CandidateId = candidate.Id,
            Title = "CV.pdf",
            FileUrl = "https://res.cloudinary.com/test/raw/upload/cv-a.pdf",
            PublicId = "cv-a-snapshot",
            FileType = "PDF",
            Source = "Upload",
            ParseStatus = "Completed",
            IsPrimary = true
        };
        var jobA = new Job
        {
            CompanyId = companyA.Id,
            PostedById = employerAUserId,
            Title = "Backend Dev",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true
        };
        var application = new JobApplication
        {
            CandidateId = candidate.Id,
            JobId = jobA.Id,
            CvId = cv.Id,
            Status = ApplicationStatus.Applied
        };

        db.Companies.AddRange(companyA, companyB);
        db.Employers.AddRange(employerA, employerB);
        db.Candidates.Add(candidate);
        db.CandidateCvs.Add(cv);
        db.Jobs.Add(jobA);
        db.Applications.Add(application);
        await db.SaveChangesAsync();

        var service = new ApplicationService(
            db,
            new StubIdentityService(),
            new StubAiMatchingClient(),
            fileStorage: storage);

        var listResult = await service.GetJobApplicationsAsync(employerBUserId, jobA.Id, new RecruiterApplicationFilterRequest());
        var detailResult = await service.GetApplicationDetailAsync(employerBUserId, application.Id);
        var previewResult = await service.GetApplicationCvPreviewUrlAsync(employerBUserId, application.Id);
        var statusResult = await service.UpdateApplicationStatusAsync(
            employerBUserId, application.Id, new UpdateApplicationStatusRequest("Screening", "Unauthorized attempt"));
        var evalResult = await service.EvaluateApplicationAsync(
            employerBUserId, application.Id, new EvaluateApplicationRequest(5, "Strong", "Private note"));

        Assert.False(listResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, listResult.ErrorType);

        Assert.False(detailResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, detailResult.ErrorType);

        Assert.False(previewResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, previewResult.ErrorType);
        Assert.Null(previewResult.Data);
        Assert.Equal(0, storage.PreviewUrlCalls);

        Assert.False(statusResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, statusResult.ErrorType);

        Assert.False(evalResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, evalResult.ErrorType);

        var reloaded = await db.Applications.AsNoTracking().SingleAsync(a => a.Id == application.Id);
        Assert.Equal(ApplicationStatus.Applied, reloaded.Status);
        Assert.Null(reloaded.Rating);
    }

    [Fact]
    public async Task CandidateApplicationOperations_CrossCandidateAccess_ReturnsForbiddenOrNotFound()
    {
        using var db = CreateDbContext();
        var company = new Company { Name = "Company A", VerifiedStatus = CompanyVerificationStatus.Verified };
        var employerUserId = Guid.NewGuid();
        var candidateAUserId = Guid.NewGuid();
        var candidateBUserId = Guid.NewGuid();

        var candidateA = new Candidate { UserId = candidateAUserId, FullName = "Candidate A" };
        var candidateB = new Candidate { UserId = candidateBUserId, FullName = "Candidate B" };
        var cvA = new CandidateCv
        {
            CandidateId = candidateA.Id,
            Title = "CV_A.pdf",
            FileUrl = "https://res.cloudinary.com/test/raw/upload/cv-a.pdf",
            PublicId = "cv-a",
            FileType = "PDF",
            Source = "Upload",
            ParseStatus = "Completed",
            IsPrimary = true
        };
        var job = new Job
        {
            CompanyId = company.Id,
            PostedById = employerUserId,
            Title = "Backend Dev",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true
        };
        var appA = new JobApplication
        {
            CandidateId = candidateA.Id,
            JobId = job.Id,
            CvId = cvA.Id,
            Status = ApplicationStatus.Applied
        };

        db.Companies.Add(company);
        db.Candidates.AddRange(candidateA, candidateB);
        db.CandidateCvs.Add(cvA);
        db.Jobs.Add(job);
        db.Applications.Add(appA);
        await db.SaveChangesAsync();

        var service = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient());

        var detailResult = await service.GetCandidateApplicationDetailAsync(candidateBUserId, appA.Id);
        var withdrawResult = await service.WithdrawApplicationAsync(
            candidateBUserId, appA.Id, new WithdrawApplicationRequest("Trying to withdraw someone else's app"));

        Assert.False(detailResult.IsSuccess);
        Assert.Contains(detailResult.ErrorType, new[] { ServiceErrorType.Forbidden, ServiceErrorType.NotFound });

        Assert.False(withdrawResult.IsSuccess);
        Assert.Contains(withdrawResult.ErrorType, new[] { ServiceErrorType.Forbidden, ServiceErrorType.NotFound });

        var reloaded = await db.Applications.AsNoTracking().SingleAsync(a => a.Id == appA.Id);
        Assert.Equal(ApplicationStatus.Applied, reloaded.Status);
    }
}
