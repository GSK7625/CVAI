using System.Text;
using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Application.Features.Candidate.Services;
using FutureCV.Domain.Entities;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using FutureCV.IntegrationTests.Common;
using Xunit;

namespace FutureCV.IntegrationTests;

public class MvpScopeGuardTests
{
    private static ApplicationDbContext CreateDbContext() => TestDbContextFactory.Create();

    private sealed class CountingFileStorage : IFileStorage
    {
        public int UploadCalls { get; private set; }

        public Task<(string PublicUrl, string PublicId)> UploadAsync(
            Stream stream, string fileName, string folder, CancellationToken cancellationToken = default)
            => Task.FromResult(($"https://res.cloudinary.com/test/image/upload/{fileName}", $"{folder}/{fileName}"));

        public Task DeleteAsync(string publicId, CancellationToken cancellationToken = default) => Task.CompletedTask;

        public Task<(string PublicUrl, string PublicId)> UploadDocumentAsync(
            Stream stream, string fileName, string folder, CancellationToken cancellationToken = default)
        {
            UploadCalls++;
            var id = $"{folder}/{Guid.NewGuid()}_{fileName}";
            return Task.FromResult(($"https://res.cloudinary.com/test/raw/upload/{id}", id));
        }

        public Task DeleteDocumentAsync(string publicId, CancellationToken cancellationToken = default) => Task.CompletedTask;

        public string GetDocumentPreviewUrl(string publicId)
            => $"https://res.cloudinary.com/test/raw/download/{publicId}";
    }

    [Fact]
    public async Task UploadCvAsync_AlwaysReplacesExistingActiveCv()
    {
        using var db = CreateDbContext();
        var userId = Guid.NewGuid();
        var candidate = new Candidate { UserId = userId, FullName = "Nguyen Van MVP" };
        db.Candidates.Add(candidate);
        await db.SaveChangesAsync();

        var storage = new CountingFileStorage();
        var service = new CandidateService(db, storage, new TestIdentityServiceStub("mvp@example.com"));

        await using var stream1 = new MemoryStream(Encoding.ASCII.GetBytes("%PDF-1.4 cv1"));
        var first = await service.UploadCvAsync(
            userId,
            new FileUploadRequest(stream1, "cv1.pdf", "application/pdf", stream1.Length),
            "CV 1");

        await using var stream2 = new MemoryStream(Encoding.ASCII.GetBytes("%PDF-1.4 cv2"));
        var second = await service.UploadCvAsync(
            userId,
            new FileUploadRequest(stream2, "cv2.pdf", "application/pdf", stream2.Length),
            "CV 2");

        Assert.True(first.IsSuccess);
        Assert.True(second.IsSuccess);

        var allCvs = await db.CandidateCvs.Where(c => c.CandidateId == candidate.Id).ToListAsync();
        Assert.Equal(2, allCvs.Count);

        var cv1 = allCvs.Single(c => c.Id == first.Data!.Id);
        var cv2 = allCvs.Single(c => c.Id == second.Data!.Id);
        Assert.True(cv1.IsDeleted);
        Assert.False(cv1.IsPrimary);
        Assert.False(cv2.IsDeleted);
        Assert.True(cv2.IsPrimary);
        Assert.Single(allCvs, c => !c.IsDeleted);
    }

    [Fact]
    public async Task UploadCvAsync_AlwaysRejectsBuilderSourceWithoutUploading()
    {
        using var db = CreateDbContext();
        var userId = Guid.NewGuid();
        db.Candidates.Add(new Candidate { UserId = userId, FullName = "Nguyen Van MVP" });
        await db.SaveChangesAsync();

        var storage = new CountingFileStorage();
        var service = new CandidateService(db, storage, new TestIdentityServiceStub("mvp@example.com"));

        await using var stream = new MemoryStream(Encoding.ASCII.GetBytes("%PDF-1.4 builder"));
        var result = await service.UploadCvAsync(
            userId,
            new FileUploadRequest(stream, "builder.pdf", "application/pdf", stream.Length),
            "CV Builder",
            rawText: "Sample text",
            source: "Builder");

        Assert.False(result.IsSuccess);
        Assert.Equal(ServiceErrorType.Validation, result.ErrorType);
        Assert.Equal(0, storage.UploadCalls);
        Assert.Empty(db.CandidateCvs);
    }
}
