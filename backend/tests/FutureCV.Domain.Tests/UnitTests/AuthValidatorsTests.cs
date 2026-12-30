using FutureCV.Application.Common.Interfaces;
using FutureCV.Application.Features.Auth.DTOs;
using FutureCV.Application.Features.Auth.Validators;
using Xunit;

namespace FutureCV.Domain.Tests.UnitTests;

public class AuthValidatorsTests
{
    private sealed class StubTokenCookieService(string? refreshToken) : ITokenCookieService
    {
        public void SetRefreshToken(string token) { }
        public void DeleteRefreshToken() { }
        public string? GetRefreshToken() => refreshToken;
    }

    [Fact]
    public void LoginRequestValidator_AcceptsValid_AndRejectsInvalid()
    {
        var validator = new LoginRequestValidator();

        Assert.True(validator.Validate(new LoginRequest("user@example.com", "Pass123")).IsValid);

        var invalid = validator.Validate(new LoginRequest("not-an-email", ""));
        Assert.False(invalid.IsValid);
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(LoginRequest.Email));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(LoginRequest.Password));
    }

    [Fact]
    public void RegisterCandidateRequestValidator_ValidatesPasswordComplexityAndConfirm()
    {
        var validator = new RegisterCandidateRequestValidator();

        var valid = validator.Validate(new RegisterCandidateRequest
        {
            Email = "cand@example.com",
            Password = "Password1",
            ConfirmPassword = "Password1",
            FullName = "Nguyen Van A",
        });
        Assert.True(valid.IsValid);

        var weak = validator.Validate(new RegisterCandidateRequest
        {
            Email = "bad",
            Password = "short",
            ConfirmPassword = "mismatch",
            FullName = "",
        });
        Assert.False(weak.IsValid);
        Assert.Contains(weak.Errors, e => e.PropertyName == nameof(RegisterCandidateRequest.Email));
        Assert.Contains(weak.Errors, e => e.PropertyName == nameof(RegisterCandidateRequest.Password));
        Assert.Contains(weak.Errors, e => e.PropertyName == nameof(RegisterCandidateRequest.ConfirmPassword));
        Assert.Contains(weak.Errors, e => e.PropertyName == nameof(RegisterCandidateRequest.FullName));
    }

    [Fact]
    public void RegisterEmployerRequestValidator_ValidatesPhoneGenderAndCompany()
    {
        var validator = new RegisterEmployerRequestValidator();

        var valid = validator.Validate(new RegisterEmployerRequest
        {
            Email = "hr@acme.vn",
            Password = "Password1",
            ConfirmPassword = "Password1",
            FullName = "Tran Thi B",
            Gender = "Female",
            Phone = "0912345678",
            CompanyName = "Acme Corp",
            LocationId = "79",
            WardName = "Ben Nghe",
        });
        Assert.True(valid.IsValid);

        var invalid = validator.Validate(new RegisterEmployerRequest
        {
            Email = "hr@acme.vn",
            Password = "Password1",
            ConfirmPassword = "Password1",
            FullName = "Tran Thi B",
            Gender = "Unknown",
            Phone = "84912345678",
            CompanyName = "",
        });
        Assert.False(invalid.IsValid);
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(RegisterEmployerRequest.Gender));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(RegisterEmployerRequest.Phone));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(RegisterEmployerRequest.CompanyName));
    }

    [Theory]
    [InlineData("Candidate", true)]
    [InlineData("employer", true)]
    [InlineData("Admin", false)]
    [InlineData("", false)]
    public void RegisterRequestValidator_AllowsOnlyCandidateOrEmployer(string role, bool expectedValid)
    {
        var validator = new RegisterRequestValidator();
        var result = validator.Validate(new RegisterRequest("a@example.com", "Password1", "Password1", role));
        Assert.Equal(expectedValid, result.IsValid);
    }

    [Fact]
    public void ChangePasswordRequestValidator_RejectsSamePasswordAndMismatch()
    {
        var validator = new ChangePasswordRequestValidator();

        Assert.True(validator.Validate(new ChangePasswordRequest("OldPass1", "NewPass2", "NewPass2")).IsValid);

        var same = validator.Validate(new ChangePasswordRequest("OldPass1", "OldPass1", "OldPass1"));
        Assert.False(same.IsValid);
        Assert.Contains(same.Errors, e => e.PropertyName == nameof(ChangePasswordRequest.NewPassword));

        var mismatch = validator.Validate(new ChangePasswordRequest("OldPass1", "NewPass2", "Other3"));
        Assert.False(mismatch.IsValid);
        Assert.Contains(mismatch.Errors, e => e.PropertyName == nameof(ChangePasswordRequest.ConfirmNewPassword));
    }

    [Fact]
    public void ForgotAndResetPasswordValidators_ValidateRequiredFields()
    {
        var forgot = new ForgotPasswordRequestValidator();
        Assert.True(forgot.Validate(new ForgotPasswordRequest("user@example.com")).IsValid);
        Assert.False(forgot.Validate(new ForgotPasswordRequest("invalid")).IsValid);

        var reset = new ResetPasswordRequestValidator();
        Assert.True(reset.Validate(new ResetPasswordRequest("user@example.com", "tok", "NewPass1", "NewPass1")).IsValid);

        var invalidReset = reset.Validate(new ResetPasswordRequest("bad", "", "weak", "diff"));
        Assert.False(invalidReset.IsValid);
        Assert.Contains(invalidReset.Errors, e => e.PropertyName == nameof(ResetPasswordRequest.Email));
        Assert.Contains(invalidReset.Errors, e => e.PropertyName == nameof(ResetPasswordRequest.Token));
        Assert.Contains(invalidReset.Errors, e => e.PropertyName == nameof(ResetPasswordRequest.NewPassword));
        Assert.Contains(invalidReset.Errors, e => e.PropertyName == nameof(ResetPasswordRequest.ConfirmNewPassword));
    }

    [Fact]
    public void RefreshTokenRequestValidator_AcceptsBodyOrCookie_AndRejectsWhenBothMissing()
    {
        var emptyCookie = new StubTokenCookieService(null);
        var withCookie = new StubTokenCookieService("cookie-refresh-token");

        Assert.False(new RefreshTokenRequestValidator(emptyCookie).Validate(new RefreshTokenRequest(null)).IsValid);
        Assert.True(new RefreshTokenRequestValidator(emptyCookie).Validate(new RefreshTokenRequest("body-token")).IsValid);
        Assert.True(new RefreshTokenRequestValidator(withCookie).Validate(new RefreshTokenRequest(null)).IsValid);
    }

    [Fact]
    public void GoogleAuthValidators_ValidateTokenAndEmployerFields()
    {
        var googleLogin = new GoogleLoginRequestValidator();
        Assert.True(googleLogin.Validate(new GoogleLoginRequest { GoogleIdToken = "id-token" }).IsValid);
        Assert.False(googleLogin.Validate(new GoogleLoginRequest { GoogleIdToken = "" }).IsValid);

        var googleEmployer = new GoogleRegisterEmployerRequestValidator();
        Assert.True(googleEmployer.Validate(new GoogleRegisterEmployerRequest
        {
            GoogleIdToken = "id-token",
            Gender = "Male",
            Phone = "0987654321",
            CompanyName = "Acme VN",
        }).IsValid);

        var invalid = googleEmployer.Validate(new GoogleRegisterEmployerRequest
        {
            GoogleIdToken = "",
            Gender = "Other",
            Phone = "123",
            CompanyName = "",
        });
        Assert.False(invalid.IsValid);
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(GoogleRegisterEmployerRequest.GoogleIdToken));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(GoogleRegisterEmployerRequest.Gender));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(GoogleRegisterEmployerRequest.Phone));
        Assert.Contains(invalid.Errors, e => e.PropertyName == nameof(GoogleRegisterEmployerRequest.CompanyName));
    }
}
