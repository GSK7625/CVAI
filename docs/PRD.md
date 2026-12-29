# Tài liệu Đặc tả Sản phẩm (PRD) — FutureCV (Phạm vi MVP)

> **Phiên bản tài liệu:** 1.0  
> **Căn cứ phạm vi:** [FutureCV_Pham_vi_MVP.pdf](../FutureCV_Pham_vi_MVP.pdf)  
> **Tài liệu liên quan:** [ARCHITECTURE.md](./ARCHITECTURE.md) · [BUSINESS_RULES.md](./BUSINESS_RULES.md) · [AUTHORIZATION_MATRIX.md](./AUTHORIZATION_MATRIX.md) · [API_CONTRACT_MVP.md](./API_CONTRACT_MVP.md) · [ERD_MVP.md](./ERD_MVP.md)

Tài liệu này đặc tả chi tiết **yêu cầu chức năng (FR)**, **tiêu chí nghiệm thu (Acceptance Criteria)** và **yêu cầu phi chức năng (NFR)** cho phiên bản MVP của nền tảng tuyển dụng ứng dụng AI **FutureCV (CVAI)**.

---

## 1. Tổng quan & Mục tiêu sản phẩm

**FutureCV** đối chiếu **hồ sơ ứng viên (CV PDF)** với **bản mô tả công việc (JD)** nhằm giải quyết hai bài toán chính:

| Vai trò | Mục tiêu cốt lõi |
| :--- | :--- |
| **Ứng viên (`Candidate`)** | Tải lên 1 CV PDF duy nhất, tìm việc phù hợp qua gợi ý AI, hiểu rõ mức độ đáp ứng yêu cầu kèm bằng chứng trích từ CV và biết kỹ năng nào chưa thể hiện rõ trước khi ứng tuyển. |
| **Nhà tuyển dụng (`Employer`)** | Đăng/quản lý tin tuyển dụng, xem danh sách hồ sơ được AI xếp hạng kèm giải thích bằng chứng để ưu tiên xem trước; **con người giữ quyền quyết định tuyển dụng cuối cùng**. |
| **Quản trị viên (`Admin`)** | Quản lý tài khoản, khóa/mở khóa tài khoản vi phạm, kiểm duyệt tin tuyển dụng, xử lý báo cáo tin/công ty và theo dõi nhật ký thao tác quản trị (`AuditLog`). |

---

## 2. Phạm vi MVP (In-Scope & Out-of-Scope)

### 2.1. Trong phạm vi MVP (5 nhóm chức năng + 2 động cơ AI)
- **F1 — Tài khoản và hồ sơ** (`Candidate`, `Employer`, `Admin`).
- **F2 — Quản lý và phân tích CV** (chỉ **1 CV PDF active** cho mỗi ứng viên).
- **F3 — Tìm việc và ứng tuyển**.
- **F4 — Quản lý tuyển dụng**.
- **F5 — Quản trị hệ thống**.
- **AI CV Parser:** Trích xuất `RawText` và dữ liệu có cấu trúc (`skills`, `experiences`, `educations`, `projects`) từ PDF.
- **AI Matching Engine:** Tính điểm phù hợp `0–100` (hoặc `null` / `needs_review` khi chưa đủ bằng chứng), giải thích bằng chứng và kỹ năng thiếu. Dùng chung **một kết quả** cho gợi ý việc làm, `preview-match` và xếp hạng ứng viên.

### 2.2. Ngoài phạm vi MVP (Cấm tự ý mở rộng)
AI Agent và lập trình viên **KHÔNG** triển khai hoặc khôi phục các tính năng sau khi chưa có phê duyệt mới:
- Soạn CV trực tuyến (`CV Builder`).
- Lưu trữ/chuyển đổi nhiều phiên bản CV trên một ứng viên.
- Chấm điểm chất lượng CV tổng quát (không gắn với JD cụ thể; bảng `CVEvaluations` đã bị xóa).
- Tư vấn nghề nghiệp qua chatbot (`/api/v1/assistant/chat` đã gỡ bỏ).
- Lưu việc làm (`SavedJob`; bảng `SavedJobs` đã bị xóa — có thể bổ sung giai đoạn sau).
- Chứng chỉ (`Certificates`) đang tồn tại trong DB/Controller nhưng **ngoài phạm vi MVP lõi** (không mở rộng thêm UI/tính năng).

---

## 3. Đặc tả chức năng & Tiêu chí nghiệm thu (Acceptance Criteria)

### F1 — Tài khoản và hồ sơ

