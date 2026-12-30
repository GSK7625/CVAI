/**
 * @file JobDetailView.tsx
 * @description View chính hiển thị thông tin chi tiết một công việc từ API thật.
 * @architecture Feature UI container kết nối useJobDetail hook và các dumb subcomponents.
 */

import { useEffect } from "react";
import { Link } from "react-router";
import { IconChevronRight, IconFileText } from "@tabler/icons-react";
import { useJobDetail } from "../../hooks/useJobDetail";
import { useUIStore } from "~/stores/useUIStore";
import { QueryBoundary } from "~/components/shared";
import { EmptyState } from "~/components/ui/EmptyState";
import { buttonVariants } from "~/components/ui/Button";
import { JobDetailHeader } from "./JobDetailHeader";
import { JobDetailOverview } from "./JobDetailOverview";
import { JobDetailContent } from "./JobDetailContent";
import { JobDetailCompanyCard } from "./JobDetailCompanyCard";
import { JobDetailSimilarJobs } from "./JobDetailSimilarJobs";

interface JobDetailViewProps {
  jobId: string;
}

export function JobDetailView({ jobId }: JobDetailViewProps) {
  const query = useJobDetail(jobId);
  const showToast = useUIStore((s) => s.showToast);

  useEffect(() => {
    if (query.data?.title) {
      document.title = `${query.data.title} | FutureCV`;
    }
  }, [query.data?.title]);

  const handleShare = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href);
        showToast("Đã sao chép liên kết việc làm vào bộ nhớ tạm!", "success");
        return;
      }
    } catch {
      // Clipboard denied or unavailable -> fallback toast below
    }
    showToast(`Chia sẻ: ${window.location.href}`, "info");
  };

  return (
    <div className="container-page mx-auto px-margin-mobile pb-16 pt-6 md:px-margin-desktop">
      <QueryBoundary
        isLoading={query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        skeleton={
          <div className="flex flex-col gap-6 animate-pulse">
            <div className="h-6 w-72 rounded-tag bg-surface-low" />
            <div className="h-44 rounded-default bg-surface-low" />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="h-96 rounded-default bg-surface-low lg:col-span-8" />
              <div className="h-96 rounded-default bg-surface-low lg:col-span-4" />
            </div>
          </div>
        }
      >
        {query.data ? (
          <div className="flex flex-col gap-6">
            {/* Breadcrumb Navigation */}
            <nav aria-label="Breadcrumb">
              <ol className="flex flex-wrap items-center gap-2 text-label-sm text-ink-muted">
                <li>
                  <Link to="/" className="transition-colors hover:text-navy">
                    Trang chủ
                  </Link>
                </li>
                <li aria-hidden="true">
                  <IconChevronRight size={14} className="text-ink-muted" />
                </li>
                <li>
                  <Link to="/jobs" className="transition-colors hover:text-navy">
                    Việc làm
                  </Link>
                </li>
                {query.data.categories?.[0] && (
                  <>
                    <li aria-hidden="true">
                      <IconChevronRight size={14} className="text-ink-muted" />
                    </li>
                    <li>
                      <Link
                        to={
                          query.data.categoryId
                            ? `/jobs?categoryId=${encodeURIComponent(query.data.categoryId)}`
                            : `/jobs?category=${encodeURIComponent(query.data.categories[0])}`
                        }
                        className="transition-colors hover:text-navy"
                      >
                        {query.data.categories[0]}
                      </Link>
                    </li>
                  </>
                )}
                <li aria-hidden="true">
                  <IconChevronRight size={14} className="text-ink-muted" />
                </li>
                <li
                  aria-current="page"
                  className="line-clamp-1 font-semibold text-navy"
                >
                  {query.data.title}
                </li>
              </ol>
            </nav>

            {/* Header Banner */}
            <JobDetailHeader
              job={query.data}
              onShare={() => {
                void handleShare();
              }}
            />

            {/* Content & Sidebar Grid */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Column: Overview + Detailed Description */}
              <div className="flex flex-col gap-6 lg:col-span-8">
                <JobDetailOverview job={query.data} />
                <JobDetailContent job={query.data} />
              </div>

              {/* Right Column: Sticky Company Info + Similar Jobs */}
              <aside className="flex flex-col gap-6 lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
                <JobDetailCompanyCard job={query.data} />
                <JobDetailSimilarJobs
                  jobId={query.data.id}
                  categoryId={query.data.categoryId}
                />
              </aside>
            </div>
          </div>
        ) : (
          <EmptyState
            icon={<IconFileText size={48} stroke={1.2} aria-hidden="true" />}
            title="Không tìm thấy thông tin việc làm"
            description="Công việc này có thể đã hết hạn hoặc tạm dừng nhận hồ sơ ứng tuyển."
            action={
              <Link
                to="/jobs"
                className={buttonVariants({ variant: "primary" })}
              >
                Xem các việc làm khác
              </Link>
            }
          />
        )}
      </QueryBoundary>
    </div>
  );
}
