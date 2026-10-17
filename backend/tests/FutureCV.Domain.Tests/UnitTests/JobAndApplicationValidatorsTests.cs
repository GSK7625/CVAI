using FutureCV.Application.Features.Admin.DTOs;
using FutureCV.Application.Features.Admin.Validators;
using FutureCV.Application.Features.Job.DTOs;
using FutureCV.Application.Features.Job.Validators;
using FutureCV.Application.Features.JobApplication.DTOs;
using FutureCV.Application.Features.JobApplication.Validators;
using Xunit;

namespace FutureCV.Domain.Tests.UnitTests;

public class JobAndApplicationValidatorsTests
{
    [Fact]
    public void CreateJobValidator_ValidatesRequiredRangesAndUtcDeadline()
    {
        var validator = new CreateJobValidator();

        var valid = validator.Validate(new CreateJobRequest(
            Title: "Senior Backend Engineer",
            Description: "Design and build ASP.NET Core APIs.",
            Requirements: ".NET 8, PostgreSQL",
            Benefits: "Competitive salary",
            CategoryId: null,
            LevelId: null,
            EmploymentTypeId: null,
            LocationId: null,
            SalaryMin: 20_000_000,
            SalaryMax: 40_000_000,
            SalaryCurrency: "VND",
            ExperienceYearsMin: 2,
            ExperienceYearsMax: 5,
            Deadline: DateTime.UtcNow.AddDays(30),
            PositionsCount: 2));
        Assert.True(valid.IsValid);

        var invalid = validator.Validate(new CreateJobRequest(
            Title: "",
            Description: "",
            Requirements: null,
            Benefits: null,
            CategoryId: null,
            LevelId: null,
            EmploymentTypeId: null,
            LocationId: null,
            SalaryMin: 30_000_000,
            SalaryMax: 10_000_000,
            SalaryCurrency: "VND",
            ExperienceYearsMin: 5,
            ExperienceYearsMax: 2,
            Deadline: new DateTime(2020, 1, 1, 0, 0, 0, DateTimeKind.Unspecified),
            PositionsCount: 0));
        Assert.False(invalid.IsValid);
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(CreateJobRequest.Title));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(CreateJobRequest.Description));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(CreateJobRequest.PositionsCount));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(CreateJobRequest.Deadline));
    }

    [Fact]
    public void UpdateJobValidator_ValidatesSalaryExperienceAndTimezone()
    {
        var validator = new UpdateJobValidator();

        var valid = validator.Validate(new UpdateJobRequest(
            Title: "Backend Engineer",
            Description: "Updated description",
            Requirements: "C#",
            Benefits: null,
            CategoryId: null,
            LevelId: null,
            EmploymentTypeId: null,
            LocationId: null,
            SalaryMin: 15_000_000,
            SalaryMax: 25_000_000,
            Deadline: DateTime.UtcNow.AddDays(10),
            PositionsCount: 1));
        Assert.True(valid.IsValid);

        var unspecified = validator.Validate(new UpdateJobRequest(
            Title: "Backend Engineer",
            Description: "Updated description",
            Requirements: null,
            Benefits: null,
            CategoryId: null,
            LevelId: null,
            EmploymentTypeId: null,
            LocationId: null,
            SalaryMin: -1,
            SalaryMax: -2,
            Deadline: new DateTime(2027, 1, 1, 0, 0, 0, DateTimeKind.Unspecified),
            PositionsCount: 0));
        Assert.False(unspecified.IsValid);
        Assert.Contains(unspecified.Errors, e => e.PropertyName == nameof(UpdateJobRequest.SalaryMin));
        Assert.Contains(unspecified.Errors, e => e.PropertyName == nameof(UpdateJobRequest.SalaryMax));
        Assert.Contains(unspecified.Errors, e => e.PropertyName == nameof(UpdateJobRequest.Deadline));
        Assert.Contains(unspecified.Errors, e => e.PropertyName == nameof(UpdateJobRequest.PositionsCount));
    }

    [Fact]
    public void CreateJobReportValidator_ValidatesReasonAndDetailsLength()
    {
        var validator = new CreateJobReportValidator();

        Assert.True(validator.Validate(new CreateJobReportRequest("Spam", "Suspicious duplicate listing")).IsValid);
        Assert.False(validator.Validate(new CreateJobReportRequest("", new string('x', 2001))).IsValid);
    }

    [Fact]
    public void ApplyJobValidator_ValidatesCvIdAndCoverLetterLength()
    {
        var validator = new ApplyJobValidator();

        Assert.True(validator.Validate(new ApplyJobRequest(Guid.NewGuid(), "Excited to apply")).IsValid);

        var invalid = validator.Validate(new ApplyJobRequest(Guid.Empty, new string('a', 2001)));
        Assert.False(invalid.IsValid);
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(ApplyJobRequest.CvId));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(ApplyJobRequest.CoverLetter));
    }

    [Fact]
    public void EvaluateApplicationValidator_EnforcesRatingRange()
    {
        var validator = new EvaluateApplicationValidator();

        Assert.True(validator.Validate(new EvaluateApplicationRequest(5, "Strong Fit", "Good system design")).IsValid);
        Assert.False(validator.Validate(new EvaluateApplicationRequest(0, new string('a', 101), new string('b', 2001))).IsValid);
        Assert.False(validator.Validate(new EvaluateApplicationRequest(6)).IsValid);
    }

    [Theory]
    [InlineData("Applied", true)]
    [InlineData("Screening", true)]
    [InlineData("Interview", true)]
    [InlineData("Offer", true)]
    [InlineData("Hired", true)]
    [InlineData("Rejected", true)]
    [InlineData("Withdrawn", false)]
    [InlineData("", false)]
    public void UpdateApplicationStatusValidator_AllowsOnlyEmployerStatuses(string status, bool expectedValid)
    {
        var validator = new UpdateApplicationStatusValidator();
        var result = validator.Validate(new UpdateApplicationStatusRequest(status, "Note"));
        Assert.Equal(expectedValid, result.IsValid);
    }

    [Theory]
    [InlineData("Dismiss", true)]
    [InlineData("BanJob", true)]
    [InlineData("Delete", false)]
    [InlineData("", false)]
    public void ResolveJobReportValidator_AllowsOnlyDismissOrBanJob(string action, bool expectedValid)
    {
        var validator = new ResolveJobReportValidator();
        var result = validator.Validate(new ResolveJobReportRequest(action, "Admin note"));
        Assert.Equal(expectedValid, result.IsValid);
    }
}
