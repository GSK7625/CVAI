import { useState } from "react";
import { Link, type MetaFunction } from "react-router";
import {
  IconSearch,
  IconCheck,
  IconX,
  IconEye,
  IconRefresh,
  IconAlertCircle,
  IconExternalLink,
} from "@tabler/icons-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "~/components/ui/Card";
import { Badge } from "~/components/ui/Badge";
import { THead, TBody, TR, TH, TD } from "~/components/ui/Table";
import { Input } from "~/components/ui/Input";
import { Button, buttonVariants } from "~/components/ui/Button";
import { Modal } from "~/components/ui/Modal";
import { Skeleton } from "~/components/ui";
import { useDebounce } from "~/hooks/useDebounce";
import { useUIStore } from "~/stores/useUIStore";
import { adminService } from "~/features/admin/services/adminService";
import { adminQueryKeys } from "~/features/admin/queries/adminQueryKeys";
import type { AdminJobFilterRequest, JobListResponse } from "~/features/admin/types";

export const meta: MetaFunction = () => [
  { title: "Quản lý tin tuyển dụng | FutureCV" },
  {
    name: "description",
    content: "Duyệt và quản lý các tin tuyển dụng trên nền tảng FutureCV.",
  },
];

const STATUS_FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "Pending", label: "Chờ duyệt" },
  { value: "Approved", label: "Đã duyệt" },
  { value: "Rejected", label: "Từ chối" },
] as const;

