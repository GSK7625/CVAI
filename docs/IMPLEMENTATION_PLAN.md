# Kế hoạch Triển khai (Implementation Plan) — FutureCV (Phạm vi MVP)

> **Phiên bản tài liệu:** 1.0  
> **Tài liệu liên quan:** [PRD.md](./PRD.md) · [BUSINESS_RULES.md](./BUSINESS_RULES.md) · [AUTHORIZATION_MATRIX.md](./AUTHORIZATION_MATRIX.md) · [ARCHITECTURE.md](./ARCHITECTURE.md) · [API_CONTRACT_MVP.md](./API_CONTRACT_MVP.md) · [ERD_MVP.md](./ERD_MVP.md) · [TESTING_STRATEGY.md](./TESTING_STRATEGY.md)

Tài liệu này chia nhỏ lộ trình triển khai thành các giai đoạn độc lập, có thứ tự phụ thuộc rõ ràng và quy chuẩn giao việc từng task nhỏ cho AI Agent (Vibe Coding).

---

## 1. Sơ đồ phụ thuộc các giai đoạn

```mermaid
flowchart LR
    P0["Giai đoạn 0: Nền tảng & Tài liệu (Hoàn tất)"] --> P1["Giai đoạn 1: Bảo mật & Ràng buộc dữ liệu (P0)"]
    P1 --> P2["Giai đoạn 2: Hợp nhất AI Matching & Cache (P1)"]
    P2 --> P3["Giai đoạn 3: Hoàn thiện luồng MVP 3 vai trò (P1/P2)"]
    P3 --> P4["Giai đoạn 4: Kiểm thử E2E & Phát hành (P2)"]
```

---

## 2. Chi tiết từng giai đoạn & Backlog nhiệm vụ

### Giai đoạn 0 — Nền tảng & Bộ tài liệu chuẩn (Đã hoàn tất)
- [x] Dọn dẹp tính năng ngoài MVP (`CV Builder`, `CVEvaluations`, `SavedJobs`, Chatbot).
- [x] Gỡ bỏ `DOCS/` trong `.gitignore` để Git theo dõi `docs/`.
- [x] Đồng bộ `ARCHITECTURE.md`, `API_CONTRACT_MVP.md`, `ERD_MVP.md`, `INTEGRATION.md`.
- [x] Chốt `PRD.md`, `BUSINESS_RULES.md` (gồm 6 quy tắc nghiệp vụ đã duyệt), `AUTHORIZATION_MATRIX.md`.
- [x] Bổ sung `IMPLEMENTATION_PLAN.md`, `UI_UX_GUIDELINES.md`, `TESTING_STRATEGY.md` và `AGENTS.md` từng phân hệ.

---

### Giai đoạn 1 — Siết bảo mật & Ràng buộc dữ liệu cốt lõi (Ưu tiên: P0)

*Mục tiêu: Vá các khoảng trống bảo mật đã phát hiện và khóa chặt invariant ở DB/API trước khi mở rộng tính năng.*

