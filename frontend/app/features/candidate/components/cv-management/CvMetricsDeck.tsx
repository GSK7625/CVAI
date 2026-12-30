/**
 * @file CvMetricsDeck.tsx
 * @description Hàng 3 thẻ Bento Metrics Deck (Tổng số CV, CV chính, Điểm đánh giá chất lượng).
 * Design: Midnight & Gold, @tabler/icons-react.
 */

import { IconFileText, IconStar, IconChartBar } from "@tabler/icons-react";
import type { CvResponse } from "../../types";

interface CvMetricsDeckProps {
  cvs: CvResponse[];
  primaryCv?: CvResponse;
}

export function CvMetricsDeck({ cvs, primaryCv }: CvMetricsDeckProps) {
  return (
    <section aria-labelledby="cv-metrics-heading">
      <h2 id="cv-metrics-heading" className="sr-only">
        Tổng quan hồ sơ CV
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Metric 1: Tổng số CV */}
        <div className="p-5 rounded-default border border-border-subtle bg-surface shadow-surface space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted">Tổng số hồ sơ</span>
            <div className="w-8 h-8 rounded-default bg-navy/5 flex items-center justify-center text-navy">
              <IconFileText size={18} aria-hidden="true" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-navy tabular-nums">{cvs.length}</span>
              <span className="text-xs font-semibold text-ink-muted">bản CV đã lưu</span>
            </div>
            <p className="mt-2 text-label-sm text-ink-muted">
              Mỗi ứng viên sử dụng 1 CV PDF hiện hành
            </p>
          </div>
          <p className="text-label-sm text-ink-muted">Tối đa 5MB / file PDF</p>
        </div>

        {/* Metric 2: CV chính */}
        <div className="p-5 rounded-default border border-border-subtle bg-surface shadow-surface space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted">CV chính ứng tuyển</span>
            <div className="w-8 h-8 rounded-default bg-gold/15 flex items-center justify-center text-gold-text">
              <IconStar size={18} className="fill-gold-text" aria-hidden="true" />
            </div>
          </div>
          <div>
            <p className="text-sm font-bold text-navy truncate" title={primaryCv?.title || "Chưa có CV"}>
              {primaryCv ? primaryCv.title || "CV chính thức" : "Chưa có CV"}
            </p>
            <div className="mt-2 flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${primaryCv ? "bg-success" : "bg-warning"}`} aria-hidden="true" />
              <span className="text-label-sm font-medium text-ink-variant">
                {primaryCv ? "Sẵn sàng nộp đơn 1-chạm" : "Tải lên CV PDF để bắt đầu"}
              </span>
            </div>
          </div>
          <p className="text-label-sm text-ink-muted">Tự động dùng khi đối chiếu với JD</p>
        </div>

        {/* Metric 3: Đối chiếu AI theo JD */}
        <div className="p-5 rounded-default border border-border-subtle bg-surface shadow-surface space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted">Đối chiếu AI theo JD</span>
            <div className="w-8 h-8 rounded-default bg-navy/5 flex items-center justify-center text-navy">
              <IconChartBar size={18} aria-hidden="true" />
            </div>
          </div>
          <div>
            <p className="text-sm font-bold text-navy">Trích xuất &amp; so khớp tự động</p>
            <p className="mt-2 text-label-sm text-ink-muted leading-tight">
              Đối chiếu kỹ năng trong CV với yêu cầu từng tin tuyển dụng
            </p>
          </div>
          <p className="text-label-sm text-ink-muted">Hiển thị bằng chứng khớp và kỹ năng còn thiếu</p>
        </div>
      </div>
    </section>
  );
}
