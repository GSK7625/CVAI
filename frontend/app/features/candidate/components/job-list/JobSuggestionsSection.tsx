/**
 * @file JobSuggestionsSection.tsx
 * @description Khu vực "Việc làm gợi ý cho CV của bạn" dành riêng cho ứng viên đã đăng nhập.
 */

import { useState } from "react";
import { Link } from "react-router";
import {
  IconArrowRight,
  IconChevronLeft,
  IconChevronRight,
  IconMapPin,
  IconRefresh,
  IconSparkles,
} from "@tabler/icons-react";
import { useAuthStore } from "~/stores/useAuthStore";
import { Badge } from "~/components/ui/Badge";
import { Button } from "~/components/ui/Button";
import { CompanyLogo } from "~/components/shared/CompanyLogo";
import { formatSalary } from "~/utils";
import { useJobSuggestions } from "../../hooks/useJobSuggestions";

function SuggestionCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="animate-pulse rounded-default border border-border-subtle bg-surface p-4 shadow-surface"
    >
      <div className="flex items-start gap-3">
        <div className="h-12 w-12 shrink-0 rounded-default bg-surface-low" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="h-4 w-4/5 rounded-tag bg-surface-low" />
          <div className="h-3.5 w-1/2 rounded-tag bg-surface-low" />
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <div className="h-5 w-20 rounded-tag bg-surface-low" />
        <div className="h-5 w-16 rounded-tag bg-surface-low" />
      </div>
      <div className="mt-3 h-8 w-full rounded-tag bg-surface-low" />
    </div>
  );
}

export function JobSuggestionsSection() {
  const role = useAuthStore((s) => s.user?.role);
  const [page, setPage] = useState(1);
  const query = useJobSuggestions(page, 3);

  if (role !== "candidate") return null;

  return (
    <section
      aria-labelledby="ai-job-suggestions-heading"
      className="mb-8 rounded-default border border-border-subtle bg-surface-low/60 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-default bg-navy text-gold">
            <IconSparkles size={17} stroke={1.9} aria-hidden="true" />
          </span>
          <div>
            <h2
              id="ai-job-suggestions-heading"
              className="text-body-lg font-bold text-navy"
            >
              Việc làm gợi ý cho CV của bạn
            </h2>
            <p className="text-label-sm text-ink-muted">
              Sắp xếp dựa trên kết quả đối chiếu giữa CV hiện hành và yêu cầu tuyển dụng.
            </p>
          </div>
        </div>

        <Link
          to="/cv/upload"
          className="text-label-sm font-semibold text-navy underline-offset-4 hover:text-gold-text hover:underline"
        >
          Cập nhật CV PDF
        </Link>
      </div>

      {query.isLoading ? (
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <SuggestionCardSkeleton />
          <SuggestionCardSkeleton />
          <SuggestionCardSkeleton />
        </div>
      ) : query.isError ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-default border border-border-subtle bg-surface px-4 py-3 text-body-sm text-ink-muted">
          <span>
            Chưa thể tải gợi ý việc làm lúc này. Bạn vẫn có thể tìm kiếm và ứng tuyển bình thường bên dưới.
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void query.refetch()}
            className="gap-1.5"
          >
            <IconRefresh size={15} stroke={1.8} aria-hidden="true" />
            Thử lại
          </Button>
        </div>
      ) : !query.data || query.data.items.length === 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-default border border-border-subtle bg-surface px-4 py-3 text-body-sm text-ink-muted">
          <span>
            Tải lên CV PDF để nhận gợi ý việc làm kèm giải thích kỹ năng phù hợp.
          </span>
          <Link to="/cv/upload">
            <Button variant="secondary" size="sm">
              Tải CV lên
            </Button>
          </Link>
        </div>
      ) : (
        <>
          <div
            className={`mt-4 grid grid-cols-1 gap-4 transition-opacity duration-200 md:grid-cols-3 ${
              query.isFetching && !query.isLoading ? "opacity-60" : "opacity-100"
            }`}
          >
            {query.data.items.map((item) => {
            const matchedPreview = item.matchedSkills.slice(0, 2);
            const missingPreview = item.missingSkills.slice(0, 2);

            return (
              <article
                key={item.jobId}
                className="flex h-full flex-col rounded-default border border-border-subtle bg-surface p-4 shadow-surface transition-[border-color,box-shadow] duration-200 hover:border-navy hover:shadow-overlay"
              >
                <div className="flex items-start gap-3">
                  <CompanyLogo src={item.companyLogo} name={item.companyName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 text-body-md font-semibold leading-snug text-navy">
                      <Link
                        to={`/jobs/${item.jobId}`}
                        className="rounded-tag hover:text-gold-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                      >
                        {item.title}
                      </Link>
                    </h3>
                    <p className="mt-0.5 line-clamp-1 text-label-sm font-medium text-ink-variant">
                      {item.companyName}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {item.matchScore === null ? (
                    <Badge variant="gold" shape="pill">
                      Cần kiểm tra
                    </Badge>
                  ) : (
                    <Badge
                      variant={item.matchScore >= 75 ? "success" : "navy"}
                      shape="pill"
                      className="tabular-nums"
                    >
                      {item.matchScore}% phù hợp
                    </Badge>
                  )}
                  <Badge variant="gold" className="tabular-nums">
                    {formatSalary(item.salaryMin, item.salaryMax)}
                  </Badge>
                </div>

                <div className="mt-2 flex items-center gap-1 text-label-sm text-ink-muted">
                  <IconMapPin size={13} stroke={1.8} aria-hidden="true" />
                  <span className="line-clamp-1">{item.location}</span>
                </div>

                {(matchedPreview.length > 0 || missingPreview.length > 0) && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {matchedPreview.map((skill) => (
                      <Badge key={`m-${skill}`} variant="success">
                        {skill}
                      </Badge>
                    ))}
                    {missingPreview.map((skill) => (
                      <Badge key={`x-${skill}`} variant="gold">
                        Thiếu: {skill}
                      </Badge>
                    ))}
                  </div>
                )}

                {item.matchExplanation && (
                  <p className="mt-2.5 line-clamp-2 text-label-sm leading-relaxed text-ink-muted">
                    {item.matchExplanation}
                  </p>
                )}

                <div className="mt-auto border-t border-border-subtle pt-3">
                  <Link
                    to={`/jobs/${item.jobId}/apply`}
                    className="inline-flex items-center gap-1 text-label-sm font-semibold text-navy hover:text-gold-text"
                  >
                    Xem &amp; phân tích
                    <IconArrowRight size={14} stroke={2} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
          </div>

          {query.data.totalPages > 1 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
              <span className="text-label-sm tabular-nums text-ink-muted">
                Trang {query.data.page} / {query.data.totalPages} ({query.data.total} việc làm gợi ý)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={!query.data.hasPreviousPage || query.isFetching}
                  className="gap-1"
                >
                  <IconChevronLeft size={15} stroke={1.8} aria-hidden="true" />
                  Trang trước
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={!query.data.hasNextPage || query.isFetching}
                  className="gap-1"
                >
                  Trang sau
                  <IconChevronRight size={15} stroke={1.8} aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
