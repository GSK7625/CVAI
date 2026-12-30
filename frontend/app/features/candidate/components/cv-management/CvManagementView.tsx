/**
 * @file CvManagementView.tsx
 * @description Giao diện chính "Kho CV của tôi" (/candidate/cvs - FC-82).
 * - Bố cục Dạng Danh sách (List View) tinh gọn, thanh thoát, phong cách Midnight & Gold.
 * - Quản lý deletingCvId tập trung (Lift State Up) để chỉ có 1 thẻ mở banner xóa một lúc.
 * - Kết hợp các component tách biệt: CvCockpitSkeleton, CvMetricsDeck, CvInsightsAside.
 * Design: Anti-slop rules, zero em-dash, @tabler/icons-react.
 */

import { useState, useMemo } from "react";
import { Link } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import {
  IconFolderOpen,
  IconPlus,
  IconRefresh,
  IconCloudUpload,
  IconX,
  IconAlertCircle,
  IconCheck,
} from "@tabler/icons-react";
import { Button } from "~/components/ui/Button";
import { useCandidateCvs } from "../../hooks/useCandidateCvs";
import { CvCard } from "./CvCard";
import { CvUploadZone } from "./CvUploadZone";
import { CvCockpitSkeleton } from "./CvCockpitSkeleton";
import { CvMetricsDeck } from "./CvMetricsDeck";
import { CvInsightsAside } from "./CvInsightsAside";

// ── Rich Empty State ──────────────────────────────────────────────────────────

function EmptyStateNoCV({ onUploadClick }: { onUploadClick: () => void }) {
  return (
    <div className="rounded-default border border-border-subtle bg-surface p-8 sm:p-10 shadow-surface text-center space-y-6">
      <div className="max-w-md mx-auto space-y-3">
        <div className="w-14 h-14 rounded-default bg-navy/8 text-navy flex items-center justify-center mx-auto">
          <IconFolderOpen size={28} aria-hidden="true" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-navy tracking-tight text-balance">
          Kho hồ sơ của bạn đang trống
        </h2>
        <p className="text-sm text-ink-variant leading-relaxed">
          Tải lên bản CV cá nhân dạng PDF (tối đa 5MB) để hệ thống trích xuất dữ liệu và đối chiếu với các vị trí tuyển dụng.
        </p>
      </div>

      <Button variant="primary" size="md" onClick={onUploadClick}>
        <IconCloudUpload size={18} aria-hidden="true" />
        <span>Tải lên CV PDF</span>
      </Button>

      {/* Value props bullets */}
      <div className="pt-5 border-t border-border-subtle max-w-xl mx-auto flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <IconCheck size={14} className="text-success-text" aria-hidden="true" />
          Trích xuất kỹ năng &amp; đối chiếu JD
        </span>
        <span className="inline-flex items-center gap-1.5">
          <IconCheck size={14} className="text-success-text" aria-hidden="true" />
          Đồng bộ ứng tuyển 1-chạm
        </span>
        <span className="inline-flex items-center gap-1.5">
          <IconCheck size={14} className="text-success-text" aria-hidden="true" />
          Lưu trữ riêng tư &amp; bảo mật
        </span>
      </div>
    </div>
  );
}

// ── Main View ─────────────────────────────────────────────────────────────────

