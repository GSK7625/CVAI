using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.AiMatching.DTOs;
using FutureCV.Application.Features.Employer.DTOs;
using FutureCV.Application.Features.Employer.Services;
using FutureCV.Application.Features.Job.DTOs;
using FutureCV.Application.Features.Job.Services;
using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class EmployerJobLifecycleTests
{
    private sealed class StubFileStorage : IFileStorage
    {
        public Task<(string PublicUrl, string PublicId)> UploadAsync(Stream fileStream, string fileName, string folder, CancellationToken cancellationToken = default)
            => Task.FromResult(("https://res.cloudinary.com/test/logo.png", "logos/1"));

        public Task<(string PublicUrl, string PublicId)> UploadDocumentAsync(Stream fileStream, string fileName, string folder, CancellationToken cancellationToken = default)
            => Task.FromResult(("https://res.cloudinary.com/test/cv.pdf", "cvs/1"));

        public Task DeleteAsync(string publicId, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task DeleteDocumentAsync(string publicId, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public string GetDocumentPreviewUrl(string publicId) => $"https://api.cloudinary.com/signed/{publicId}";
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
    public async Task CreateAndUpdateCompany_PreventsAlreadyLinkedEmployer_AndPreservesVerifiedStatus()
    {
        using var db = CreateDbContext();
        var otherUserId = Guid.NewGuid();
        var existingCompany = new Company { Name = "Existing", TaxCode = "0101010101", VerifiedStatus = CompanyVerificationStatus.Verified };
        db.Companies.Add(existingCompany);
        db.Employers.Add(new Employer { UserId = otherUserId, FullName = "HR Two", CompanyId = existingCompany.Id, Company = existingCompany });
        await db.SaveChangesAsync();

        var employerService = new EmployerService(db, new StubFileStorage());

        // Employer already linked to a company cannot create another company
        var alreadyLinked = await employerService.CreateCompanyAsync(otherUserId, new CreateCompanyRequest(
            "Another Corp", "0202020202", null, null, null, null, null));
        Assert.False(alreadyLinked.IsSuccess);
        Assert.Equal(ServiceErrorType.Conflict, alreadyLinked.ErrorType);

        // Missing employer returns NotFound
        var missing = await employerService.GetCompanyProfileAsync(Guid.NewGuid());
        Assert.False(missing.IsSuccess);
        Assert.Equal(ServiceErrorType.NotFound, missing.ErrorType);

        // Updating company info cannot alter VerifiedStatus or TaxCode
        var updated = await employerService.UpdateCompanyInfoAsync(otherUserId, new UpdateCompanyInfoRequest(
            "Existing Renamed", "100-200", "FinTech", "https://existing.vn", "Hanoi", "Updated"));
        Assert.True(updated.IsSuccess);
        Assert.Equal("Existing Renamed", updated.Data!.Name);
        Assert.Equal("0101010101", updated.Data.TaxCode);
        Assert.Equal(CompanyVerificationStatus.Verified.ToString(), updated.Data.VerifiedStatus);
    }

    [Fact]
    public async Task CreateUpdateToggleDeleteJob_InvalidatesJdHash_AndPreservesApplications()
    {
        using var db = CreateDbContext();
        var employerUserId = Guid.NewGuid();
        var otherEmployerUserId = Guid.NewGuid();
        var company = new Company { Name = "Verified Corp", TaxCode = "0303030303", VerifiedStatus = CompanyVerificationStatus.Verified };
        var otherCompany = new Company { Name = "Other Corp", TaxCode = "0404040404", VerifiedStatus = CompanyVerificationStatus.Verified };
        var skillDotNet = new Skill { Name = ".NET 8" };
        var skillRedis = new Skill { Name = "Redis" };
        var candidate = new Candidate { UserId = Guid.NewGuid(), FullName = "Candidate A" };
        var cv = new CandidateCv { CandidateId = candidate.Id, Title = "CV.pdf", IsPrimary = true };

        db.Companies.AddRange(company, otherCompany);
        db.Employers.AddRange(
            new Employer { UserId = employerUserId, FullName = "HR A", CompanyId = company.Id, Company = company },
            new Employer { UserId = otherEmployerUserId, FullName = "HR B", CompanyId = otherCompany.Id, Company = otherCompany });
        db.Skills.AddRange(skillDotNet, skillRedis);
        db.Candidates.Add(candidate);
        db.CandidateCvs.Add(cv);
        await db.SaveChangesAsync();

        var jobService = new JobService(db);

        var created = await jobService.CreateJobAsync(employerUserId, new CreateJobRequest(
            Title: "Backend Developer",
            Description: "Build REST APIs",
            Requirements: ".NET 8",
            Benefits: null,
            CategoryId: null,
            LevelId: null,
            EmploymentTypeId: null,
            LocationId: null,
            SalaryMin: 20_000_000,
            SalaryMax: 35_000_000,
            Deadline: DateTime.UtcNow.AddDays(20),
            PositionsCount: 2,
            Skills: [new JobSkillDto(skillDotNet.Id, true)]));
        Assert.True(created.IsSuccess);
        Assert.Equal(JobApprovalStatus.Approved.ToString(), created.Data!.ApprovalStatus);

        var jobId = created.Data.Id;
        var hashBefore = UnifiedMatchHash.ComputeJdContentHash(
            created.Data.Title, created.Data.Requirements, created.Data.Description, [".NET 8"]);

        db.Applications.Add(new JobApplication
        {
            CandidateId = candidate.Id,
            JobId = jobId,
            CvId = cv.Id,
            Status = ApplicationStatus.Screening,
            MatchScore = 80,
        });
        await db.SaveChangesAsync();

        // Cross-company update is forbidden
        var forbidden = await jobService.UpdateJobAsync(otherEmployerUserId, jobId, new UpdateJobRequest(
            "Hacked", "Hacked", null, null, null, null, null, null, null, null));
        Assert.False(forbidden.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, forbidden.ErrorType);

        // Updating Requirements/Skills changes JD content hash (invalidates old JobMatchCache key)
        var updated = await jobService.UpdateJobAsync(employerUserId, jobId, new UpdateJobRequest(
            Title: "Backend Developer",
            Description: "Build scalable APIs",
            Requirements: ".NET 8, Redis caching",
            Benefits: null,
            CategoryId: null,
            LevelId: null,
            EmploymentTypeId: null,
            LocationId: null,
            SalaryMin: 20_000_000,
            SalaryMax: 40_000_000,
            Deadline: DateTime.UtcNow.AddDays(20),
            PositionsCount: 2,
            Skills: [new JobSkillDto(skillDotNet.Id, true), new JobSkillDto(skillRedis.Id, true)]));
        Assert.True(updated.IsSuccess);

        var hashAfter = UnifiedMatchHash.ComputeJdContentHash(
            updated.Data!.Title, updated.Data.Requirements, updated.Data.Description, [".NET 8", "Redis"]);
        Assert.NotEqual(hashBefore, hashAfter);

        // Toggling status closes job from public search while keeping existing application intact (BR-JOB-03)
        var toggled = await jobService.ToggleJobStatusAsync(employerUserId, jobId);
        Assert.True(toggled.IsSuccess);
        Assert.False(toggled.Data);

        var search = await jobService.SearchJobsAsync(new JobFilterRequest(Keyword: "Backend"));
        Assert.True(search.IsSuccess);
        Assert.Empty(search.Data!.Items);

        var app = await db.Applications.SingleAsync(a => a.JobId == jobId);
        Assert.Equal(ApplicationStatus.Screening, app.Status);
        Assert.Equal(80, app.MatchScore);

        // Soft delete hides job from employer list
        var deleted = await jobService.DeleteJobAsync(employerUserId, jobId);
        Assert.True(deleted.IsSuccess);
        var employerJobs = await jobService.GetEmployerJobsAsync(employerUserId, new EmployerJobFilterRequest());
        Assert.True(employerJobs.IsSuccess);
        Assert.Empty(employerJobs.Data!.Items);
    }

    [Fact]
    public async Task UpdateCompanyInfoAsync_AllowsTaxCodeUpdateWhenPending_BlocksWhenVerifiedOrDuplicate()
    {
        using var db = CreateDbContext();
        var pendingEmployerUserId = Guid.NewGuid();
        var verifiedEmployerUserId = Guid.NewGuid();

        var pendingCompany = new Company { Name = "Google Signup Co", TaxCode = "TEMP_12345678", VerifiedStatus = CompanyVerificationStatus.Pending };
        var duplicateCompany = new Company { Name = "Other Co", TaxCode = "0999888777", VerifiedStatus = CompanyVerificationStatus.Pending };
        var verifiedCompany = new Company { Name = "Verified Co", TaxCode = "0111222333", VerifiedStatus = CompanyVerificationStatus.Verified };

        db.Companies.AddRange(pendingCompany, duplicateCompany, verifiedCompany);
        db.Employers.AddRange(
            new Employer { UserId = pendingEmployerUserId, FullName = "Pending HR", CompanyId = pendingCompany.Id, Company = pendingCompany },
            new Employer { UserId = verifiedEmployerUserId, FullName = "Verified HR", CompanyId = verifiedCompany.Id, Company = verifiedCompany });
        await db.SaveChangesAsync();

        var employerService = new EmployerService(db, new StubFileStorage());

        // Pending company updates TEMP_ tax code to a valid unique tax code -> succeeds
        var updatedTax = await employerService.UpdateCompanyInfoAsync(
            pendingEmployerUserId,
            new UpdateCompanyInfoRequest("Google Signup Co", "50-100", "IT", "https://signup.vn", "Hanoi", "Desc", "0109998888"));
        Assert.True(updatedTax.IsSuccess);
        Assert.Equal("0109998888", updatedTax.Data!.TaxCode);

        // Pending company tries to use another company's tax code -> Conflict
        var dupResult = await employerService.UpdateCompanyInfoAsync(
            pendingEmployerUserId,
            new UpdateCompanyInfoRequest("Google Signup Co", "50-100", "IT", "https://signup.vn", "Hanoi", "Desc", "0999888777"));
        Assert.False(dupResult.IsSuccess);
        Assert.Equal(ServiceErrorType.Conflict, dupResult.ErrorType);

        // Verified company tries to change its tax code -> Validation failure, DB unchanged
        var verifiedChange = await employerService.UpdateCompanyInfoAsync(
            verifiedEmployerUserId,
            new UpdateCompanyInfoRequest("Verified Co", "100-200", "FinTech", "https://verified.vn", "HCMC", "Desc", "0888777666"));
        Assert.False(verifiedChange.IsSuccess);
        Assert.Equal(ServiceErrorType.Validation, verifiedChange.ErrorType);
        Assert.Equal("0111222333", (await db.Companies.AsNoTracking().SingleAsync(c => c.Id == verifiedCompany.Id)).TaxCode);

        // Verified company updates name while passing the same tax code -> succeeds
        var verifiedSame = await employerService.UpdateCompanyInfoAsync(
            verifiedEmployerUserId,
            new UpdateCompanyInfoRequest("Verified Co Renamed", "100-200", "FinTech", "https://verified.vn", "HCMC", "Desc", "0111222333"));
        Assert.True(verifiedSame.IsSuccess);
        Assert.Equal("Verified Co Renamed", verifiedSame.Data!.Name);
        Assert.Equal("0111222333", verifiedSame.Data.TaxCode);
    }

    [Fact]
    public async Task GetJobDetailAsync_IncrementsViewCountOnlyWhenRequested_AndHidesBannedJobs()
    {
        using var db = CreateDbContext();
        var company = new Company { Name = "Views Co", TaxCode = "0505050505", VerifiedStatus = CompanyVerificationStatus.Verified };
        var job = new Job { CompanyId = company.Id, PostedById = Guid.NewGuid(), Title = "QA", Description = "Desc", ApprovalStatus = JobApprovalStatus.Approved, IsActive = true, ViewCount = 0 };
        var bannedJob = new Job { CompanyId = company.Id, PostedById = Guid.NewGuid(), Title = "Banned", Description = "Desc", ApprovalStatus = JobApprovalStatus.Approved, IsBanned = true, ViewCount = 5 };
        db.Companies.Add(company);
        db.Jobs.AddRange(job, bannedJob);
        await db.SaveChangesAsync();

        var jobService = new JobService(db);

        var noInc = await jobService.GetJobDetailAsync(job.Id, incrementView: false);
        Assert.True(noInc.IsSuccess);
        Assert.Equal(0, noInc.Data!.ViewCount);

        var inc1 = await jobService.GetJobDetailAsync(job.Id, incrementView: true);
        var inc2 = await jobService.GetJobDetailAsync(job.Id, incrementView: true);
        Assert.True(inc1.IsSuccess);
        Assert.True(inc2.IsSuccess);
        Assert.Equal(2, inc2.Data!.ViewCount);
        Assert.Equal(2, (await db.Jobs.AsNoTracking().SingleAsync(j => j.Id == job.Id)).ViewCount);

        var bannedResult = await jobService.GetJobDetailAsync(bannedJob.Id, incrementView: true);
        Assert.False(bannedResult.IsSuccess);
        Assert.Equal(ServiceErrorType.NotFound, bannedResult.ErrorType);
    }
}
