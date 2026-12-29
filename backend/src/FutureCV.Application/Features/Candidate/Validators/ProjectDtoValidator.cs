using FluentValidation;
using FutureCV.Application.Features.Candidate.DTOs;

namespace FutureCV.Application.Features.Candidate.Validators;

public class ProjectDtoValidator : AbstractValidator<ProjectDto>
{
    public ProjectDtoValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Project name is required.")
            .MaximumLength(200).WithMessage("Project name must not exceed 200 characters.");

        RuleFor(x => x.Role)
            .MaximumLength(150).WithMessage("Role must not exceed 150 characters.")
            .When(x => !string.IsNullOrWhiteSpace(x.Role));

        RuleFor(x => x.ProjectUrl)
            .Must(url => Uri.TryCreate(url, UriKind.Absolute, out _))
            .WithMessage("Project URL must be a valid URL.")
            .When(x => !string.IsNullOrWhiteSpace(x.ProjectUrl));

        RuleFor(x => x.EndDate)
            .Null().WithMessage("End date must be empty when 'Currently working on this project' is checked.")
            .When(x => x.IsCurrent);

        RuleFor(x => x.EndDate)
            .GreaterThanOrEqualTo(x => x.StartDate)
            .WithMessage("End date must be on or after start date.")
            .When(x => !x.IsCurrent && x.StartDate.HasValue && x.EndDate.HasValue);
    }
}
