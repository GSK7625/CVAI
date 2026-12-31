import { useState } from "react";
import type { MetaFunction } from "react-router";
import {
  IconSearch,
  IconLock,
  IconLockOpen,
  IconRefresh,
  IconAlertCircle,
  IconX,
} from "@tabler/icons-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "~/components/ui/Card";
import { Badge } from "~/components/ui/Badge";
import { THead, TBody, TR, TH, TD } from "~/components/ui/Table";
import { Input } from "~/components/ui/Input";
import { Button } from "~/components/ui/Button";
import { Modal } from "~/components/ui/Modal";
import { Avatar } from "~/components/ui/Avatar";
import { Skeleton } from "~/components/ui";
import { useDebounce } from "~/hooks/useDebounce";
import { useAuthStore } from "~/stores/useAuthStore";
import { useUIStore } from "~/stores/useUIStore";
import { adminService } from "~/features/admin/services/adminService";
import { adminQueryKeys } from "~/features/admin/queries/adminQueryKeys";
import type { AdminUserResponse, UserQueryFilter } from "~/features/admin/types";

export const meta: MetaFunction = () => [
  { title: "Quản lý người dùng | FutureCV" },
  {
    name: "description",
    content:
      "Quản lý tài khoản, vai trò và trạng thái hoạt động của người dùng trên nền tảng FutureCV.",
  },
];

const ROLE_FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "Candidate", label: "Ứng viên" },
  { value: "Employer", label: "Nhà tuyển dụng" },
  { value: "Admin", label: "Admin" },
] as const;

function isUserLocked(user: AdminUserResponse): boolean {
  if (!user.isLockedOut) return false;
  if (!user.lockoutEnd) return true;
  const end = Date.parse(user.lockoutEnd);
  return Number.isNaN(end) || end > Date.now();
}

