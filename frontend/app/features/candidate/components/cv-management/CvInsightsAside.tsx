/**
 * @file CvInsightsAside.tsx
 * @description Cột phụ bên phải trang Quản lý CV: Mẹo tối ưu hồ sơ, đối chiếu việc làm và bảo mật thông tin.
 */

import { Link } from "react-router";
import { IconSparkles, IconArrowRight, IconLock, IconSearch } from "@tabler/icons-react";
import { buttonVariants } from "~/components/ui/Button";
import { cn } from "~/lib/cn";

export function CvInsightsAside() {
  return (
    <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24 lg:self-start">
      <section className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-default bg-gold/15 flex items-center justify-center text-gold-text">
            <IconSparkles size={18} aria-hidden="true" />
          </div>
          <h2 className="text-sm font-bold text-navy">Mẹo tối ưu hồ sơ</h2>
        </div>
        <p className="text-xs text-ink-muted leading-relaxed">
          Những lưu ý quan trọng giúp hồ sơ của bạn nổi bật trước các nhà tuyển dụng:
        </p>

        <div className="space-y-3 pt-1">
          <div className="flex items-start gap-3 text-xs text-ink-variant leading-relaxed">
            <span className="w-5 h-5 rounded-full bg-navy/8 text-navy font-bold flex items-center justify-center shrink-0 text-label-sm tabular-nums">
              1
            </span>
            <div>
              <strong className="text-navy block">Dùng tệp PDF có thể bôi chọn chữ</strong>
              Tránh tải bản scan dạng ảnh để AI trích xuất chính xác kỹ năng, kinh nghiệm và học vấn.
            </div>
          </div>

          <div className="flex items-start gap-3 text-xs text-ink-variant leading-relaxed">
            <span className="w-5 h-5 rounded-full bg-navy/8 text-navy font-bold flex items-center justify-center shrink-0 text-label-sm tabular-nums">
              2
            </span>
            <div>
              <strong className="text-navy block">Đối chiếu với từng vị trí (JD)</strong>
              Mở chi tiết việc làm để xem điểm phù hợp, bằng chứng đối chiếu và kỹ năng CV chưa thể hiện.
            </div>
          </div>

          <div className="flex items-start gap-3 text-xs text-ink-variant leading-relaxed">
            <span className="w-5 h-5 rounded-full bg-navy/8 text-navy font-bold flex items-center justify-center shrink-0 text-label-sm tabular-nums">
              3
            </span>
            <div>
              <strong className="text-navy block">Cập nhật định kỳ</strong>
              Tải lên PDF mới để thay thế CV hiện tại khi bạn bổ sung dự án hoặc kinh nghiệm mới.
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-default border border-gold/40 bg-surface p-6 shadow-surface space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-default bg-navy text-white flex items-center justify-center shrink-0">
            <IconSearch size={17} aria-hidden="true" />
          </div>
          <h2 className="text-sm font-bold text-navy">Đối chiếu CV với việc làm</h2>
        </div>
        <p className="text-xs text-ink-variant leading-relaxed">
          Khám phá các vị trí đang tuyển dụng để AI tính điểm phù hợp và chỉ ra kỹ năng CV chưa thể hiện theo từng JD.
        </p>

        <Link
          to="/jobs"
          className={cn(buttonVariants({ variant: "primary", size: "md" }), "w-full justify-between")}
        >
          <span>Tìm việc phù hợp</span>
          <IconArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>

      <section className="rounded-default border border-border-subtle bg-surface-low p-5 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-navy">
          <IconLock size={15} className="text-ink-muted" aria-hidden="true" />
          <span>Bảo mật thông tin</span>
        </div>
        <p className="text-label-sm text-ink-muted leading-relaxed">
          Hồ sơ của bạn được lưu trữ an toàn. Chỉ những nhà tuyển dụng của các vị trí việc làm bạn chủ động ứng tuyển mới có quyền xem thông tin liên hệ.
        </p>
      </section>
    </aside>
  );
}
