using FutureCV.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FutureCV.Infrastructure.Persistence.Configurations;

public class JobMatchCacheConfiguration : IEntityTypeConfiguration<JobMatchCache>
{
    public void Configure(EntityTypeBuilder<JobMatchCache> builder)
    {
        builder.ToTable("JobMatchCaches");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.CvContentHash).IsRequired().HasMaxLength(64);
        builder.Property(x => x.JdContentHash).IsRequired().HasMaxLength(64);
        builder.Property(x => x.EngineVersion).IsRequired().HasMaxLength(64);
        builder.Property(x => x.MatchSource).IsRequired().HasMaxLength(32);
        builder.Property(x => x.Status).IsRequired().HasMaxLength(32);
        builder.Property(x => x.ReviewPolicyVersion).HasMaxLength(64);
        builder.Property(x => x.ScoreScope).HasMaxLength(64);

        builder.Property(x => x.CriteriaEvidenceJson).HasColumnType("jsonb");
        builder.Property(x => x.MatchedSkillsJson).HasColumnType("jsonb");
        builder.Property(x => x.MissingSkillsJson).HasColumnType("jsonb");
        builder.Property(x => x.ImprovementSuggestionsJson).HasColumnType("jsonb");

        builder.HasIndex(x => new { x.CvId, x.CvContentHash, x.JobId, x.JdContentHash, x.EngineVersion })
            .HasDatabaseName("ux_job_match_cache_versioned")
            .IsUnique();

        builder.HasIndex(x => new { x.CvId, x.JobId, x.ComputedAt })
            .HasDatabaseName("ix_job_match_cache_cv_job_computed");

        builder.HasOne(x => x.Cv)
            .WithMany()
            .HasForeignKey(x => x.CvId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.Job)
            .WithMany()
            .HasForeignKey(x => x.JobId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
