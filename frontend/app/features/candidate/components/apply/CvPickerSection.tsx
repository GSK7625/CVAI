/**
 * @file CvPickerSection.tsx
 * @description Phần chọn hoặc tải lên CV ứng tuyển (FC-81a, P3-UC01, P3-UC05).
 * @architecture Double-bezel nesting, hỗ trợ chọn CV sẵn có hoặc tải trực tiếp file PDF.
 */

import type { ChangeEvent, RefObject } from "react";
import {
  IconCheck,
  IconCloudUpload,
  IconFileText,
  IconLoader2,
} from "@tabler/icons-react";
import type { CvResponse } from "../../types";
import { Skeleton } from "~/components/ui";
import { Button, buttonVariants } from "~/components/ui/Button";
import { cn } from "~/lib/cn";
import { CvPreviewButton } from "../cv-management/CvPreviewButton";

function formatUploadDate(raw: string): string {
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "Chưa rõ ngày";
  return parsed.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

interface CvPickerSectionProps {
  cvs: CvResponse[];
  selectedCvId: string;
  onSelectCv: (id: string) => void;
  isLoading: boolean;
  isUploadingInline: boolean;
  onUploadFile: (e: ChangeEvent<HTMLInputElement>) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
}

export function CvPickerSection({
  cvs,
  selectedCvId,
  onSelectCv,
  isLoading,
  isUploadingInline,
  onUploadFile,
  fileInputRef,
}: CvPickerSectionProps) {
  return (
    <section
      aria-labelledby="cv-picker-heading"
      className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <h2 id="cv-picker-heading" className="text-base font-bold text-navy">
            Chọn CV ứng tuyển
          </h2>
          <p className="text-xs text-ink-variant mt-0.5">
            Chọn một bản CV lưu trên hệ thống hoặc tải lên file PDF mới
          </p>
        </div>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="sr-only"
            aria-hidden="true"
            onChange={onUploadFile}
          />
          <Button
            variant="secondary"
            size="sm"
            className="min-h-10"
            disabled={isUploadingInline}
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploadingInline ? (
              <>
                <IconLoader2 size={15} className="animate-spin" aria-hidden="true" />
                <span>Đang tải lên...</span>
              </>
            ) : (
              <>
                <IconCloudUpload size={16} aria-hidden="true" />
                <span>Tải lên CV khác (.pdf)</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Danh sách CV */}
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full rounded-default" />
          <Skeleton className="h-16 w-full rounded-default" />
        </div>
      ) : cvs.length === 0 ? (
        /* Chưa có CV nào: Dropzone lớn */
        <div
          role="button"
          tabIndex={0}
          aria-label="Tải lên CV PDF"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className="flex flex-col items-center justify-center p-8 rounded-default border-2 border-dashed border-border-strong bg-surface-low hover:bg-surface hover:border-navy cursor-pointer transition-colors text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
        >
          <div className="w-12 h-12 rounded-default bg-navy/5 text-navy flex items-center justify-center mb-3">
            <IconCloudUpload size={24} stroke={1.5} aria-hidden="true" />
          </div>
          <h3 className="font-semibold text-sm text-navy">Bạn chưa có CV nào trong hồ sơ</h3>
          <p className="text-xs text-ink-variant mt-1 max-w-sm">
            Bấm để tải lên CV định dạng PDF (tối đa 5MB) để tiến hành ứng tuyển vị trí này.
          </p>
        </div>
      ) : (
        <div role="radiogroup" aria-label="Danh sách CV ứng tuyển" className="divide-y divide-border-subtle">
          {cvs.map((cv) => {
            const isSelected = selectedCvId === cv.id;
            return (
              <div
                key={cv.id}
                className={cn(
                  "flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3 py-3.5 rounded-default transition-colors",
                  isSelected ? "bg-navy/[0.04] ring-1 ring-navy/25" : "hover:bg-surface-low",
                )}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onSelectCv(cv.id)}
                  className="flex flex-1 items-center gap-3.5 min-w-0 text-left rounded-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
                >
                  <div
                    aria-hidden="true"
                    className={cn(
                      "w-5 h-5 rounded-full border shrink-0 flex items-center justify-center transition-colors",
                      isSelected ? "border-navy bg-navy text-white" : "border-navy/30 bg-surface",
                    )}
                  >
                    {isSelected && <IconCheck size={12} stroke={3} />}
                  </div>
                  <div
                    aria-hidden="true"
                    className={cn(
                      "w-10 h-10 rounded-default shrink-0 flex items-center justify-center transition-colors",
                      isSelected ? "bg-navy text-white" : "bg-navy/5 text-navy",
                    )}
                  >
                    <IconFileText size={20} stroke={1.5} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-navy truncate">
                        {cv.title || "Bản CV ứng tuyển"}
                      </h3>
                      {cv.isPrimary && (
                        <span className="shrink-0 px-2 py-0.5 rounded-full bg-gold/15 border border-gold/40 text-gold-text text-label-sm font-semibold">
                          CV chính
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted mt-0.5 truncate tabular-nums">
                      {cv.fileType ? cv.fileType.toUpperCase() : "PDF"}{" "}
                      <span aria-hidden="true">&middot;</span> Tải lên: {formatUploadDate(cv.uploadedAt)}
                    </p>
                  </div>
                </button>

                {cv.fileUrl && (
                  <CvPreviewButton
                    cvId={cv.id}
                    className={cn(
                      buttonVariants({ variant: "ghost", size: "sm" }),
                      "min-h-10 px-3 shrink-0 self-start sm:self-center",
                    )}
                  >
                    Xem trước CV
                  </CvPreviewButton>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
