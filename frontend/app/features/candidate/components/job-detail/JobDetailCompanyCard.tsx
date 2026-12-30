/**
 * @file JobDetailCompanyCard.tsx
 * @description Thẻ thông tin công ty tuyển dụng (quy mô, lĩnh vực, địa chỉ, xác thực).
 */

import { Link } from "react-router";
import {
  IconBuilding,
  IconUsers,
  IconMapPin,
  IconCheck,
  IconExternalLink,
} from "@tabler/icons-react";
import { CompanyLogo } from "~/components/shared/CompanyLogo";
import type { Job } from "../../types";

interface JobDetailCompanyCardProps {
  job: Job;
}

export function JobDetailCompanyCard({ job }: JobDetailCompanyCardProps) {
  return (
    <section className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface">
      <h2 className="mb-4 text-headline-md font-bold text-navy">
        Thông tin công ty
      </h2>

      <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
        <CompanyLogo src={job.companyLogo} name={job.company} size="md" />

        <div className="min-w-0 flex-1">
          <h3 className="truncate font-bold text-navy">{job.company}</h3>
          {job.verified && (
            <span className="mt-0.5 inline-flex items-center gap-1 text-label-sm font-medium text-success-text">
              <IconCheck size={14} stroke={2.5} aria-hidden="true" /> Đã xác thực
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3.5 text-body-sm">
        {job.companyIndustry && (
          <div className="flex items-start gap-2.5">
            <IconBuilding
              size={16}
              stroke={1.8}
              className="mt-0.5 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
            <div>
              <span className="text-label-sm text-ink-muted">Lĩnh vực: </span>
              <span className="font-medium text-navy">
                {job.companyIndustry}
              </span>
            </div>
          </div>
        )}

        {job.companySize && (
          <div className="flex items-start gap-2.5">
            <IconUsers
              size={16}
              stroke={1.8}
              className="mt-0.5 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
            <div>
              <span className="text-label-sm text-ink-muted">Quy mô: </span>
              <span className="font-medium tabular-nums text-navy">
                {job.companySize}
              </span>
            </div>
          </div>
        )}

        {(job.workAddress || job.location) && (
          <div className="flex items-start gap-2.5">
            <IconMapPin
              size={16}
              stroke={1.8}
              className="mt-0.5 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
            <div>
              <span className="text-label-sm text-ink-muted">Địa chỉ: </span>
              <span className="font-medium text-navy">
                {job.workAddress || job.location}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-6 border-t border-border-subtle pt-4">
        <Link
          to={`/jobs?q=${encodeURIComponent(job.company)}`}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-default border border-border-strong bg-surface px-4 py-2 text-label font-semibold text-navy transition-colors hover:border-navy hover:text-gold-text sm:min-h-10"
        >
          <span>Xem các việc làm khác</span>
          <IconExternalLink size={14} stroke={1.8} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
