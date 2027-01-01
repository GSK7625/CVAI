/**
 * @file JobListItemRow.tsx
 * @description Card hiển thị một mục việc làm trong danh sách.
 * @architecture Pure presentation component (dumb UI).
 */

import { memo } from "react";
import { Link } from "react-router";
import { IconMapPin, IconClock, IconBriefcase } from "@tabler/icons-react";
import { Badge } from "~/components/ui/Badge";
import { CompanyLogo } from "~/components/shared/CompanyLogo";
import { formatSalary, timeAgo } from "~/utils";
import type { Job } from "../../types";

export interface JobListItemRowProps {
  job: Job;
}

export const JobListItemRow = memo(function JobListItemRow({ job }: JobListItemRowProps) {
  return (
    <article className="group relative rounded-default border border-border-subtle bg-surface p-5 shadow-surface transition-[border-color,box-shadow] duration-200 hover:border-navy hover:shadow-overlay">
      <div className="flex flex-col gap-4 sm:flex-row">
        {/* Company Logo / Fallback */}
        <CompanyLogo src={job.companyLogo} name={job.company} size="responsive" />

        {/* Info Column */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-col-reverse items-start justify-between gap-2 sm:flex-row sm:items-center">
            <h3 className="line-clamp-2 text-body-md font-semibold leading-snug text-balance text-navy sm:text-body-lg">
              <Link
                to={`/jobs/${job.id}`}
                className="rounded-tag transition-colors hover:text-gold-text group-hover:text-gold-text after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
              >
                {job.title}
              </Link>
            </h3>
            <div className="flex shrink-0 items-center gap-2">
              <Badge variant="gold" className="font-bold text-label tabular-nums">
                {formatSalary(job.salaryMin, job.salaryMax)}
              </Badge>
            </div>
          </div>

          <p className="mt-1 text-label font-medium uppercase tracking-wide text-ink-variant">
            {job.company}
          </p>

          {/* Badges */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge variant="neutral" className="gap-1">
              <IconMapPin size={13} stroke={1.8} className="text-ink-muted" aria-hidden="true" />
              {job.location}
            </Badge>

            {job.jobType && (
              <Badge variant="neutral" className="gap-1">
                <IconBriefcase size={13} stroke={1.8} className="text-ink-muted" aria-hidden="true" />
                {job.jobType}
              </Badge>
            )}

            <Badge variant="neutral">
              {job.experience}
            </Badge>

            {job.level && (
              <Badge variant="neutral">
                {job.level}
              </Badge>
            )}

            {job.hot && (
              <Badge variant="gold" className="font-bold">
                HOT
              </Badge>
            )}
          </div>

          {/* Footer of Card */}
          <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3 text-label-sm text-ink-muted">
            <span className="line-clamp-1">
              {job.categories.length > 0 ? job.categories.join(", ") : "Việc làm nổi bật"}
            </span>
            <span className="flex shrink-0 items-center gap-1 tabular-nums">
              <IconClock size={13} stroke={1.6} aria-hidden="true" />
              {timeAgo(job.postedAt)}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
});
