/**
 * @file CoverLetterSection.tsx
 * @description Phần nhập thư giới thiệu ứng tuyển (FC-81a).
 * @architecture Double-bezel nesting, textarea giới hạn 1500 ký tự với bộ đếm ký tự.
 */

interface CoverLetterSectionProps {
  value: string;
  onChange: (value: string) => void;
}

export function CoverLetterSection({ value, onChange }: CoverLetterSectionProps) {
  return (
    <section
      aria-labelledby="cover-letter-heading"
      className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface space-y-4"
    >
      <div className="border-b border-border-subtle pb-4">
        <h2 id="cover-letter-heading" className="text-base font-bold text-navy">
          <label htmlFor="cover-letter-input">Thư giới thiệu (Không bắt buộc)</label>
        </h2>
        <p className="text-xs text-ink-variant mt-0.5">
          Chia sẻ ngắn gọn lý do bạn phù hợp và hào hứng với vị trí này
        </p>
      </div>

      <div>
        <textarea
          id="cover-letter-input"
          rows={5}
          value={value}
          maxLength={1500}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Kính gửi Nhà tuyển dụng, tôi quan tâm đến vị trí này bởi vì..."
          className="w-full rounded-default border border-border-strong bg-surface p-3.5 text-sm text-ink transition-colors placeholder:text-ink-muted focus:border-navy focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-navy"
        />
        <div className="mt-1.5 text-right text-label-sm text-ink-muted tabular-nums">
          {value.length} / 1500 ký tự
        </div>
      </div>
    </section>
  );
}
