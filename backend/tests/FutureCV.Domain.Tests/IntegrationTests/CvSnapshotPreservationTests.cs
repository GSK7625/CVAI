using System.Text;
using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Application.Features.AiMatching.DTOs;
using FutureCV.Application.Features.Candidate.Services;
using FutureCV.Application.Features.JobApplication.Services;
using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class CvSnapshotPreservationTests
{
    private sealed class RecordingFileStorage : IFileStorage
    {
        private readonly Queue<(string Url, string PublicId)> _uploads = new();
        public List<string> DeletedDocumentIds { get; } = [];
        public List<string> PreviewedDocumentIds { get; } = [];

        public void EnqueueUpload(string url, string publicId) => _uploads.Enqueue((url, publicId));

        public string GetDocumentPreviewUrl(string publicId)
        {
            PreviewedDocumentIds.Add(publicId);
            return $"https://api.cloudinary.com/v1_1/test/raw/download?public_id={Uri.EscapeDataString(publicId)}&signature=sig";
        }

        public Task<(string PublicUrl, string PublicId)> UploadAsync(
            Stream fileStream, string fileName, string folder, CancellationToken cancellationToken = default)
            => Task.FromResult(("https://res.cloudinary.com/test/image/upload/avatar.png", "avatars/test.png"));

        public Task<(string PublicUrl, string PublicId)> UploadDocumentAsync(
            Stream fileStream, string fileName, string folder, CancellationToken cancellationToken = default)
        {
            var next = _uploads.Count > 0
                ? _uploads.Dequeue()
                : ($"https://res.cloudinary.com/test/raw/upload/{fileName}", $"cvs/candidates/{fileName}");
            return Task.FromResult(next);
        }

        public Task DeleteAsync(string publicId, CancellationToken cancellationToken = default) => Task.CompletedTask;

        public Task DeleteDocumentAsync(string publicId, CancellationToken cancellationToken = default)
        {
            DeletedDocumentIds.Add(publicId);
            return Task.CompletedTask;
        }
    }

    private sealed class StubIdentityService : IIdentityService
    {
        public Task<string?> GetUserEmailAsync(Guid userId, CancellationToken cancellationToken = default)
            => Task.FromResult<string?>("candidate@example.com");

        public Task<PagedResult<IdentityUserInfo>> GetUsersAsync(
            UserQueryFilter filter, CancellationToken cancellationToken = default)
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
            AiMatchRequest request, string? correlationId = null, CancellationToken cancellationToken = default)
            => Task.FromResult(ServiceResult.Failure<AiMatchResultDto>("Unavailable"));
    }

    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new ApplicationDbContext(options);
    }

    private static FileUploadRequest CreatePdfUpload(string fileName)
    {
        var bytes = Encoding.UTF8.GetBytes("%PDF-1.4\n%fake-test-pdf\n");
        return new FileUploadRequest(new MemoryStream(bytes), fileName, "application/pdf", bytes.Length);
    }

    [Fact]
    public async Task UploadCvAsync_ReplacesActiveCv_AndEmployerStillPreviewsSubmittedSnapshot()
    {
        using var db = CreateDbContext();
        var storage = new RecordingFileStorage();
        storage.EnqueueUpload("https://res.cloudinary.com/test/raw/upload/cv1.pdf", "cv1-public-id");
        storage.EnqueueUpload("https://res.cloudinary.com/test/raw/upload/cv2.pdf", "cv2-public-id");

        var candidateUserId = Guid.NewGuid();
        var employerUserId = Guid.NewGuid();
        var company = new Company { Name = "Acme Corp", TaxCode = "0102030405" };
        var employer = new Employer { UserId = employerUserId, FullName = "HR One", CompanyId = company.Id, Company = company };
        var candidate = new Candidate { UserId = candidateUserId, FullName = "Candidate One" };
        var job = new Job
        {
            CompanyId = company.Id,
            PostedById = employerUserId,
            Title = "Backend Engineer",
            Description = "Build APIs",
            Requirements = ".NET 8",
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
            IsBanned = false,
            IsDeleted = false,
        };

        db.Companies.Add(company);
        db.Employers.Add(employer);
        db.Candidates.Add(candidate);
        db.Jobs.Add(job);
        await db.SaveChangesAsync();

        var candidateService = new CandidateService(db, storage, new StubIdentityService());
        var applicationService = new ApplicationService(db, new StubIdentityService(), new StubAiMatchingClient(), fileStorage: storage);

        var upload1 = await candidateService.UploadCvAsync(candidateUserId, CreatePdfUpload("cv1.pdf"), "CV 1");
        Assert.True(upload1.IsSuccess);
        var cv1Id = upload1.Data!.Id;

        var application = new JobApplication
        {
            CandidateId = candidate.Id,
            JobId = job.Id,
            CvId = cv1Id,
            Status = ApplicationStatus.Applied,
            AppliedAt = DateTime.UtcNow,
        };
        db.Applications.Add(application);
        await db.SaveChangesAsync();

        var upload2 = await candidateService.UploadCvAsync(candidateUserId, CreatePdfUpload("cv2.pdf"), "CV 2");
        Assert.True(upload2.IsSuccess);
        var cv2Id = upload2.Data!.Id;

        var activeCvs = await db.CandidateCvs.Where(c => c.CandidateId == candidate.Id && c.IsPrimary && !c.IsDeleted).ToListAsync();
        Assert.Single(activeCvs);
        Assert.Equal(cv2Id, activeCvs[0].Id);

        var oldCv = await db.CandidateCvs.SingleAsync(c => c.Id == cv1Id);
        Assert.False(oldCv.IsPrimary);
        Assert.True(oldCv.IsDeleted);
        Assert.DoesNotContain("cv1-public-id", storage.DeletedDocumentIds);

        var previewResult = await applicationService.GetApplicationCvPreviewUrlAsync(employerUserId, application.Id);
        Assert.True(previewResult.IsSuccess);
        Assert.Contains("cv1-public-id", previewResult.Data);
        Assert.Contains("cv1-public-id", storage.PreviewedDocumentIds);
    }

    [Fact]
    public async Task DeleteCvAsync_WhenReferencedByApplication_PreservesCloudinarySnapshot()
    {
        using var db = CreateDbContext();
        var storage = new RecordingFileStorage();

        var candidateUserId = Guid.NewGuid();
        var candidate = new Candidate { UserId = candidateUserId, FullName = "Candidate Two" };
        var cv = new CandidateCv
        {
            CandidateId = candidate.Id,
            Title = "Submitted CV",
            FileUrl = "https://res.cloudinary.com/test/raw/upload/cv-ref.pdf",
            PublicId = "cv1-public-id",
            FileType = "PDF",
            FileSizeBytes = 1024,
            Source = "Upload",
            ParseStatus = "Completed",
            IsPrimary = true,
        };
        var application = new JobApplication
        {
            CandidateId = candidate.Id,
            JobId = Guid.NewGuid(),
            CvId = cv.Id,
            Status = ApplicationStatus.Applied,
            AppliedAt = DateTime.UtcNow,
        };

        db.Candidates.Add(candidate);
        db.CandidateCvs.Add(cv);
        db.Applications.Add(application);
        await db.SaveChangesAsync();

        var candidateService = new CandidateService(db, storage, new StubIdentityService());
        var deleteResult = await candidateService.DeleteCvAsync(candidateUserId, cv.Id);

        Assert.True(deleteResult.IsSuccess);
        var deletedCv = await db.CandidateCvs.SingleAsync(c => c.Id == cv.Id);
        Assert.True(deletedCv.IsDeleted);
        Assert.DoesNotContain("cv1-public-id", storage.DeletedDocumentIds);
    }

    [Fact]
    public async Task DeleteCvAsync_WhenUnreferenced_DeletesCloudinaryFile()
    {
        using var db = CreateDbContext();
        var storage = new RecordingFileStorage();

        var candidateUserId = Guid.NewGuid();
        var candidate = new Candidate { UserId = candidateUserId, FullName = "Candidate Three" };
        var cv = new CandidateCv
        {
            CandidateId = candidate.Id,
            Title = "Unused CV",
            FileUrl = "https://res.cloudinary.com/test/raw/upload/cv-unused.pdf",
            PublicId = "cv-unused-public-id",
            FileType = "PDF",
            FileSizeBytes = 1024,
            Source = "Upload",
            ParseStatus = "Completed",
            IsPrimary = true,
        };

        db.Candidates.Add(candidate);
        db.CandidateCvs.Add(cv);
        await db.SaveChangesAsync();

        var candidateService = new CandidateService(db, storage, new StubIdentityService());
        var deleteResult = await candidateService.DeleteCvAsync(candidateUserId, cv.Id);

        Assert.True(deleteResult.IsSuccess);
        Assert.Single(storage.DeletedDocumentIds);
        Assert.Contains("cv-unused-public-id", storage.DeletedDocumentIds);
    }
}
