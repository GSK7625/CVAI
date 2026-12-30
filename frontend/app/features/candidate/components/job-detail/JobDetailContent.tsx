/**
 * @file JobDetailContent.tsx
 * @description Hiển thị chi tiết mô tả công việc, yêu cầu ứng viên và quyền lợi.
 * @architecture Safe rendering (tránh XSS, hỗ trợ whitespace-pre-line và structured list).
 */

import {
  IconFileDescription,
  IconCircleCheck,
  IconGift,
} from "@tabler/icons-react";
import type { Job } from "../../types";

interface JobDetailContentProps {
  job: Job;
}

export function JobDetailContent({ job }: JobDetailContentProps) {
  return (
    <div className="flex flex-col gap-6">
      {/* Mô tả công việc */}
      {job.description && (
        <section className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface">
          <div className="mb-4 flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-default bg-navy/5 text-navy">
              <IconFileDescription
                size={18}
                stroke={1.8}
                aria-hidden="true"
              />
            </div>
            <h2 className="text-headline-md font-bold text-navy">
              Mô tả công việc
            </h2>
          </div>
          <div className="max-w-[70ch] whitespace-pre-line text-body leading-relaxed text-ink">
            {job.description}
          </div>
        </section>
      )}

      {/* Yêu cầu ứng viên */}
      {(job.requirementsText ||
        (job.requirements && job.requirements.length > 0)) && (
        <section className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface">
          <div className="mb-4 flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-default bg-success/10 text-success-text">
              <IconCircleCheck size={18} stroke={1.8} aria-hidden="true" />
            </div>
            <h2 className="text-headline-md font-bold text-navy">
              Yêu cầu ứng viên
            </h2>
          </div>

          {job.requirements && job.requirements.length > 0 ? (
            <ul className="flex max-w-[70ch] flex-col gap-2.5">
              {job.requirements.map((req, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-body text-ink"
                >
                  <span
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-navy"
                    aria-hidden="true"
                  />
                  <span>{req}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="max-w-[70ch] whitespace-pre-line text-body leading-relaxed text-ink">
              {job.requirementsText}
            </div>
          )}
        </section>
      )}

      {/* Quyền lợi được hưởng */}
      {(job.benefitsText || (job.benefits && job.benefits.length > 0)) && (
        <section className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface">
          <div className="mb-4 flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-default bg-gold/15 text-gold-text">
              <IconGift size={18} stroke={1.8} aria-hidden="true" />
            </div>
            <h2 className="text-headline-md font-bold text-navy">
              Quyền lợi được hưởng
            </h2>
          </div>

          {job.benefits && job.benefits.length > 0 ? (
            <ul className="flex max-w-[70ch] flex-col gap-2.5">
              {job.benefits.map((ben, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-body text-ink"
                >
                  <span
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold"
                    aria-hidden="true"
                  />
                  <span>{ben}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="max-w-[70ch] whitespace-pre-line text-body leading-relaxed text-ink">
              {job.benefitsText}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
