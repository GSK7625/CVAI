# Kịch bản Kiểm thử E2E Smoke Test (3 Vai trò MVP) — FutureCV

> **Mã nhiệm vụ:** `T4.3`  
> **Tài liệu liên quan:** [TESTING_STRATEGY.md](./TESTING_STRATEGY.md) · [BUSINESS_RULES.md](./BUSINESS_RULES.md) · [AUTHORIZATION_MATRIX.md](./AUTHORIZATION_MATRIX.md) · [UI_UX_GUIDELINES.md](./UI_UX_GUIDELINES.md)

Checklist này dùng để xác minh nhanh luồng nghiệp vụ đầu-cuối (end-to-end) xuyên suốt 3 vai trò **Candidate → Employer → Admin** trên môi trường chạy thật (PostgreSQL + Cloudinary + Backend + Frontend + AI Service).

---

## 0. Điều kiện tiên quyết

- [ ] PostgreSQL đang chạy và đã áp dụng toàn bộ EF Core migrations mới nhất.
- [ ] `GET /health` trên Backend trả `HTTP 200` với `status: "healthy"` và `checks.database.status: "healthy"`.
- [ ] `Frontend` truy cập đúng `ASP.NET Core API` (không gọi trực tiếp cổng `8000`/`8001`).
- [ ] Đã chuẩn bị 3 tài khoản test sạch: 1 `Candidate`, 1 `Employer` (thuộc công ty đã `Verified`), 1 `Admin`.
- [ ] Đã chuẩn bị 2 tệp PDF mẫu không chứa dữ liệu cá nhân thật (`cv_v1.pdf`, `cv_v2.pdf`, mỗi tệp `< 5 MB`, `<= 50 trang`) và 1 tệp giả mạo (`not_pdf.docx`).

---

## 1. Luồng Ứng viên (`Candidate`)

### 1.1. Tài khoản, Guard & Quản lý 1 CV PDF
- [ ] Truy cập `/cv/upload` khi chưa đăng nhập → chuyển hướng về `/login`.
- [ ] Đăng nhập bằng `Employer` rồi mở `/cv/upload` hoặc `/jobs/:jobId/apply` → bị chặn bởi guard vai trò `Candidate`.
- [ ] Đăng nhập `Candidate`, tải `not_pdf.docx` hoặc PDF `> 5 MB` → API trả `400`, **không** mất CV cũ.
- [ ] Tải `cv_v1.pdf` → API trả `201 Created`, `isPrimary = true`, hiển thị đúng trong danh sách CV (chỉ có tối đa 1 CV active).
- [ ] Mở xem trước PDF (`/api/candidate/cvs/{id}/preview-url`) → nhận signed URL ngắn hạn (`2 phút`) và mở được tệp PDF inline.
- [ ] Nhấn **Phân tích** (`POST /api/candidate/cvs/{id}/analyze`) → trạng thái chuyển `TextExtracted` (hoặc `Parsed`); kiểm tra dữ liệu có cấu trúc trả về ở `/structured-data`.

### 1.2. Tìm việc, `preview-match` & Ứng tuyển
- [ ] Mở danh sách việc làm (`GET /api/jobs`) → chỉ thấy tin `Approved`, `IsActive = true`, `!IsBanned`, chưa hết hạn.
- [ ] Kiểm tra gợi ý việc làm (`GET /api/candidate/jobs/suggestions`) → hiển thị điểm phù hợp đồng nhất với `AI Matching Engine`.
- [ ] Tại trang ứng tuyển, chọn `cv_v1.pdf` và nhấn **Phân tích** (`POST /api/candidate/jobs/{jobId}/preview-match`):
  - [ ] Trường hợp `ready`: hiển thị điểm `0–100`, kỹ năng đã đáp ứng (`success`), kỹ năng chưa thể hiện (`warning`) và đoạn trích dẫn bằng chứng nguyên văn.
  - [ ] Trường hợp `needs_review` (`matchScore = null`): hiển thị badge **“Cần kiểm tra”** màu `warning`, **không** hiển thị `0` hay `0%`.
- [ ] Nhấn **Ứng tuyển** (`POST /api/candidate/jobs/{jobId}/apply`) → tạo đơn thành công (`201 Created`).
- [ ] Thử ứng tuyển lại cùng tin → API trả `409 Conflict`.

### 1.3. Bảo toàn CV Snapshot & Rút đơn
- [ ] Tải `cv_v2.pdf` để thay thế `cv_v1.pdf` → `Candidate` chỉ còn `cv_v2.pdf` active.
- [ ] Ở một tin khác, ứng tuyển rồi nhấn **Rút đơn** (`PATCH /api/candidate/applications/{id}/withdraw`) → có modal xác nhận rõ hệ quả không thể nộp lại; sau khi rút thử nộp lại → trả `409 Conflict`.

---

## 2. Luồng Nhà tuyển dụng (`Employer`)

