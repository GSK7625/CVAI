/**
 * @file CvInsightsAside.tsx
 * @description Cột phụ bên phải trang Quản lý CV: Mẹo tối ưu hồ sơ, đối chiếu việc làm và bảo mật thông tin.
 */

import { Link } from "react-router";
import { IconSparkles, IconArrowRight, IconLock, IconSearch } from "@tabler/icons-react";

export function CvInsightsAside() {
  return (
    <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-8">
      <section className="rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gold/15 flex items-center justify-center text-gold">
            <IconSparkles size={18} />
          </div>
          <h2 className="text-sm font-bold text-navy">Mẹo tối ưu hồ sơ</h2>
        </div>
        <p className="text-xs text-ink-muted leading-relaxed">
          Những lưu ý quan trọng giúp hồ sơ của bạn nổi bật trước các nhà tuyển dụng:
        </p>

        <div className="space-y-3 pt-1">
          <div className="flex items-start gap-3 text-xs text-ink-variant leading-relaxed">
            <span className="w-5 h-5 rounded-full bg-navy/8 text-navy font-bold flex items-center justify-center shrink-0 text-label-sm">
              1
            </span>
            <div>
              <strong className="text-navy block">Dùng tệp PDF có thể bôi chọn chữ</strong>
              Tránh tải bản scan dạng ảnh để AI trích xuất chính xác kỹ năng, kinh nghiệm và học vấn.
            </div>
          </div>

          <div className="flex items-start gap-3 text-xs text-ink-variant leading-relaxed">
            <span className="w-5 h-5 rounded-full bg-navy/8 text-navy font-bold flex items-center justify-center shrink-0 text-label-sm">
              2
            </span>
            <div>
              <strong className="text-navy block">Đối chiếu với từng vị trí (JD)</strong>
              Mở chi tiết việc làm để xem điểm phù hợp, bằng chứng đối chiếu và kỹ năng CV chưa thể hiện.
            </div>
          </div>

          <div className="flex items-start gap-3 text-xs text-ink-variant leading-relaxed">
            <span className="w-5 h-5 rounded-full bg-navy/8 text-navy font-bold flex items-center justify-center shrink-0 text-label-sm">
              3
            </span>
            <div>
              <strong className="text-navy block">Cập nhật định kỳ</strong>
              Tải lên PDF mới để thay thế CV hiện tại khi bạn bổ sung dự án hoặc kinh nghiệm mới.
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-gold/30 bg-gradient-to-br from-gold/10 via-surface to-navy/5 p-6 shadow-xs space-y-4">
        <div className="space-y-2">
          <div className="w-10 h-10 rounded-xl bg-navy text-white flex items-center justify-center shadow-xs">
            <IconSearch size={20} />
          </div>
          <h2 className="text-base font-bold text-navy">Đối chiếu CV với việc làm</h2>
          <p className="text-xs text-ink-variant leading-relaxed">
            Khám phá các vị trí đang tuyển dụng để AI tính điểm phù hợp và chỉ ra kỹ năng CV chưa thể hiện theo từng JD.
          </p>
        </div>

        <Link
          to="/jobs"
          className="inline-flex items-center justify-between w-full px-4 py-2.5 rounded-xl bg-navy text-white text-xs font-bold hover:bg-navy-secondary transition-colors active:scale-[0.98] shadow-xs"
        >
          <span>Tìm việc phù hợp</span>
          <IconArrowRight size={16} />
        </Link>
      </section>

      <section className="rounded-2xl border border-border-subtle bg-surface-low p-5 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-navy">
          <IconLock size={15} className="text-ink-muted" />
          <span>Bảo mật thông tin</span>
        </div>
        <p className="text-label-sm text-ink-muted leading-relaxed">
          Hồ sơ của bạn được lưu trữ an toàn. Chỉ những nhà tuyển dụng của các vị trí việc làm bạn chủ động ứng tuyển mới có quyền xem thông tin liên hệ.
        </p>
      </section>
    </aside>
  );
}
