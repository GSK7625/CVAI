/**
 * @file CandidateInfoSection.tsx
 * @description Phần hiển thị thông tin ứng viên đã xác thực từ tài khoản (FC-81a).
 * @architecture Double-bezel nesting, hiển thị họ tên, email, số điện thoại thật của ứng viên.
 */

import { Link } from "react-router";
import { IconCheck } from "@tabler/icons-react";
import { Skeleton } from "~/components/ui";

interface CandidateInfoSectionProps {
  fullName?: string;
  email?: string;
  phone?: string;
  isLoading?: boolean;
}

export function CandidateInfoSection({
  fullName,
  email,
  phone,
  isLoading,
}: CandidateInfoSectionProps) {
  return (
    <section
      aria-labelledby="candidate-info-heading"
      className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <h2 id="candidate-info-heading" className="text-base font-bold text-navy">
            Thông tin ứng viên
          </h2>
          <p className="text-xs text-ink-variant mt-0.5">
            Hồ sơ được liên kết trực tiếp với tài khoản của bạn
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1 text-xs font-semibold text-success-text">
            <IconCheck size={14} aria-hidden="true" />
            Đã xác thực
          </span>
          <Link
            to="/candidate/personal-info"
            className="text-xs font-semibold text-navy underline underline-offset-2 hover:text-gold-text transition-colors"
          >
            Cập nhật hồ sơ
          </Link>
        </div>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 sm:divide-x divide-border-subtle text-sm">
        <div className="space-y-1 sm:pr-4">
          <dt className="text-xs text-ink-muted">Họ và tên</dt>
          <dd className="font-semibold text-navy break-words">
            {isLoading ? (
              <Skeleton className="h-5 w-28 mt-0.5 rounded-md" />
            ) : fullName ? (
              fullName
            ) : (
              <span className="font-normal italic text-ink-muted">Chưa cập nhật</span>
            )}
          </dd>
        </div>

        <div className="space-y-1 pt-3 border-t border-border-subtle sm:pt-0 sm:border-t-0 sm:px-4">
          <dt className="text-xs text-ink-muted">Email liên hệ</dt>
          <dd className="font-semibold text-navy break-all">
            {isLoading ? (
              <Skeleton className="h-5 w-36 mt-0.5 rounded-md" />
            ) : email ? (
              email
            ) : (
              <span className="font-normal italic text-ink-muted">Chưa cập nhật</span>
            )}
          </dd>
        </div>

        <div className="space-y-1 pt-3 border-t border-border-subtle sm:pt-0 sm:border-t-0 sm:pl-4">
          <dt className="text-xs text-ink-muted">Số điện thoại</dt>
          <dd className="font-semibold text-navy tabular-nums">
            {isLoading ? (
              <Skeleton className="h-5 w-28 mt-0.5 rounded-md" />
            ) : phone ? (
              phone
            ) : (
              <span className="font-normal italic text-ink-muted">Chưa cập nhật</span>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}