| Mã | Chức năng | Vai trò | Tiêu chí nghiệm thu (Acceptance Criteria) |
| :--- | :--- | :--- | :--- |
| `FR-01` | Đăng ký tài khoản | Public | Người dùng đăng ký được vai trò `Candidate` hoặc `Employer` (`/api/auth/register/candidate`, `/api/auth/register/employer`). Email trùng trả `409 Conflict`. Mật khẩu đạt chuẩn ASP.NET Identity. |
| `FR-02` | Đăng nhập, làm mới phiên & đăng xuất | Public / Auth | Đăng nhập (`/api/auth/login`) cấp cặp JWT Access Token & Refresh Token qua **`HttpOnly` Cookie**. `/api/auth/refresh` xoay vòng token hợp lệ. `/api/auth/logout` thu hồi phiên hiện tại. Tài khoản bị khóa bị từ chối đăng nhập/làm mới token (xem [BR-AUTH-02](./BUSINESS_RULES.md)). |
| `FR-03` | Đổi mật khẩu | Auth | Người dùng đã đăng nhập đổi mật khẩu qua `/api/auth/change-password`; sai mật khẩu hiện tại trả `400`. |
| `FR-04` | Quản lý hồ sơ ứng viên & avatar | `Candidate` | Xem/cập nhật thông tin cá nhân (`/api/candidate/profile`) và tải lên ảnh đại diện JPG/PNG `<= 5 MB` (`/api/candidate/profile/avatar`). Chỉ thao tác trên hồ sơ của chính mình. |
| `FR-05` | Quản lý hồ sơ nhà tuyển dụng | `Employer` | Xem/cập nhật thông tin nhà tuyển dụng (`/api/employer/profile`) và tải ảnh đại diện. |
| `FR-06` | Quản lý hồ sơ công ty & logo | `Employer` | Tạo (mặc định `Pending`), xem, cập nhật thông tin công ty (`/api/employer/company`) và tải lên logo JPG/PNG `<= 5 MB` (`/api/employer/company/logo`). |

---

### F2 — Quản lý và phân tích CV (1 CV PDF active)

| Mã | Chức năng | Vai trò | Tiêu chí nghiệm thu (Acceptance Criteria) |
| :--- | :--- | :--- | :--- |
| `FR-07` | Tải lên / thay thế CV PDF active | `Candidate` | Chấp nhận đúng **PDF** (`.pdf` và `application/pdf`), dung lượng `<= 5 MB`, tối đa `50 trang`, `<= 30.000 ký tự`, không OCR/Word/PDF khóa mật khẩu. File sai định dạng/vượt giới hạn trả `400` và **giữ nguyên CV cũ**. Khi upload hợp lệ, bản mới trở thành `IsPrimary = true` duy nhất; bản cũ bị soft-delete nhưng **vẫn giữ file để phục vụ đơn đã nộp** (xem [BR-CV-02](./BUSINESS_RULES.md)). |
| `FR-08` | Xem trước CV PDF riêng tư | `Candidate` (Owner) | Gọi `GET /api/candidate/cvs/{id}/preview-url` trả **signed URL ngắn hạn (2 phút)** từ Cloudinary private ACL để xem PDF inline. Người dùng khác gọi bị trả `403`. |
| `FR-09` | Trích xuất dữ liệu có cấu trúc (`AI CV Parser`) | `Candidate` (Owner) / System | Hệ thống trích xuất `RawText` và `StructuredCv` (`skills`, `experiences`, `educations`, `projects`), lưu vào `CvParser` để tái sử dụng cho Matching. Xem qua `GET /api/candidate/cvs/{id}/structured-data`. *(Endpoint kích hoạt lại thủ công `POST /api/candidate/cvs/{id}/analyze` hiện ở trạng thái `[Planned]` trong API Contract).* |
| `FR-10` | Xử lý lỗi phân tích & thử lại | `Candidate` | Nếu upload hợp lệ nhưng AI parse lỗi/timeout (`503`/lỗi trích xuất), CV mới vẫn được lưu ở trạng thái `Failed`/`Pending` kèm thông báo lỗi thân thiện và nút *Thử phân tích lại* (không tự rollback file, xem [BR-CV-04](./BUSINESS_RULES.md)). Không trả `500` cho toàn trang. |

---

### F3 — Tìm việc và ứng tuyển

