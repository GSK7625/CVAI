# Chiến lược Kiểm thử (Testing Strategy) — FutureCV (Phạm vi MVP)

> **Phiên bản tài liệu:** 1.1  
> **Tài liệu liên quan:** [PRD.md](./PRD.md) · [BUSINESS_RULES.md](./BUSINESS_RULES.md) · [AUTHORIZATION_MATRIX.md](./AUTHORIZATION_MATRIX.md) · [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) · [E2E_SMOKE_TEST_CHECKLIST.md](./E2E_SMOKE_TEST_CHECKLIST.md) · [ERROR_HANDLING_GUIDE.md](./ERROR_HANDLING_GUIDE.md) · [AGENTS.md](../AGENTS.md)

---

## 1. Cấu trúc kiểm thử & Lệnh chạy chuẩn theo phân hệ

| Phân hệ | Vị trí test hiện có | Lệnh Build / Lint / Typecheck / Test (chạy từ đúng thư mục) | Kết quả gần nhất |
| :--- | :--- | :--- | :--- |
| **Core Backend (`backend/`)** | `backend/tests/` (`UnitTests/`, `ContractTests/`, `IntegrationTests/`, `ArchitectureTests/`) | `dotnet build backend/FutureCV.sln`<br>`dotnet test backend/FutureCV.sln` | `241/241` passed |
| **Frontend (`frontend/`)** | `frontend/app/**/*.test.ts` (dùng `node --test`: `previewMatchMutation.test.ts`, `requestBody.test.ts`, `errorMapper.test.ts`, `hrContracts.test.ts`, `constants.test.ts`) | `cd frontend`<br>`npm run typecheck`<br>`npm run build`<br>`npm test` | `27/27` passed (không chạm ở đợt A/D/E) |
| **AI Service (`backend-ai/`)** | `backend-ai/tests/` (`unit/`, `integration/`, `contract/`, `architecture/`) | `cd backend-ai`<br>`pytest`<br>`ruff check .`<br>`mypy app` | `597/597` passed; `ruff` & `mypy` 0 lỗi (`69` files) |
| **Evidence AI (`training/`)** | `training/tests/` (`test_jd_parser_v2.py`, `test_jd_review.py`, `test_pdf_text.py`, `test_evidence_mvp_edge_cases.py`, `test_server_error_contracts.py`, ...) | `pytest training/tests` | `123/123` passed (+ `56` subtests) |

---

## 2. Phân tầng kiểm thử

1. **Unit Tests:** Kiểm tra Domain invariants (`DomainException`), validators (`FluentValidation`), helper/mapper (`errorMapper`, `requestBody`), guard frontend (`hrWorkspace.test.ts`), parser JD và rule `jd-evidence-v2.1`.
2. **Contract Tests:** Đảm bảo schema JSON trao đổi giữa `FutureCV.Api` ↔ `backend-ai` / `training/lightweight_cv` khớp đúng hợp đồng (bao gồm `matchScore = null` / `needs_review` và HTTP `422` / `503`).
3. **Integration Tests:** Kiểm tra luồng Controller → Service → EF Core/PostgreSQL (RBAC, Ownership Check, unique index, soft-delete CV snapshot, thu hồi `RefreshToken`).
4. **Architecture Tests (`backend-ai/tests/architecture/`):** Bảo đảm ràng buộc phụ thuộc Hexagonal (`api` → `application`/`domain` → `ports` → `infrastructure`), không để AI service chạm database.
5. **E2E Smoke Test (thủ công hoặc Playwright khi triển khai Giai đoạn 4):** Kiểm chứng xuyên suốt 3 vai trò `Candidate` → `Employer` → `Admin`.

---

## 3. Ma trận kịch bản kiểm thử bắt buộc theo quy tắc nghiệp vụ

