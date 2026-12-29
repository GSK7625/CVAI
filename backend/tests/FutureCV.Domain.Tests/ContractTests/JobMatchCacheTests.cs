using FutureCV.Domain.Entities;
using FutureCV.Domain.Exceptions;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace FutureCV.Domain.Tests.ContractTests;

public class JobMatchCacheTests
{
    private const string ValidHash = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    [Fact]
    public void Create_ReadyWithValidScore_SetsAllProperties()
    {
        var cvId = Guid.NewGuid();
        var jobId = Guid.NewGuid();

        var entry = JobMatchCache.Create(
            cvId: cvId,
            jobId: jobId,
            cvContentHash: ValidHash,
            jdContentHash: ValidHash,
            engineVersion: "retrieval-mlp-r2",
            matchSource: "evidence",
            status: "ready",
            matchScore: 82,
            reviewPolicyVersion: "jd-evidence-v2.1",
            scoreScope: "recognized_skills_and_experience",
            matchedSkillsJson: "[\".NET 8\"]",
            missingSkillsJson: "[\"Redis\"]",
            explanation: "Matches core requirements.");

        Assert.Equal(cvId, entry.CvId);
        Assert.Equal(jobId, entry.JobId);
        Assert.Equal(JobMatchCache.StatusReady, entry.Status);
        Assert.Equal(82, entry.MatchScore);
        Assert.Equal("retrieval-mlp-r2", entry.EngineVersion);
        Assert.Equal("jd-evidence-v2.1", entry.ReviewPolicyVersion);
    }

    [Fact]
    public void Create_NeedsReviewWithNullScore_Succeeds()
    {
        var entry = JobMatchCache.Create(
            cvId: Guid.NewGuid(),
            jobId: Guid.NewGuid(),
            cvContentHash: ValidHash,
            jdContentHash: ValidHash,
            engineVersion: "retrieval-mlp-r2",
            matchSource: "evidence",
            status: "needs_review",
            matchScore: null,
            explanation: "Insufficient evidence.");

        Assert.Equal(JobMatchCache.StatusNeedsReview, entry.Status);
        Assert.Null(entry.MatchScore);
    }

    [Fact]
    public void Create_UnavailableStatus_ThrowsDomainException()
    {
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            cvId: Guid.NewGuid(),
            jobId: Guid.NewGuid(),
            cvContentHash: ValidHash,
            jdContentHash: ValidHash,
            engineVersion: "retrieval-mlp-r2",
            matchSource: "evidence",
            status: "unavailable",
            matchScore: null));
    }

    [Fact]
    public void Create_NeedsReviewWithNonNullScore_ThrowsDomainException()
    {
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            cvId: Guid.NewGuid(),
            jobId: Guid.NewGuid(),
            cvContentHash: ValidHash,
            jdContentHash: ValidHash,
            engineVersion: "retrieval-mlp-r2",
            matchSource: "evidence",
            status: "needs_review",
            matchScore: 0));
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(101)]
    public void Create_OutOfRangeScore_ThrowsDomainException(int invalidScore)
    {
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            cvId: Guid.NewGuid(),
            jobId: Guid.NewGuid(),
            cvContentHash: ValidHash,
            jdContentHash: ValidHash,
            engineVersion: "retrieval-mlp-r2",
            matchSource: "evidence",
            status: "ready",
            matchScore: invalidScore));
    }

    [Fact]
    public void Create_MissingIdentifiersOrHashes_ThrowsDomainException()
    {
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            Guid.Empty, Guid.NewGuid(), ValidHash, ValidHash, "v1", "evidence", "ready", 50));
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            Guid.NewGuid(), Guid.Empty, ValidHash, ValidHash, "v1", "evidence", "ready", 50));
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            Guid.NewGuid(), Guid.NewGuid(), "", ValidHash, "v1", "evidence", "ready", 50));
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            Guid.NewGuid(), Guid.NewGuid(), ValidHash, " ", "v1", "evidence", "ready", 50));
    }

    [Fact]
    public async Task DbContext_CanPersistAndQueryJobMatchCache()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;

        using var db = new ApplicationDbContext(options);
        var entry = JobMatchCache.Create(
            cvId: Guid.NewGuid(),
            jobId: Guid.NewGuid(),
            cvContentHash: ValidHash,
            jdContentHash: ValidHash,
            engineVersion: "retrieval-mlp-r2",
            matchSource: "evidence",
            status: "ready",
            matchScore: 76);

        db.JobMatchCaches.Add(entry);
        await db.SaveChangesAsync();

        var loaded = await db.JobMatchCaches.SingleOrDefaultAsync(x =>
            x.CvId == entry.CvId &&
            x.CvContentHash == ValidHash &&
            x.JobId == entry.JobId &&
            x.JdContentHash == ValidHash &&
            x.EngineVersion == "retrieval-mlp-r2");

        Assert.NotNull(loaded);
        Assert.Equal(76, loaded!.MatchScore);
    }
}
