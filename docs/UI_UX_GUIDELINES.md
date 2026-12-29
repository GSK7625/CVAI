# Quy chuẩn Giao diện & Trải nghiệm (UI/UX Guidelines) — FutureCV

> **Phiên bản tài liệu:** 1.0  
> **Nguồn sự thật kỹ thuật:** [frontend/app/app.css](../frontend/app/app.css) · [frontend/package.json](../frontend/package.json)  
> **Phong cách thiết kế:** **Midnight & Gold Professional** (Light mode mặc định).

Tài liệu này quy định hệ thống màu sắc, typography, spacing, components, trạng thái AI đặc thù và yêu cầu accessibility/responsive cho mọi màn hình MVP.

---

## 1. Bảng màu chính thức (Color Tokens)

Chỉ sử dụng semantic tokens đã khai báo trong `@theme` tại `frontend/app/app.css` — **không** tự ý hardcode mã màu mới lệch khỏi hệ màu này.

| Token Tailwind / CSS | Mã Hex | Vai trò sử dụng |
| :--- | :--- | :--- |
| `navy` (`--color-navy`) | `#0b132b` | Primary: header, primary button, tiêu đề/text đậm. |
| `navy-secondary` (`--color-navy-secondary`) | `#1c2541` | Secondary: container phụ, sub-nav, điểm nhấn nền tối. |
| `gold` (`--color-gold`) | `#c8963e` | **Accent duy nhất:** CTA nổi bật, badge quan trọng, focus ring (`focus-visible`). |
| `background` (`--color-background`) | `#f8f9fa` | Nền trang chính (Level 0). |
| `surface` (`--color-surface`) | `#ffffff` | Nền card, panel, modal (Level 1). |
| `surface-low` (`--color-surface-low`) | `#f3f4f5` | Nền phụ, skeleton, vùng nhấn nhẹ. |
| `surface-high` (`--color-surface-high`) | `#e7e8e9` | Hover/active nền trung tính. |
| `border-subtle` (`--color-border-subtle`) | `#e9ecef` | Viền card, divider nhẹ. |
| `border-strong` (`--color-border-strong`) | `#dee2e6` | Viền input, bảng dữ liệu. |
| `ink` (`--color-ink`) | `#191c1d` | Văn bản chính. |
| `ink-variant` (`--color-ink-variant`) | `#45464d` | Văn bản phụ / mô tả. |
| `ink-muted` (`--color-ink-muted`) | `#6c757d` | Metadata, timestamp, table headers. |
| `success` (`--color-success`) | `#2e7d6b` | Trạng thái thành công, kỹ năng đáp ứng (`met`), tin đã duyệt. |
| `danger` (`--color-danger`) | `#ba1a1a` | Lỗi, từ chối, cấm tin, xóa/rút đơn. |
| `warning` (`--color-warning`) | `#b07d2b` | Cảnh báo, **`needs_review` (“Cần kiểm tra”)**, trạng thái chờ duyệt (`Pending`). |

---

## 2. Typography

- **Font chính:** `Hanken Grotesk Variable` (`@fontsource-variable/hanken-grotesk`, fallback `ui-sans-serif, system-ui, sans-serif`). Hỗ trợ tiếng Việt đầy đủ.

| Token | Cỡ / Line-height | Weight | Letter-spacing | Ứng dụng |
| :--- | :--- | :--- | :--- | :--- |
| `text-display` | `48px / 56px` | `700` | `-0.02em` | Hero landing page. |
| `text-headline` | `32px / 40px` | `600` | `-0.01em` | Tiêu đề trang chính. |
| `text-headline-md` | `24px / 32px` | `600` | mặc định | Tiêu đề section / card lớn. |
| `text-body-lg` | `18px / 28px` | `400` | mặc định | Đoạn dẫn, mô tả nổi bật. |
| `text-body` | `16px / 24px` | `400` | mặc định | Nội dung chính. |
| `text-label` | `14px / 20px` | `500` | `0.01em` | Nhãn form, button, tab. |
| `text-label-sm` | `12px / 16px` | `600` | `0.05em` | Badge, metadata, table header. |

---

## 3. Radius, Elevation, Layout & Z-Index

| Nhóm | Token | Giá trị | Sử dụng |
| :--- | :--- | :--- | :--- |
| **Radius** | `--radius-tag` | `4px` | Tags kỹ năng, checkbox. |
| | `--radius-default` | `8px` | Buttons, inputs, cards. |
| | `--radius-lg` | `12px` | Modal, dialog. |
| | `--radius-xl` | `16px` | Section lớn. |
| **Elevation** | `--shadow-surface` | `0 4px 20px rgba(11, 19, 43, 0.04)` | Card Level 1. |
| | `--shadow-overlay` | `0 12px 32px rgba(11, 19, 43, 0.12)` | Dropdown, modal Level 2. |
| **Layout** | `--container-page` | `1280px` (`@utility container-page`) | Chiều rộng tối đa nội dung trang. |
| | `--spacing-gutter` | `24px` | Khoảng cách cột grid. |
| | `--spacing-margin-mobile` | `16px` | Lề ngang màn hình nhỏ. |
| | `--spacing-margin-desktop` | `40px` | Lề ngang màn hình desktop. |
| **Z-index** | `nav` / `dropdown` / `overlay` / `modal` / `toast` | `50 / 100 / 200 / 210 / 300` | Tuân thủ đúng thứ tự lớp, tránh ghi đè tùy tiện (`z-[9999]`). |

