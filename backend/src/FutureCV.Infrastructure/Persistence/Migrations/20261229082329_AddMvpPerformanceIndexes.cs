using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FutureCV.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddMvpPerformanceIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "ix_jobs_public_listing",
                table: "Jobs",
                columns: new[] { "ApprovalStatus", "IsActive", "IsBanned", "IsDeleted", "CreatedAt" },
                descending: new[] { false, false, false, false, true });

            migrationBuilder.CreateIndex(
                name: "ix_audit_logs_created_at",
                table: "AuditLogs",
                column: "CreatedAt",
                descending: new bool[0]);

            migrationBuilder.CreateIndex(
                name: "ix_job_applications_ranking",
                table: "Applications",
                columns: new[] { "JobId", "MatchScore", "AppliedAt" },
                descending: new[] { false, true, true },
                filter: "\"IsDeleted\" = FALSE");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_jobs_public_listing",
                table: "Jobs");

            migrationBuilder.DropIndex(
                name: "ix_audit_logs_created_at",
                table: "AuditLogs");

            migrationBuilder.DropIndex(
                name: "ix_job_applications_ranking",
                table: "Applications");
        }
    }
}
