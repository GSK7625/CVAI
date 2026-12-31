import { EvidenceReviewPanel } from "./EvidenceReviewPanel";
import {
  IconSparkles,
  IconLoader2,
  IconRefresh,
  IconBriefcase,
  IconSchool,
  IconCheck,
} from "@tabler/icons-react";
import type { JobMatchPreviewResponse } from "../../types";
import { Skeleton } from "~/components/ui";
import { Button } from "~/components/ui/Button";
import { cn } from "~/lib/cn";

interface MatchPreviewSectionProps {
  preview: JobMatchPreviewResponse | null | undefined;
  isLoading: boolean;
  hasAnalyzed: boolean;
  onAnalyze: () => void;
  selectedCvTitle?: string | null;
  isCvChangedAfterAnalysis?: boolean;
}

export function MatchPreviewSection({
  preview,
  isLoading,
  hasAnalyzed,
  onAnalyze,
  selectedCvTitle,
  isCvChangedAfterAnalysis,
}: MatchPreviewSectionProps) {
  if (preview?.evidenceReview) {
    return (
      <EvidenceReviewPanel
        review={preview.evidenceReview}
        busy={isLoading}
        stale={isCvChangedAfterAnalysis}
        onRetry={onAnalyze}
      />
    );
  }

  const hasNumericScore =
    typeof preview?.matchScore === "number" && !Number.isNaN(preview.matchScore);

  // Determine badge color and rating label based on match score (null means needs review, not 0)
  const getScoreMeta = (score: number | null | undefined) => {
    if (typeof score !== "number" || Number.isNaN(score)) {
      return {
        badgeBg: "bg-surface-low text-navy border border-border-strong",
        barFill: "bg-navy/30",
        label: "Cần kiểm tra",
        cardBorder: "border-border-subtle",
      };
    }
    if (score >= 80) {
      return {
        badgeBg: "bg-success/10 text-success-text border border-success/30",
        barFill: "bg-success",
        label: "Rất phù hợp",
        cardBorder: "border-success/30",
      };
    }
    if (score >= 50) {
      return {
        badgeBg: "bg-warning/15 text-warning-text border border-warning/30",
        barFill: "bg-gold",
        label: "Khá tiềm năng",
        cardBorder: "border-gold/40",
      };
    }
    return {
      badgeBg: "bg-danger/10 text-danger border border-danger/30",
      barFill: "bg-danger",
      label: "Cần cân nhắc",
      cardBorder: "border-danger/30",
    };
  };

  const scoreMeta = preview ? getScoreMeta(preview.matchScore) : null;

  return (
    <section
      aria-labelledby="match-preview-heading"
      className={cn(
        "rounded-default border bg-surface p-6 shadow-surface space-y-5 transition-colors duration-200",
        scoreMeta ? scoreMeta.cardBorder : "border-border-subtle",
      )}
    >
      {/* Card Header */}
      <div className="flex flex-col justify-between gap-3 border-b border-border-subtle pb-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-default border border-gold/30 bg-gold/15 text-gold-text">
            <IconSparkles size={19} aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="match-preview-heading" className="text-base font-bold text-navy">
                Độ phù hợp hồ sơ (AI Match Preview)
              </h2>
              {selectedCvTitle && (
                <span className="hidden max-w-[200px] truncate rounded-full bg-surface-low px-2 py-0.5 text-label-sm font-semibold text-navy md:inline-block">
                  {selectedCvTitle}
                </span>
              )}
            </div>
            <p className="text-xs font-normal text-ink-variant">
              Phân tích đối chiếu kỹ năng, kinh nghiệm và học vấn với yêu cầu vị trí
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="inline-flex items-center gap-1.5 self-start rounded-full border border-warning/30 bg-warning/10 px-3.5 py-1.5 text-label-sm font-semibold text-warning-text sm:self-auto">
            <IconLoader2 size={14} className="animate-spin text-warning-text" aria-hidden="true" />
            <span>Đang phân tích...</span>
          </div>
        ) : hasAnalyzed && preview ? (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <div
              className={cn(
                "rounded-full px-3.5 py-1 text-label-sm font-bold tabular-nums transition-colors",
                scoreMeta?.badgeBg || "bg-navy text-white",
              )}
            >
              {hasNumericScore ? (
                <>
                  {preview.matchScore}% Phù hợp <span aria-hidden="true">·</span> {scoreMeta?.label}
                </>
              ) : (
                scoreMeta?.label
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onAnalyze}
              className="min-h-10"
              title="Phân tích lại"
            >
              <IconRefresh size={14} aria-hidden="true" />
              <span>Quét lại</span>
            </Button>
          </div>
        ) : null}
      </div>

      {/* State 1: Scanning / Loading */}
      {isLoading ? (
        <div role="status" aria-live="polite" className="space-y-4 py-2">
          <div className="flex items-center gap-2 text-label-sm font-medium text-warning-text">
            <IconSparkles size={15} className="shrink-0 text-gold-text" aria-hidden="true" />
            <span>
              AI đang trích xuất dữ liệu, đối chiếu đa tiêu chí và tính toán mức độ tương thích...
            </span>
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-surface-low">
            <div className="h-full w-3/4 animate-pulse rounded-full bg-gold" />
          </div>
          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
            <Skeleton className="h-20 w-full rounded-default" />
            <Skeleton className="h-20 w-full rounded-default" />
            <Skeleton className="h-20 w-full rounded-default" />
          </div>
        </div>
      ) : !hasAnalyzed ? (
        /* State 2: Ready / Prompt to Scan */
        <div className="py-1">
          <p className="text-body-sm leading-relaxed text-ink-variant">
            Bạn có thể sử dụng AI để kiểm tra nhanh mức độ phù hợp của bản CV{" "}
            {selectedCvTitle ? (
              <strong className="font-semibold text-navy">"{selectedCvTitle}"</strong>
            ) : (
              "đang chọn"
            )}{" "}
            với các tiêu chí tuyển dụng trước khi nộp hồ sơ.
          </p>
          <div className="mt-4 flex items-center justify-start">
            <Button variant="primary" size="md" onClick={onAnalyze}>
              <IconSparkles size={16} className="text-gold" aria-hidden="true" />
              <span>Phân tích độ phù hợp với AI</span>
            </Button>
          </div>
        </div>
      ) : preview ? (
        /* State 3: Enhanced Analysis Result */
        <div className="space-y-5">
          {/* Banner cảnh báo nếu ứng viên vừa đổi CV khác (fallback nếu auto-sync chưa hoàn tất) */}
          {isCvChangedAfterAnalysis && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col justify-between gap-3 rounded-default border border-warning/30 bg-warning/10 p-3.5 text-label-sm sm:flex-row sm:items-center"
            >
              <span className="font-medium text-warning-text">
                Bạn vừa chọn một bản CV khác. Bấm cập nhật để xem phân tích cho bản CV mới.
              </span>
              <Button variant="primary" size="sm" onClick={onAnalyze} className="min-h-10 shrink-0 self-start sm:self-auto">
                <IconRefresh size={14} aria-hidden="true" />
                <span>Cập nhật phân tích</span>
              </Button>
            </div>
          )}

          {/* Match Score Bar */}
          {hasNumericScore ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-label-sm">
                <span className="font-semibold text-navy">Chỉ số tương thích tổng thể</span>
                <span className="font-bold tabular-nums text-navy">{preview.matchScore}/100</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-low">
                <div
                  className={cn(
                    "h-full rounded-full transition-[width] duration-500 ease-out",
                    scoreMeta?.barFill || "bg-gold",
                  )}
                  style={{ width: `${Math.min(100, Math.max(0, preview.matchScore))}%` }}
                />
              </div>
            </div>
          ) : (
            <div role="status" className="rounded-default bg-surface-low p-3.5 text-body-sm text-ink-variant">
              <strong className="font-semibold text-navy">Cần kiểm tra:</strong> Chưa đủ dữ liệu để tính điểm số tự động. Bạn hãy đối chiếu trực tiếp với CV gốc.
            </div>
          )}

          {/* Criteria Breakdown: 3 Columns Flat Grid (no nested bordered cards) */}
          <div className="grid grid-cols-1 gap-5 pt-2 md:grid-cols-3 md:gap-0 md:divide-x divide-border-subtle">
            {/* 1. Kỹ năng tương thích */}
            <div className="space-y-2 md:pr-5">
              <div className="flex items-center gap-1.5">
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success/15 text-success-text">
                  <IconCheck size={12} stroke={3} aria-hidden="true" />
                </div>
                <h3 className="text-label-sm font-bold uppercase tracking-wider text-success-text tabular-nums">
                  Kỹ năng khớp ({preview.matchedSkills?.length || 0})
                </h3>
              </div>
              {preview.matchedSkills && preview.matchedSkills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {preview.matchedSkills.map((sk) => (
                    <span
                      key={sk}
                      className="rounded-tag border border-success/30 bg-success/5 px-2 py-0.5 text-label-sm font-medium text-success-text"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-label-sm font-normal italic text-ink-muted">Chưa ghi nhận kỹ năng khớp trực tiếp</p>
              )}

              {/* Kỹ năng còn thiếu */}
              {preview.missingSkills && preview.missingSkills.length > 0 && (
                <div className="mt-3 border-t border-border-subtle pt-2.5">
                  <span className="mb-1.5 block text-label-sm font-semibold uppercase tracking-wider text-warning-text tabular-nums">
                    Cần bổ sung ({preview.missingSkills.length}):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {preview.missingSkills.map((sk) => (
                      <span
                        key={sk}
                        className="rounded-tag border border-warning/30 bg-warning/10 px-1.5 py-0.5 text-label-sm font-medium text-warning-text"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 2. Kinh nghiệm thực tế */}
            <div className="space-y-2 border-t border-border-subtle pt-4 md:border-t-0 md:pt-0 md:px-5">
              <div className="flex items-center gap-1.5">
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-navy/10 text-navy">
                  <IconBriefcase size={12} stroke={2.5} aria-hidden="true" />
                </div>
                <h3 className="text-label-sm font-bold uppercase tracking-wider text-navy">
                  Kinh nghiệm làm việc
                </h3>
              </div>
              <p className="text-label-sm font-normal leading-relaxed text-ink-variant">
                {preview.experienceComparison ||
                  "Đã đối chiếu số năm kinh nghiệm thực tế với yêu cầu của vị trí."}
              </p>
            </div>

            {/* 3. Trình độ học vấn & Bằng cấp */}
            <div className="space-y-2 border-t border-border-subtle pt-4 md:border-t-0 md:pt-0 md:pl-5">
              <div className="flex items-center gap-1.5">
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-navy/10 text-navy">
                  <IconSchool size={12} stroke={2.5} aria-hidden="true" />
                </div>
                <h3 className="text-label-sm font-bold uppercase tracking-wider text-navy">
                  Trình độ học vấn
                </h3>
              </div>
              <p className="text-label-sm font-normal leading-relaxed text-ink-variant">
                {preview.educationComparison ||
                  "Đáp ứng yêu cầu học vấn và chuyên ngành đào tạo."}
              </p>
            </div>
          </div>

          {/* AI Explanation & Recommendations */}
          {preview.explanationDetails ? (
            <div className="space-y-3 border-t border-border-subtle pt-4">
              <div className="flex items-center gap-1.5 text-label-sm font-bold text-navy">
                <IconSparkles size={14} className="text-gold-text" aria-hidden="true" />
                <h3>Đánh giá chuyên sâu &amp; Lời khuyên từ AI</h3>
              </div>
              <p className="text-body-sm font-medium leading-relaxed text-ink">
                {preview.explanationDetails.summary}
              </p>

              {preview.explanationDetails.strengths && preview.explanationDetails.strengths.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <span className="block text-label-sm font-bold uppercase tracking-wider text-success-text">
                    Điểm mạnh có bằng chứng xác thực:
                  </span>
                  <div className="space-y-1">
                    {preview.explanationDetails.strengths.map((st, idx) => (
                      <div key={idx} className="flex items-start gap-1.5 text-body-sm text-ink-variant">
                        <span className="mt-0.5 text-success-text" aria-hidden="true">•</span>
                        <span>
                          <strong className="text-navy">{st.item}</strong>: {st.statement}{" "}
                          {st.evidence_source && (
                            <span className="rounded-tag border border-success/25 bg-success/10 px-1.5 py-0.5 text-label-sm text-success-text">
                              {st.evidence_source}
                            </span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {preview.explanationDetails.gaps && preview.explanationDetails.gaps.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <span className="block text-label-sm font-bold uppercase tracking-wider text-warning-text">
                    Khoảng cách yêu cầu &amp; rủi ro:
                  </span>
                  <div className="space-y-1">
                    {preview.explanationDetails.gaps.map((gap, idx) => (
                      <div key={idx} className="flex items-start gap-1.5 text-body-sm text-ink-variant">
                        <span className="mt-0.5 text-warning-text" aria-hidden="true">•</span>
                        <span>
                          <strong className="text-navy">{gap.requirement}</strong>: {gap.statement}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {preview.explanationDetails.recommendations && preview.explanationDetails.recommendations.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <span className="block text-label-sm font-bold uppercase tracking-wider text-navy">
                    Khuyến nghị cải thiện hồ sơ:
                  </span>
                  <div className="space-y-1">
                    {preview.explanationDetails.recommendations.map((rec, idx) => (
                      <div key={idx} className="flex items-start gap-1.5 text-body-sm text-ink-variant">
                        <span className="mt-0.5 font-semibold tabular-nums text-navy">{idx + 1}.</span>
                        <span>{rec}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : preview.explanation ? (
            <div className="space-y-1.5 border-t border-border-subtle pt-4">
              <div className="flex items-center gap-1.5 text-label-sm font-bold text-navy">
                <IconSparkles size={14} className="text-gold-text" aria-hidden="true" />
                <h3>Đánh giá chuyên sâu &amp; Lời khuyên từ AI</h3>
              </div>
              <p className="whitespace-pre-line text-body-sm leading-relaxed text-ink-variant">
                {preview.explanation}
              </p>
            </div>
          ) : null}
        </div>
      ) : (
        <div role="alert" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-1">
          <p className="text-body-sm text-ink-variant">
            Không thể tải thông tin phân tích độ phù hợp. Bạn vẫn có thể nộp hồ sơ bình thường.
          </p>
          <Button variant="secondary" size="sm" onClick={onAnalyze} className="min-h-10 shrink-0 self-start sm:self-auto">
            <IconRefresh size={14} aria-hidden="true" />
            <span>Thử lại</span>
          </Button>
        </div>
      )}
    </section>
  );
}
