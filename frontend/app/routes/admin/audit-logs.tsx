import { useState } from "react";
import type { MetaFunction } from "react-router";
import {
  IconFilter,
  IconRefresh,
  IconAlertCircle,
  IconX,
  IconEye,
} from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "~/components/ui/Card";
import { Badge } from "~/components/ui/Badge";
import { THead, TBody, TR, TH, TD } from "~/components/ui/Table";
import { Input } from "~/components/ui/Input";
import { Button } from "~/components/ui/Button";
import { Modal } from "~/components/ui/Modal";
import { Skeleton } from "~/components/ui";
import { useDebounce } from "~/hooks/useDebounce";
import { adminService } from "~/features/admin/services/adminService";
import { adminQueryKeys } from "~/features/admin/queries/adminQueryKeys";
import type { AuditLogQueryFilter, AuditLogResponse } from "~/features/admin/types";

export const meta: MetaFunction = () => [
  { title: "Nhật ký hoạt động | FutureCV" },
  {
    name: "description",
    content: "Theo dõi lịch sử các thao tác quản trị trên nền tảng FutureCV.",
  },
];

function getActionBadge(action: string) {
  const config: Record<
    string,
    { variant: "success" | "navy" | "gold" | "danger" | "neutral"; label: string }
  > = {
    "User.Created": { variant: "success", label: "Tạo người dùng" },
    "User.Updated": { variant: "navy", label: "Cập nhật người dùng" },
    "User.Locked": { variant: "danger", label: "Khóa người dùng" },
    "User.Unlocked": { variant: "success", label: "Mở khóa người dùng" },
    "Company.StatusChanged": { variant: "gold", label: "Đổi trạng thái công ty" },
    "Job.Approved": { variant: "success", label: "Duyệt tin tuyển dụng" },
    "Job.Rejected": { variant: "danger", label: "Từ chối tin tuyển dụng" },
    "Admin.Login": { variant: "navy", label: "Đăng nhập Admin" },
  };
  const { variant, label } = config[action] ?? { variant: "neutral" as const, label: action };
  return <Badge variant={variant}>{label}</Badge>;
}

