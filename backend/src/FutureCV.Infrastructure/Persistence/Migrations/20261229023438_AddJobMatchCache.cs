using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FutureCV.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddJobMatchCache : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "JobMatchCaches",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CvId = table.Column<Guid>(type: "uuid", nullable: false),
                    JobId = table.Column<Guid>(type: "uuid", nullable: false),
                    CvContentHash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    JdContentHash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    EngineVersion = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    MatchSource = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    MatchScore = table.Column<int>(type: "integer", nullable: true),
                    ReviewPolicyVersion = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    ScoreScope = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    CriteriaEvidenceJson = table.Column<string>(type: "jsonb", nullable: true),
                    MatchedSkillsJson = table.Column<string>(type: "jsonb", nullable: true),
                    MissingSkillsJson = table.Column<string>(type: "jsonb", nullable: true),
                    ImprovementSuggestionsJson = table.Column<string>(type: "jsonb", nullable: true),
                    Explanation = table.Column<string>(type: "text", nullable: true),
                    ComputedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_JobMatchCaches", x => x.Id);
                    table.ForeignKey(
                        name: "FK_JobMatchCaches_CVs_CvId",
                        column: x => x.CvId,
                        principalTable: "CVs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_JobMatchCaches_Jobs_JobId",
                        column: x => x.JobId,
                        principalTable: "Jobs",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_job_match_cache_cv_job_computed",
                table: "JobMatchCaches",
                columns: new[] { "CvId", "JobId", "ComputedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_JobMatchCaches_JobId",
                table: "JobMatchCaches",
                column: "JobId");

            migrationBuilder.CreateIndex(
                name: "ux_job_match_cache_versioned",
                table: "JobMatchCaches",
                columns: new[] { "CvId", "CvContentHash", "JobId", "JdContentHash", "EngineVersion" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "JobMatchCaches");
        }
    }
}
