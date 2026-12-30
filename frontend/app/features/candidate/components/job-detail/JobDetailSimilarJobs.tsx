/**
 * @file JobDetailSimilarJobs.tsx
 * @description Danh sách gợi ý việc làm tương tự theo ngành nghề (CategoryId).
 */

import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { IconMapPin, IconSparkles } from "@tabler/icons-react";
import { jobService } from "../../services/jobService";
import { candidateQueryKeys } from "../../queries/candidateQueryKeys";
import { Badge } from "~/components/ui/Badge";
import { formatSalary } from "~/utils";

interface JobDetailSimilarJobsProps {
  jobId: string;
  categoryId?: string;
}

export function JobDetailSimilarJobs({
  jobId,
  categoryId,
}: JobDetailSimilarJobsProps) {
  const { data: similarJobs, isLoading } = useQuery({
    queryKey: candidateQueryKeys.jobs.similar(jobId, categoryId),
    queryFn: ({ signal }) => jobService().similar(jobId, categoryId, signal),
  });

  if (isLoading) {
    return (
      <section className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface">
        <h2 className="mb-4 text-headline-md font-bold text-navy">
          Việc làm tương tự
        </h2>
        <div className="flex flex-col gap-3">
          <div className="h-16 rounded-default bg-surface-low animate-pulse" />
          <div className="h-16 rounded-default bg-surface-low animate-pulse" />
        </div>
      </section>
    );
  }

  if (!similarJobs || similarJobs.length === 0) {
    return null;
  }

  return (
    <section className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface">
      <div className="mb-4 flex items-center gap-2">
        <IconSparkles
          size={18}
          stroke={1.8}
          className="shrink-0 text-gold"
          aria-hidden="true"
        />
        <h2 className="text-headline-md font-bold text-navy">
          Việc làm tương tự
        </h2>
      </div>

      <div className="divide-y divide-border-subtle">
        {similarJobs.map((item) => (
          <article
            key={item.id}
            className="group relative -mx-2 rounded-default px-2 py-3.5 transition-colors first:pt-1 last:pb-1 hover:bg-surface-low"
          >
            <h3 className="line-clamp-1 font-semibold text-navy transition-colors group-hover:text-gold-text">
              <Link
                to={`/jobs/${item.id}`}
                className="rounded-tag after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
              >
                {item.title}
              </Link>
            </h3>
            <p className="mt-1 line-clamp-1 text-label-sm font-medium uppercase tracking-wider text-ink-muted">
              {item.company}
            </p>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <Badge variant="gold" className="text-label-sm font-bold tabular-nums">
                {formatSalary(item.salaryMin, item.salaryMax)}
              </Badge>
              <span className="flex items-center gap-1 truncate text-label-sm text-ink-muted">
                <IconMapPin
                  size={13}
                  stroke={1.6}
                  className="shrink-0"
                  aria-hidden="true"
                />
                {item.location}
              </span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