| ID | Nhiệm vụ | Phân hệ / File mục tiêu | Tham chiếu | Tiêu chí hoàn thành |
| :--- | :--- | :--- | :--- | :--- |
| `T1.1` | Bắt buộc `InternalAi:ApiKey` và dùng so khớp hằng thời gian (`CryptographicOperations.FixedTimeEquals`) trong `InternalAiController` | `backend/src/FutureCV.Api/Controllers/InternalAiController.cs` | `AUTHORIZATION_MATRIX.md` mục 5 | Thiếu hoặc sai `X-Internal-Api-Key` luôn trả `401`; không cho phép bỏ qua khi key rỗng. |
| `T1.2` | Xác minh & hoàn thiện thu hồi phiên ngay khi Admin khóa tài khoản (revoke mọi `RefreshToken` + kiểm tra trạng thái khóa trong middleware) | `backend/src/FutureCV.Application/Features/Admin/`, `Auth/`, middleware xác thực | `BR-AUTH-02`, `FR-23` | User bị khóa nhận `401`/`403` ngay ở request tiếp theo, không refresh được token, có `AuditLog`. |
| `T1.3` | Bổ sung/xác minh guard `Candidate` trên `/jobs/:jobId/apply` và `/cv/upload` | `frontend/app/routes.ts`, `routes/candidate/apply-form.tsx`, `routes/candidate/cv-upload.tsx` | `AUTHORIZATION_MATRIX.md` mục 4 | Chưa đăng nhập → chuyển `/login?returnTo=...`; sai vai trò → chuyển `/hr` hoặc `/`. |
| `T1.4` | Xác minh ràng buộc 1 CV PDF active (`ux_candidate_cvs_one_active`) và bảo toàn file Cloudinary cho CV snapshot của đơn đã nộp | `backend/src/FutureCV.Application/Features/Candidate/`, `Employer/`, EF config | `BR-CV-01`, `BR-CV-02`, `FR-07`, `FR-20` | Tải CV mới soft-delete CV cũ; NTD vẫn lấy được signed URL 2 phút cho đúng `application.CvId`. |

---

### Giai đoạn 2 — Hợp nhất AI Matching Engine & Caching (Ưu tiên: P1)

*Phụ thuộc: Hoàn tất Giai đoạn 1 (hoặc tối thiểu `T1.1`, `T1.4`).*

| ID | Nhiệm vụ | Phân hệ / File mục tiêu | Tham chiếu | Tiêu chí hoàn thành |
| :--- | :--- | :--- | :--- | :--- |
| `T2.1` | Chốt Adapter/Contract thống nhất sau ASP.NET Core giữa `training/lightweight_cv` (`8001`) và `backend-ai` (`8000`) | `backend/src/FutureCV.Infrastructure/`, `backend-ai/`, `training/lightweight_cv/` | `API_CONTRACT_MVP.md` mục 3.3, `BR-AI-01` | Một nguồn kết quả Matching duy nhất phục vụ gợi ý việc làm, `preview-match` và xếp hạng hồ sơ. |
| `T2.2` | Tạo Entity, `IEntityTypeConfiguration` và migration mới cho bảng `JobMatchCache` (`CvId`, `CvContentHash`, `JobId`, `JdContentHash`, `EngineVersion`) | `backend/src/FutureCV.Domain/Entities/`, `Infrastructure/Persistence/` | `ERD_MVP.md` mục 2.3, `BR-AI-04` | Unique index `ux_job_match_cache_versioned` hoạt động; sửa JD đổi `JdContentHash` vô hiệu hóa cache cũ. |
| `T2.3` | Tích hợp đọc/ghi `JobMatchCache` vào luồng gợi ý việc làm, `preview-match` và xếp hạng (kèm graceful degradation khi AI lỗi/timeout) | `backend/src/FutureCV.Application/Features/AiMatching/`, `Candidate/`, `JobApplication/` | `BR-AI-02`, `BR-AI-06`, `FR-13`, `FR-14`, `FR-18` | `status = unavailable` không trả `500`; `needs_review` giữ `matchScore = null`. |
| `T2.4` | *(Tùy chọn)* Bổ sung endpoint `POST /api/candidate/cvs/{id}/analyze` cho nút *Thử phân tích lại* | `backend/src/FutureCV.Api/Controllers/CandidateProfileController.cs`, `Candidate` service | `API_CONTRACT_MVP.md` mục 2.2, `BR-CV-04`, `FR-10` | Chỉ chủ sở hữu gọi được; parse lỗi giữ CV ở `Failed` và không rollback file. |

---

### Giai đoạn 3 — Hoàn thiện luồng MVP theo 3 vai trò (Ưu tiên: P1 / P2)

*Phụ thuộc: Giai đoạn 2.*

