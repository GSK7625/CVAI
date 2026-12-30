using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Application.Features.Candidate.DTOs;
using FutureCV.Application.Features.Candidate.Services;
using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class CandidateProfileCrudTests
{
    private sealed class StubFileStorage : IFileStorage
    {
        public Task<(string PublicUrl, string PublicId)> UploadAsync(Stream fileStream, string fileName, string folder, CancellationToken cancellationToken = default)
            => Task.FromResult(("https://res.cloudinary.com/test/avatar.png", "avatars/1"));

        public Task<(string PublicUrl, string PublicId)> UploadDocumentAsync(Stream fileStream, string fileName, string folder, CancellationToken cancellationToken = default)
            => Task.FromResult(("https://res.cloudinary.com/test/cv.pdf", "cvs/1"));

        public Task DeleteAsync(string publicId, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task DeleteDocumentAsync(string publicId, CancellationToken cancellationToken = default) => Task.CompletedTask;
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

    [Fact]
    public async Task UpdatePersonalInfoAsync_UpdatesFields_AndReturnsUpdatedProfile()
    {
        using var db = CreateDbContext();
        var userId = Guid.NewGuid();
        db.Candidates.Add(new Candidate { UserId = userId, FullName = "Old Name" });
        await db.SaveChangesAsync();

        var service = new CandidateService(db, new StubFileStorage(), new StubIdentityService());
        var result = await service.UpdatePersonalInfoAsync(userId, new UpdateCandidateInfoRequest(
            FullName: "Nguyen Van A",
            Phone: "0912345678",
            Address: "Ho Chi Minh City",
            DateOfBirth: new DateTime(1999, 1, 15, 0, 0, 0, DateTimeKind.Utc),
            Gender: "Male",
            Summary: "Backend engineer",
            DesiredPosition: ".NET Developer",
            DesiredSalaryMin: 20_000_000,
            DesiredSalaryMax: 35_000_000));

        Assert.True(result.IsSuccess);
        Assert.Equal("Nguyen Van A", result.Data!.FullName);
        Assert.Equal("0912345678", result.Data.Phone);
        Assert.Equal("cand@example.com", result.Data.Email);
        Assert.Equal(35_000_000, result.Data.DesiredSalaryMax);
    }

    [Fact]
    public async Task SkillsCrud_AddDuplicateReturnsConflict_AndRemoveDeletesRecord()
    {
        using var db = CreateDbContext();
        var userId = Guid.NewGuid();
        var skill = new Skill { Name = "C#" };
        db.Candidates.Add(new Candidate { UserId = userId, FullName = "Candidate A" });
        db.Skills.Add(skill);
        await db.SaveChangesAsync();

        var service = new CandidateService(db, new StubFileStorage(), new StubIdentityService());

        var add1 = await service.AddSkillAsync(userId, new CandidateSkillDto(skill.Id, SkillLevel.Advanced, 4));
        Assert.True(add1.IsSuccess);
        Assert.Equal("C#", add1.Data!.SkillName);

        var dup = await service.AddSkillAsync(userId, new CandidateSkillDto(skill.Id, SkillLevel.Intermediate, 2));
        Assert.False(dup.IsSuccess);
        Assert.Equal(ServiceErrorType.Conflict, dup.ErrorType);

        var removed = await service.RemoveSkillAsync(userId, skill.Id);
        Assert.True(removed.IsSuccess);
        Assert.Empty(await db.CandidateSkills.ToListAsync());
    }

    [Fact]
    public async Task EducationExperienceAndProject_CrudAndCrossCandidateOwnershipCheck()
    {
        using var db = CreateDbContext();
        var ownerUserId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();
        db.Candidates.AddRange(
            new Candidate { UserId = ownerUserId, FullName = "Owner" },
            new Candidate { UserId = otherUserId, FullName = "Other" });
        await db.SaveChangesAsync();

        var service = new CandidateService(db, new StubFileStorage(), new StubIdentityService());

        var edu = await service.AddEducationAsync(ownerUserId, new EducationDto("HCMUT", "Bachelor", "SE", 2020, 2024, null));
        Assert.True(edu.IsSuccess);
        var exp = await service.AddExperienceAsync(ownerUserId, new ExperienceDto("TechCorp", "Backend", new DateOnly(2023, 1, 1), null, true, "APIs"));
        Assert.True(exp.IsSuccess);
        var proj = await service.AddProjectAsync(ownerUserId, new ProjectDto("FutureCV", "Author", new DateTime(2026, 1, 1), null, true, "https://example.com", "Matching platform"));
        Assert.True(proj.IsSuccess);

        // Other candidate cannot update or delete owner's records
        var badEduUpdate = await service.UpdateEducationAsync(otherUserId, edu.Data!.Id, new EducationDto("Hack", null, null, null, null, null));
        Assert.False(badEduUpdate.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, badEduUpdate.ErrorType);

        var badExpDelete = await service.DeleteExperienceAsync(otherUserId, exp.Data!.Id);
        Assert.False(badExpDelete.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, badExpDelete.ErrorType);

        var badProjDelete = await service.DeleteProjectAsync(otherUserId, proj.Data!.Id);
        Assert.False(badProjDelete.IsSuccess);
        Assert.Equal(ServiceErrorType.Forbidden, badProjDelete.ErrorType);

        // Owner can delete their own records (soft delete)
        Assert.True((await service.DeleteEducationAsync(ownerUserId, edu.Data.Id)).IsSuccess);
        Assert.True((await service.DeleteExperienceAsync(ownerUserId, exp.Data.Id)).IsSuccess);
        Assert.True((await service.DeleteProjectAsync(ownerUserId, proj.Data.Id)).IsSuccess);

        db.ChangeTracker.Clear();
        var full = await service.GetFullProfileAsync(ownerUserId);
        Assert.True(full.IsSuccess);
        Assert.Empty(full.Data!.Educations);
        Assert.Empty(full.Data.Experiences);
        Assert.Empty(full.Data.Projects);
    }
}
