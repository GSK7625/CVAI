import { memo } from "react";
import { Link } from "react-router";
import { formatSalary } from "~/utils";
import type { Job } from "~/features/candidate/types";
import { cn } from "~/lib/cn";

export interface JobCardProps {
  job: Job;
  className?: string;
}

export const JobCard = memo(function JobCard({
  job,
  className,
}: JobCardProps) {
  return (
    <article
      className={cn(
        "group relative min-h-[116px] w-full rounded-default border border-border-subtle bg-surface shadow-surface transition-[border-color,box-shadow] duration-200 hover:border-gold/60 hover:shadow-md",
        className,
      )}
    >
      <Link
        to={`/jobs/${job.id}`}
        className="flex h-full w-full items-center gap-3 rounded-default p-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      >
        {/* Company Logo Avatar */}
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-default border border-border-subtle bg-surface-low p-1">
          {job.companyLogo ? (
            <img
              src={job.companyLogo}
              alt={job.company}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="text-base font-bold text-navy">
              {job.company.charAt(0).toUpperCase()}
            </span>
          )}
        </div>

        {/* Content */}
        <div className="flex h-full min-w-0 flex-grow flex-col justify-between gap-2 py-0.5">
          <div className="min-w-0">
            {(job.hot || (job.salaryMin && job.salaryMin >= 20)) && (
              <div className="flex min-h-[20px] flex-wrap items-center gap-1.5">
                {job.hot && (
                  <span className="rounded-tag bg-danger/10 px-1.5 py-0.5 text-label-sm font-bold text-danger">
                    HOT
                  </span>
                )}
                {job.salaryMin && job.salaryMin >= 20 ? (
                  <span className="rounded-tag bg-success/10 px-1.5 py-0.5 text-label-sm font-bold text-success-text">
                    TOP
                  </span>
                ) : null}
              </div>
            )}

            <h3 className="mt-0.5 line-clamp-1 text-label font-semibold text-navy transition-colors group-hover:text-gold-text">
              {job.title}
            </h3>

            <p className="line-clamp-1 text-label-sm font-normal text-ink-muted">
              {job.company}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-tag bg-surface-low px-2 py-0.5 text-label-sm font-semibold tabular-nums text-ink">
              {formatSalary(job.salaryMin, job.salaryMax)}
            </span>
            <span className="rounded-tag bg-surface-low px-2 py-0.5 text-label-sm font-medium text-ink-muted">
              {job.location}
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
});
