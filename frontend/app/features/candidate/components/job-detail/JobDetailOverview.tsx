/**
 * @file JobDetailOverview.tsx
 * @description Bảng tóm tắt các thông số chính và kỹ năng yêu cầu của công việc.
 */

import {
  IconCoin,
  IconMapPin,
  IconBriefcase,
  IconAward,
  IconClock,
  IconUsers,
} from "@tabler/icons-react";
import { Badge } from "~/components/ui/Badge";
import { formatSalary } from "~/utils";
import type { Job } from "../../types";

interface JobDetailOverviewProps {
  job: Job;
}

export function JobDetailOverview({ job }: JobDetailOverviewProps) {
  const items = [
    {
      icon: IconCoin,
      label: "Mức lương",
      value: formatSalary(job.salaryMin, job.salaryMax),
      highlight: true,
      numeric: true,
    },
    {
      icon: IconMapPin,
      label: "Địa điểm",
      value: job.location,
      numeric: false,
    },
    {
      icon: IconBriefcase,
      label: "Kinh nghiệm",
      value: job.experience,
      numeric: true,
    },
    {
      icon: IconAward,
      label: "Cấp bậc",
      value: job.level || "Tất cả cấp bậc",
      numeric: false,
    },
    {
      icon: IconClock,
      label: "Hình thức làm việc",
      value: job.jobType || "Toàn thời gian",
      numeric: false,
    },
    {
      icon: IconUsers,
      label: "Số lượng tuyển",
      value: job.quantity || "Chưa xác định",
      numeric: true,
    },
  ];

  return (
    <section className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface">
      <h2 className="mb-4 text-headline-md font-bold text-navy">
        Thông tin chung
      </h2>
      <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-default ${
                item.highlight
                  ? "bg-gold/15 text-gold-text"
                  : "bg-surface-low text-navy"
              }`}
            >
              <item.icon size={20} stroke={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-label-sm text-ink-muted">{item.label}</span>
              <p
                className={`mt-0.5 break-words text-body-sm font-semibold leading-snug ${
                  item.highlight ? "text-gold-text" : "text-navy"
                } ${item.numeric ? "tabular-nums" : ""}`}
              >
                {item.value}
              </p>
            </div>
          </div>
        ))}
      </div>

      {job.skills && job.skills.length > 0 && (
        <div className="mt-5 border-t border-border-subtle pt-4">
          <span className="text-label-sm font-semibold text-ink-muted">
            Kỹ năng yêu cầu:
          </span>
          <div className="mt-2 flex flex-wrap gap-2">
            {job.skills.map((skill, idx) => (
              <Badge
                key={idx}
                variant="neutral"
                className="px-2.5 py-1 text-label-sm font-medium"
              >
                {skill}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