| Mã | Chức năng | Vai trò | Tiêu chí nghiệm thu (Acceptance Criteria) |
| :--- | :--- | :--- | :--- |
| `FR-11` | Tìm kiếm, lọc & phân trang tin tuyển dụng | Public | `GET /api/jobs` chỉ trả các tin `ApprovalStatus = Approved`, `IsActive = true`, `IsBanned = false`, `IsExpired = false`, `IsDeleted = false`. Hỗ trợ lọc theo từ khóa, ngành nghề, cấp bậc, hình thức, địa điểm, khoảng lương và trả định dạng `PagedResult<T>`. |
| `FR-12` | Xem chi tiết tin tuyển dụng | Public | `GET /api/jobs/{id}` hiển thị đầy đủ mô tả, yêu cầu, quyền lợi, kỹ năng, mức lương, hạn nộp và thông tin công ty. Tin bị xóa trả `404`. |
| `FR-13` | Gợi ý việc làm theo CV active | `Candidate` | `GET /api/candidate/jobs/suggestions` trả danh sách việc làm phù hợp dựa trên kết quả của `AI Matching Engine` với CV active hiện tại. Nếu chưa có CV hoặc AI `unavailable`, hiển thị hướng dẫn/fallback mượt mà. |
| `FR-14` | Xem trước mức độ phù hợp (`preview-match`) | `Candidate` | `POST /api/candidate/jobs/{jobId}/preview-match` trả `matchSource`, `status`, `matchScore` (`0–100` hoặc `null`), `matchedSkills`, `missingSkills`, `improvementSuggestions`, `explanation`, `criteriaEvidence`. Khi `status = needs_review` (`matchScore = null`), UI hiển thị **“Cần kiểm tra”** — tuyệt đối không hiển thị `0` điểm. Khi AI `unavailable`, vẫn cho phép ứng tuyển bình thường. |
| `FR-15` | Ứng tuyển vào tin tuyển dụng | `Candidate` | `POST /api/candidate/jobs/{jobId}/apply` gắn cố định `CvId` tại thời điểm nộp và lưu bản ghi `JobApplication` (`Status = Applied`). Nộp trùng (kể cả sau khi đã rút đơn) trả `409 Conflict`. Tin đã đóng/hết hạn/bị cấm trả lỗi phù hợp, không cho tạo đơn mới. |
| `FR-16` | Theo dõi & rút đơn ứng tuyển | `Candidate` (Owner) | Xem danh sách (`GET /api/candidate/applications`) và chi tiết kèm lịch sử trạng thái (`GET /api/candidate/applications/{id}`). Rút đơn qua `PATCH /api/candidate/applications/{id}/withdraw` khi đơn chưa ở trạng thái kết thúc (`Hired`/`Rejected`/`Withdrawn`). |

---

### F4 — Quản lý tuyển dụng

| Mã | Chức năng | Vai trò | Tiêu chí nghiệm thu (Acceptance Criteria) |
| :--- | :--- | :--- | :--- |
| `FR-17` | Đăng, sửa, đóng/mở tin tuyển dụng | `Employer` (Owner) | Đăng tin mới (`/api/employer/jobs`, mặc định `Draft` hoặc `Pending`), sửa tin (`PUT /api/employer/jobs/{id}` — làm mới `jdContentHash` nếu sửa `Title`/`Description`/`Requirements`/`JobSkills`), đóng/mở tin (`PATCH /api/employer/jobs/{id}/status`). Đóng tin ngừng nhận đơn mới nhưng không làm mất đơn cũ ([BR-JOB-03](./BUSINESS_RULES.md)). |
| `FR-18` | Xếp hạng hồ sơ ứng tuyển theo AI Matching | `Employer` (Owner) | `GET /api/employer/jobs/{jobId}/applications` sắp xếp giảm dần theo `matchScore` (`NULLS LAST`), hiển thị rõ nhãn **“Cần kiểm tra”** cho hồ sơ `needs_review` (`matchScore = null`), kèm `matchExplanation`, `matchedSkills`, `missingSkills`. |
| `FR-19` | Xem chi tiết hồ sơ ứng tuyển | `Employer` (Owner) | `GET /api/employer/applications/{id}` hiển thị thông tin ứng viên, thư giới thiệu, kết quả giải thích AI, đánh giá/ghi chú nội bộ và lịch sử trạng thái. Chỉ xem được đơn thuộc tin của công ty mình. |
| `FR-20` | Xem CV PDF của ứng viên đã nộp | `Employer` (Owner) | `GET /api/employer/applications/{id}/cv-preview-url` trả **signed URL ngắn hạn (2 phút)** trỏ đúng **CV snapshot tại thời điểm nộp** (`application.CvId`), kể cả khi ứng viên đã thay CV mới sau đó. |
| `FR-21` | Cập nhật trạng thái & đánh giá nội bộ | `Employer` (Owner) | `PATCH /api/employer/applications/{id}/status` chỉ cho phép chuyển trạng thái hợp lệ ([BR-APP-02](./BUSINESS_RULES.md)) và bắt buộc ghi `ApplicationStatusHistory`. Đánh giá thủ công (`Rating` 1–5, `EvaluationLabel`, `PrivateNotes`) không lộ cho ứng viên. |
| `FR-22` | Nguyên tắc Human-in-the-loop | System / `Employer` | Không endpoint, job nền hay ngưỡng điểm AI nào được tự động chuyển đơn sang `Rejected` hoặc `Hired`. |

