using FutureCV.Application.Common.Interfaces;
using FutureCV.Domain.Entities;
using FutureCV.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace FutureCV.Infrastructure.Persistence;

/// <summary>
/// EF Core DbContext. Inherits IdentityDbContext so EF generates all ASP.NET Core
/// Identity tables (AspNetUsers, AspNetRoles, AspNetUserRoles, …) automatically.
/// Implements IApplicationDbContext so the Application layer depends on the interface,
/// not this concrete class.
/// </summary>
public class ApplicationDbContext
    : IdentityDbContext<AppUser, IdentityRole<Guid>, Guid>, IApplicationDbContext
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Company> Companies => Set<Company>();
    public DbSet<Employer> Employers => Set<Employer>();
    public DbSet<Candidate> Candidates => Set<Candidate>();
    public DbSet<Education> Educations => Set<Education>();
    public DbSet<Experience> Experiences => Set<Experience>();
    public DbSet<Skill> Skills => Set<Skill>();
    public DbSet<CandidateSkill> CandidateSkills => Set<CandidateSkill>();
    public DbSet<CandidateCv> CandidateCvs => Set<CandidateCv>();
    public DbSet<CvParser> CvParsers => Set<CvParser>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    public DbSet<Location> Locations => Set<Location>();
    public DbSet<JobCategory> JobCategories => Set<JobCategory>();
    public DbSet<JobLevel> JobLevels => Set<JobLevel>();
    public DbSet<EmploymentType> EmploymentTypes => Set<EmploymentType>();
    public DbSet<Job> Jobs => Set<Job>();
    public DbSet<JobSkill> JobSkills => Set<JobSkill>();
    public DbSet<JobMatchCache> JobMatchCaches => Set<JobMatchCache>();
    public DbSet<JobApplication> Applications => Set<JobApplication>();
    public DbSet<ApplicationStatusHistory> ApplicationStatusHistories => Set<ApplicationStatusHistory>();
    public DbSet<JobReport> JobReports => Set<JobReport>();


    public async Task<int> IncrementJobViewCountAsync(Guid jobId, CancellationToken cancellationToken = default)
    {
        if (Database.IsRelational())
        {
            return await Jobs
                .Where(j => j.Id == jobId && !j.IsDeleted && !j.IsBanned)
                .ExecuteUpdateAsync(
                    setters => setters.SetProperty(j => j.ViewCount, j => j.ViewCount + 1),
                    cancellationToken);
        }

        var job = await Jobs
            .FirstOrDefaultAsync(j => j.Id == jobId && !j.IsDeleted && !j.IsBanned, cancellationToken);
        if (job is null)
        {
            return 0;
        }

        job.ViewCount++;
        await SaveChangesAsync(cancellationToken);
        return 1;
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        var nowOffset = DateTimeOffset.UtcNow;

        foreach (var entry in ChangeTracker.Entries())
        {
            if (entry.Entity is FutureCV.Domain.Common.BaseEntity baseEntity)
            {
                if (entry.State == EntityState.Added)
                {
                    if (baseEntity.CreatedAt == default)
                    {
                        baseEntity.CreatedAt = now;
                    }
                }
                else if (entry.State == EntityState.Modified)
                {
                    baseEntity.UpdatedAt = now;
                }
            }
            else if (entry.Entity is AppUser user)
            {
                if (entry.State == EntityState.Modified)
                {
                    user.UpdatedAt = nowOffset;
                }
            }
        }

        return base.SaveChangesAsync(cancellationToken);
    }


    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.ApplyConfigurationsFromAssembly(typeof(ApplicationDbContext).Assembly);
    }
}
