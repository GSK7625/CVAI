using System.Text.Json;
using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Application.Features.Admin.Services;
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

public class MvpBusinessRulesAlignmentTests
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
        public Task<(string PublicUrl, string PublicId)> UploadAsync(Stream fileStream, string fileName, string folder, CancellationToken cancellationToken = default)
            => Task.FromResult(("https://res.cloudinary.com/test/image.png", "img-1"));

        public Task<(string PublicUrl, string PublicId)> UploadDocumentAsync(Stream fileStream, string fileName, string folder, CancellationToken cancellationToken = default)
            => Task.FromResult(("https://res.cloudinary.com/test/cv.pdf", "cv-1"));

        public Task DeleteAsync(string publicId, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task DeleteDocumentAsync(string publicId, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public string GetDocumentPreviewUrl(string publicId) => $"https://api.cloudinary.com/signed/{publicId}";
    }

    private sealed class StubAiMatchingClient : IAiMatchingClient
    {
        public Task<ServiceResult<AiMatchResultDto>> MatchAsync(AiMatchRequest request, string? correlationId = null, CancellationToken cancellationToken = default)
            => Task.FromResult(ServiceResult.InfrastructureError<AiMatchResultDto>("Unavailable"));
    }

    private sealed class StubEvidenceClient(Func<string, ServiceResult<string>> extractHandler) : IEvidenceReviewClient
    {
        public bool Enabled => true;

        public Task<ServiceResult<string>> ExtractPdfFromUrlAsync(string fileUrl, CancellationToken cancellationToken, string? publicId = null)
            => Task.FromResult(extractHandler(fileUrl));

        public Task<ServiceResult<JsonElement>> ReviewAsync(string cvText, string jdText, string jobTitle, CancellationToken cancellationToken)
            => Task.FromResult(ServiceResult.InfrastructureError<JsonElement>("Not used"));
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
    public async Task AnalyzeCvAsync_WhenEvidenceExtractSucceeds_UpdatesParserAndStatus()
    {
        using var db = CreateDbContext();
        var userId = Guid.NewGuid();
        var candidate = new Candidate { UserId = userId, FullName = "Candidate A" };
        var cv = new CandidateCv
        {
            CandidateId = candidate.Id,
            Title = "CV.pdf",
            FileUrl = "https://res.cloudinary.com/test/raw/upload/cv.pdf",
            PublicId = "cv-pub-1",
            FileType = "PDF",
            Source = "Upload",
            ParseStatus = "Failed",
            IsPrimary = true,
        };
        db.Candidates.Add(candidate);
        db.CandidateCvs.Add(cv);
        await db.SaveChangesAsync();

        var service = new CandidateService(
            db,
            new StubFileStorage(),
            new StubIdentityService(),
            evidenceClient: new StubEvidenceClient(_ => ServiceResult.Success("Extracted resume text")));

        var result = await service.AnalyzeCvAsync(userId, cv.Id);

        Assert.True(result.IsSuccess);

        var reloadedCv = await db.CandidateCvs.SingleAsync(c => c.Id == cv.Id);
        Assert.Equal("TextExtracted", reloadedCv.ParseStatus);

        var parser = await db.CvParsers.SingleAsync(p => p.CvId == cv.Id);
        Assert.Equal("Extracted resume text", parser.RawText);
        Assert.Null(parser.ErrorMessage);
    }

    [Fact]
    public async Task AnalyzeCvAsync_WhenEvidenceExtractFails_MarksFailedAndKeepsCvActive()
    {
        using var db = CreateDbContext();
        var userId = Guid.NewGuid();
        var candidate = new Candidate { UserId = userId, FullName = "Candidate B" };
        var cv = new CandidateCv
        {
            CandidateId = candidate.Id,
            Title = "CV.pdf",
            FileUrl = "https://res.cloudinary.com/test/raw/upload/cv.pdf",
            PublicId = "cv-pub-2",
            FileType = "PDF",
            Source = "Upload",
            ParseStatus = "Pending",
            IsPrimary = true,
        };
        db.Candidates.Add(candidate);
        db.CandidateCvs.Add(cv);
        await db.SaveChangesAsync();

        var service = new CandidateService(
            db,
            new StubFileStorage(),
            new StubIdentityService(),
            evidenceClient: new StubEvidenceClient(_ => ServiceResult.InfrastructureError<string>("AI timeout")));

        var result = await service.AnalyzeCvAsync(userId, cv.Id);

        Assert.False(result.IsSuccess);
        Assert.Equal(ServiceErrorType.Infrastructure, result.ErrorType);

        var reloadedCv = await db.CandidateCvs.SingleAsync(c => c.Id == cv.Id);
        Assert.True(reloadedCv.IsPrimary);
        Assert.False(reloadedCv.IsDeleted);
        Assert.Equal("Failed", reloadedCv.ParseStatus);

        var parser = await db.CvParsers.SingleAsync(p => p.CvId == cv.Id);
        Assert.Equal("AI timeout", parser.ErrorMessage);
    }

    [Fact]
    public async Task WithdrawApplicationAsync_AllowsInterviewAndOffer_AndRejectsHiredOrRejected()
    {
        using var db = CreateDbContext();
        var userId = Guid.NewGuid();
        var candidate = new Candidate { UserId = userId, FullName = "Candidate W" };
        db.Candidates.Add(candidate);

        var interviewApp = new JobApplication { CandidateId = candidate.Id, JobId = Guid.NewGuid(), CvId = Guid.NewGuid(), Status = ApplicationStatus.Interview };
        var offerApp = new JobApplication { CandidateId = candidate.Id, JobId = Guid.NewGuid(), CvId = Guid.NewGuid(), Status = ApplicationStatus.Offer };
        var hiredApp = new JobApplication { CandidateId = candidate.Id, JobId = Guid.NewGuid(), CvId = Guid.NewGuid(), Status = ApplicationStatus.Hired };
        var rejectedApp = new JobApplication { CandidateId = candidate.Id, JobId = Guid.NewGuid(), CvId = Guid.NewGuid(), Status = ApplicationStatus.Rejected };
        db.Applications.AddRange(interviewApp, offerApp, hiredApp, rejectedApp);
        await db.SaveChangesAsync();

        var service = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient());

        Assert.True((await service.WithdrawApplicationAsync(userId, interviewApp.Id, new WithdrawApplicationRequest("Changed mind"))).IsSuccess);
        Assert.True((await service.WithdrawApplicationAsync(userId, offerApp.Id, new WithdrawApplicationRequest("Accepted another offer"))).IsSuccess);
        Assert.False((await service.WithdrawApplicationAsync(userId, hiredApp.Id, new WithdrawApplicationRequest("Too late"))).IsSuccess);
        Assert.False((await service.WithdrawApplicationAsync(userId, rejectedApp.Id, new WithdrawApplicationRequest("Too late"))).IsSuccess);
    }

    [Fact]
    public async Task GetJobApplicationsAsync_RanksByMatchScoreDescNullsLast()
    {
        using var db = CreateDbContext();
        var employerUserId = Guid.NewGuid();
        var company = new Company { Name = "Acme", TaxCode = "1234567890" };
        var employer = new Employer { UserId = employerUserId, FullName = "HR", CompanyId = company.Id, Company = company };
        var job = new Job { CompanyId = company.Id, PostedById = employerUserId, Title = "Dev", Description = "Desc", ApprovalStatus = JobApprovalStatus.Approved, IsActive = true };

        var c1 = new Candidate { UserId = Guid.NewGuid(), FullName = "Null Score" };
        var c2 = new Candidate { UserId = Guid.NewGuid(), FullName = "Mid Score" };
        var c3 = new Candidate { UserId = Guid.NewGuid(), FullName = "Top Score" };
        var cv1 = new CandidateCv { CandidateId = c1.Id, Title = "CV1", Source = "Upload", ParseStatus = "Pending" };
        var cv2 = new CandidateCv { CandidateId = c2.Id, Title = "CV2", Source = "Upload", ParseStatus = "Pending" };
        var cv3 = new CandidateCv { CandidateId = c3.Id, Title = "CV3", Source = "Upload", ParseStatus = "Pending" };

        var now = DateTime.UtcNow;
        db.Companies.Add(company);
        db.Employers.Add(employer);
        db.Jobs.Add(job);
        db.Candidates.AddRange(c1, c2, c3);
        db.CandidateCvs.AddRange(cv1, cv2, cv3);
        db.Applications.AddRange(
            new JobApplication { CandidateId = c1.Id, JobId = job.Id, CvId = cv1.Id, MatchScore = null, AppliedAt = now },
            new JobApplication { CandidateId = c2.Id, JobId = job.Id, CvId = cv2.Id, MatchScore = 60, AppliedAt = now.AddMinutes(-5) },
            new JobApplication { CandidateId = c3.Id, JobId = job.Id, CvId = cv3.Id, MatchScore = 90, AppliedAt = now.AddMinutes(-10) });
        await db.SaveChangesAsync();

        var service = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient());
        var result = await service.GetJobApplicationsAsync(employerUserId, job.Id, new RecruiterApplicationFilterRequest());

        Assert.True(result.IsSuccess);
        var items = result.Data!.Items;
        Assert.Equal(["Top Score", "Mid Score", "Null Score"], items.Select(i => i.CandidateFullName).ToArray());
    }

    [Fact]
    public async Task UpdateApplicationStatusAsync_EnforcesStateMachineTransitions()
    {
        using var db = CreateDbContext();
        var employerUserId = Guid.NewGuid();
        var company = new Company { Name = "Acme", TaxCode = "1234567890" };
        var employer = new Employer { UserId = employerUserId, FullName = "HR", CompanyId = company.Id, Company = company };
        var job = new Job { CompanyId = company.Id, PostedById = employerUserId, Title = "Dev", Description = "Desc", ApprovalStatus = JobApprovalStatus.Approved, IsActive = true };
        var candidate = new Candidate { UserId = Guid.NewGuid(), FullName = "Candidate T" };
        var cv = new CandidateCv { CandidateId = candidate.Id, Title = "CV", Source = "Upload", ParseStatus = "Pending" };
        var app = new JobApplication { CandidateId = candidate.Id, JobId = job.Id, CvId = cv.Id, Status = ApplicationStatus.Applied };

        db.Companies.Add(company);
        db.Employers.Add(employer);
        db.Jobs.Add(job);
        db.Candidates.Add(candidate);
        db.CandidateCvs.Add(cv);
        db.Applications.Add(app);
        await db.SaveChangesAsync();

        var service = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient());

        // Invalid jumps
        Assert.False((await service.UpdateApplicationStatusAsync(employerUserId, app.Id, new UpdateApplicationStatusRequest("Hired"))).IsSuccess);
        Assert.False((await service.UpdateApplicationStatusAsync(employerUserId, app.Id, new UpdateApplicationStatusRequest("Offer"))).IsSuccess);
        Assert.False((await service.UpdateApplicationStatusAsync(employerUserId, app.Id, new UpdateApplicationStatusRequest("Withdrawn"))).IsSuccess);

        // Valid chain: Applied -> Screening -> Interview -> Offer -> Hired
        Assert.True((await service.UpdateApplicationStatusAsync(employerUserId, app.Id, new UpdateApplicationStatusRequest("Screening"))).IsSuccess);
        Assert.True((await service.UpdateApplicationStatusAsync(employerUserId, app.Id, new UpdateApplicationStatusRequest("Interview"))).IsSuccess);
        Assert.True((await service.UpdateApplicationStatusAsync(employerUserId, app.Id, new UpdateApplicationStatusRequest("Offer"))).IsSuccess);
        Assert.True((await service.UpdateApplicationStatusAsync(employerUserId, app.Id, new UpdateApplicationStatusRequest("Hired"))).IsSuccess);

        // Terminal state cannot transition further
        Assert.False((await service.UpdateApplicationStatusAsync(employerUserId, app.Id, new UpdateApplicationStatusRequest("Rejected"))).IsSuccess);
        Assert.Equal(4, await db.ApplicationStatusHistories.CountAsync(h => h.ApplicationId == app.Id));
    }

    [Fact]
    public async Task BanJobAsync_PreservesExistingApplications_AndBlocksNewApplications()
    {
        using var db = CreateDbContext();
        var adminUserId = Guid.NewGuid();
        var candidate1UserId = Guid.NewGuid();
        var candidate2UserId = Guid.NewGuid();
        var c1 = new Candidate { UserId = candidate1UserId, FullName = "Existing Candidate" };
        var c2 = new Candidate { UserId = candidate2UserId, FullName = "New Candidate" };
        var cv1 = new CandidateCv { CandidateId = c1.Id, Title = "CV1", Source = "Upload", ParseStatus = "Pending", IsPrimary = true };
        var cv2 = new CandidateCv { CandidateId = c2.Id, Title = "CV2", Source = "Upload", ParseStatus = "Pending", IsPrimary = true };
        var job = new Job { CompanyId = Guid.NewGuid(), PostedById = Guid.NewGuid(), Title = "Suspicious Job", Description = "Desc", ApprovalStatus = JobApprovalStatus.Approved, IsActive = true };
        var existingApp = new JobApplication { CandidateId = c1.Id, JobId = job.Id, CvId = cv1.Id, Status = ApplicationStatus.Screening };

        db.Candidates.AddRange(c1, c2);
        db.CandidateCvs.AddRange(cv1, cv2);
        db.Jobs.Add(job);
        db.Applications.Add(existingApp);
        await db.SaveChangesAsync();

        var adminService = new AdminService(db, new StubIdentityService());
        var banResult = await adminService.BanJobAsync(adminUserId, job.Id, "Vi pham noi dung", "127.0.0.1");
        Assert.True(banResult.IsSuccess);

        var reloadedApp = await db.Applications.SingleAsync(a => a.Id == existingApp.Id);
        Assert.Equal(ApplicationStatus.Screening, reloadedApp.Status);

        var appService = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient());
        var applyResult = await appService.ApplyJobAsync(candidate2UserId, job.Id, new ApplyJobRequest(cv2.Id, "Trying to apply"));
        Assert.False(applyResult.IsSuccess);
    }
}
