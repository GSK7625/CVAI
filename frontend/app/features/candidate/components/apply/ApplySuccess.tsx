/**
 * @file ApplySuccess.tsx
 * @description Màn hình thông báo nộp hồ sơ thành công (FC-81a).
 * @architecture Double-bezel nesting, checkmark animation, nút điều hướng quản lý hồ sơ & tìm việc khác.
 */

import { Link } from "react-router";
import { motion } from "motion/react";
import { IconArrowRight, IconCircleCheck } from "@tabler/icons-react";
import { buttonVariants } from "~/components/ui/Button";
import { cn } from "~/lib/cn";

interface ApplySuccessProps {
  jobTitle: string;
  companyName: string;
}

export function ApplySuccess({ jobTitle, companyName }: ApplySuccessProps) {
  return (
    <div className="mx-auto max-w-2xl px-margin-mobile py-16 md:px-margin-desktop">
      <motion.section
        role="status"
        aria-live="polite"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        className="rounded-default border border-border-subtle bg-surface p-8 sm:p-12 shadow-surface text-center"
      >
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full border border-success/30 bg-success/10 text-success-text">
          <IconCircleCheck size={36} stroke={1.75} aria-hidden="true" />
        </div>
        <h1 className="text-headline-md md:text-headline font-bold text-navy tracking-tight text-balance">
          Hồ sơ của bạn đã được chuyển tới nhà tuyển dụng!
        </h1>
        <p className="mt-3 text-ink-variant text-sm max-w-md mx-auto leading-relaxed">
          Bạn đã ứng tuyển thành công vị trí <strong className="text-navy">{jobTitle}</strong> tại{" "}
          <strong className="text-navy">{companyName}</strong>. Nhà tuyển dụng sẽ xem xét và phản hồi trong thời gian sớm nhất.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/candidate/applications"
            className={cn(buttonVariants({ variant: "primary", size: "md" }), "w-full sm:w-auto")}
          >
            <span>Xem hồ sơ đã ứng tuyển</span>
            <IconArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link
            to="/jobs"
            className={cn(buttonVariants({ variant: "secondary", size: "md" }), "w-full sm:w-auto")}
          >
            Tiếp tục tìm việc
          </Link>
        </div>
      </motion.section>
    </div>
  );
}
