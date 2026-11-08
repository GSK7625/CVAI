using FutureCV.Application.Features.Job.DTOs;
using FutureCV.Application.Features.Job.Services;
using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class PublicJobSearchAndFilterTests
{
    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task SearchJobsAsync_FiltersCorrectly_AndExcludesClosedBannedPendingExpiredDeletedJobs()
    {
        using var db = CreateDbContext();
        var company = new Company { Name = "FutureTech", TaxCode = "0102030405", VerifiedStatus = CompanyVerificationStatus.Verified };
        var catBackend = new JobCategory { Name = "Backend" };
        var catData = new JobCategory { Name = "Data" };
        var levelSenior = new JobLevel { Name = "Senior" };
        var typeFullTime = new EmploymentType { Name = "Full-time" };
        var locHcm = new Location { Name = "Ho Chi Minh" };
        var locHanoi = new Location { Name = "Hanoi" };
        var skillDotNet = new Skill { Name = ".NET 8" };
        var skillPython = new Skill { Name = "Python" };

        var openMatch = new Job
        {
            CompanyId = company.Id,
            PostedById = Guid.NewGuid(),
            Title = "Senior .NET Backend Engineer",
            Description = "ASP.NET Core microservices",
            CategoryId = catBackend.Id,
            LevelId = levelSenior.Id,
            EmploymentTypeId = typeFullTime.Id,
            LocationId = locHcm.Id,
            SalaryMin = 30_000_000,
            SalaryMax = 50_000_000,
            Deadline = DateTime.UtcNow.AddDays(30),
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
        };
        openMatch.JobSkills.Add(new JobSkill { SkillId = skillDotNet.Id, IsRequired = true });

        var otherOpen = new Job
        {
            CompanyId = company.Id,
            PostedById = Guid.NewGuid(),
            Title = "Data Analyst",
            Description = "SQL and Python dashboards",
            CategoryId = catData.Id,
            LocationId = locHanoi.Id,
            SalaryMin = 15_000_000,
            SalaryMax = 25_000_000,
            Deadline = DateTime.UtcNow.AddDays(15),
            ApprovalStatus = JobApprovalStatus.Approved,
            IsActive = true,
        };
        otherOpen.JobSkills.Add(new JobSkill { SkillId = skillPython.Id, IsRequired = true });

        var hiddenJobs = new[]
        {
            new Job { CompanyId = company.Id, Title = "Pending", Description = "d", ApprovalStatus = JobApprovalStatus.Pending, IsActive = true },
            new Job { CompanyId = company.Id, Title = "Inactive", Description = "d", ApprovalStatus = JobApprovalStatus.Approved, IsActive = false },
            new Job { CompanyId = company.Id, Title = "Banned", Description = "d", ApprovalStatus = JobApprovalStatus.Approved, IsActive = true, IsBanned = true },
            new Job { CompanyId = company.Id, Title = "Deleted", Description = "d", ApprovalStatus = JobApprovalStatus.Approved, IsActive = true, IsDeleted = true },
            new Job { CompanyId = company.Id, Title = "ExpiredFlag", Description = "d", ApprovalStatus = JobApprovalStatus.Approved, IsActive = true, IsExpired = true },
            new Job { CompanyId = company.Id, Title = "PastDeadline", Description = "d", ApprovalStatus = JobApprovalStatus.Approved, IsActive = true, Deadline = DateTime.UtcNow.AddDays(-1) },
        };

        db.Companies.Add(company);
        db.JobCategories.AddRange(catBackend, catData);
        db.JobLevels.Add(levelSenior);
        db.EmploymentTypes.Add(typeFullTime);
        db.Locations.AddRange(locHcm, locHanoi);
        db.Skills.AddRange(skillDotNet, skillPython);
        db.Jobs.AddRange(openMatch, otherOpen);
        db.Jobs.AddRange(hiddenJobs);
        await db.SaveChangesAsync();

        var service = new JobService(db);

        // Unfiltered returns only the 2 open public jobs
        var all = await service.SearchJobsAsync(new JobFilterRequest(PageIndex: 1, PageSize: 1));
        Assert.True(all.IsSuccess);
        Assert.Equal(2, all.Data!.TotalCount);
        Assert.Single(all.Data.Items);
        Assert.True(all.Data.HasNextPage);

        // Combined filter narrows to exact match
        var filtered = await service.SearchJobsAsync(new JobFilterRequest(
            Keyword: "microservice",
            CategoryId: catBackend.Id,
            LevelId: levelSenior.Id,
            EmploymentTypeId: typeFullTime.Id,
            LocationId: locHcm.Id,
            SalaryMin: 35_000_000,
            SalaryMax: 45_000_000,
            SkillIds: [skillDotNet.Id]));
        Assert.True(filtered.IsSuccess);
        Assert.Single(filtered.Data!.Items);
        Assert.Equal(openMatch.Id, filtered.Data.Items[0].Id);

        // Sort by salary_desc places higher-paying job first
        var bySalary = await service.SearchJobsAsync(new JobFilterRequest(SortBy: "salary_desc"));
        Assert.True(bySalary.IsSuccess);
        Assert.Equal([openMatch.Id, otherOpen.Id], bySalary.Data!.Items.Select(j => j.Id).ToArray());
    }
}