function formatDateTime(raw: string): string {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "Chưa rõ";
  return date.toLocaleString("vi-VN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function parsePayload(payloadJson: string | null): unknown {
  if (!payloadJson) return null;
  try {
    return JSON.parse(payloadJson);
  } catch {
    return null;
  }
}

function formatPayloadPretty(payloadJson: string | null): string {
  if (!payloadJson) return "Không có dữ liệu chi tiết.";
  const parsed = parsePayload(payloadJson);
  if (parsed === null) return payloadJson;
  try {
    return JSON.stringify(parsed, null, 2);
  } catch {
    return payloadJson;
  }
}

function renderPayloadSummary(payloadJson: string | null) {
  const payload = parsePayload(payloadJson);
  if (payload === null) {
    return <span className="text-ink-muted">—</span>;
  }

  if (typeof payload !== "object" || Array.isArray(payload)) {
    const text = Array.isArray(payload) ? `[${payload.length} mục]` : String(payload);
    return (
      <span className="text-label-sm text-ink-muted">
        {text.length > 40 ? `${text.slice(0, 40)}…` : text}
      </span>
    );
  }

  const entries = Object.entries(payload as Record<string, unknown>).slice(0, 2);
  if (entries.length === 0) {
    return <span className="text-ink-muted">—</span>;
  }

  return (
    <div className="text-label-sm space-y-0.5">
      {entries.map(([key, value]) => {
        const text = typeof value === "object" && value !== null ? JSON.stringify(value) : String(value);
        return (
          <div key={key} className="text-ink-muted">
            <span className="font-medium text-ink-variant">{key}:</span>{" "}
            {text.length > 30 ? `${text.slice(0, 30)}…` : text}
          </div>
        );
      })}
    </div>
  );
}

export default function AuditLogsPage() {
  const [searchAction, setSearchAction] = useState("");
  const [pageIndex, setPageIndex] = useState(1);
  const [detailTarget, setDetailTarget] = useState<AuditLogResponse | null>(null);

  const debouncedAction = useDebounce(searchAction.trim(), 300);

  const filter: AuditLogQueryFilter = {
    action: debouncedAction || undefined,
    pageIndex,
    pageSize: 20,
  };

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: adminQueryKeys.auditLogs.list(filter),
    queryFn: () => adminService().getAuditLogs(filter),
  });

  const logs = data?.items ?? [];
  const totalCount = data?.totalCount ?? 0;
  const totalPages = Math.max(1, data?.totalPages ?? 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-headline font-bold tracking-tight text-navy text-balance">
            Nhật ký hoạt động
          </h1>
          <p className="mt-1 text-body-sm text-ink-muted">
            Theo dõi các hoạt động quản trị trên hệ thống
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
              <IconFilter
                size={18}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <Input
                type="text"
                aria-label="Lọc nhật ký theo mã hành động"
                placeholder="Lọc theo hành động (vd: User.Created)..."
                value={searchAction}
                onChange={(e) => {
                  setSearchAction(e.target.value);
                  setPageIndex(1);
                }}
                className="pl-10 pr-10"
              />
              {searchAction && (
                <button
                  type="button"
                  aria-label="Xóa bộ lọc hành động"
                  onClick={() => {
                    setSearchAction("");
                    setPageIndex(1);
                  }}
                  className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-low hover:text-navy"
                >
                  <IconX size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="text-body-sm text-ink-muted tabular-nums">
              Tổng số: <strong className="text-navy">{totalCount.toLocaleString("vi-VN")}</strong>{" "}
              bản ghi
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
                  : "Không thể tải nhật ký hoạt động. Vui lòng thử lại."}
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
              <span className="sr-only">Đang tải nhật ký hoạt động...</span>
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-4 py-3.5">
                  <Skeleton className="h-4 w-36 rounded-md" />
                  <Skeleton className="h-6 w-28 rounded-tag" />
                  <Skeleton className="hidden h-4 w-24 rounded-md sm:block" />
                  <Skeleton className="ml-auto h-4 w-32 rounded-md" />
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left">
                  <THead>
                    <TR>
                      <TH>Thời gian</TH>
                      <TH>Hành động</TH>
                      <TH>Người thực hiện</TH>
                      <TH>Đối tượng</TH>
                      <TH>Chi tiết</TH>
                      <TH>IP</TH>
                      <TH className="text-right">Xem</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {logs.map((log) => (
                      <TR key={log.id}>
                        <TD className="whitespace-nowrap text-ink-muted tabular-nums">
                          {formatDateTime(log.createdAt)}
                        </TD>
                        <TD>{getActionBadge(log.action)}</TD>
                        <TD>
                          {log.userId ? (
                            <span
                              title={log.userId}
                              className="font-mono text-label-sm text-ink-muted"
                            >
                              {log.userId.slice(0, 8)}…
                            </span>
                          ) : (
                            <span className="text-ink-muted">Hệ thống</span>
                          )}
                        </TD>
                        <TD>
                          {log.entityType && log.entityId ? (
                            <div className="text-label-sm">
                              <div className="font-medium text-ink">{log.entityType}</div>
                              <div
                                title={log.entityId}
                                className="font-mono text-ink-muted"
                              >
                                {log.entityId.slice(0, 8)}…
                              </div>
                            </div>
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </TD>
                        <TD>{renderPayloadSummary(log.payloadJson)}</TD>
                        <TD className="whitespace-nowrap font-mono text-label-sm text-ink-muted tabular-nums">
                          {log.ipAddress || "—"}
                        </TD>
                        <TD className="text-right">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(log)}
                            aria-label={`Xem chi tiết nhật ký ${log.action}`}
                            title="Xem chi tiết"
                            className="inline-flex h-10 w-10 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-low hover:text-navy"
                          >
                            <IconEye size={18} aria-hidden="true" />
                          </button>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </table>
              </div>
              {logs.length === 0 && (
                <div className="py-12 text-center">
                  <p className="text-body-sm text-ink-muted">Không tìm thấy nhật ký nào</p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 text-body-sm text-ink-muted tabular-nums sm:flex-row sm:items-center sm:justify-between">
        <p>
          Hiển thị {logs.length.toLocaleString("vi-VN")} trong tổng số{" "}
          {totalCount.toLocaleString("vi-VN")} bản ghi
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

      {/* Audit Log Detail Modal */}
      <Modal
        open={!!detailTarget}
        onClose={() => setDetailTarget(null)}
        title="Chi tiết nhật ký hoạt động"
      >
        {detailTarget && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {getActionBadge(detailTarget.action)}
              <span className="text-label-sm text-ink-muted tabular-nums">
                {formatDateTime(detailTarget.createdAt)}
              </span>
            </div>

            <dl className="grid grid-cols-1 gap-3 border-t border-border-subtle pt-4 text-body-sm sm:grid-cols-2">
              <div>
                <dt className="text-label-sm text-ink-muted">Mã hành động</dt>
                <dd className="mt-0.5 font-mono text-label-sm text-navy break-all">
                  {detailTarget.action}
                </dd>
              </div>
              <div>
                <dt className="text-label-sm text-ink-muted">Địa chỉ IP</dt>
                <dd className="mt-0.5 font-mono text-label-sm tabular-nums text-ink">
                  {detailTarget.ipAddress || "—"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-label-sm text-ink-muted">Người thực hiện (User ID)</dt>
                <dd className="mt-0.5 font-mono text-label-sm text-ink break-all">
                  {detailTarget.userId || "Hệ thống"}
                </dd>
              </div>
              {(detailTarget.entityType || detailTarget.entityId) && (
                <div className="sm:col-span-2">
                  <dt className="text-label-sm text-ink-muted">Đối tượng tác động</dt>
                  <dd className="mt-0.5 font-mono text-label-sm text-ink break-all">
                    {[detailTarget.entityType, detailTarget.entityId].filter(Boolean).join(" / ")}
                  </dd>
                </div>
              )}
            </dl>

            <div className="space-y-1.5 border-t border-border-subtle pt-4">
              <p className="text-label-sm font-semibold text-ink">Payload JSON</p>
              <pre className="max-h-72 overflow-auto rounded-default bg-surface-low p-3 font-mono text-label-sm text-ink">
                {formatPayloadPretty(detailTarget.payloadJson)}
              </pre>
            </div>

            <div className="flex justify-end border-t border-border-subtle pt-4">
              <Button
                variant="secondary"
                size="sm"
                className="min-h-10"
                onClick={() => setDetailTarget(null)}
              >
                Đóng
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