function formatDate(raw: string | null): string {
  if (!raw) return "Chưa đặt";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "Chưa rõ";
  return parsed.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatSalary(
  min: number | null | undefined,
  max: number | null | undefined,
  currency: string | null | undefined,
): string {
  if (!min && !max) return "Thỏa thuận";
  const curr = currency || "VND";
  if (min && max) {
    return `${min.toLocaleString("vi-VN")} - ${max.toLocaleString("vi-VN")} ${curr}`;
  }
  if (min) return `Từ ${min.toLocaleString("vi-VN")} ${curr}`;
  if (max) return `Đến ${max.toLocaleString("vi-VN")} ${curr}`;
  return "Thỏa thuận";
}

function getStatusBadge(status: string) {
  const config: Record<
    string,
    { variant: "success" | "gold" | "danger" | "neutral"; label: string }
  > = {
    Approved: { variant: "success", label: "Đã duyệt" },
    Active: { variant: "success", label: "Đang tuyển" },
    Pending: { variant: "gold", label: "Chờ duyệt" },
    Rejected: { variant: "danger", label: "Từ chối" },
    Banned: { variant: "danger", label: "Bị khóa" },
    Closed: { variant: "neutral", label: "Đã đóng" },
    Draft: { variant: "neutral", label: "Nháp" },
  };
  const { variant, label } = config[status] ?? { variant: "neutral" as const, label: status };
  return <Badge variant={variant}>{label}</Badge>;
}

export default function JobManagementPage() {
  const queryClient = useQueryClient();
  const showToast = useUIStore((s) => s.showToast);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [pageIndex, setPageIndex] = useState(1);
  const [moderateTarget, setModerateTarget] = useState<{
    job: JobListResponse;
    action: "approve" | "reject";
  } | null>(null);
  const [moderateNote, setModerateNote] = useState("");
  const [detailTarget, setDetailTarget] = useState<JobListResponse | null>(null);

  const debouncedSearch = useDebounce(searchQuery.trim(), 300);

  const filter: AdminJobFilterRequest = {
    search: debouncedSearch || undefined,
    approvalStatus: selectedStatus === "all" ? undefined : selectedStatus,
    pageIndex,
    pageSize: 10,
  };

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: adminQueryKeys.jobs.list(filter),
    queryFn: () => adminService().getJobs(filter),
  });

  const closeModerateModal = () => {
    if (moderateMutation.isPending) return;
    setModerateTarget(null);
    setModerateNote("");
  };

  const moderateMutation = useMutation({
    mutationFn: (params: { jobId: string; isApproved: boolean; note?: string }) =>
      adminService().moderateJob(params.jobId, {
        isApproved: params.isApproved,
        rejectionReason: params.isApproved ? undefined : params.note,
        note: params.isApproved ? params.note : undefined,
      }),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.jobs.all() });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.dashboard() });
      showToast(
        variables.isApproved ? "Đã duyệt tin tuyển dụng." : "Đã từ chối tin tuyển dụng.",
        "success",
      );
      setModerateTarget(null);
      setModerateNote("");
      setDetailTarget(null);
    },
    onError: (err) => {
      showToast(
        err instanceof Error
          ? err.message
          : "Không thể cập nhật trạng thái tin tuyển dụng. Vui lòng thử lại.",
        "error",
      );
    },
  });

  const confirmModerate = () => {
    if (!moderateTarget) return;
    if (moderateTarget.action === "reject" && !moderateNote.trim()) return;
    moderateMutation.mutate({
      jobId: moderateTarget.job.id,
      isApproved: moderateTarget.action === "approve",
      note: moderateNote.trim() || undefined,
    });
  };

  const jobs = data?.items ?? [];
  const totalCount = data?.totalCount ?? 0;
  const totalPages = Math.max(1, data?.totalPages ?? 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-headline font-bold tracking-tight text-navy text-balance">
            Quản lý tin tuyển dụng
          </h1>
          <p className="mt-1 text-body-sm text-ink-muted">
            Duyệt và quản lý các tin tuyển dụng trên hệ thống
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="min-h-10 self-start sm:self-auto"
        >
          <IconRefresh
            size={16}
            aria-hidden="true"
            className={isFetching ? "animate-spin" : ""}
          />
          <span>Làm mới</span>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="relative flex-1 md:max-w-md">
              <IconSearch
                size={18}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <Input
                type="text"
                aria-label="Tìm kiếm theo tiêu đề công việc"
                placeholder="Tìm kiếm theo tiêu đề công việc..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPageIndex(1);
                }}
                className="pl-10 pr-10"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => {
                    setSearchQuery("");
                    setPageIndex(1);
                  }}
                  className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-low hover:text-navy"
                >
                  <IconX size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Lọc theo trạng thái tin tuyển dụng"
            >
              {STATUS_FILTERS.map((opt) => {
                const active = selectedStatus === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedStatus(opt.value);
                      setPageIndex(1);
                    }}
                    className={`min-h-10 rounded-default px-4 text-label-sm font-semibold transition-colors ${
                      active
                        ? "bg-navy text-white"
                        : "bg-surface-high text-ink-variant hover:bg-surface-low"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isError ? (
            <div role="alert" className="px-6 py-12 text-center space-y-3">
              <IconAlertCircle size={28} className="mx-auto text-danger" aria-hidden="true" />
              <p className="text-body-sm font-medium text-danger">
                {error instanceof Error
                  ? error.message
                  : "Không thể tải danh sách tin tuyển dụng. Vui lòng thử lại."}
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={() => void refetch()}
                className="min-h-10"
              >
                Thử lại
              </Button>
            </div>
          ) : isLoading ? (
            <div role="status" aria-live="polite" className="divide-y divide-border-subtle">
              <span className="sr-only">Đang tải danh sách tin tuyển dụng...</span>
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-4 py-3.5">
                  <Skeleton className="h-4 w-48 rounded-md" />
                  <Skeleton className="hidden h-4 w-36 rounded-md sm:block" />
                  <Skeleton className="hidden h-4 w-28 rounded-md md:block" />
                  <Skeleton className="ml-auto h-6 w-20 rounded-tag" />
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left">
                  <THead>
                    <TR>
                      <TH>Công việc</TH>
                      <TH>Công ty</TH>
                      <TH>Mức lương</TH>
                      <TH>Trạng thái</TH>
                      <TH>Ngày đăng</TH>
                      <TH className="text-right">Thao tác</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {jobs.map((job) => (
                      <TR key={job.id}>
                        <TD>
                          <div>
                            <p className="font-medium text-navy">{job.title}</p>
                            <p className="mt-0.5 text-label-sm text-ink-muted">
                              {job.locationName || "Chưa cập nhật"}
                            </p>
                          </div>
                        </TD>
                        <TD className="text-ink-muted">{job.companyName || "Chưa có"}</TD>
                        <TD className="whitespace-nowrap text-ink-muted tabular-nums">
                          {formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)}
                        </TD>
                        <TD>{getStatusBadge(job.approvalStatus)}</TD>
                        <TD className="whitespace-nowrap text-ink-muted tabular-nums">
                          {formatDate(job.createdAt)}
                        </TD>
                        <TD>
                          <div className="flex items-center justify-end gap-1">
                            {job.approvalStatus === "Pending" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setModerateTarget({ job, action: "approve" })}
                                  disabled={moderateMutation.isPending}
                                  aria-label={`Duyệt tin ${job.title}`}
                                  title="Duyệt tin"
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-low hover:text-success-text disabled:opacity-50"
                                >
                                  <IconCheck size={18} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setModerateTarget({ job, action: "reject" })}
                                  disabled={moderateMutation.isPending}
                                  aria-label={`Từ chối tin ${job.title}`}
                                  title="Từ chối tin"
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-low hover:text-danger disabled:opacity-50"
                                >
                                  <IconX size={18} aria-hidden="true" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailTarget(job)}
                              aria-label={`Xem chi tiết tin ${job.title}`}
                              title="Xem chi tiết"
                              className="inline-flex h-10 w-10 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-low hover:text-navy"
                            >
                              <IconEye size={18} aria-hidden="true" />
                            </button>
                          </div>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </table>
              </div>
              {jobs.length === 0 && (
                <div className="py-12 text-center">
                  <p className="text-body-sm text-ink-muted">Không tìm thấy tin tuyển dụng nào</p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 text-body-sm text-ink-muted tabular-nums sm:flex-row sm:items-center sm:justify-between">
        <p>
          Hiển thị {jobs.length.toLocaleString("vi-VN")} trong tổng số{" "}
          {totalCount.toLocaleString("vi-VN")} tin tuyển dụng
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            className="min-h-10"
            onClick={() => setPageIndex((p) => Math.max(1, p - 1))}
            disabled={pageIndex === 1 || isLoading}
          >
            Trang trước
          </Button>
          <span className="flex items-center px-3 text-body-sm font-medium text-navy">
            {pageIndex} / {totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            className="min-h-10"
            onClick={() => setPageIndex((p) => Math.min(totalPages, p + 1))}
            disabled={pageIndex === totalPages || isLoading}
          >
            Trang sau
          </Button>
        </div>
      </div>

      {/* Job Detail Modal */}
      <Modal
        open={!!detailTarget}
        onClose={() => setDetailTarget(null)}
        title="Chi tiết tin tuyển dụng"
      >
        {detailTarget && (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <h3 className="text-body-lg font-bold text-navy break-words">
                {detailTarget.title}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {getStatusBadge(detailTarget.approvalStatus)}
                {detailTarget.isExpired && <Badge variant="neutral">Hết hạn</Badge>}
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 border-t border-border-subtle pt-4 text-body-sm sm:grid-cols-2">
              <div>
                <dt className="text-label-sm text-ink-muted">Công ty</dt>
                <dd className="mt-0.5 text-ink">{detailTarget.companyName || "Chưa có"}</dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Địa điểm</dt>
                <dd className="mt-0.5 text-ink">{detailTarget.locationName || "Chưa cập nhật"}</dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Mức lương</dt>
                <dd className="mt-0.5 tabular-nums text-ink">
                  {formatSalary(
                    detailTarget.salaryMin,
                    detailTarget.salaryMax,
                    detailTarget.salaryCurrency,
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Cấp bậc / Hình thức</dt>
                <dd className="mt-0.5 text-ink">
                  {[detailTarget.levelName, detailTarget.employmentTypeName]
                    .filter(Boolean)
                    .join(" · ") || "Chưa cập nhật"}
                </dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Ngành nghề</dt>
                <dd className="mt-0.5 text-ink">{detailTarget.categoryName || "Chưa cập nhật"}</dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Hạn nộp</dt>
                <dd className="mt-0.5 tabular-nums text-ink">
                  {formatDate(detailTarget.deadline)}
                </dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Số lượng tuyển</dt>
                <dd className="mt-0.5 tabular-nums text-ink">
                  {detailTarget.positionsCount.toLocaleString("vi-VN")} vị trí
                </dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Lượt xem</dt>
                <dd className="mt-0.5 tabular-nums text-ink">
                  {detailTarget.viewCount.toLocaleString("vi-VN")}
                </dd>
              </div>
              {detailTarget.requiredSkills.length > 0 && (
                <div className="sm:col-span-2">
                  <dt className="mb-1.5 text-label-sm text-ink-muted">Kỹ năng yêu cầu</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {detailTarget.requiredSkills.map((skill) => (
                      <Badge key={skill} variant="navy">
                        {skill}
                      </Badge>
                    ))}
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex flex-col-reverse flex-wrap justify-end gap-2 border-t border-border-subtle pt-4 sm:flex-row">
              <Link
                to={`/jobs/${detailTarget.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "secondary", size: "sm" }) + " min-h-10"}
              >
                <span>Xem trang công khai</span>
                <IconExternalLink size={14} aria-hidden="true" />
              </Link>
              {detailTarget.approvalStatus === "Pending" && (
                <>
                  <Button
                    variant="danger"
                    size="sm"
                    className="min-h-10"
                    onClick={() =>
                      setModerateTarget({ job: detailTarget, action: "reject" })
                    }
                  >
                    Từ chối
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    className="min-h-10"
                    onClick={() =>
                      setModerateTarget({ job: detailTarget, action: "approve" })
                    }
                  >
                    Duyệt tin
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Moderate Modal */}
      <Modal
        open={!!moderateTarget}
        onClose={closeModerateModal}
        title={
          moderateTarget?.action === "approve"
            ? "Duyệt tin tuyển dụng"
            : "Từ chối tin tuyển dụng"
        }
      >
        <div className="space-y-4">
          <p className="text-body-sm text-ink-muted">
            Bạn có chắc chắn muốn{" "}
            {moderateTarget?.action === "approve" ? "duyệt" : "từ chối"} tin tuyển dụng{" "}
            <strong className="text-navy">{moderateTarget?.job.title}</strong>?
          </p>
          <div>
            <label htmlFor="moderateNote" className="mb-2 block text-label-sm font-semibold text-ink">
              {moderateTarget?.action === "reject" ? (
                <>
                  Lý do từ chối <span className="text-danger">*</span>
                </>
              ) : (
                "Ghi chú (tùy chọn)"
              )}
            </label>
            <textarea
              id="moderateNote"
              required={moderateTarget?.action === "reject"}
              aria-required={moderateTarget?.action === "reject"}
              value={moderateNote}
              onChange={(e) => setModerateNote(e.target.value)}
              placeholder={
                moderateTarget?.action === "approve"
                  ? "Nhập ghi chú (tùy chọn)..."
                  : "Nhập lý do từ chối..."
              }
              className="min-h-24 w-full rounded-default border border-border-strong bg-surface px-3 py-2 text-body-sm text-ink transition-colors placeholder:text-ink-muted focus:border-navy focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-navy"
            />
          </div>
          <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
            <Button
              variant="secondary"
              size="md"
              onClick={closeModerateModal}
              disabled={moderateMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              variant={moderateTarget?.action === "approve" ? "primary" : "danger"}
              size="md"
              onClick={confirmModerate}
              disabled={
                (moderateTarget?.action === "reject" && !moderateNote.trim()) ||
                moderateMutation.isPending
              }
            >
              {moderateMutation.isPending
                ? "Đang xử lý..."
                : moderateTarget?.action === "approve"
                  ? "Xác nhận duyệt"
                  : "Xác nhận từ chối"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
