using FutureCV.Application.Common.Models;
using FutureCV.Application.Features.Candidate.DTOs;
using FutureCV.Application.Features.Candidate.Validators;
using FutureCV.Application.Features.Employer.DTOs;
using FutureCV.Application.Features.Employer.Validators;
using FutureCV.Application.Features.Job.DTOs;
using FutureCV.Application.Features.Job.Services;
using FutureCV.Domain.Entities;
using FutureCV.Domain.Enums;
using FutureCV.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace FutureCV.Domain.Tests.IntegrationTests;

public class JobModerationAndValidatorsTests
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
    public async Task ModerateJobAsync_RejectWithoutReason_ReturnsValidationError_AndWritesNoAuditLog()
    {
        using var db = CreateDbContext();
        var company = new Company { Name = "Acme", VerifiedStatus = CompanyVerificationStatus.Verified };
        var job = new Job
        {
            CompanyId = company.Id,
            PostedById = Guid.NewGuid(),
            Title = "Pending Job",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Pending
        };
        db.Companies.Add(company);
        db.Jobs.Add(job);
        await db.SaveChangesAsync();

        var service = new JobService(db);
        var result = await service.ModerateJobAsync(
            Guid.NewGuid(),
            job.Id,
            new ApproveJobRequest(IsApproved: false, RejectionReason: "   ", Note: null));

        Assert.False(result.IsSuccess);
        Assert.Equal(ServiceErrorType.Validation, result.ErrorType);

        var reloaded = await db.Jobs.AsNoTracking().SingleAsync(j => j.Id == job.Id);
        Assert.Equal(JobApprovalStatus.Pending, reloaded.ApprovalStatus);
        Assert.Empty(await db.AuditLogs.AsNoTracking().ToListAsync());
    }

    [Fact]
    public async Task ModerateJobAsync_ApproveAndRejectWithReason_UpdatesJob_AndWritesAuditLogs()
    {
        using var db = CreateDbContext();
        var adminId = Guid.NewGuid();
        var company = new Company { Name = "Acme", VerifiedStatus = CompanyVerificationStatus.Verified };
        var jobToApprove = new Job
        {
            CompanyId = company.Id,
            PostedById = Guid.NewGuid(),
            Title = "Approve Me",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Pending
        };
        var jobToReject = new Job
        {
            CompanyId = company.Id,
            PostedById = Guid.NewGuid(),
            Title = "Reject Me",
            Description = "Desc",
            ApprovalStatus = JobApprovalStatus.Pending
        };
        db.Companies.Add(company);
        db.Jobs.AddRange(jobToApprove, jobToReject);
        await db.SaveChangesAsync();

        var service = new JobService(db);

        var approveResult = await service.ModerateJobAsync(
            adminId,
            jobToApprove.Id,
            new ApproveJobRequest(IsApproved: true),
            ipAddress: "127.0.0.1");
        var rejectResult = await service.ModerateJobAsync(
            adminId,
            jobToReject.Id,
            new ApproveJobRequest(IsApproved: false, RejectionReason: "Incomplete JD"),
            ipAddress: "127.0.0.1");

        Assert.True(approveResult.IsSuccess);
        Assert.True(rejectResult.IsSuccess);

        var approvedJob = await db.Jobs.AsNoTracking().SingleAsync(j => j.Id == jobToApprove.Id);
        Assert.Equal(JobApprovalStatus.Approved, approvedJob.ApprovalStatus);
        Assert.Null(approvedJob.RejectionReason);

        var rejectedJob = await db.Jobs.AsNoTracking().SingleAsync(j => j.Id == jobToReject.Id);
        Assert.Equal(JobApprovalStatus.Rejected, rejectedJob.ApprovalStatus);
        Assert.Equal("Incomplete JD", rejectedJob.RejectionReason);

        var logs = await db.AuditLogs.AsNoTracking().ToListAsync();
        Assert.Contains(logs, l => l.Action == "Job.Approved" && l.EntityId == jobToApprove.Id.ToString() && l.UserId == adminId && l.IpAddress == "127.0.0.1");
        Assert.Contains(logs, l => l.Action == "Job.Rejected" && l.EntityId == jobToReject.Id.ToString() && l.UserId == adminId && l.IpAddress == "127.0.0.1");
    }

    [Fact]
    public void CreateCompanyRequestValidator_ValidatesRequiredAndUrlRules()
    {
        var validator = new CreateCompanyRequestValidator();

        var valid = validator.Validate(new CreateCompanyRequest(
            Name: "FutureCV Corp",
            TaxCode: "0123456789",
            Scale: "50-100",
            Industry: "Software",
            WebsiteUrl: "https://futurecv.example.com",
            Address: "Ho Chi Minh City",
            Description: "Recruitment platform"));
        Assert.True(valid.IsValid);

        var invalid = validator.Validate(new CreateCompanyRequest(
            Name: "",
            TaxCode: "",
            Scale: null,
            Industry: null,
            WebsiteUrl: "not-a-url",
            Address: null,
            Description: null));
        Assert.False(invalid.IsValid);
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(CreateCompanyRequest.Name));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(CreateCompanyRequest.TaxCode));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(CreateCompanyRequest.WebsiteUrl));
    }

    [Fact]
    public void ProjectDtoValidator_ValidatesNameUrlAndDateRules()
    {
        var validator = new ProjectDtoValidator();

        var valid = validator.Validate(new ProjectDto(
            Name: "FutureCV",
            Role: "Backend Engineer",
            StartDate: new DateTime(2025, 1, 1),
            EndDate: new DateTime(2025, 6, 1),
            IsCurrent: false,
            ProjectUrl: "https://github.com/example/futurecv",
            Description: "CV-JD matching"));
        Assert.True(valid.IsValid);

        var invalid = validator.Validate(new ProjectDto(
            Name: "",
            Role: null,
            StartDate: new DateTime(2025, 6, 1),
            EndDate: new DateTime(2025, 1, 1),
            IsCurrent: false,
            ProjectUrl: "invalid-url",
            Description: null));
        Assert.False(invalid.IsValid);
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(ProjectDto.Name));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(ProjectDto.ProjectUrl));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(ProjectDto.EndDate));

        var currentWithEndDate = validator.Validate(new ProjectDto(
            Name: "Ongoing",
            Role: null,
            StartDate: new DateTime(2025, 1, 1),
            EndDate: new DateTime(2025, 2, 1),
            IsCurrent: true,
            ProjectUrl: null,
            Description: null));
        Assert.False(currentWithEndDate.IsValid);
        Assert.Contains(currentWithEndDate.Errors, e => e.PropertyName == nameof(ProjectDto.EndDate));
    }
}
