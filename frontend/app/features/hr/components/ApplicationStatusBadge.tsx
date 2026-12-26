import { formatMatchScore } from "../contracts/hrContracts";
import { Badge } from "~/components/ui";
import type { ApplicationStatus, UpdatableApplicationStatus } from "../types";

export const applicationStatusLabels: Record<ApplicationStatus, string> = {
  Applied: "Đã ứng tuyển",
  Screening: "Sàng lọc",
  Interview: "Phỏng vấn",
  Offer: "Đề nghị",
  Hired: "Đã tuyển",
  Rejected: "Từ chối",
  Withdrawn: "Đã rút",
};

export const updatableApplicationStatuses: UpdatableApplicationStatus[] = [
  "Applied",
  "Screening",
  "Interview",
  "Offer",
  "Hired",
  "Rejected",
];

export const statusThemeConfig = {
  Applied: { dot: "bg-navy", border: "border-t-navy", badge: "bg-navy/10 text-navy" },
  Screening: { dot: "bg-sky-600", border: "border-t-sky-600", badge: "bg-sky-600/10 text-sky-800" },
  Interview: { dot: "bg-violet-600", border: "border-t-violet-600", badge: "bg-violet-600/10 text-violet-800" },
  Offer: { dot: "bg-gold", border: "border-t-gold", badge: "bg-gold/10 text-navy" },
  Hired: { dot: "bg-success", border: "border-t-success", badge: "bg-success/10 text-success" },
  Rejected: { dot: "bg-danger", border: "border-t-danger", badge: "bg-danger/10 text-danger" },
  Withdrawn: { dot: "bg-ink-muted", border: "border-t-ink-muted", badge: "bg-ink-muted/10 text-ink-variant" },
} satisfies Record<ApplicationStatus, { dot: string; border: string; badge: string }>;

export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  const theme = statusThemeConfig[status];
  return (
    <Badge shape="pill" className={theme.badge}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${theme.dot}`} />
      {applicationStatusLabels[status]}
    </Badge>
  );
}

export function MatchScoreBadge({ score }: { score: number | null }) {
  const label = formatMatchScore(score);
  return (
    <Badge className={label === "Cần kiểm tra" ? "bg-warning/10 text-warning" : "bg-navy/10 text-navy"}>
      {label}
    </Badge>
  );
}