| Nhóm | Kịch bản kiểm thử trọng yếu | Kết quả mong đợi | Tham chiếu |
| :--- | :--- | :--- | :--- |
| **Auth & Khóa tài khoản** | Admin khóa tài khoản đang có RefreshToken hoạt động | Thu hồi mọi `RefreshToken`; login & refresh bị chặn; request tiếp theo trả `401`/`403`; có `AuditLog`. | `BR-AUTH-02`, `FR-23` |
| **Phân quyền & Ownership** | Candidate A xem/xóa/lấy `preview-url` CV của Candidate B; Employer A xem đơn/CV của Employer B | Trả `403 Forbidden`, không cấp signed URL. | `AUTHORIZATION_MATRIX.md` |
| **Kênh nội bộ AI** | Gọi `InternalAiController` hoặc AI Service không có / sai `X-Internal-API-Key` | Luôn trả `401 Unauthorized` (kể cả khi chưa cấu hình key sau khi hoàn tất `T1.1`). | `AUTHORIZATION_MATRIX.md` mục 5 |
| **Quản lý 1 CV PDF** | Tải tệp `.docx`, PDF `> 5 MB`, PDF `> 50 trang` hoặc PDF đặt mật khẩu | Trả `400`/`422`; **giữ nguyên CV cũ**. | `BR-CV-01`, `BR-CV-04` |
| **CV Snapshot & Matching cũ** | Candidate nộp đơn bằng CV1 → tải CV2 thay thế → Employer mở `cv-preview-url` của đơn cũ | Signed URL (2 phút) trỏ đúng **CV1**; `MatchScore` đơn cũ **không tự đổi**. | `BR-CV-02`, `BR-CV-03` |
| **Lỗi AI khi parse CV mới** | Upload PDF hợp lệ nhưng AI parse timeout / `503` | CV mới vẫn lưu làm active (`Failed`/`Pending`) kèm thông báo lỗi & nút thử lại; không `500`. | `BR-CV-04` |
| **AI Matching `needs_review`** | JD thiếu tiêu chí/ngoài phạm vi hoặc nhận HTTP `422` từ model | API trả `status = "needs_review"`, `matchScore = null`; UI hiển thị **“Cần kiểm tra”** (không phải `0`); xếp hạng `NULLS LAST`. | `BR-AI-02`, `UI_UX_GUIDELINES.md` |
| **AI `unavailable`** | Tắt dịch vụ AI hoặc timeout khi ứng viên bấm `preview-match` | Trả `status = "unavailable"`, hiển thị nút *Thử lại*; **vẫn nộp đơn bình thường**. | `BR-AI-06` |
| **Chống nộp trùng & rút đơn** | Nộp trùng cùng tin; rút đơn (`Withdrawn`) rồi nộp lại cùng tin | Cả hai trả `409 Conflict`; rút đơn khi đã `Hired`/`Rejected` bị từ chối. | `BR-APP-01`, `BR-APP-03` |
| **Đóng tin / cấm tin** | Employer đóng tin (`IsActive = false`); Admin cấm tin (`IsBanned = true`) | Tin ẩn khỏi `GET /api/jobs` và chặn nộp mới; đơn cũ **giữ nguyên trạng thái** (không tự `Rejected`). | `BR-JOB-03` |
| **Lịch sử & Audit** | Employer đổi trạng thái đơn; Admin duyệt/từ chối/cấm tin/khóa user | Sinh đúng bản ghi `ApplicationStatusHistory` và `AuditLog`. | `BR-APP-02`, `BR-ADMIN-03` |
| **Frontend `preview-match`** | Đổi CV nhanh liên tiếp hoặc bấm nút *Phân tích* nhiều lần | Request cũ không ghi đè kết quả của cặp `(jobId, cvId)` mới; không truyền click event làm `cvId`. | `INTEGRATION.md`, `previewMatchMutation.test.ts` |

---

## 4. Quy tắc dữ liệu kiểm thử & Mock

- **Không dùng dữ liệu cá nhân thật (PII):** Tuyệt đối không commit CV PDF thật của ứng viên hoặc secret/API key vào `fixtures/`.
- **Đường dẫn tương đối:** Mọi test đọc fixtures bằng đường dẫn tương đối theo repository, **không** hardcode ổ đĩa cục bộ (ví dụ `C:\...`, `D:\...`).
- **Mock Provider cho AI Service:** Trong unit/integration/CI tests không có GPU, LLM key hoặc weights `retrieval-mlp-r2`, dùng mock/fake adapter thay vì gọi mạng ngoài.
- **Giữ log sạch:** Test không được in `rawText`, `pdfBase64` hoặc giá trị `X-Internal-API-Key` ra stdout/log.

---

## 5. Tiêu chí hoàn thành (Definition of Done — DoD)

Một PR/nhiệm vụ chỉ đạt DoD khi:
1. Toàn bộ tiêu chí nghiệm thu (`FR-*`) và quy tắc nghiệp vụ (`BR-*`) liên quan đã được đáp ứng.
2. Mọi lệnh build, test, lint và typecheck của phân hệ bị chạm đều **`PASS`** (ghi rõ kết quả thực tế trong báo cáo).
3. Đã bổ sung hoặc cập nhật test tương ứng khi sửa logic nghiệp vụ, contract API hoặc quy tắc bảo mật.
4. Không có file nào ngoài phạm vi nhiệm vụ bị sửa đổi; tuân thủ quy tắc branch và commit 1 dòng tiếng Việt không dấu (`AGENTS.md`).