- [ ] Đăng nhập `Employer`, mở hồ sơ công ty và tạo/sửa 1 tin tuyển dụng (`POST`/`PUT /api/employer/jobs`).
- [ ] Sửa `Description` hoặc `Requirements` của tin → lần gọi `preview-match` tiếp theo của ứng viên tính lại theo `jdContentHash` mới (không trả cache cũ).
- [ ] Mở danh sách hồ sơ của tin (`GET /api/employer/jobs/{jobId}/applications`):
  - [ ] Thứ tự xếp hạng theo `matchScore` giảm dần; hồ sơ `needs_review` (`matchScore = null`) nằm cuối (`NULLS LAST`) và hiển thị nhãn **“Cần kiểm tra”**.
- [ ] Mở xem trước CV của đơn đã nộp bằng `cv_v1.pdf` (`GET /api/employer/applications/{id}/cv-preview-url`) → **phải mở đúng `cv_v1.pdf`**, không phải `cv_v2.pdf`, và `matchScore` đơn cũ không bị thay đổi.
- [ ] Chuyển trạng thái hợp lệ: `Applied` → `Screening` → `Interview` → `Offer` → `Hired`, kiểm tra timeline `ApplicationStatusHistory` ghi nhận đủ từng bước.
- [ ] Thử chuyển trạng thái không hợp lệ (ví dụ `Applied` → `Hired` hoặc `Hired` → `Rejected`) → API trả `400`.
- [ ] Đóng tin tuyển dụng (`PATCH /api/employer/jobs/{id}/status`) → tin biến mất khỏi `GET /api/jobs` nhưng đơn cũ vẫn giữ nguyên trạng thái.

---

## 3. Luồng Quản trị viên (`Admin`)

- [ ] Đăng nhập `Admin`, kiểm tra dashboard thống kê (`GET /api/admin/dashboard/stats`).
- [ ] Duyệt / từ chối 1 tin `Pending` (từ chối bỏ trống lý do → trả `400`; có lý do → lưu `RejectionReason` và ghi `AuditLog`).
- [ ] Xử lý báo cáo tin vi phạm (`ResolveJobReport`): chọn `BanJob` → tin bị cấm ẩn khỏi `GET /api/jobs`, chặn đơn mới, **đơn cũ giữ nguyên trạng thái**, sinh bản ghi `AuditLog`.
- [ ] Khóa 1 tài khoản đang đăng nhập (`LockUser`) → mọi `RefreshToken` của user bị thu hồi; request tiếp theo dùng JWT cũ hoặc cookie refresh đều bị từ chối (`401`/`403`); có `AuditLog`.
- [ ] Mở khóa tài khoản → đăng nhập lại bình thường.

---

## 4. Kịch bản Suy giảm nhẹ (Graceful Degradation) & Bảo mật Nội bộ

- [ ] Tắt dịch vụ AI (`8000` / `8001`):
  - [ ] `POST /api/candidate/cvs/{id}/analyze` trả `503`/thông báo lỗi rõ ràng, giữ nguyên CV active ở trạng thái `Failed`.
  - [ ] `POST /api/candidate/jobs/{jobId}/preview-match` trả `status = "unavailable"`, hiển thị nút **“Thử lại”**.
  - [ ] Nút **“Ứng tuyển”** vẫn hoạt động bình thường; không khóa luồng nộp đơn.
- [ ] Gọi `POST /api/internal/ai/...` hoặc `/review` / `/extract-pdf` thiếu/sai `X-Internal-API-Key` → luôn trả `401 Unauthorized`.
- [ ] Kiểm tra log Backend và AI Service sau phiên test: **không** xuất hiện `rawText`, `pdfBase64`, JWT, hoặc giá trị `X-Internal-API-Key`.

---

## 4.1. Kết quả kiểm thử tự động trước phiên E2E

| Phân hệ | Lệnh kiểm chứng | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Backend (.NET 8)** | `dotnet build backend/FutureCV.sln --nologo` & `dotnet test backend/FutureCV.sln` | ✅ **234/234 passed** (0 failed, 0 skipped) | Đã kiểm chứng trên nhánh `feature/backend-demo-hardening` (`0` lỗi biên dịch). |
| **Frontend (React 19 / TS)** | `npm run typecheck`, `npm run build`, `npm test` | ✅ **Typecheck PASS · Build SPA PASS · 42/42 passed** | Trên `origin/main` trước PR 1/2: 30/30 passed (thiếu 3 file test trong `scripts.test`); PR 1 & PR 2 đã chạy đủ 9/9 file test. |
| **Stateless AI (`backend-ai/`)** | `pytest -q`, `ruff check .`, `mypy app` | ✅ **597/597 passed** · **Ruff sạch** · **Mypy sạch (69 files)** | 1 deprecation warning từ `starlette.testclient`. |
| **Evidence AI (`training/tests/`)** | `pytest training/tests -q` | ✅ **123/123 passed** (+ **56 subtests passed**) | 2 warnings (Starlette deprecation + sklearn `ConvergenceWarning`). |
| **Tổng cộng** | — | ✅ **996 automated tests** (+ 56 subtests) passed | Chưa chạy phiên đăng nhập E2E thủ công đầy đủ 3 vai trò khi quay demo — ghi nhận tại mục 5 bên dưới. |

---

## 5. Biên bản xác nhận nhanh

| Ngày kiểm thử | Người thực hiện | Môi trường | Phiên bản commit | Kết quả (`Pass`/`Fail`) | Ghi chú / Lỗi tồn đọng |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `YYYY-MM-DD` | | Local / Staging | | | |
