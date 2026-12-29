/**
 * @file StatusBadgeVn.tsx
 * @description Huy hiệu trạng thái hồ sơ ứng tuyển bằng tiếng Việt với phong cách tinh tế (FC-81b).
 * @architecture Map trạng thái CandidateApplicationStatus sang nhãn hiển thị và bảng màu hài hòa.
 */

import type { CandidateApplicationStatus } from "../../types";

interface StatusBadgeVnProps {
  status: CandidateApplicationStatus | string;
  className?: string;
  size?: "sm" | "md";
}

interface StatusConfig {
  label: string;
  dotColor: string;
  badgeStyle: string;
}

const STATUS_CONFIGS: Record<string, StatusConfig> = {
  Applied: {
    label: "Tiếp nhận",
    dotColor: "bg-navy-secondary",
    badgeStyle: "bg-navy-secondary/10 text-navy border-navy/20",
  },
  Screening: {
    label: "Đang duyệt",
    dotColor: "bg-navy",
    badgeStyle: "bg-navy/10 text-navy border-navy/20",
  },
  Interview: {
    label: "Phỏng vấn",
    dotColor: "bg-gold",
    badgeStyle: "bg-gold/15 text-gold-text border-gold/30",
  },
  Offer: {
    label: "Đề nghị nhận việc",
    dotColor: "bg-warning",
    badgeStyle: "bg-warning/15 text-warning-text border-warning/30",
  },
  Hired: {
    label: "Trúng tuyển",
    dotColor: "bg-success",
    badgeStyle: "bg-success/10 text-success-text border-success/30",
  },
  Rejected: {
    label: "Chưa phù hợp",
    dotColor: "bg-danger",
    badgeStyle: "bg-danger/10 text-danger border-danger/25",
  },
  Withdrawn: {
    label: "Đã rút hồ sơ",
    dotColor: "bg-ink-muted",
    badgeStyle: "bg-surface-high text-ink-variant border-border-strong",
  },
};

export function StatusBadgeVn({ status, className = "", size = "md" }: StatusBadgeVnProps) {
  const config = STATUS_CONFIGS[status] || {
    label: status,
    dotColor: "bg-ink-muted",
    badgeStyle: "bg-surface-high text-ink-variant border-border-strong",
  };

  const sizeClasses =
    size === "sm"
      ? "px-2 py-0.5 text-label-sm gap-1.5"
      : "px-2.5 py-1 text-label-sm gap-2";

  return (
    <span
      className={`inline-flex items-center rounded-tag border font-medium transition-colors ${config.badgeStyle} ${sizeClasses} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${config.dotColor}`} />
      <span>{config.label}</span>
    </span>
  );
}