---

## 4. Thư viện & Quy ước Component

- **Components dùng chung:** Ưu tiên tái sử dụng primitives trong `frontend/app/components/ui/` và component dùng chung trong `frontend/app/components/shared/` trước khi tạo mới.
- **Biến thể style:** Dùng `class-variance-authority` (`cva`) kết hợp `clsx` + `tailwind-merge`.
- **Icons:** Dùng `@tabler/icons-react` (một bộ icon thống nhất, không trộn lẫn nhiều thư viện icon).
- **Thông báo (Toast):** Dùng `sonner` cho phản hồi nhanh sau thao tác (upload CV, lưu hồ sơ, đổi trạng thái đơn, lỗi mạng).
- **Animation:** Dùng `motion` với đường cong `--ease-out-soft`; luôn tôn trọng `prefers-reduced-motion` (đã cấu hình sẵn trong `app.css`).

---

## 5. Quy chuẩn UX bắt buộc cho trạng thái AI & Nghiệp vụ MVP

### 5.1. Hiển thị điểm Matching (`BR-AI-02`, `BR-AI-06`)

| Trạng thái từ API | Cách hiển thị bắt buộc | Điều cấm tuyệt đối |
| :--- | :--- | :--- |
| `status = "ready"`, `matchScore = 0..100` | Hiển thị điểm số rõ ràng kèm nhãn mức độ, danh sách kỹ năng đã đáp ứng (`success`), kỹ năng chưa thể hiện (`warning`/`ink-variant`) và bằng chứng nguyên văn trong CV. | Không gắn nhãn kiểu *"Tự động từ chối"* hay *"Không đạt"* thay cho nhà tuyển dụng. |
| `status = "needs_review"`, `matchScore = null` | Hiển thị badge/nhãn màu `warning`: **“Cần kiểm tra”** kèm giải thích ngắn lý do (chưa đủ bằng chứng hoặc ngoài phạm vi mô hình) và danh sách tiêu chí cần đối chiếu thủ công. | **TUYỆT ĐỐI CẤM** hiển thị `0`, `0%`, `0/100` hoặc sắp xếp như hồ sơ điểm thấp nhất có điểm. |
| `status = "unavailable"` | Hiển thị banner/trạng thái nhẹ kèm thông báo AI tạm thời không sẵn sàng và nút **“Thử lại”**. | **KHÔNG** khóa nút **“Ứng tuyển”** và không chặn nhà tuyển dụng xem CV hoặc đổi trạng thái đơn. |

### 5.2. Trạng thái tải, rỗng & lỗi
- **Loading:** Dùng skeleton cùng tông `surface-low` cho danh sách việc làm, bảng xếp hạng hồ sơ và kết quả `preview-match`; disable nút submit kèm spinner khi đang gửi request.
- **Empty State:** Hiển thị thông điệp rõ nguyên nhân và CTA tiếp theo (ví dụ: *"Chưa có CV PDF — Tải CV ngay"* khi mở gợi ý việc làm).
- **Lỗi (Error):** Ánh xạ thông điệp qua `frontend/app/lib/errorMapper.ts` sang tiếng Việt thân thiện, an toàn (không hiển thị JSON thô, mã stack trace hoặc lỗi kỹ thuật nội bộ).

### 5.3. Quy ước thao tác phá hủy / quan trọng
- Rút đơn ứng tuyển (`Withdrawn`), xóa/thay thế CV, đóng/cấm tin tuyển dụng, khóa tài khoản đều phải có **modal xác nhận rõ ràng** nêu đúng hệ quả nghiệp vụ (ví dụ: *"Sau khi rút đơn, bạn không thể ứng tuyển lại vào vị trí này trong phiên bản hiện tại"*).
- Xem trước CV PDF chỉ gọi signed URL ngắn hạn (`2 phút`); khi hết hạn cho phép nhấn làm mới để xin URL mới.

---

## 6. Responsive & Accessibility (A11y)

- **Mobile-first:** Mọi trang chính (tìm việc, chi tiết việc, ứng tuyển, quản lý CV, pipeline HR cơ bản) phải hiển thị gọn gàng trên mobile (`>= 360px`), tablet và desktop (`1280px+`), không tràn ngang.
- **Focus visible:** Giữ nguyên focus ring `2px solid var(--color-gold)` cho các phần tử tương tác (`a`, `button`, `[tabindex]`) để hỗ trợ điều hướng bàn phím.
- **Độ tương phản & Ngữ nghĩa:** Đảm bảo nhãn `<label>` gắn đúng `input`, `aria-label` cho nút chỉ có icon, phân biệt trạng thái bằng **chữ + màu** (không chỉ dùng màu sắc).
- **Không dùng tiếng Anh thừa trên UI người dùng cuối:** Nhãn, nút, thông báo và trạng thái hiển thị thống nhất tiếng Việt (giữ nguyên tên kỹ năng/công nghệ chuyên ngành như `.NET 8`, `PostgreSQL`, `React`).
