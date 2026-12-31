import { useState } from "react";
import type { MetaFunction } from "react-router";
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
import { Button } from "~/components/ui/Button";
import { Modal } from "~/components/ui/Modal";
import { Skeleton } from "~/components/ui";
import { CompanyLogo } from "~/components/shared/CompanyLogo";
import { useDebounce } from "~/hooks/useDebounce";
import { useUIStore } from "~/stores/useUIStore";
import { adminService } from "~/features/admin/services/adminService";
import { adminQueryKeys } from "~/features/admin/queries/adminQueryKeys";
import type { CompanyProfileResponse, CompanyQueryFilter } from "~/features/admin/types";

export const meta: MetaFunction = () => [
  { title: "Quản lý công ty | FutureCV" },
  {
    name: "description",
    content: "Xác thực và quản lý thông tin các công ty trên nền tảng FutureCV.",
  },
];

const STATUS_FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "Pending", label: "Chờ duyệt" },
  { value: "Verified", label: "Đã xác thực" },
  { value: "Rejected", label: "Từ chối" },
] as const;

function formatDate(raw: string): string {
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "Chưa rõ";
  return parsed.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function safeHttpUrl(url: string | null): string | null {
  if (!url) return null;
  return /^https?:\/\//i.test(url.trim()) ? url.trim() : null;
}

function getStatusBadge(status: string) {
  const config: Record<string, { variant: "success" | "gold" | "danger"; label: string }> = {
    Verified: { variant: "success", label: "Đã xác thực" },
    Pending: { variant: "gold", label: "Chờ duyệt" },
    Rejected: { variant: "danger", label: "Từ chối" },
  };
  const { variant, label } = config[status] ?? { variant: "gold" as const, label: status };
  return <Badge variant={variant}>{label}</Badge>;
}

export default function CompanyManagementPage() {
  const queryClient = useQueryClient();
  const showToast = useUIStore((s) => s.showToast);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [pageIndex, setPageIndex] = useState(1);
  const [approveTarget, setApproveTarget] = useState<CompanyProfileResponse | null>(null);
  const [rejectTarget, setRejectTarget] = useState<CompanyProfileResponse | null>(null);
  const [detailTarget, setDetailTarget] = useState<CompanyProfileResponse | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const debouncedSearch = useDebounce(searchQuery.trim(), 300);

  const filter: CompanyQueryFilter = {
    search: debouncedSearch || undefined,
    status: selectedStatus === "all" ? undefined : selectedStatus,
    pageIndex,
    pageSize: 10,
  };

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: adminQueryKeys.companies.list(filter),
    queryFn: () => adminService().getCompanies(filter),
  });

  const closeRejectModal = () => {
    if (rejectMutation.isPending) return;
    setRejectTarget(null);
    setRejectReason("");
  };

  const approveMutation = useMutation({
    mutationFn: (companyId: string) => adminService().approveCompany(companyId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.companies.all() });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.dashboard() });
      showToast("Đã duyệt công ty thành công.", "success");
      setApproveTarget(null);
      setDetailTarget(null);
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : "Không thể duyệt công ty. Vui lòng thử lại.",
        "error",
      );
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (params: { companyId: string; reason: string }) =>
      adminService().rejectCompany(params.companyId, params.reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.companies.all() });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.dashboard() });
      showToast("Đã từ chối công ty.", "success");
      setRejectTarget(null);
      setRejectReason("");
      setDetailTarget(null);
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : "Không thể từ chối công ty. Vui lòng thử lại.",
        "error",
      );
    },
  });

  const confirmApprove = () => {
    if (!approveTarget) return;
    approveMutation.mutate(approveTarget.id);
  };

  const confirmReject = () => {
    if (!rejectTarget || !rejectReason.trim()) return;
    rejectMutation.mutate({
      companyId: rejectTarget.id,
      reason: rejectReason.trim(),
    });
  };

  const companies = data?.items ?? [];
  const totalCount = data?.totalCount ?? 0;
  const totalPages = Math.max(1, data?.totalPages ?? 1);
  const safeWebsite = safeHttpUrl(detailTarget?.website ?? null);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-headline font-bold tracking-tight text-navy text-balance">
            Quản lý công ty
          </h1>
          <p className="mt-1 text-body-sm text-ink-muted">
            Xác thực và quản lý thông tin các công ty trên hệ thống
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
                aria-label="Tìm kiếm theo tên công ty"
                placeholder="Tìm kiếm theo tên công ty..."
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
              aria-label="Lọc theo trạng thái công ty"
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
                  : "Không thể tải danh sách công ty. Vui lòng thử lại."}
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
              <span className="sr-only">Đang tải danh sách công ty...</span>
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-4 py-3.5">
                  <Skeleton className="h-10 w-10 shrink-0 rounded-default" />
                  <Skeleton className="h-4 w-40 rounded-md" />
                  <Skeleton className="hidden h-4 w-44 rounded-md sm:block" />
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
                      <TH>Công ty</TH>
                      <TH>Email</TH>
                      <TH>Ngành</TH>
                      <TH>Trạng thái</TH>
                      <TH>Ngày tạo</TH>
                      <TH className="text-right">Thao tác</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {companies.map((company) => {
                      const displayName = company.companyName || "Chưa đặt tên";
                      return (
                        <TR key={company.id}>
                          <TD>
                            <div className="flex items-center gap-3">
                              <CompanyLogo
                                src={company.logoUrl}
                                name={displayName}
                                size="sm"
                                className="h-10 w-10"
                              />
                              <div className="min-w-0">
                                <p className="font-medium text-navy">{displayName}</p>
                                {company.companySize && (
                                  <p className="text-label-sm text-ink-muted">{company.companySize}</p>
                                )}
                              </div>
                            </div>
                          </TD>
                          <TD className="text-ink-muted">{company.email}</TD>
                          <TD className="text-ink-muted">{company.industry || "Chưa cập nhật"}</TD>
                          <TD>{getStatusBadge(company.status)}</TD>
                          <TD className="whitespace-nowrap text-ink-muted tabular-nums">
                            {formatDate(company.createdAt)}
                          </TD>
                          <TD>
                            <div className="flex items-center justify-end gap-1">
                              {company.status === "Pending" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setApproveTarget(company)}
                                    disabled={approveMutation.isPending || rejectMutation.isPending}
                                    aria-label={`Duyệt công ty ${displayName}`}
                                    title="Duyệt công ty"
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-low hover:text-success-text disabled:opacity-50"
                                  >
                                    <IconCheck size={18} aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRejectTarget(company)}
                                    disabled={approveMutation.isPending || rejectMutation.isPending}
                                    aria-label={`Từ chối công ty ${displayName}`}
                                    title="Từ chối công ty"
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-low hover:text-danger disabled:opacity-50"
                                  >
                                    <IconX size={18} aria-hidden="true" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => setDetailTarget(company)}
                                aria-label={`Xem chi tiết công ty ${displayName}`}
                                title="Xem chi tiết"
                                className="inline-flex h-10 w-10 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-low hover:text-navy"
                              >
                                <IconEye size={18} aria-hidden="true" />
                              </button>
                            </div>
                          </TD>
                        </TR>
                      );
                    })}
                  </TBody>
                </table>
              </div>
              {companies.length === 0 && (
                <div className="py-12 text-center">
                  <p className="text-body-sm text-ink-muted">Không tìm thấy công ty nào</p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 text-body-sm text-ink-muted tabular-nums sm:flex-row sm:items-center sm:justify-between">
        <p>
          Hiển thị {companies.length.toLocaleString("vi-VN")} trong tổng số{" "}
          {totalCount.toLocaleString("vi-VN")} công ty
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

      {/* Company Detail Modal */}
      <Modal
        open={!!detailTarget}
        onClose={() => setDetailTarget(null)}
        title="Chi tiết hồ sơ công ty"
      >
        {detailTarget && (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <CompanyLogo
                src={detailTarget.logoUrl}
                name={detailTarget.companyName || "C"}
                size="md"
              />
              <div className="min-w-0 space-y-1">
                <h3 className="text-body-lg font-bold text-navy break-words">
                  {detailTarget.companyName || "Chưa đặt tên"}
                </h3>
                {getStatusBadge(detailTarget.status)}
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 border-t border-border-subtle pt-4 text-body-sm sm:grid-cols-2">
              <div>
                <dt className="text-label-sm text-ink-muted">Email</dt>
                <dd className="mt-0.5 break-all text-ink">{detailTarget.email}</dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Số điện thoại</dt>
                <dd className="mt-0.5 tabular-nums text-ink">
                  {detailTarget.phoneNumber || "Chưa cập nhật"}
                </dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Ngành nghề</dt>
                <dd className="mt-0.5 text-ink">{detailTarget.industry || "Chưa cập nhật"}</dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Quy mô</dt>
                <dd className="mt-0.5 text-ink">{detailTarget.companySize || "Chưa cập nhật"}</dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Website</dt>
                <dd className="mt-0.5">
                  {safeWebsite ? (
                    <a
                      href={safeWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 break-all text-navy underline underline-offset-2 hover:text-gold-text"
                    >
                      <span>{safeWebsite}</span>
                      <IconExternalLink size={14} aria-hidden="true" className="shrink-0" />
                    </a>
                  ) : (
                    <span className="text-ink-muted">Chưa cập nhật</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Ngày tạo / cập nhật</dt>
                <dd className="mt-0.5 tabular-nums text-ink">
                  {formatDate(detailTarget.createdAt)} / {formatDate(detailTarget.updatedAt)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-label-sm text-ink-muted">Địa chỉ</dt>
                <dd className="mt-0.5 text-ink">{detailTarget.address || "Chưa cập nhật"}</dd>
              </div>
              {detailTarget.description && (
                <div className="sm:col-span-2">
                  <dt className="text-label-sm text-ink-muted">Mô tả</dt>
                  <dd className="mt-0.5 whitespace-pre-line text-ink-variant">
                    {detailTarget.description}
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex flex-col-reverse justify-end gap-2 border-t border-border-subtle pt-4 sm:flex-row">
              <Button variant="secondary" size="sm" className="min-h-10" onClick={() => setDetailTarget(null)}>
                Đóng
              </Button>
              {detailTarget.status === "Pending" && (
                <>
                  <Button
                    variant="danger"
                    size="sm"
                    className="min-h-10"
                    onClick={() => setRejectTarget(detailTarget)}
                  >
                    Từ chối
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    className="min-h-10"
                    onClick={() => setApproveTarget(detailTarget)}
                  >
                    Duyệt công ty
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Approve Modal */}
      <Modal
        open={!!approveTarget}
        onClose={() => !approveMutation.isPending && setApproveTarget(null)}
        title="Duyệt công ty"
      >
        <div className="space-y-4">
          <p className="text-body-sm text-ink-muted">
            Bạn có chắc chắn muốn <strong className="text-success-text">duyệt</strong> công ty{" "}
            <strong className="text-navy">{approveTarget?.companyName}</strong>?
          </p>
          <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setApproveTarget(null)}
              disabled={approveMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={confirmApprove}
              disabled={approveMutation.isPending}
            >
              {approveMutation.isPending ? "Đang xử lý..." : "Xác nhận"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Reject Modal */}
      <Modal open={!!rejectTarget} onClose={closeRejectModal} title="Từ chối công ty">
        <div className="space-y-4">
          <p className="text-body-sm text-ink-muted">
            Bạn có chắc chắn muốn <strong className="text-danger">từ chối</strong> công ty{" "}
            <strong className="text-navy">{rejectTarget?.companyName}</strong>?
          </p>
          <div>
            <label htmlFor="rejectReason" className="mb-2 block text-label-sm font-semibold text-ink">
              Lý do từ chối <span className="text-danger">*</span>
            </label>
            <textarea
              id="rejectReason"
              required
              aria-required="true"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Nhập lý do từ chối..."
              className="min-h-24 w-full rounded-default border border-border-strong bg-surface px-3 py-2 text-body-sm text-ink transition-colors placeholder:text-ink-muted focus:border-navy focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-navy"
            />
          </div>
          <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
            <Button
              variant="secondary"
              size="md"
              onClick={closeRejectModal}
              disabled={rejectMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              variant="danger"
              size="md"
              onClick={confirmReject}
              disabled={!rejectReason.trim() || rejectMutation.isPending}
            >
              {rejectMutation.isPending ? "Đang xử lý..." : "Xác nhận"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
