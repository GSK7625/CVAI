/**
 * @file CvCard.tsx
 * @description Thẻ hiển thị CV trong Kho hồ sơ ứng viên (FC-82).
 * - Bố cục Dạng Danh sách (List View) tinh xảo, sạch sẽ, phong cách Midnight & Gold.
 * - Tactile Document Preview: Thumbnail mô phỏng tài liệu trực quan kèm badge PDF.
 * - Huy hiệu CV chính mạ vàng hổ phách nổi bật.
 * - Tách RenameInput & DeleteConfirmBanner ra component riêng.
 * - State xóa được nâng lên View (Lift State Up) để tránh hiển thị nhiều banner cùng lúc.
 * Design: Anti-slop rules, zero em-dash, @tabler/icons-react.
 */

import { useState } from "react";
import { Link } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import {
  IconFileTypePdf,
  IconStar,
  IconTrash,
  IconPencil,
  IconCloudDownload,
  IconSearch,
  IconLoader2,
} from "@tabler/icons-react";
import { buttonVariants } from "~/components/ui/Button";
import { cn } from "~/lib/cn";
import { CvPreviewButton } from "./CvPreviewButton";
import { RenameInput } from "./RenameInput";
import { DeleteConfirmBanner } from "./DeleteConfirmBanner";
import type { CvResponse } from "../../types";

interface CvCardProps {
  cv: CvResponse;
  isDeleting?: boolean;
  onStartDelete?: () => void;
  onCancelDelete?: () => void;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatUploadDate(raw: string): string {
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "Chưa rõ ngày";
  return parsed.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function PrimaryBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-label-sm font-bold bg-gold/15 text-gold-text border border-gold/40">
      <IconStar size={12} className="fill-gold-text text-gold-text" aria-hidden="true" />
      CV chính
    </span>
  );
}

// ── Mini Tactile Document Preview ─────────────────────────────────────────────

function DocumentThumbnail({ isPrimary }: { isPrimary: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative w-14 h-18 sm:w-16 sm:h-20 rounded-default flex flex-col justify-between p-2 shrink-0 select-none overflow-hidden bg-surface border",
        isPrimary ? "border-gold/50" : "border-border-strong",
      )}
    >
      {/* Top document lines simulation */}
      <div className="space-y-1">
        <div className="flex items-center gap-1">
          <div
            className={cn(
              "w-3 h-3 rounded-full",
              isPrimary ? "bg-gold/40" : "bg-navy/20",
            )}
          />
          <div
            className={cn(
              "h-1.5 rounded-full flex-1",
              isPrimary ? "bg-gold/30" : "bg-navy/15",
            )}
          />
        </div>
        <div className="h-1 w-4/5 rounded-full bg-border-strong" />
        <div className="h-1 w-full rounded-full bg-border-strong/70" />
        <div className="h-1 w-3/5 rounded-full bg-border-strong/50" />
      </div>

      {/* Bottom corner PDF icon badge */}
      <div className="flex items-center justify-between pt-1 border-t border-border-subtle">
        <span className="text-label-sm font-bold tracking-wider text-danger uppercase">
          PDF
        </span>
        <IconFileTypePdf size={14} className="text-danger opacity-80" />
      </div>

      {/* Primary indicator ribbon corner */}
      {isPrimary && (
        <div className="absolute top-0 right-0 w-4 h-4 bg-gold flex items-center justify-center rounded-bl-md">
          <IconStar size={9} className="text-navy fill-navy" />
        </div>
      )}
    </div>
  );
}

// ── Main Card (List View Only) ────────────────────────────────────────────────

export function CvCard({
  cv,
  isDeleting = false,
  onStartDelete,
  onCancelDelete,
}: CvCardProps) {
  const [isRenaming, setIsRenaming] = useState(false);

  const fileSizeKb = cv.fileSizeBytes ? Math.round(cv.fileSizeBytes / 1024) : null;
  const displayTitle = cv.title || "CV chưa đặt tên";
  const uploadDate = formatUploadDate(cv.uploadedAt);

  return (
    <article
      className={cn(
        "group rounded-default border bg-surface p-5 shadow-surface space-y-4 transition-colors duration-200",
        cv.isPrimary ? "border-gold/50" : "border-border-subtle hover:border-border-strong",
      )}
    >
      {/* Main Header / Info row */}
      <div className="flex items-start gap-4">
        {/* Document visual thumbnail */}
        <DocumentThumbnail isPrimary={cv.isPrimary} />

        {/* Info Details */}
        <div className="flex-1 min-w-0 space-y-2">
          {/* Title & Rename */}
          {isRenaming ? (
            <RenameInput
              initial={displayTitle}
              cvId={cv.id}
              onDone={() => setIsRenaming(false)}
            />
          ) : (
            <div className="flex items-center gap-1 min-w-0">
              <h3 className="text-base font-bold text-navy truncate leading-snug">
                {displayTitle}
              </h3>
              <button
                type="button"
                title="Đổi tên hồ sơ"
                aria-label="Đổi tên hồ sơ"
                onClick={() => setIsRenaming(true)}
                className="inline-flex h-10 w-10 items-center justify-center shrink-0 rounded-default text-ink-muted hover:text-navy hover:bg-surface-low transition-colors"
              >
                <IconPencil size={16} aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Meta tags */}
          <div className="flex flex-wrap items-center gap-y-1 gap-x-2 text-xs text-ink-muted tabular-nums">
            <span>Đã tải lên: {uploadDate}</span>
            {fileSizeKb !== null && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span>{fileSizeKb} KB</span>
              </>
            )}
          </div>

          {/* Primary badge */}
          {cv.isPrimary && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <PrimaryBadge />
            </div>
          )}
        </div>

        {/* Quick tool icons */}
        <div className="shrink-0 flex items-center gap-1">
          {cv.fileUrl && (
            <CvPreviewButton
              cvId={cv.id}
              className="inline-flex h-10 w-10 items-center justify-center rounded-default text-ink-muted hover:text-navy hover:bg-surface-low transition-colors disabled:opacity-60"
              loadingContent={
                <IconLoader2 size={18} className="animate-spin" aria-hidden="true" />
              }
            >
              <IconCloudDownload size={18} aria-hidden="true" />
            </CvPreviewButton>
          )}
          <button
            type="button"
            title={isDeleting ? "Hủy xóa hồ sơ" : "Xóa hồ sơ"}
            aria-label={isDeleting ? "Hủy xóa hồ sơ" : "Xóa hồ sơ"}
            aria-expanded={isDeleting}
            onClick={isDeleting ? onCancelDelete : onStartDelete}
            className={cn(
              "inline-flex h-10 w-10 items-center justify-center rounded-default transition-colors",
              isDeleting
                ? "bg-danger/15 text-danger"
                : "text-ink-muted hover:text-danger hover:bg-danger/8",
            )}
          >
            <IconTrash size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Delete Confirmation Alert (Lifted state) */}
      <AnimatePresence initial={false}>
        {isDeleting && (
          <motion.div
            key="delete-confirm"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            <DeleteConfirmBanner
              cvId={cv.id}
              title={displayTitle}
              onCancel={onCancelDelete || (() => {})}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Action Button Bar */}
      <div className="pt-3 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/jobs"
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "min-h-10")}
          >
            <IconSearch size={15} className="text-gold-text" aria-hidden="true" />
            <span>So khớp với việc làm</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