| ID | Vai trò / Luồng | Nhiệm vụ chính | Tham chiếu |
| :--- | :--- | :--- | :--- |
| `T3.1` | **Candidate** | Hoàn thiện trang quản lý 1 CV PDF (xem trước signed URL, trạng thái parse, nút thử lại khi lỗi), gợi ý việc làm, `preview-match` hiển thị đúng *“Cần kiểm tra”* / *“Tạm thời không khả dụng”*, nộp đơn & rút đơn (`409` khi nộp lại). | `FR-07`–`FR-16`, `BR-CV-01`–`04`, `BR-APP-01`–`03` |
| `T3.2` | **Employer** | Hoàn thiện đăng/sửa/đóng tin (đóng tin vẫn xử lý được đơn cũ), xếp hạng ứng viên (`DESC NULLS LAST`, nhãn *“Cần kiểm tra”*), xem CV snapshot qua signed URL 2 phút, chuyển trạng thái hợp lệ + ghi `ApplicationStatusHistory`. | `FR-17`–`FR-22`, `BR-JOB-03`, `BR-APP-02` |
| `T3.3` | **Admin** | Hoàn thiện danh sách & khóa/mở khóa tài khoản, duyệt/từ chối/cấm/gỡ cấm tin (cấm tin không tự `Rejected` đơn cũ), duyệt công ty, xử lý báo cáo tin, xem `AuditLog`. | `FR-23`–`FR-27`, `BR-ADMIN-01`–`03` |

---

### Giai đoạn 4 — Ổn định, Kiểm thử E2E & Chuẩn bị phát hành (Ưu tiên: P2)

*Phụ thuộc: Giai đoạn 3.*

| ID | Nhiệm vụ | Tiêu chí hoàn thành |
| :--- | :--- | :--- |
| `T4.1` | Ẩn hoặc khóa các route/UI liên quan `Certificates` nếu không dùng trong bản MVP | Không còn đường dẫn chết hoặc tính năng ngoài MVP lộ trên giao diện. |
| `T4.2` | Bổ sung unit/integration/contract tests còn thiếu theo ma trận kiểm thử | Toàn bộ kịch bản P0/P1 trong [TESTING_STRATEGY.md](./TESTING_STRATEGY.md) đạt `PASS`. |
| `T4.3` | Kiểm thử luồng E2E xuyên suốt 3 vai trò (`Candidate` → `Employer` → `Admin`) | Chạy trọn luồng upload CV → `preview-match` → apply → NTD xem snapshot & đổi trạng thái → Admin kiểm duyệt/khóa tài khoản. |
| `T4.4` | Rà soát cấu hình production (bí mật qua biến môi trường, CORS đúng origin, AI service chỉ lắng nghe nội bộ) | Không rò rỉ `INTERNAL_API_KEY`, không mở public cổng `8000`/`8001`, không bật Swagger ở production. |

---

## 3. Quy tắc giao việc cho AI Agent (Vibe Coding Playbook)

Mỗi lần giao việc cho AI Agent, áp dụng đúng mẫu ngắn gọn sau:

1. **Một task = Một phạm vi hẹp:** Chỉ giao 1 ID (ví dụ `T1.1` hoặc `T2.2`), không gộp sửa chéo Backend + Frontend + AI trong cùng một prompt trừ khi task yêu cầu hợp đồng giao tiếp.
2. **Luôn dẫn chiếu mã yêu cầu:** Ghi rõ mã `FR-*`, `BR-*` và file tài liệu cần đọc (`docs/BUSINESS_RULES.md`, `docs/AUTHORIZATION_MATRIX.md`, `backend/AGENTS.md`, ...).
3. **Bắt buộc qua Workflow Gate của `AGENTS.md`:** Duyệt kế hoạch và danh sách file tác động trước khi cho Agent sửa code.
4. **Nghiệm thu theo DoD:** Agent phải chạy đủ lệnh build/test/lint của phân hệ bị chạm ([TESTING_STRATEGY.md](./TESTING_STRATEGY.md)) và trả báo cáo theo mẫu mục 8 `AGENTS.md`.
5. **Commit trên feature branch riêng:** Định dạng `feature/<area>-<task-name>`, commit 1 dòng tiếng Việt không dấu.
