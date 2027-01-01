import type { ReactNode } from "react";
import { Link, type MetaFunction } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  IconUsers,
  IconBriefcase,
  IconBuildingSkyscraper,
  IconFileText,
  IconRefresh,
  IconTrendingUp,
  IconTrendingDown,
  IconArrowRight,
  IconAlertCircle,
} from "@tabler/icons-react";
import { Card, CardContent, CardHeader } from "~/components/ui/Card";
import { Badge } from "~/components/ui/Badge";
import { Button } from "~/components/ui/Button";
import { Skeleton } from "~/components/ui";
import { adminService } from "~/features/admin/services/adminService";
import { adminQueryKeys } from "~/features/admin/queries/adminQueryKeys";

export const meta: MetaFunction = () => [
  { title: "Tổng quan quản trị | FutureCV" },
  {
    name: "description",
    content:
      "Theo dõi số liệu người dùng, công ty, tin tuyển dụng và lượt ứng tuyển trên nền tảng FutureCV.",
  },
];

function formatNumber(value: number): string {
  return value.toLocaleString("vi-VN");
}

interface StatCardProps {
  icon: ReactNode;
  label: string;
  value: string;
  trend?: string;
  trendUp?: boolean;
  note?: string;
  to?: string;
}

function StatCard({ icon, label, value, trend, trendUp, note, to }: StatCardProps) {
  const card = (
    <Card className={to ? "h-full transition-colors hover:border-navy/30" : "h-full"}>
      <CardContent className="flex items-start gap-4">
        <div
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-default bg-navy/8 text-navy"
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-label-sm text-ink-muted">{label}</p>
          <p className="mt-1 text-headline font-bold text-navy tabular-nums">{value}</p>
          {trend && (
            <p
              className={`mt-1 inline-flex items-center gap-1 text-label-sm tabular-nums ${
                trendUp ? "text-success-text" : "text-danger"
              }`}
            >
              {trendUp ? (
                <IconTrendingUp size={14} aria-hidden="true" />
              ) : (
                <IconTrendingDown size={14} aria-hidden="true" />
              )}
              <span>{trend}</span>
            </p>
          )}
          {note && <p className="mt-1 text-label-sm text-ink-muted tabular-nums">{note}</p>}
        </div>
      </CardContent>
    </Card>
  );

  if (!to) return card;

  return (
    <Link
      to={to}
      className="block rounded-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
    >
      {card}
    </Link>
  );
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-8">
      <span className="sr-only">Đang tải dữ liệu tổng quan...</span>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="flex items-start gap-4">
              <Skeleton className="h-11 w-11 shrink-0 rounded-default" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-24 rounded-md" />
                <Skeleton className="h-8 w-16 rounded-md" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-40 rounded-md" />
            </CardHeader>
            <CardContent className="space-y-4">
              {Array.from({ length: 4 }).map((__, j) => (
                <Skeleton key={j} className="h-5 w-full rounded-md" />
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40 rounded-md" />
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-3.5 w-24 rounded-md" />
                <Skeleton className="h-7 w-14 rounded-md" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminDashboardPage() {
  const {
    data: stats,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: adminQueryKeys.dashboard(),
    queryFn: () => adminService().getDashboardStats(),
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-headline font-bold tracking-tight text-navy text-balance">
            Tổng quan hệ thống
          </h1>
          <p className="mt-1 text-body-sm text-ink-muted">
            Theo dõi hoạt động và thống kê của nền tảng FutureCV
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

      {isLoading ? (
        <DashboardSkeleton />
      ) : isError || !stats ? (
        <Card>
          <CardContent role="alert" className="py-12 text-center space-y-3">
            <IconAlertCircle size={28} className="mx-auto text-danger" aria-hidden="true" />
            <p className="text-body-sm font-medium text-danger">
              {error instanceof Error
                ? error.message
                : "Không thể tải thống kê. Vui lòng thử lại."}
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void refetch()}
              className="min-h-10"
            >
              Thử lại
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <section aria-labelledby="kpi-heading">
            <h2 id="kpi-heading" className="sr-only">
              Chỉ số chính
            </h2>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              <StatCard
                icon={<IconUsers size={22} />}
                label="Tổng người dùng"
                value={formatNumber(stats.users.totalUsers)}
                trend={
                  stats.users.newUsersLast30Days > 0
                    ? `+${formatNumber(stats.users.newUsersLast30Days)} trong 30 ngày`
                    : undefined
                }
                trendUp={stats.users.newUsersLast30Days > 0}
                note={
                  stats.users.lockedUsersCount > 0
                    ? `${formatNumber(stats.users.lockedUsersCount)} tài khoản đang bị khóa`
                    : undefined
                }
                to="/admin/users"
              />
              <StatCard
                icon={<IconBuildingSkyscraper size={22} />}
                label="Nhà tuyển dụng"
                value={formatNumber(stats.users.totalEmployers)}
                to="/admin/users"
              />
              <StatCard
                icon={<IconBriefcase size={22} />}
                label="Việc làm đang hoạt động"
                value={formatNumber(stats.jobs.activeJobsCount)}
                to="/admin/jobs"
              />
              <StatCard
                icon={<IconFileText size={22} />}
                label="Ứng viên"
                value={formatNumber(stats.users.totalCandidates)}
                to="/admin/users"
              />
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex items-center justify-between gap-3">
                <h2 className="text-body-lg font-bold text-navy">Thống kê công ty</h2>
                <Link
                  to="/admin/companies"
                  className="inline-flex min-h-9 items-center gap-1 rounded-default px-2 text-label-sm font-semibold text-navy hover:text-gold-text transition-colors"
                >
                  <span>Quản lý</span>
                  <IconArrowRight size={14} aria-hidden="true" />
                </Link>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                    <span className="text-body-sm text-ink-muted">Tổng công ty</span>
                    <span className="text-body-lg font-bold text-navy tabular-nums">
                      {formatNumber(stats.companies.totalCompanies)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                    <span className="text-body-sm text-ink-muted">Đã xác minh</span>
                    <Badge variant="success" shape="pill" className="tabular-nums">
                      {formatNumber(stats.companies.verifiedCompaniesCount)}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                    <span className="text-body-sm text-ink-muted">Chờ xác minh</span>
                    <Badge variant="gold" shape="pill" className="tabular-nums">
                      {formatNumber(stats.companies.pendingVerificationCount)}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-body-sm text-ink-muted">Đã từ chối</span>
                    <Badge variant="danger" shape="pill" className="tabular-nums">
                      {formatNumber(stats.companies.rejectedCompaniesCount)}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex items-center justify-between gap-3">
                <h2 className="text-body-lg font-bold text-navy">Thống kê tin tuyển dụng</h2>
                <Link
                  to="/admin/jobs"
                  className="inline-flex min-h-9 items-center gap-1 rounded-default px-2 text-label-sm font-semibold text-navy hover:text-gold-text transition-colors"
                >
                  <span>Quản lý</span>
                  <IconArrowRight size={14} aria-hidden="true" />
                </Link>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                    <span className="text-body-sm text-ink-muted">Tổng tin đăng</span>
                    <span className="text-body-lg font-bold text-navy tabular-nums">
                      {formatNumber(stats.jobs.totalJobs)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                    <span className="text-body-sm text-ink-muted">Đang hoạt động</span>
                    <Badge variant="success" shape="pill" className="tabular-nums">
                      {formatNumber(stats.jobs.activeJobsCount)}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                    <span className="text-body-sm text-ink-muted">Chờ duyệt</span>
                    <Badge variant="gold" shape="pill" className="tabular-nums">
                      {formatNumber(stats.jobs.pendingApprovalCount)}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                    <span className="text-body-sm text-ink-muted">Đã từ chối</span>
                    <Badge variant="danger" shape="pill" className="tabular-nums">
                      {formatNumber(stats.jobs.rejectedJobsCount)}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-body-sm text-ink-muted">Hết hạn</span>
                    <Badge variant="neutral" shape="pill" className="tabular-nums">
                      {formatNumber(stats.jobs.expiredJobsCount)}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <h2 className="text-body-lg font-bold text-navy">Thống kê ứng tuyển</h2>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3">
                <div className="space-y-1 border-b border-border-subtle pb-4 sm:border-b-0 sm:pb-0">
                  <dt className="text-label-sm text-ink-muted">Tổng ứng tuyển</dt>
                  <dd className="text-headline-md font-bold text-navy tabular-nums">
                    {formatNumber(stats.applications.totalApplications)}
                  </dd>
                </div>
                <div className="space-y-1 border-b border-border-subtle pb-4 sm:border-b-0 sm:pb-0">
                  <dt className="text-label-sm text-ink-muted">Đã ứng tuyển</dt>
                  <dd className="text-headline-md font-bold text-navy tabular-nums">
                    {formatNumber(stats.applications.appliedCount)}
                  </dd>
                </div>
                <div className="space-y-1 border-b border-border-subtle pb-4 sm:border-b-0 sm:pb-0">
                  <dt className="text-label-sm text-ink-muted">Đang sàng lọc</dt>
                  <dd className="text-headline-md font-bold text-navy tabular-nums">
                    {formatNumber(stats.applications.screeningCount)}
                  </dd>
                </div>
                <div className="space-y-1 border-b border-border-subtle pb-4 sm:border-b-0 sm:pb-0">
                  <dt className="text-label-sm text-ink-muted">Phỏng vấn</dt>
                  <dd className="text-headline-md font-bold text-navy tabular-nums">
                    {formatNumber(stats.applications.interviewCount)}
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-label-sm text-ink-muted">Đã tuyển</dt>
                  <dd className="text-headline-md font-bold text-success-text tabular-nums">
                    {formatNumber(stats.applications.hiredCount)}
                  </dd>
                </div>
                <div className="space-y-1">
                  <dt className="text-label-sm text-ink-muted">Từ chối</dt>
                  <dd className="text-headline-md font-bold text-danger tabular-nums">
                    {formatNumber(stats.applications.rejectedCount)}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {stats.monthlyTrends.length > 0 && (
            <Card>
              <CardHeader>
                <h2 className="text-body-lg font-bold text-navy">Xu hướng theo tháng</h2>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {stats.monthlyTrends.slice(0, 6).map((trend) => (
                    <div
                      key={trend.month}
                      className="border-b border-border-subtle pb-4 last:border-0 last:pb-0"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <span className="text-body-sm font-semibold text-navy tabular-nums">
                          {trend.month}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="navy" shape="pill" className="tabular-nums">
                            {formatNumber(trend.newUsers)} người dùng
                          </Badge>
                          <Badge variant="success" shape="pill" className="tabular-nums">
                            {formatNumber(trend.newJobs)} việc làm
                          </Badge>
                          <Badge variant="gold" shape="pill" className="tabular-nums">
                            {formatNumber(trend.newApplications)} ứng tuyển
                          </Badge>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