export function CvManagementView() {
  const { data: cvs = [], isLoading, isError, refetch, isFetching } = useCandidateCvs();
  const [showUpload, setShowUpload] = useState(false);
  const [deletingCvId, setDeletingCvId] = useState<string | null>(null);

  const primaryCv = cvs.find((cv) => cv.isPrimary);

  // Sort: primary first, then newest
  const sortedCvs = useMemo(
    () =>
      [...cvs].sort((a, b) => {
        if (a.isPrimary) return -1;
        if (b.isPrimary) return 1;
        return (Date.parse(b.uploadedAt) || 0) - (Date.parse(a.uploadedAt) || 0);
      }),
    [cvs],
  );

  if (isLoading) {
    return (
      <div className="w-full">
        <CvCockpitSkeleton />
      </div>
    );
  }

  return (
    <div className="w-full space-y-8">
      {/* ── Page Header ──────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-5 border-b border-navy/10 pb-6">
        <div className="space-y-1.5">
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-2 text-xs text-ink-muted mb-1.5">
              <li>
                <Link to="/" className="hover:text-navy transition-colors">
                  Trang chủ
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="font-semibold text-navy">
                Hồ sơ ứng tuyển
              </li>
            </ol>
          </nav>
          <h1 className="text-headline-md md:text-headline font-bold text-navy tracking-tight text-balance">
            CV của tôi
          </h1>
          <p className="text-sm text-ink-variant max-w-2xl leading-relaxed">
            Quản lý một CV PDF duy nhất để hệ thống trích xuất dữ liệu và đối chiếu với các vị trí tuyển dụng. Tải lên PDF mới sẽ thay thế CV hiện tại.
          </p>
        </div>

        {/* Action Buttons Deck */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            title="Làm mới dữ liệu"
            aria-label="Làm mới dữ liệu"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex h-10 w-10 items-center justify-center rounded-default border border-border-strong bg-surface text-ink-muted hover:text-navy hover:bg-surface-low transition-colors disabled:opacity-50"
          >
            <IconRefresh
              size={18}
              aria-hidden="true"
              className={isFetching ? "animate-spin" : ""}
            />
          </button>

          <Button
            variant="primary"
            size="md"
            onClick={() => setShowUpload((v) => !v)}
            aria-expanded={showUpload}
            aria-controls="cv-upload-drawer"
          >
            <IconPlus size={16} aria-hidden="true" />
            <span>{cvs.length === 0 ? "Tải lên CV PDF" : "Thay thế CV PDF"}</span>
          </Button>
        </div>
      </div>

      {/* ── Bento Metrics Deck ─────────────────────────────────────── */}
      <CvMetricsDeck cvs={cvs} primaryCv={primaryCv} />

      {/* ── Main Split Layout (8 / 4 Grid) ────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* ── Left Column: CV List & Management (8 cols) ──────────── */}
        <section aria-labelledby="cv-list-heading" className="lg:col-span-8 space-y-6">
          <h2 id="cv-list-heading" className="sr-only">
            Danh sách CV hiện hành
          </h2>

          {/* Smart Upload Zone Drawer */}
          <AnimatePresence initial={false}>
            {showUpload && (
              <motion.div
                key="cv-upload-drawer"
                id="cv-upload-drawer"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="rounded-default border border-gold/40 bg-surface p-5 shadow-surface space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-navy flex items-center gap-2">
                    <IconCloudUpload size={18} className="text-gold-text" aria-hidden="true" />
                    Tải lên hồ sơ CV mới
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowUpload(false)}
                    aria-label="Đóng khung tải lên CV"
                    title="Đóng khung tải lên CV"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-default text-ink-muted hover:text-navy hover:bg-surface-low transition-colors shrink-0"
                  >
                    <IconX size={18} aria-hidden="true" />
                  </button>
                </div>
                <CvUploadZone
                  onUploaded={() => {
                    setShowUpload(false);
                    refetch();
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* CV Items List (Lifted delete state) */}
          {isError ? (
            <div
              role="alert"
              className="rounded-default border border-danger/25 bg-danger/5 p-8 text-center space-y-3"
            >
              <IconAlertCircle size={32} className="text-danger mx-auto opacity-80" aria-hidden="true" />
              <p className="text-sm font-semibold text-danger">Không thể tải danh sách hồ sơ.</p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => refetch()}
                className="min-h-10 border-danger/40 text-danger hover:bg-danger hover:text-white"
              >
                <IconRefresh size={14} aria-hidden="true" />
                <span>Thử lại</span>
              </Button>
            </div>
          ) : cvs.length === 0 ? (
            <EmptyStateNoCV onUploadClick={() => setShowUpload(true)} />
          ) : (
            <div className="space-y-4">
              {sortedCvs.map((cv) => (
                <CvCard
                  key={cv.id}
                  cv={cv}
                  isDeleting={deletingCvId === cv.id}
                  onStartDelete={() => setDeletingCvId(cv.id)}
                  onCancelDelete={() => setDeletingCvId(null)}
                />
              ))}
            </div>
          )}
        </section>

        {/* ── Right Column: Insights & Career Hub (4 cols) ─────────── */}
        <CvInsightsAside />
      </div>
    </div>
  );
}