function formatDate(raw: string): string {
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "Chưa rõ";
  return parsed.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function getRoleBadge(roles: string[]) {
  if (roles.includes("Admin")) {
    return <Badge variant="gold">Admin</Badge>;
  }
  if (roles.includes("Employer")) {
    return <Badge variant="navy">Nhà tuyển dụng</Badge>;
  }
  if (roles.includes("Candidate")) {
    return <Badge variant="neutral">Ứng viên</Badge>;
  }
  return <Badge variant="neutral">Người dùng</Badge>;
}

export default function UserManagementPage() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const showToast = useUIStore((s) => s.showToast);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRole, setSelectedRole] = useState<string>("all");
  const [pageIndex, setPageIndex] = useState(1);
  const [lockTarget, setLockTarget] = useState<AdminUserResponse | null>(null);
  const [lockReason, setLockReason] = useState("");
  const [unlockTarget, setUnlockTarget] = useState<AdminUserResponse | null>(null);

  const debouncedSearch = useDebounce(searchQuery.trim(), 300);

  const filter: UserQueryFilter = {
    search: debouncedSearch || undefined,
    role: selectedRole === "all" ? undefined : selectedRole,
    pageIndex,
    pageSize: 10,
  };

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: adminQueryKeys.users.list(filter),
    queryFn: () => adminService().getUsers(filter),
  });

  const closeLockModal = () => {
    if (lockMutation.isPending) return;
    setLockTarget(null);
    setLockReason("");
  };

  const lockMutation = useMutation({
    mutationFn: (params: { userId: string; reason: string }) =>
      adminService().lockUser(params.userId, { reason: params.reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.users.all() });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.dashboard() });
      showToast("Đã khóa tài khoản thành công.", "success");
      setLockTarget(null);
      setLockReason("");
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : "Không thể khóa tài khoản. Vui lòng thử lại.",
        "error",
      );
    },
  });

  const unlockMutation = useMutation({
    mutationFn: (userId: string) => adminService().unlockUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.users.all() });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.dashboard() });
      showToast("Đã mở khóa tài khoản thành công.", "success");
      setUnlockTarget(null);
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : "Không thể mở khóa tài khoản. Vui lòng thử lại.",
        "error",
      );
    },
  });

  const confirmLock = () => {
    if (!lockTarget || !lockReason.trim()) return;
    lockMutation.mutate({ userId: lockTarget.id, reason: lockReason.trim() });
  };

  const users = data?.items ?? [];
  const totalCount = data?.totalCount ?? 0;
  const totalPages = Math.max(1, data?.totalPages ?? 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-headline font-bold tracking-tight text-navy text-balance">
            Quản lý người dùng
          </h1>
          <p className="mt-1 text-body-sm text-ink-muted">
            Quản lý tài khoản và phân quyền người dùng trên hệ thống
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
                aria-label="Tìm kiếm người dùng theo tên hoặc email"
                placeholder="Tìm kiếm theo tên hoặc email..."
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
              aria-label="Lọc theo vai trò"
            >
              {ROLE_FILTERS.map((opt) => {
                const active = selectedRole === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedRole(opt.value);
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
                  : "Không thể tải danh sách người dùng. Vui lòng thử lại."}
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
              <span className="sr-only">Đang tải danh sách người dùng...</span>
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-4 py-3.5">
                  <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                  <Skeleton className="h-4 w-36 rounded-md" />
                  <Skeleton className="hidden h-4 w-48 rounded-md sm:block" />
                  <Skeleton className="ml-auto h-6 w-20 rounded-tag" />
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left">
                  <THead>
                    <TR>
                      <TH>Người dùng</TH>
                      <TH>Email</TH>
                      <TH>Vai trò</TH>
                      <TH>Trạng thái</TH>
                      <TH>Ngày đăng ký</TH>
                      <TH className="text-right">Thao tác</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {users.map((user) => {
                      const locked = isUserLocked(user);
                      const isSelf = !!currentUser && user.id === currentUser.id;
                      const displayLabel = user.fullName || user.email;
                      return (
                        <TR key={user.id}>
                          <TD>
                            <div className="flex items-center gap-3">
                              <Avatar name={displayLabel} size="sm" className="shrink-0" />
                              <span className="font-medium text-navy">
                                {user.fullName || "Chưa cập nhật"}
                              </span>
                            </div>
                          </TD>
                          <TD className="text-ink-muted">{user.email}</TD>
                          <TD>{getRoleBadge(user.roles)}</TD>
                          <TD>
                            {locked ? (
                              <Badge variant="danger">Bị khóa</Badge>
                            ) : (
                              <Badge variant="success">Hoạt động</Badge>
                            )}
                          </TD>
                          <TD className="whitespace-nowrap text-ink-muted tabular-nums">
                            {formatDate(user.createdAt)}
                          </TD>
                          <TD>
                            <div className="flex items-center justify-end gap-2">
                              {isSelf ? (
                                <span className="whitespace-nowrap text-label-sm text-ink-muted">
                                  Tài khoản hiện tại
                                </span>
                              ) : locked ? (
                                <button
                                  type="button"
                                  onClick={() => setUnlockTarget(user)}
                                  disabled={unlockMutation.isPending}
                                  title="Mở khóa tài khoản"
                                  aria-label={`Mở khóa tài khoản ${displayLabel}`}
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-low hover:text-success-text disabled:opacity-50"
                                >
                                  <IconLockOpen size={18} aria-hidden="true" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setLockTarget(user)}
                                  disabled={lockMutation.isPending}
                                  title="Khóa tài khoản"
                                  aria-label={`Khóa tài khoản ${displayLabel}`}
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-low hover:text-danger disabled:opacity-50"
                                >
                                  <IconLock size={18} aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </TD>
                        </TR>
                      );
                    })}
                  </TBody>
                </table>
              </div>
              {users.length === 0 && (
                <div className="py-12 text-center">
                  <p className="text-body-sm text-ink-muted">Không tìm thấy người dùng nào</p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 text-body-sm text-ink-muted tabular-nums sm:flex-row sm:items-center sm:justify-between">
        <p>
          Hiển thị {users.length.toLocaleString("vi-VN")} trong tổng số{" "}
          {totalCount.toLocaleString("vi-VN")} người dùng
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

      {/* Lock Account Modal */}
      <Modal
        open={!!lockTarget}
        onClose={closeLockModal}
        title="Khóa tài khoản"
      >
        <div className="space-y-4">
          <p className="text-body-sm text-ink-muted">
            Bạn có chắc chắn muốn khóa tài khoản{" "}
            <strong className="text-navy">{lockTarget?.fullName || lockTarget?.email}</strong>?
          </p>
          <div>
            <label htmlFor="lockReason" className="mb-2 block text-label-sm font-semibold text-ink">
              Lý do khóa <span className="text-danger">*</span>
            </label>
            <textarea
              id="lockReason"
              required
              aria-required="true"
              value={lockReason}
              onChange={(e) => setLockReason(e.target.value)}
              placeholder="Nhập lý do khóa tài khoản..."
              className="min-h-24 w-full rounded-default border border-border-strong bg-surface px-3 py-2 text-body-sm text-ink transition-colors placeholder:text-ink-muted focus:border-navy focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-navy"
            />
          </div>
          <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
            <Button
              variant="secondary"
              size="md"
              onClick={closeLockModal}
              disabled={lockMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              variant="danger"
              size="md"
              onClick={confirmLock}
              disabled={!lockReason.trim() || lockMutation.isPending}
            >
              {lockMutation.isPending ? "Đang xử lý..." : "Xác nhận khóa"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Unlock Account Modal */}
      <Modal
        open={!!unlockTarget}
        onClose={() => !unlockMutation.isPending && setUnlockTarget(null)}
        title="Mở khóa tài khoản"
      >
        <div className="space-y-4">
          <p className="text-body-sm text-ink-muted">
            Bạn có chắc chắn muốn mở khóa tài khoản{" "}
            <strong className="text-navy">{unlockTarget?.fullName || unlockTarget?.email}</strong>?
          </p>
          <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setUnlockTarget(null)}
              disabled={unlockMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => unlockTarget && unlockMutation.mutate(unlockTarget.id)}
              disabled={unlockMutation.isPending}
            >
              {unlockMutation.isPending ? "Đang xử lý..." : "Xác nhận mở khóa"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
