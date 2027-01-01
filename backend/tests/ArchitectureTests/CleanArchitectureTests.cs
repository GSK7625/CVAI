using System.Reflection;
using FutureCV.Api.Controllers;
using FutureCV.Domain.Common;
using Microsoft.AspNetCore.RateLimiting;
using Xunit;

namespace FutureCV.ArchitectureTests;

public class CleanArchitectureTests
{
    private static readonly Assembly DomainAssembly = typeof(BaseEntity).Assembly;
    private static readonly Assembly ApplicationAssembly = typeof(FutureCV.Application.DependencyInjection).Assembly;
    private static readonly Assembly InfrastructureAssembly = typeof(FutureCV.Infrastructure.DependencyInjection).Assembly;
    private static readonly Assembly ApiAssembly = typeof(ApiControllerBase).Assembly;

    [Fact]
    public void Domain_Should_Not_Reference_OuterLayers_EfCore_Or_AspNetCore()
    {
        string[] forbiddenPrefixes =
        [
            "FutureCV.Application",
            "FutureCV.Infrastructure",
            "FutureCV.Api",
            "Microsoft.EntityFrameworkCore",
            "Npgsql",
            "Microsoft.AspNetCore",
        ];

        var violations = DomainAssembly.GetReferencedAssemblies()
            .Select(a => a.Name ?? string.Empty)
            .Where(name => forbiddenPrefixes.Any(prefix =>
                name.Equals(prefix, StringComparison.Ordinal) ||
                name.StartsWith(prefix + ".", StringComparison.Ordinal)))
            .ToList();

        Assert.Empty(violations);
    }

    [Fact]
    public void Application_Should_Not_Reference_Infrastructure_Api_Or_Npgsql()
    {
        string[] forbiddenPrefixes =
        [
            "FutureCV.Infrastructure",
            "FutureCV.Api",
            "Npgsql",
            "Microsoft.EntityFrameworkCore.Relational",
            "CloudinaryDotNet",
        ];

        var violations = ApplicationAssembly.GetReferencedAssemblies()
            .Select(a => a.Name ?? string.Empty)
            .Where(name => forbiddenPrefixes.Any(prefix =>
                name.Equals(prefix, StringComparison.Ordinal) ||
                name.StartsWith(prefix + ".", StringComparison.Ordinal)))
            .ToList();

        Assert.Empty(violations);
    }

    [Fact]
    public void Infrastructure_Should_Not_Reference_Api()
    {
        var violations = InfrastructureAssembly.GetReferencedAssemblies()
            .Select(a => a.Name ?? string.Empty)
            .Where(name =>
                name.Equals("FutureCV.Api", StringComparison.Ordinal) ||
                name.StartsWith("FutureCV.Api.", StringComparison.Ordinal))
            .ToList();

        Assert.Empty(violations);
    }

    [Fact]
    public void All_Api_Controllers_Should_Inherit_ApiControllerBase()
    {
        var controllers = ApiAssembly.GetExportedTypes()
            .Where(t => t.IsClass && !t.IsAbstract && t.Name.EndsWith("Controller", StringComparison.Ordinal))
            .ToList();

        Assert.NotEmpty(controllers);

        var violations = controllers
            .Where(t => !typeof(ApiControllerBase).IsAssignableFrom(t))
            .Select(t => t.FullName)
            .ToList();

        Assert.Empty(violations);
    }

    [Fact]
    public void Controllers_Should_Not_Depend_On_Concrete_Infrastructure_Types()
    {
        var controllers = ApiAssembly.GetExportedTypes()
            .Where(t => t.IsClass && !t.IsAbstract && t.Name.EndsWith("Controller", StringComparison.Ordinal))
            .ToList();

        var violations = new List<string>();
        foreach (var controller in controllers)
        {
            foreach (var ctor in controller.GetConstructors(BindingFlags.Public | BindingFlags.Instance))
            {
                foreach (var param in ctor.GetParameters())
                {
                    var ns = param.ParameterType.Namespace ?? string.Empty;
                    if (ns.Equals("FutureCV.Infrastructure", StringComparison.Ordinal) ||
                        ns.StartsWith("FutureCV.Infrastructure.", StringComparison.Ordinal))
                    {
                        violations.Add($"{controller.Name} -> {param.ParameterType.FullName}");
                    }
                }
            }
        }

        Assert.Empty(violations);
    }

    [Fact]
    public void Domain_Entities_Should_Not_Use_EfCore_Schema_Attributes()
    {
        var entities = DomainAssembly.GetExportedTypes()
            .Where(t => t.IsClass && string.Equals(t.Namespace, "FutureCV.Domain.Entities", StringComparison.Ordinal))
            .ToList();

        Assert.NotEmpty(entities);

        var violations = new List<string>();
        foreach (var entity in entities)
        {
            var typeAttrs = entity.GetCustomAttributes(inherit: false)
                .Where(a => string.Equals(a.GetType().Namespace, "System.ComponentModel.DataAnnotations.Schema", StringComparison.Ordinal));
            if (typeAttrs.Any())
            {
                violations.Add(entity.Name);
            }

            foreach (var prop in entity.GetProperties(BindingFlags.Public | BindingFlags.Instance))
            {
                var propAttrs = prop.GetCustomAttributes(inherit: false)
                    .Where(a => string.Equals(a.GetType().Namespace, "System.ComponentModel.DataAnnotations.Schema", StringComparison.Ordinal));
                if (propAttrs.Any())
                {
                    violations.Add($"{entity.Name}.{prop.Name}");
                }
            }
        }

        Assert.Empty(violations);
    }

    [Fact]
    public void Sensitive_Auth_And_Ai_Endpoints_Should_Have_RateLimiting()
    {
        string[] authStrictMethods =
        [
            nameof(AuthController.RegisterCandidate),
            nameof(AuthController.RegisterEmployer),
            nameof(AuthController.Login),
            nameof(AuthController.ForgotPassword),
            nameof(AuthController.ResetPassword),
            nameof(AuthController.GoogleLogin),
            nameof(AuthController.GoogleRegisterCandidate),
            nameof(AuthController.GoogleRegisterEmployer),
        ];

        foreach (var methodName in authStrictMethods)
        {
            var method = typeof(AuthController).GetMethod(methodName, BindingFlags.Public | BindingFlags.Instance);
            Assert.NotNull(method);
            var attr = method!.GetCustomAttribute<EnableRateLimitingAttribute>();
            Assert.NotNull(attr);
            Assert.Equal("auth-strict", attr!.PolicyName);
        }

        string[] candidateProfileAiMethods =
        [
            nameof(CandidateProfileController.UploadCv),
            nameof(CandidateProfileController.AnalyzeCv),
        ];

        foreach (var methodName in candidateProfileAiMethods)
        {
            var method = typeof(CandidateProfileController).GetMethod(methodName, BindingFlags.Public | BindingFlags.Instance);
            Assert.NotNull(method);
            var attr = method!.GetCustomAttribute<EnableRateLimitingAttribute>();
            Assert.NotNull(attr);
            Assert.Equal("ai-heavy", attr!.PolicyName);
        }

        var previewMethod = typeof(CandidateApplicationsController).GetMethod(
            nameof(CandidateApplicationsController.PreviewJobMatch),
            BindingFlags.Public | BindingFlags.Instance);
        Assert.NotNull(previewMethod);
        var previewAttr = previewMethod!.GetCustomAttribute<EnableRateLimitingAttribute>();
        Assert.NotNull(previewAttr);
        Assert.Equal("ai-heavy", previewAttr!.PolicyName);
    }
}
