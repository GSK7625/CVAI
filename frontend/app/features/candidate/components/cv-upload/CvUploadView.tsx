/**
 * @file CvUploadView.tsx
 * @description Giao diện trang Tải CV lên (/cv/upload).
 * - Tập trung tối đa vào trải nghiệm tải file CV dạng PDF (≤ 5MB).
 * - Không hiển thị danh sách hồ sơ CV tại trang này (danh sách được quản lý tại /candidate/cvs).
 * - Tái sử dụng CvUploadZone, CvInsightsAside và tuân thủ thiết kế Midnight & Gold.
 */

import { useState } from "react";
import { Link } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import {
  IconCloudUpload,
  IconFolderOpen,
  IconSparkles,
  IconShieldCheck,
  IconCheck,
  IconLogin,
  IconUserPlus,
  IconFileText,
  IconCircleCheck,
  IconArrowRight,
  IconInfoCircle,
} from "@tabler/icons-react";
import { buttonVariants } from "~/components/ui/Button";
import { cn } from "~/lib/cn";
import { useAuthStore } from "~/stores/useAuthStore";
import { CvUploadZone } from "../cv-management/CvUploadZone";
import { CvInsightsAside } from "../cv-management/CvInsightsAside";
import type { CvResponse } from "../../types";

export function CvUploadView() {
  const user = useAuthStore((s) => s.user);
  const isAuthenticatedCandidate = !!user && user.role === "candidate";

  const [lastUploadedCv, setLastUploadedCv] = useState<CvResponse | null>(null);

  const handleUploadSuccess = (uploaded?: CvResponse) => {
    if (uploaded) {
      setLastUploadedCv(uploaded);
    }
  };

  return (
    <div className="container-page mx-auto px-margin-mobile py-8 md:px-margin-desktop space-y-6">
      {/* ── Page Header ─────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 border-b border-navy/10 pb-5">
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
                Tải CV lên
              </li>
            </ol>
          </nav>
          <h1 className="text-headline-md md:text-headline font-bold text-navy tracking-tight text-balance">
            Tải CV lên hệ thống FutureCV
          </h1>
          <p className="text-sm text-ink-variant max-w-2xl leading-relaxed">
            Tải lên bản CV cá nhân dạng PDF (tối đa 5MB). Khi tải lên tệp mới, CV hiện tại sẽ được thay thế để đảm bảo dùng một CV thống nhất khi đối chiếu việc làm.
          </p>
        </div>

        {/* Action Buttons Deck */}
        {isAuthenticatedCandidate && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/candidate/cvs"
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              <IconFolderOpen size={17} aria-hidden="true" />
              <span>Quản lý Kho CV</span>
            </Link>
          </div>
        )}
      </div>

      {/* ── Auth / Role Notice Banner ────────────────────────────── */}
      {!user ? (
        <div className="rounded-default border border-gold/40 bg-surface p-4 shadow-surface flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-default bg-gold text-navy">
              <IconSparkles size={18} aria-hidden="true" />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-navy">
                Đăng nhập tài khoản ứng viên để lưu CV
              </h2>
              <p className="text-xs text-ink-variant leading-relaxed max-w-2xl">
                Tệp PDF của bạn sẽ được lưu riêng tư vào Kho CV để AI trích xuất kỹ năng và đối chiếu theo từng vị trí tuyển dụng.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={`/login?returnTo=${encodeURIComponent("/cv/upload")}`}
              className={cn(buttonVariants({ variant: "primary", size: "sm" }), "min-h-10")}
            >
              <IconLogin size={15} aria-hidden="true" />
              <span>Đăng nhập</span>
            </Link>
            <Link
              to="/register"
              className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "min-h-10")}
            >
              <IconUserPlus size={15} aria-hidden="true" />
              <span>Đăng ký</span>
            </Link>
          </div>
        </div>
      ) : user.role !== "candidate" ? (
        <div
          role="status"
          className="rounded-default border border-border-strong bg-surface-low p-4 flex items-start gap-3"
        >
          <IconInfoCircle size={18} className="text-navy shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-navy">
              Tài khoản hiện tại không phải vai trò Ứng viên
            </h2>
            <p className="text-xs text-ink-variant leading-relaxed">
              Tính năng tải lên CV chỉ dành cho tài khoản Ứng viên. Vui lòng chuyển sang tài khoản ứng viên để tiếp tục.
            </p>
          </div>
        </div>
      ) : null}

      {/* ── Main Split Layout (8 / 4 Grid) ────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* ── Left Column: Upload Hero & Guidance (8 cols) ────────── */}
        <div className="lg:col-span-8 space-y-6">
          {/* Success Banner when a CV was uploaded */}
          <AnimatePresence initial={false}>
            {lastUploadedCv && (
              <motion.div
                key="upload-success"
                role="status"
                aria-live="polite"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="rounded-default border border-success/30 bg-success/8 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-default bg-success text-white flex items-center justify-center shrink-0">
                    <IconCircleCheck size={22} aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-navy">
                      Tải lên thành công: {lastUploadedCv.title || "Bản CV mới"}
                    </h2>
                    <p className="text-xs text-ink-variant mt-0.5">
                      Hồ sơ đã được lưu trữ an toàn trong Kho CV của bạn.
                    </p>
                  </div>
                </div>
                <Link
                  to="/candidate/cvs"
                  className={cn(
                    buttonVariants({ variant: "primary", size: "sm" }),
                    "min-h-10 shrink-0",
                  )}
                >
                  <span>Xem trong Kho CV</span>
                  <IconArrowRight size={14} aria-hidden="true" />
                </Link>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Upload Box (flat on canvas so dashed dropzone is not nested inside a card) */}
          <section aria-labelledby="upload-box-heading" className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-default bg-navy text-white flex items-center justify-center shrink-0">
                  <IconCloudUpload size={22} aria-hidden="true" />
                </div>
                <div>
                  <h2 id="upload-box-heading" className="text-base font-bold text-navy">
                    Chọn hoặc kéo thả file CV của bạn
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Hệ thống tự động trích xuất cấu trúc và kỹ năng từ tệp PDF
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-navy/5 text-navy text-label-sm font-semibold tabular-nums">
                  <IconFileText size={13} aria-hidden="true" />
                  PDF tối đa 5MB
                </span>
              </div>
            </div>

            {/* Reused Dropzone Component */}
            <CvUploadZone onUploaded={handleUploadSuccess} />

            {/* 3 MVP Value Points (flat, no nested card wrappers) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-border-subtle">
              <div className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-default bg-success/15 text-success-text flex items-center justify-center shrink-0 mt-0.5">
                  <IconCheck size={14} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-navy">Trích xuất tức thì</h3>
                  <p className="text-label-sm text-ink-muted mt-0.5">
                    Đọc kỹ năng, kinh nghiệm và học vấn từ tệp PDF
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-default bg-gold/15 text-gold-text flex items-center justify-center shrink-0 mt-0.5">
                  <IconSparkles size={14} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-navy">Đối chiếu theo từng JD</h3>
                  <p className="text-label-sm text-ink-muted mt-0.5">
                    Xem mức độ phù hợp và kỹ năng CV chưa thể hiện
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-default bg-navy/10 text-navy flex items-center justify-center shrink-0 mt-0.5">
                  <IconShieldCheck size={14} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-navy">Ứng tuyển 1-chạm</h3>
                  <p className="text-label-sm text-ink-muted mt-0.5">
                    Lưu vào Kho CV và dùng ngay khi nộp hồ sơ
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Technical PDF Specifications Card */}
          <section
            aria-labelledby="cv-specs-heading"
            className="rounded-default border border-border-subtle bg-surface p-5 sm:p-6 shadow-surface space-y-4"
          >
            <div className="flex items-center gap-2">
              <IconInfoCircle size={18} className="text-navy shrink-0" aria-hidden="true" />
              <h2 id="cv-specs-heading" className="text-sm font-bold text-navy">
                Quy chuẩn tệp PDF được hỗ trợ
              </h2>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 sm:divide-x divide-border-subtle text-xs">
              <div className="space-y-1 sm:pr-4">
                <dt className="font-semibold text-navy">Giới hạn tệp</dt>
                <dd className="text-label-sm text-ink-muted leading-relaxed tabular-nums">
                  Định dạng PDF, tối đa 5 MB, tối đa 50 trang và 30.000 ký tự.
                </dd>
              </div>
              <div className="space-y-1 pt-4 border-t border-border-subtle sm:pt-0 sm:border-t-0 sm:px-4">
                <dt className="font-semibold text-navy">Một CV hiện hành</dt>
                <dd className="text-label-sm text-ink-muted leading-relaxed">
                  Tải tệp mới sẽ thay thế CV cũ để thống nhất khi đối chiếu JD.
                </dd>
              </div>
              <div className="space-y-1 pt-4 border-t border-border-subtle sm:pt-0 sm:border-t-0 sm:pl-4">
                <dt className="font-semibold text-navy">Quyền truy cập riêng tư</dt>
                <dd className="text-label-sm text-ink-muted leading-relaxed">
                  Chỉ nhà tuyển dụng của vị trí bạn chủ động ứng tuyển mới xem được CV.
                </dd>
              </div>
            </dl>
          </section>
        </div>

        {/* ── Right Column: Reused Insights & Tips Sidebar (4 cols) ─ */}
        <CvInsightsAside />
      </div>
    </div>
  );
}
