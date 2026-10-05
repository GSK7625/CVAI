using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Domain.Exceptions;
using Xunit;

namespace FutureCV.Domain.Tests.UnitTests;

public class DomainEntitiesTests
{
    [Fact]
    public void Job_HasExpectedMvpDefaults_AndGeneratesUuidV7()
    {
        var job = new Job();

        Assert.NotEqual(Guid.Empty, job.Id);
        Assert.Equal("VND", job.SalaryCurrency);
        Assert.Equal(1, job.PositionsCount);
        Assert.Equal(JobApprovalStatus.Draft, job.ApprovalStatus);
        Assert.True(job.IsActive);
        Assert.False(job.IsExpired);
        Assert.False(job.IsBanned);
        Assert.False(job.IsDeleted);
        Assert.Equal(0, job.ViewCount);
        Assert.Empty(job.JobSkills);
        Assert.Empty(job.Applications);
        Assert.Empty(job.Reports);
    }

    [Fact]
    public void JobApplication_HasExpectedDefaults_AndSupportsNullMatchScore()
    {
        var app = new JobApplication();

        Assert.NotEqual(Guid.Empty, app.Id);
        Assert.Equal(ApplicationStatus.Applied, app.Status);
        Assert.Null(app.MatchScore);
        Assert.Null(app.Rating);
        Assert.False(app.IsDeleted);
        Assert.Empty(app.StatusHistories);
    }

    [Fact]
    public void CandidateCv_HasPdfUploadDefaults()
    {
        var cv = new CandidateCv();

        Assert.NotEqual(Guid.Empty, cv.Id);
        Assert.Equal("PDF", cv.FileType);
        Assert.Equal("Upload", cv.Source);
        Assert.Equal("Pending", cv.ParseStatus);
        Assert.False(cv.IsPrimary);
        Assert.False(cv.IsDeleted);
    }

    [Fact]
    public void Company_DefaultsToPendingVerification()
    {
        var company = new Company();

        Assert.NotEqual(Guid.Empty, company.Id);
        Assert.Equal(CompanyVerificationStatus.Pending, company.VerifiedStatus);
        Assert.Null(company.VerifiedAt);
        Assert.False(company.IsDeleted);
    }

    [Fact]
    public void RefreshToken_ComputedStateProperties_ReflectExpiryAndRevocation()
    {
        var active = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = Guid.NewGuid(),
            TokenHash = "hash-1",
            ExpiresAt = DateTimeOffset.UtcNow.AddDays(7),
        };
        Assert.True(active.IsActive);
        Assert.False(active.IsRevoked);
        Assert.False(active.IsExpired);

        var revoked = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = Guid.NewGuid(),
            TokenHash = "hash-2",
            ExpiresAt = DateTimeOffset.UtcNow.AddDays(7),
            RevokedAt = DateTimeOffset.UtcNow,
        };
        Assert.False(revoked.IsActive);
        Assert.True(revoked.IsRevoked);
        Assert.False(revoked.IsExpired);

        var expired = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = Guid.NewGuid(),
            TokenHash = "hash-3",
            ExpiresAt = DateTimeOffset.UtcNow.AddMinutes(-1),
        };
        Assert.False(expired.IsActive);
        Assert.False(expired.IsRevoked);
        Assert.True(expired.IsExpired);
    }

    [Fact]
    public void JobMatchCache_Create_TrimsFieldsAndAcceptsValidReadyAndNeedsReview()
    {
        var ready = JobMatchCache.Create(
            cvId: Guid.NewGuid(),
            jobId: Guid.NewGuid(),
            cvContentHash: "  cv-hash  ",
            jdContentHash: "  jd-hash  ",
            engineVersion: "  ev-v2.1  ",
            matchSource: "  evidence  ",
            status: "  READY ",
            matchScore: 85,
            reviewPolicyVersion: "   ",
            scoreScope: "  recognized_skills_and_experience  ");

        Assert.Equal(JobMatchCache.StatusReady, ready.Status);
        Assert.Equal("cv-hash", ready.CvContentHash);
        Assert.Equal("jd-hash", ready.JdContentHash);
        Assert.Equal("ev-v2.1", ready.EngineVersion);
        Assert.Equal("evidence", ready.MatchSource);
        Assert.Equal(85, ready.MatchScore);
        Assert.Null(ready.ReviewPolicyVersion);
        Assert.Equal("recognized_skills_and_experience", ready.ScoreScope);

        var needsReview = JobMatchCache.Create(
            cvId: Guid.NewGuid(),
            jobId: Guid.NewGuid(),
            cvContentHash: "cv-hash",
            jdContentHash: "jd-hash",
            engineVersion: "ev-v2.1",
            matchSource: "evidence",
            status: "needs_review",
            matchScore: null);

        Assert.Equal(JobMatchCache.StatusNeedsReview, needsReview.Status);
        Assert.Null(needsReview.MatchScore);
    }

    [Theory]
    [InlineData("unavailable", null)]
    [InlineData("needs_review", 40)]
    [InlineData("ready", -1)]
    [InlineData("ready", 101)]
    public void JobMatchCache_Create_InvalidStatusOrScore_ThrowsDomainException(string status, int? score)
    {
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            cvId: Guid.NewGuid(),
            jobId: Guid.NewGuid(),
            cvContentHash: "cv-hash",
            jdContentHash: "jd-hash",
            engineVersion: "ev-v2.1",
            matchSource: "evidence",
            status: status,
            matchScore: score));
    }

    [Fact]
    public void JobMatchCache_Create_EmptyIdsOrHashes_ThrowsDomainException()
    {
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            Guid.Empty, Guid.NewGuid(), "cv", "jd", "v1", "evidence", "ready", 50));
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            Guid.NewGuid(), Guid.Empty, "cv", "jd", "v1", "evidence", "ready", 50));
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            Guid.NewGuid(), Guid.NewGuid(), " ", "jd", "v1", "evidence", "ready", 50));
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            Guid.NewGuid(), Guid.NewGuid(), "cv", "", "v1", "evidence", "ready", 50));
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            Guid.NewGuid(), Guid.NewGuid(), "cv", "jd", " ", "evidence", "ready", 50));
        Assert.Throws<DomainException>(() => JobMatchCache.Create(
            Guid.NewGuid(), Guid.NewGuid(), "cv", "jd", "v1", "", "ready", 50));
    }
}
