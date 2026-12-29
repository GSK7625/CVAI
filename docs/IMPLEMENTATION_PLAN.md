# Kế hoạch Triển khai (Implementation Plan) — FutureCV (Phạm vi MVP)

> **Phiên bản tài liệu:** 1.1 (cập nhật tiến độ thực tế Giai đoạn 0–4)  
> **Tài liệu liên quan:** [PRD.md](./PRD.md) · [BUSINESS_RULES.md](./BUSINESS_RULES.md) · [AUTHORIZATION_MATRIX.md](./AUTHORIZATION_MATRIX.md) · [ARCHITECTURE.md](./ARCHITECTURE.md) · [API_CONTRACT_MVP.md](./API_CONTRACT_MVP.md) · [ERD_MVP.md](./ERD_MVP.md) · [TESTING_STRATEGY.md](./TESTING_STRATEGY.md)

Tài liệu này chia nhỏ lộ trình triển khai thành các giai đoạn độc lập, có thứ tự phụ thuộc rõ ràng và quy chuẩn giao việc từng task nhỏ cho AI Agent (Vibe Coding).

---

## 1. Sơ đồ phụ thuộc các giai đoạn

```mermaid
flowchart LR
    P0["Giai đoạn 0: Nền tảng & Tài liệu (Hoàn tất)"] --> P1["Giai đoạn 1: Bảo mật & Ràng buộc (Hoàn tất)"]
    P1 --> P2["Giai đoạn 2: AI Matching & Cache (Hoàn tất)"]
    P2 --> P3["Giai đoạn 3: Luồng MVP 3 vai trò (Hoàn tất)"]
    P3 --> P4["Giai đoạn 4: Kiểm thử E2E & Phát hành (Đang chốt)"]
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

### Giai đoạn 1 — Siết bảo mật & Ràng buộc dữ liệu cốt lõi (Ưu tiên: P0 — Đã hoàn tất)

*Mục tiêu: Vá các khoảng trống bảo mật đã phát hiện và khóa chặt invariant ở DB/API trước khi mở rộng tính năng.*

| ID | Nhiệm vụ | Trạng thái | Commit | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `T1.1` | Bắt buộc `InternalAi:ApiKey` và dùng so khớp hằng thời gian (`CryptographicOperations.FixedTimeEquals`) trong `InternalAiController` | ✅ Hoàn tất | `b1465a5` | `InternalApiKeyValidator` fail-closed + 13 unit test cases. |
| `T1.2` | Thu hồi phiên ngay khi Admin khóa tài khoản (bật `LockoutEnabled`, xoay `SecurityStamp`, revoke `RefreshToken`, chặn JWT & refresh) | ✅ Hoàn tất | `0e4cf0b` | `IdentityService`, `Program.cs`, `AuthService` + integration tests. |
| `T1.3` | Bổ sung/xác minh guard `Candidate` trên `/jobs/:jobId/apply` và `/cv/upload` | ✅ Hoàn tất | `f8d3e67` | `apply-form.tsx` đã có sẵn; đã bổ sung `clientLoader` cho `cv-upload.tsx`. |
| `T1.4` | Ràng buộc 1 CV PDF active & bảo toàn file Cloudinary cho CV snapshot của đơn đã nộp | ✅ Hoàn tất | `b3b4061` | Giao dịch 2 bước khi thay CV + chặn xóa file Cloudinary đang được đơn tham chiếu. |

---

### Giai đoạn 2 — Hợp nhất AI Matching Engine & Caching (Ưu tiên: P1 — Đã hoàn tất)

*Phụ thuộc: Hoàn tất Giai đoạn 1.*

| ID | Nhiệm vụ | Trạng thái | Commit | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `T2.1` | Adapter/Contract thống nhất sau ASP.NET Core giữa `training/lightweight_cv` (`8001`) và `backend-ai` (`8000`) | ✅ Hoàn tất | `5e47928` | `IUnifiedAiMatchingService`, `UnifiedAiMatchingAdapter`, `UnifiedMatchHash` + contract tests. |
| `T2.2` | Entity, `IEntityTypeConfiguration` và migration mới cho bảng `JobMatchCache` | ✅ Hoàn tất | `ba96125` | Migration `20261229023438_AddJobMatchCache.cs` (+ `20261229082329_AddMvpPerformanceIndexes.cs`) đã áp dụng lên PostgreSQL cục bộ. |
| `T2.3` | Tích hợp đọc/ghi `JobMatchCache` vào `preview-match`, `apply` và `suggestions` (kèm graceful degradation) | ✅ Hoàn tất | `7ad922a` | Không cache `unavailable`, lọc `!j.IsBanned` trong gợi ý + integration tests. |
| `T2.4` | Bổ sung endpoint `POST /api/candidate/cvs/{id}/analyze` cho nút *Thử phân tích lại* (`BR-CV-04`) | ✅ Hoàn tất | `e610e78` | Lỗi AI giữ CV active ở `Failed`; đã gỡ nhãn `[Planned]` khỏi `API_CONTRACT_MVP.md`. |

---

### Giai đoạn 3 — Hoàn thiện luồng MVP theo 3 vai trò (Ưu tiên: P1 / P2 — Đã hoàn tất mã nguồn)

*Phụ thuộc: Giai đoạn 2.*

| ID | Vai trò / Luồng | Trạng thái | Commit | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `T3.1` | **Candidate** (rút đơn mọi trạng thái chưa kết thúc, cấm nộp lại `409`, chặn nộp vào tin bị cấm) | ✅ Hoàn tất | `e610e78`, `80e55e2` | Backend `ApplicationService` + Frontend `CAN_WITHDRAW_STATUSES` & bỏ nút *Nộp lại*. |
| `T3.2` | **Employer** (xếp hạng `MatchScore DESC NULLS LAST`, ma trận chuyển trạng thái `BR-APP-02`) | ✅ Hoàn tất | `e610e78`, `80e55e2` | Backend `ApplicationService` + Frontend `NEXT_ALLOWED_STATUSES` trong `ApplicationDetailsModal`. |
| `T3.3` | **Admin** (khóa user, cấm tin giữ nguyên đơn cũ và chặn đơn mới) | ✅ Hoàn tất | `0e4cf0b`, `e610e78` | Đã kiểm chứng qua `UserLockoutSessionRevocationTests` và `BanJobAsync_PreservesExistingApplications_AndBlocksNewApplications`. |

---

### Giai đoạn 4 — Ổn định, Kiểm thử E2E & Chuẩn bị phát hành (Ưu tiên: P2 — Đang chốt)

*Phụ thuộc: Giai đoạn 3.*

| ID | Nhiệm vụ | Trạng thái | Ghi chú |
| :--- | :--- | :--- | :--- |
| `T4.1` | Dọn đường dẫn API cũ ngoài MVP ở Frontend (`getAnalysis` đã xóa, xác nhận không còn UI `Certificates`) | ✅ Hoàn tất | Đã gỡ `getAnalysis` và sửa kiểu trả về `analyze` trong `candidateCvService.ts`; không còn UI tham chiếu `certificateApi`. |
| `T4.2` | Bổ sung unit/integration/contract tests theo [TESTING_STRATEGY.md](./TESTING_STRATEGY.md) | ✅ Hoàn tất | Backend `162/162` pass (đã bổ sung Expiry Alignment, Ownership, Admin/AuditLog, Auth Session tests); Frontend `27/27` pass; còn `pytest`/`ruff`/`mypy` chờ cài dev tools vào `.venv`. |
| `T4.3` | Kiểm thử luồng E2E xuyên suốt 3 vai trò trên môi trường thật & áp dụng migration PostgreSQL | 🟡 Đang hoàn thiện | Đã áp dụng toàn bộ migration lên PostgreSQL cục bộ và smoke-test `GET /health` (`HTTP 200 healthy`); còn smoke-test E2E 3 vai trò đầy đủ khi chạy kèm AI + Frontend. |
| `T4.4` | Rà soát cấu hình production (`Program.cs`, CORS, Swagger, `InternalAi:ApiKey`) | ✅ Đã rà soát mã nguồn | `Program.cs` đã chặn thiếu `Cors:AllowedOrigins`/`FrontendUrl` ở non-dev, chỉ bật Swagger ở Development, bật `BannedUserMiddleware`, fail-closed `InternalAiController`; cần đảm bảo cấp biến môi trường thật khi deploy. |

---

## 3. Quy tắc giao việc cho AI Agent (Vibe Coding Playbook)

Mỗi lần giao việc cho AI Agent, áp dụng đúng mẫu ngắn gọn sau:

1. **Một task = Một phạm vi hẹp:** Chỉ giao 1 ID (ví dụ `T1.1` hoặc `T2.2`), không gộp sửa chéo Backend + Frontend + AI trong cùng một prompt trừ khi task yêu cầu hợp đồng giao tiếp.
2. **Luôn dẫn chiếu mã yêu cầu:** Ghi rõ mã `FR-*`, `BR-*` và file tài liệu cần đọc (`docs/BUSINESS_RULES.md`, `docs/AUTHORIZATION_MATRIX.md`, `backend/AGENTS.md`, ...).
3. **Bắt buộc qua Workflow Gate của `AGENTS.md`:** Duyệt kế hoạch và danh sách file tác động trước khi cho Agent sửa code.
4. **Nghiệm thu theo DoD:** Agent phải chạy đủ lệnh build/test/lint của phân hệ bị chạm ([TESTING_STRATEGY.md](./TESTING_STRATEGY.md)) và trả báo cáo theo mẫu mục 8 `AGENTS.md`.
5. **Commit trên feature branch riêng:** Định dạng `feature/<area>-<task-name>`, commit 1 dòng tiếng Việt không dấu.
