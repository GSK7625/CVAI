using FutureCV.Application.Features.Candidate.DTOs;
using FutureCV.Application.Features.Candidate.Validators;
using FutureCV.Application.Features.Employer.DTOs;
using FutureCV.Application.Features.Employer.Validators;
using FutureCV.Domain.Enums;
using Xunit;

namespace FutureCV.Domain.Tests.UnitTests;

public class ProfileValidatorsTests
{
    [Fact]
    public void UpdateCandidateInfoValidator_ValidatesPhoneGenderAndSalaryRange()
    {
        var validator = new UpdateCandidateInfoValidator();

        var valid = validator.Validate(new UpdateCandidateInfoRequest(
            FullName: "Nguyen Van A",
            Phone: "0912345678",
            Address: "Ho Chi Minh City",
            DateOfBirth: new DateTime(1999, 5, 10, 0, 0, 0, DateTimeKind.Utc),
            Gender: "Male",
            Summary: "Backend developer",
            DesiredPosition: ".NET Developer",
            DesiredSalaryMin: 15_000_000,
            DesiredSalaryMax: 30_000_000));
        Assert.True(valid.IsValid);

        var invalid = validator.Validate(new UpdateCandidateInfoRequest(
            FullName: "",
            Phone: "12345",
            Address: null,
            DateOfBirth: null,
            Gender: "Other",
            Summary: null,
            DesiredPosition: null,
            DesiredSalaryMin: 30_000_000,
            DesiredSalaryMax: 15_000_000));
        Assert.False(invalid.IsValid);
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(UpdateCandidateInfoRequest.FullName));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(UpdateCandidateInfoRequest.Phone));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(UpdateCandidateInfoRequest.Gender));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(UpdateCandidateInfoRequest.DesiredSalaryMax));
    }

    [Fact]
    public void CandidateSkillValidator_ValidatesSkillIdLevelAndYears()
    {
        var validator = new CandidateSkillValidator();

        Assert.True(validator.Validate(new CandidateSkillDto(Guid.NewGuid(), SkillLevel.Intermediate, 3)).IsValid);
        Assert.True(validator.Validate(new CandidateSkillDto(Guid.NewGuid(), SkillLevel.Beginner, null)).IsValid);

        var invalid = validator.Validate(new CandidateSkillDto(Guid.Empty, (SkillLevel)999, 60));
        Assert.False(invalid.IsValid);
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(CandidateSkillDto.SkillId));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(CandidateSkillDto.Level));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(CandidateSkillDto.Years));
    }

    [Fact]
    public void ExperienceValidator_EnforcesCurrentAndDateRangeRules()
    {
        var validator = new ExperienceValidator();

        var validPast = validator.Validate(new ExperienceDto(
            "TechCorp", "Backend Dev", new DateOnly(2022, 1, 1), new DateOnly(2024, 1, 1), false, "Built APIs"));
        Assert.True(validPast.IsValid);

        var validCurrent = validator.Validate(new ExperienceDto(
            "TechCorp", "Senior Dev", new DateOnly(2024, 2, 1), null, true, null));
        Assert.True(validCurrent.IsValid);

        var currentWithEndDate = validator.Validate(new ExperienceDto(
            "TechCorp", "Dev", new DateOnly(2024, 2, 1), new DateOnly(2024, 5, 1), true, null));
        Assert.False(currentWithEndDate.IsValid);
        Assert.Contains(currentWithEndDate.Errors, e => e.PropertyName == nameof(ExperienceDto.EndDate));

        var pastWithoutEndDate = validator.Validate(new ExperienceDto(
            "TechCorp", "Dev", new DateOnly(2024, 2, 1), null, false, null));
        Assert.False(pastWithoutEndDate.IsValid);
        Assert.Contains(pastWithoutEndDate.Errors, e => e.PropertyName == nameof(ExperienceDto.EndDate));

        var futureStart = validator.Validate(new ExperienceDto(
            "TechCorp", "Dev", DateOnly.FromDateTime(DateTime.UtcNow.AddDays(10)), null, true, null));
        Assert.False(futureStart.IsValid);
        Assert.Contains(futureStart.Errors, e => e.PropertyName == nameof(ExperienceDto.StartDate));
    }

    [Fact]
    public void EducationValidator_ValidatesSchoolAndYearBounds()
    {
        var validator = new EducationValidator();

        Assert.True(validator.Validate(new EducationDto("HCMUT", "Bachelor", "CS", 2020, 2024, null)).IsValid);

        var invalid = validator.Validate(new EducationDto("", null, null, 2025, 2020, null));
        Assert.False(invalid.IsValid);
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(EducationDto.School));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(EducationDto.EndYear));
    }

    [Fact]
    public void ProjectDtoValidator_EnforcesCurrentUrlAndDateOrder()
    {
        var validator = new ProjectDtoValidator();

        Assert.True(validator.Validate(new ProjectDto(
            "FutureCV", "Lead", new DateTime(2025, 1, 1), null, true, "https://github.com/example/cvai", "Desc")).IsValid);

        var invalid = validator.Validate(new ProjectDto(
            "", null, new DateTime(2025, 6, 1), new DateTime(2025, 1, 1), false, "not-a-url", null));
        Assert.False(invalid.IsValid);
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(ProjectDto.Name));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(ProjectDto.ProjectUrl));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(ProjectDto.EndDate));
    }

    [Fact]
    public void EmployerCompanyValidators_ValidateNameTaxCodeAndUrl()
    {
        var createValidator = new CreateCompanyRequestValidator();
        Assert.True(createValidator.Validate(new CreateCompanyRequest(
            "FutureCV", "0102030405", "50-100", "IT", "https://futurecv.vn", "HCMC", "Desc")).IsValid);
        Assert.False(createValidator.Validate(new CreateCompanyRequest(
            "", "", null, null, "invalid-url", null, null)).IsValid);

        var updateValidator = new UpdateCompanyInfoValidator();
        Assert.True(updateValidator.Validate(new UpdateCompanyInfoRequest(
            "FutureCV Updated", "100-200", "AI", "https://futurecv.vn", "HCMC", "Desc")).IsValid);
        Assert.False(updateValidator.Validate(new UpdateCompanyInfoRequest(
            "", null, null, "ftp-bad", null, null)).IsValid);
    }

    [Fact]
    public void UpdateEmployerInfoValidator_ValidatesNameGenderAndPhone()
    {
        var validator = new UpdateEmployerInfoValidator();

        Assert.True(validator.Validate(new UpdateEmployerInfoRequest("Tran Thi B", "HR Lead", "Female", "0901234567")).IsValid);

        var invalid = validator.Validate(new UpdateEmployerInfoRequest("", null, "X", "90123"));
        Assert.False(invalid.IsValid);
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(UpdateEmployerInfoRequest.FullName));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(UpdateEmployerInfoRequest.Gender));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(UpdateEmployerInfoRequest.Phone));
    }
}