---

### F5 — Quản trị hệ thống

| Mã | Chức năng | Vai trò | Tiêu chí nghiệm thu (Acceptance Criteria) |
| :--- | :--- | :--- | :--- |
| `FR-23` | Quản lý & khóa/mở khóa tài khoản | `Admin` | `GET /api/admin/users` hỗ trợ tìm kiếm/lọc theo vai trò và trạng thái khóa. `POST /api/admin/users/{id}/lock` khóa tài khoản, **thu hồi ngay mọi `RefreshToken`**, chặn truy cập tiếp theo và ghi `AuditLog`. `unlock` mở khóa và ghi `AuditLog`. |
| `FR-24` | Kiểm duyệt tin tuyển dụng | `Admin` | `GET /api/admin/jobs` lọc theo `approvalStatus`/`isBanned`. `PATCH /api/admin/jobs/{id}/approval` duyệt (`Approved`) hoặc từ chối (`Rejected`, bắt buộc kèm `rejectionReason`) và ghi `AuditLog`. |
| `FR-25` | Cấm / gỡ cấm tin vi phạm | `Admin` | `POST /api/admin/jobs/{id}/ban` (kèm `reason`) ngừng hiển thị công khai, ngừng nhận đơn mới nhưng không tự chuyển đơn đã nộp sang `Rejected`. `unban` gỡ cấm; cả hai ghi `AuditLog`. |
| `FR-26` | Kiểm duyệt công ty & xử lý báo cáo tin | `Admin` | Duyệt/từ chối hồ sơ công ty (`/api/admin/companies/...`), xem và xử lý báo cáo tin tuyển dụng (`/api/admin/job-reports/...`); ghi `AuditLog`. |
| `FR-27` | Nhật ký thao tác quản trị | `Admin` | `GET /api/admin/audit-logs` cho phép lọc theo `userId`, `action`, `entityType` với phân trang. |

---

## 4. Yêu cầu phi chức năng (NFRs)

| Nhóm | Yêu cầu cụ thể |
| :--- | :--- |
| **Bảo mật & Quyền riêng tư** | JWT + RefreshToken trong `HttpOnly` Cookie; RBAC (`Candidate`, `Employer`, `Admin`) + Ownership Check ở Backend; Cloudinary **private ACL** và **signed URL 2 phút**; kênh nội bộ Backend ↔ AI bắt buộc `X-Internal-API-Key` (so khớp hằng thời gian `hmac.compare_digest`), không public cổng AI, tắt CORS trình duyệt; **không** đưa `INTERNAL_API_KEY` vào `VITE_*`; **không** ghi log `rawText`, `pdfBase64` hoặc khóa API. |
| **Phòng vệ PDF DoS** | Giới hạn PDF đầu vào: `<= 5 MB`, `<= 50 trang`, `<= 30.000 ký tự`, đọc stream chunked và worker trích xuất có **timeout 15 giây**. |
| **Độ tin cậy & Graceful Degradation** | Khi AI Service lỗi, timeout hoặc chưa cấu hình, trả `status: "unavailable"` (`matchScore: null`) kèm nút thử lại; mọi luồng nghiệp vụ lõi (tìm việc, ứng tuyển, quản lý tuyển dụng, quản trị) vẫn hoạt động bình thường. |
| **Tính nhất quán AI** | `matchScore = null` (`needs_review`) nghĩa là *“Cần kiểm tra”*, không phải `0` điểm; một nguồn kết quả Matching thống nhất cho gợi ý việc làm, `preview-match` và xếp hạng ứng viên. |
| **Hiệu năng & Khả năng mở rộng** | Tái sử dụng `RawText` và `ParsedDataJson` trong `CvParser`; hướng tới lưu cache `(cvId, cvHash, jobId, jdHash, engineVersion)` trong `JobMatchCache` (bảng đề xuất); phân trang và lọc trực tiếp trên PostgreSQL với chỉ mục. |
| **Truy vết & Audit** | Gửi `X-Correlation-Id` cho mọi lời gọi AI; ghi `ApplicationStatusHistory` cho mọi lần đổi trạng thái đơn; ghi `AuditLog` cho mọi thao tác quản trị. |
| **Trải nghiệm người dùng** | Thông báo lỗi tiếng Việt an toàn, không lộ stack trace hay chi tiết nội bộ. Hiển thị rõ trạng thái tải, rỗng, `needs_review` và `unavailable`. |
