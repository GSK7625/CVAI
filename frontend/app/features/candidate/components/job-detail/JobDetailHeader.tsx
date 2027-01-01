/**
 * @file JobDetailHeader.tsx
 * @description Banner thông tin chính của công việc (tiêu đề, công ty, lương, nút ứng tuyển/chia sẻ).
 */

import { Link } from "react-router";
import {
  IconMapPin,
  IconCalendar,
  IconBriefcase,
  IconCheck,
  IconShare,
} from "@tabler/icons-react";
import { formatSalary } from "~/utils";
import { CompanyLogo } from "~/components/shared/CompanyLogo";
import { buttonVariants } from "~/components/ui/Button";
import { cn } from "~/lib/cn";
import type { Job } from "../../types";

interface JobDetailHeaderProps {
  job: Job;
  onShare: () => void;
}

function formatDeadline(deadline?: string): string | null {
  if (!deadline) return null;
  const parsed = new Date(deadline);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString("vi-VN");
  }
  const trimmed = deadline.trim();
  return trimmed || null;
}

export function JobDetailHeader({ job, onShare }: JobDetailHeaderProps) {
  const formattedDeadline = formatDeadline(job.deadline);

  return (
    <div className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface sm:p-8">
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        {/* Left: Logo & Job Info */}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <CompanyLogo src={job.companyLogo} name={job.company} size="lg" />

          <div className="flex min-w-0 flex-col">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
                {job.company}
              </span>
              {job.verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-label-sm font-semibold text-success-text">
                  <IconCheck size={12} stroke={2.5} aria-hidden="true" /> Đã xác thực
                </span>
              )}
              {import.meta.env.DEV && job.isDemoFallback && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-label-sm font-semibold text-warning-text">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-warning"
                    aria-hidden="true"
                  />
                  Dữ liệu Demo (Backend offline)
                </span>
              )}
            </div>

            <h1 className="text-headline-md font-bold text-balance text-navy md:text-headline">
              {job.title}
            </h1>

            {/* Metadata Pills */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-tag border border-gold/40 bg-gold/15 px-3 py-1.5 text-label-sm font-bold tabular-nums text-gold-text">
                {formatSalary(job.salaryMin, job.salaryMax)}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-tag border border-border-subtle bg-surface-low px-3 py-1.5 text-label-sm font-medium text-ink-variant">
                <IconMapPin
                  size={15}
                  stroke={1.8}
                  className="shrink-0 text-ink-muted"
                  aria-hidden="true"
                />
                {job.location}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-tag border border-border-subtle bg-surface-low px-3 py-1.5 text-label-sm font-medium tabular-nums text-ink-variant">
                <IconBriefcase
                  size={15}
                  stroke={1.8}
                  className="shrink-0 text-ink-muted"
                  aria-hidden="true"
                />
                {job.experience}
              </span>
              {formattedDeadline && (
                <span className="inline-flex items-center gap-1.5 rounded-tag border border-border-subtle bg-surface-low px-3 py-1.5 text-label-sm font-medium tabular-nums text-ink-variant">
                  <IconCalendar
                    size={15}
                    stroke={1.8}
                    className="shrink-0 text-ink-muted"
                    aria-hidden="true"
                  />
                  Hạn nộp: {formattedDeadline}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Action buttons */}
        <div className="flex items-center gap-3 self-stretch sm:self-auto lg:shrink-0">
          <Link
            to={`/jobs/${job.id}/apply`}
            className={cn(
              buttonVariants({ variant: "accent", size: "md" }),
              "flex-1 font-bold sm:flex-initial",
            )}
          >
            Ứng tuyển ngay
          </Link>
          <button
            type="button"
            onClick={onShare}
            aria-label="Chia sẻ liên kết việc làm"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-default border border-border-subtle bg-surface text-ink-muted transition-colors hover:border-navy hover:text-navy"
          >
            <IconShare size={20} stroke={1.8} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
