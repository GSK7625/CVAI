using System.Text;
using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Application.Features.Candidate.Services;
using FutureCV.Domain.Entities;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class CandidateCvUploadRulesTests
{
    private sealed class RecordingFileStorage : IFileStorage
    {
        public int UploadCalls { get; private set; }
        public List<string> DeletedDocuments { get; } = [];

        public Task<(string PublicUrl, string PublicId)> UploadAsync(Stream fileStream, string fileName, string folder, CancellationToken cancellationToken = default)
            => Task.FromResult(("https://res.cloudinary.com/test/avatar.png", "avatars/1"));

        public Task<(string PublicUrl, string PublicId)> UploadDocumentAsync(Stream fileStream, string fileName, string folder, CancellationToken cancellationToken = default)
        {
            UploadCalls++;
            return Task.FromResult(($"https://res.cloudinary.com/test/{UploadCalls}.pdf", $"cv-pub-{UploadCalls}"));
        }

        public Task DeleteAsync(string publicId, CancellationToken cancellationToken = default) => Task.CompletedTask;

        public Task DeleteDocumentAsync(string publicId, CancellationToken cancellationToken = default)
        {
            DeletedDocuments.Add(publicId);
            return Task.CompletedTask;
        }

        public string GetDocumentPreviewUrl(string publicId) => $"https://api.cloudinary.com/signed/{publicId}";
    }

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

    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new ApplicationDbContext(options);
    }

    private static FileUploadRequest CreatePdfUpload(string name, long? sizeOverride = null)
    {
        var bytes = Encoding.UTF8.GetBytes("%PDF-1.4\n%mvp-test\n");
        return new FileUploadRequest(new MemoryStream(bytes), name, "application/pdf", sizeOverride ?? bytes.Length);
    }

    [Fact]
    public async Task UploadCvAsync_Exceeding5Mb_IsRejected_AndKeepsExistingActiveCv()
    {
        using var db = CreateDbContext();
        var storage = new RecordingFileStorage();
        var userId = Guid.NewGuid();
        var candidate = new Candidate { UserId = userId, FullName = "Candidate" };
        var existingCv = new CandidateCv
        {
            CandidateId = candidate.Id,
            Title = "Original.pdf",
            FileUrl = "https://res.cloudinary.com/test/orig.pdf",
            PublicId = "orig-pub",
            IsPrimary = true,
        };
        db.Candidates.Add(candidate);
        db.CandidateCvs.Add(existingCv);
        await db.SaveChangesAsync();

        var service = new CandidateService(db, storage, new StubIdentityService());
        var oversized = CreatePdfUpload("huge.pdf", sizeOverride: (5 * 1024 * 1024) + 1);

        var result = await service.UploadCvAsync(userId, oversized, "Huge CV");

        Assert.False(result.IsSuccess);
        Assert.Equal(0, storage.UploadCalls);

        var active = await db.CandidateCvs.Where(c => c.CandidateId == candidate.Id && !c.IsDeleted).ToListAsync();
        Assert.Single(active);
        Assert.Equal(existingCv.Id, active[0].Id);
        Assert.True(active[0].IsPrimary);
    }

    [Fact]
    public async Task UploadCvAsync_WithBuilderSource_IsRejectedByMvpGuard()
    {
        using var db = CreateDbContext();
        var storage = new RecordingFileStorage();
        var userId = Guid.NewGuid();
        db.Candidates.Add(new Candidate { UserId = userId, FullName = "Candidate" });
        await db.SaveChangesAsync();

        var service = new CandidateService(db, storage, new StubIdentityService());
        var result = await service.UploadCvAsync(userId, CreatePdfUpload("built.pdf"), "Built CV", "some text", "Builder");

        Assert.False(result.IsSuccess);
        Assert.Equal(0, storage.UploadCalls);
        Assert.Empty(await db.CandidateCvs.ToListAsync());
    }

    [Fact]
    public async Task UploadCvAsync_ReplacesPreviousCv_KeepingSingleActiveRecord()
    {
        using var db = CreateDbContext();
        var storage = new RecordingFileStorage();
        var userId = Guid.NewGuid();
        var candidate = new Candidate { UserId = userId, FullName = "Candidate" };
        db.Candidates.Add(candidate);
        await db.SaveChangesAsync();

        var service = new CandidateService(db, storage, new StubIdentityService());

        var first = await service.UploadCvAsync(userId, CreatePdfUpload("cv1.pdf"), "CV 1");
        Assert.True(first.IsSuccess);
        Assert.True(first.Data!.IsPrimary);

        var second = await service.UploadCvAsync(userId, CreatePdfUpload("cv2.pdf"), "CV 2");
        Assert.True(second.IsSuccess);
        Assert.True(second.Data!.IsPrimary);

        var active = await db.CandidateCvs.Where(c => c.CandidateId == candidate.Id && !c.IsDeleted).ToListAsync();
        Assert.Single(active);
        Assert.Equal(second.Data.Id, active[0].Id);

        var oldCv = await db.CandidateCvs.SingleAsync(c => c.Id == first.Data.Id);
        Assert.True(oldCv.IsDeleted);
        Assert.False(oldCv.IsPrimary);
    }

    [Fact]
    public async Task UpdateCvTitleAndDeleteCv_RespectOwnershipAndUnreferencedCleanup()
    {
        using var db = CreateDbContext();
        var storage = new RecordingFileStorage();
        var ownerUserId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();
        db.Candidates.AddRange(
            new Candidate { UserId = ownerUserId, FullName = "Owner" },
            new Candidate { UserId = otherUserId, FullName = "Other" });
        await db.SaveChangesAsync();

        var service = new CandidateService(db, storage, new StubIdentityService());
        var uploaded = await service.UploadCvAsync(ownerUserId, CreatePdfUpload("cv.pdf"), "Old Title");
        Assert.True(uploaded.IsSuccess);

        var forbiddenRename = await service.UpdateCvTitleAsync(otherUserId, uploaded.Data!.Id, "Hacked");
        Assert.False(forbiddenRename.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, forbiddenRename.ErrorType);

        var renamed = await service.UpdateCvTitleAsync(ownerUserId, uploaded.Data.Id, "New Title");
        Assert.True(renamed.IsSuccess);
        Assert.Equal("New Title", renamed.Data!.Title);

        var deleted = await service.DeleteCvAsync(ownerUserId, uploaded.Data.Id);
        Assert.True(deleted.IsSuccess);
        Assert.Contains("cv-pub-1", storage.DeletedDocuments);
    }

    [Fact]
    public async Task UploadCvAsync_WithInvalidPdfMagicBytes_IsRejected_AndKeepsExistingActiveCv()
    {
        using var db = CreateDbContext();
        var storage = new RecordingFileStorage();
        var userId = Guid.NewGuid();
        var candidate = new Candidate { UserId = userId, FullName = "Candidate" };
        var existingCv = new CandidateCv
        {
            CandidateId = candidate.Id,
            Title = "Original.pdf",
            FileUrl = "https://res.cloudinary.com/test/orig.pdf",
            PublicId = "orig-pub",
            IsPrimary = true,
        };
        db.Candidates.Add(candidate);
        db.CandidateCvs.Add(existingCv);
        await db.SaveChangesAsync();

        var service = new CandidateService(db, storage, new StubIdentityService());

        var spoofedBytes = Encoding.UTF8.GetBytes("MZ\u0090\0not-a-pdf");
        using var spoofedStream = new MemoryStream(spoofedBytes);
        var spoofedUpload = new FileUploadRequest(spoofedStream, "fake.pdf", "application/pdf", spoofedBytes.Length);
        var spoofedResult = await service.UploadCvAsync(userId, spoofedUpload, "Fake CV");

        Assert.False(spoofedResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Validation, spoofedResult.ErrorType);
        Assert.Equal(0, storage.UploadCalls);

        var shortBytes = Encoding.UTF8.GetBytes("abc");
        using var shortStream = new MemoryStream(shortBytes);
        var shortUpload = new FileUploadRequest(shortStream, "tiny.pdf", "application/pdf", shortBytes.Length);
        var shortResult = await service.UploadCvAsync(userId, shortUpload, "Tiny CV");

        Assert.False(shortResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Validation, shortResult.ErrorType);
        Assert.Equal(0, storage.UploadCalls);

        var active = await db.CandidateCvs.Where(c => c.CandidateId == candidate.Id && !c.IsDeleted).ToListAsync();
        Assert.Single(active);
        Assert.Equal(existingCv.Id, active[0].Id);
        Assert.True(active[0].IsPrimary);
    }
}
