# Quy tắc Nghiệp vụ & State Machines — FutureCV (Phạm vi MVP)

> **Phiên bản tài liệu:** 1.0  
> **Trạng thái:** Đã được chủ dự án phê duyệt 6 quy tắc mặc định cốt lõi (mục `BR-AUTH-02`, `BR-CV-02`, `BR-CV-03`, `BR-CV-04`, `BR-JOB-03`, `BR-APP-03`).  
> **Tài liệu liên quan:** [PRD.md](./PRD.md) · [ERD_MVP.md](./ERD_MVP.md) · [AUTHORIZATION_MATRIX.md](./AUTHORIZATION_MATRIX.md) · [API_CONTRACT_MVP.md](./API_CONTRACT_MVP.md)

Tài liệu này là **nguồn sự thật duy nhất (single source of truth)** về các quy tắc nghiệp vụ, chuyển trạng thái và xử lý ngoại lệ để AI Agent không tự suy diễn logic.

---

## 1. Tài khoản, phiên đăng nhập & khóa tài khoản (`BR-AUTH`)

- **`BR-AUTH-01` (Xác thực & Refresh Token rotation):**
  - Access Token và Refresh Token lưu trong **`HttpOnly` Cookie** (`TokenCookieService`).
  - Mỗi lần gọi `/api/auth/refresh`, Refresh Token cũ bị đánh dấu `RevokedAt = now`, gán `ReplacedByTokenId` trỏ sang token mới (rotation). Token đã bị thu hồi hoặc hết hạn không được phép sử dụng lại.
  - `/api/auth/logout` thu hồi token của phiên hiện tại; `/api/auth/logout-all` thu hồi mọi token đang hoạt động của user.
- **`BR-AUTH-02` (Khóa tài khoản & thu hồi phiên ngay lập tức — *đã duyệt #6*):**
  - Khi `Admin` khóa tài khoản (`LockoutEnd > now`):
    1. Thu hồi ngay **toàn bộ `RefreshToken`** còn hiệu lực của user (`RevokedAt = now`).
    2. Chặn đăng nhập (`/api/auth/login`) và chặn làm mới phiên (`/api/auth/refresh`).
    3. Middleware xác thực kiểm tra trạng thái khóa/phiên để từ chối các request tiếp theo bằng `401 Unauthorized` hoặc `403 Forbidden` (không chờ Access Token tự hết hạn).
    4. Ghi bản ghi `AuditLog` (`Action`, `EntityType = "User"`, `EntityId`, `UserId` của Admin, lý do khóa nếu có).
  - Khi `Admin` mở khóa tài khoản (`LockoutEnd = null`), ghi `AuditLog`. User phải đăng nhập lại từ đầu để nhận token mới.
- **`BR-AUTH-03` (Đổi mật khẩu):**
  - Yêu cầu xác minh mật khẩu hiện tại trước khi cập nhật mật khẩu mới; sau khi đổi mật khẩu khuyến nghị thu hồi các Refresh Token ở thiết bị khác.

---

## 2. Quản lý 1 CV PDF active & thay thế CV (`BR-CV`)

- **`BR-CV-01` (Ràng buộc 1 CV PDF active & phòng vệ PDF DoS):**
  - Mỗi ứng viên chỉ có tối đa **1 `CandidateCv` active** (`IsPrimary = true`, `IsDeleted = false`), ép buộc ở DB bởi unique index `ux_candidate_cvs_one_active`.
  - Chỉ chấp nhận tệp **PDF** (`.pdf` và `application/pdf`), dung lượng `<= 5 MB` (`5.242.880 bytes`), tối đa `50 trang`, `<= 30.000 ký tự`, timeout trích xuất `15 giây`.
  - Không hỗ trợ OCR, tệp Word (`.doc`/`.docx`) hoặc PDF đặt mật khẩu trong MVP.
- **`BR-CV-02` (Snapshot CV cho đơn đã nộp — *đã duyệt #1*):**
  - Mỗi `JobApplication` gắn cố định `CvId` của CV tại thời điểm ứng viên nộp đơn.
  - Khi ứng viên tải lên CV mới để thay thế, bản ghi `CandidateCv` cũ được đánh dấu soft-delete (`IsPrimary = false`, `IsDeleted = true`), nhưng **tệp PDF trên Cloudinary private ACL không bị xóa nếu còn đơn ứng tuyển tham chiếu tới `CvId` đó**.
  - Nhà tuyển dụng xem CV của đơn đã nộp (`/api/employer/applications/{id}/cv-preview-url`) **luôn nhận signed URL của đúng bản CV snapshot tại thời điểm nộp (`application.CvId`)**, không đổi sang CV mới của ứng viên.
- **`BR-CV-03` (Không tự tính lại điểm Matching của đơn cũ — *đã duyệt #2*):**
  - Khi ứng viên thay CV mới, hệ thống **không tự động tính lại** `MatchScore`, `MatchExplanation`, `MatchedSkillsJson`, `MissingSkillsJson` của các `JobApplication` đã nộp trước đó.
  - CV mới chỉ được sử dụng cho: gợi ý việc làm (`GET /api/candidate/jobs/suggestions`), xem trước độ phù hợp (`preview-match`) và các đơn nộp **sau** thời điểm thay CV.
- **`BR-CV-04` (Xử lý lỗi khi tải hoặc phân tích CV mới — *đã duyệt #3*):**
  - **Bước 1 — Validation đầu vào (trước khi thay thế):** Nếu tệp không phải PDF hợp lệ hoặc `> 5 MB` → trả `400 Bad Request` và **giữ nguyên CV cũ**.
  - **Bước 2 — Lỗi AI parse sau khi upload hợp lệ:** Nếu tệp đã vượt qua kiểm tra và upload Cloudinary thành công nhưng `AI CV Parser` lỗi/timeout (`503`/lỗi trích xuất nội dung) → **vẫn lưu CV mới làm active** ở trạng thái `ParseStatus = Failed` (hoặc `Pending`) kèm `ErrorMessage`, không tự rollback file đã thay; giao diện hiển thị nút *Thử phân tích lại* (graceful degradation).
- **`BR-CV-05` (Quyền riêng tư & Signed URL):**
  - Mọi tệp CV PDF lưu ở chế độ **private ACL** trên Cloudinary. Mọi liên kết xem trước/tải do Backend cấp đều là **signed URL ngắn hạn (2 phút)** sau khi kiểm tra quyền sở hữu. Không trả URL public trực tiếp cho trình duyệt.

---

## 3. AI CV Parser & AI Matching Engine (`BR-AI`)

- **`BR-AI-01` (Một kết quả so khớp dùng chung):**
  - Điểm phù hợp và giải thích của cùng một cặp `(CV, JD)` (cùng phiên bản dữ liệu & engine) phải xuất phát từ cùng một logic `AI Matching Engine`, phục vụ nhất quán cho: gợi ý việc làm, `preview-match` (ứng viên) và xếp hạng hồ sơ (nhà tuyển dụng).
- **`BR-AI-02` (Ý nghĩa `matchScore = null` / `status = needs_review`):**
  - Khi JD không đủ thông tin bóc tách điều kiện, thiếu bằng chứng, có tiêu chí ngoài phạm vi mô hình hoặc nhận HTTP `422` từ AI Service → trả `status = "needs_review"`, `matchScore = null`.
  - **`matchScore = null` mang nghĩa *“Cần kiểm tra”*, tuyệt đối KHÔNG được quy đổi thành `0` điểm.**
  - Khi xếp hạng danh sách ứng tuyển (`GET /api/employer/jobs/{jobId}/applications`), sắp xếp `MatchScore DESC NULLS LAST` và hiển thị rõ nhãn *“Cần kiểm tra”* để nhà tuyển dụng xem thủ công.
- **`BR-AI-03` (Human-in-the-loop):**
  - AI chỉ hỗ trợ sắp xếp thứ tự ưu tiên và chỉ ra bằng chứng/kỹ năng thiếu. **Không bao giờ** tự động chuyển trạng thái `JobApplication` sang `Rejected` hoặc `Hired` dựa trên điểm AI.
- **`BR-AI-04` (Vô hiệu hóa cache & phiên bản nội dung):**
  - Tái sử dụng `RawText`/`ParsedDataJson` trong `CvParser` cho các lần đối chiếu sau (không parse lại PDF nếu nội dung CV không đổi).
  - Khi áp dụng bảng đề xuất `JOB_MATCH_CACHE`, khóa cache gồm `(CvId, CvContentHash, JobId, JdContentHash, EngineVersion)`. Mọi chỉnh sửa trên `Title`, `Description`, `Requirements` hoặc `JobSkills` của tin tuyển dụng đều làm thay đổi `JdContentHash`, buộc tính toán lại khi có truy vấn mới.
- **`BR-AI-05` (Chính sách `jd-evidence-v2.1` cho mốc kinh nghiệm xấp xỉ):**
  - Với yêu cầu JD dạng *"khoảng N tháng"*, chỉ đánh dấu đáp ứng (`exact_duration_evidence`) khi CV có bằng chứng thời gian rõ ràng, đúng vai trò, được trả lương và đúng `N` tháng kèm đoạn trích nguyên văn. Không tự đặt biên dung sai; trường hợp khác `N`, xấp xỉ, mâu thuẫn hoặc thiếu bằng chứng vẫn trả `needs_review`.
- **`BR-AI-06` (Graceful Degradation khi AI `unavailable`):**
  - Khi AI Service bận, timeout hoặc chưa cấu hình (`503`/timeout), Backend trả `status = "unavailable"`, `matchScore = null` kèm thông báo thử lại. Tuyệt đối **không** trả lỗi `500` làm hỏng toàn trang; ứng viên vẫn tìm việc & nộp đơn được, nhà tuyển dụng vẫn xem CV & cập nhật trạng thái đơn được.

---

## 4. Vòng đời & State Machine tin tuyển dụng (`BR-JOB`)

```mermaid
stateDiagram-v2
    [*] --> Draft : Employer tao nhap
    [*] --> Pending : Employer gui duyet
    Draft --> Pending : Employer gui duyet
    Pending --> Approved : Admin duyet
    Pending --> Rejected : Admin tu choi (co ly do)
    Rejected --> Pending : Employer chinh sua & gui lai
    Approved --> Pending : Employer sua noi dung quan trong (neu ap dung)
```

*(Các cờ vận hành độc lập trên `Job`: `IsActive` — đóng/mở bởi Employer, `IsExpired` — quá `Deadline`, `IsBanned` — cấm bởi Admin, `IsDeleted` — xóa mềm.)*

- **`BR-JOB-01` (Điều kiện hiển thị công khai):**
  - Một tin tuyển dụng chỉ được xuất hiện trong tìm kiếm công khai (`GET /api/jobs`) và gợi ý việc làm khi thỏa mãn **đồng thời**:
    `ApprovalStatus = Approved` **AND** `IsActive = true` **AND** `IsBanned = false` **AND** `IsExpired = false` **AND** `IsDeleted = false`.
- **`BR-JOB-02` (Từ chối tin tuyển dụng):**
  - Khi `Admin` chuyển `ApprovalStatus` sang `Rejected`, bắt buộc cung cấp `rejectionReason` và ghi `AuditLog`.
- **`BR-JOB-03` (Đóng tin, hết hạn & cấm tin — *đã duyệt #5*):**
  - **Employer đóng tin (`IsActive = false`) hoặc tin hết hạn (`IsExpired = true`):**
    - Ngừng nhận đơn ứng tuyển mới và ẩn tin khỏi tìm kiếm công khai/gợi ý việc làm.
    - Các `JobApplication` đã nộp **giữ nguyên trạng thái hiện tại**; `Employer` vẫn tiếp tục xem CV snapshot và xử lý quy trình (`Screening → Interview → Offer → Hired/Rejected`) bình thường.
  - **Admin cấm tin (`IsBanned = true`):**
    - Bắt buộc kèm `reason` và ghi `AuditLog`.
    - Ngừng nhận đơn mới và ẩn tin khỏi tìm kiếm công khai ngay lập tức.
    - Hiển thị thông báo trạng thái tin bị gỡ/cấm cho ứng viên đã nộp đơn; **không** tự động chuyển trạng thái các đơn đã nộp sang `Rejected`.
- **`BR-JOB-04` (Cập nhật nội dung tin):**
  - Khi `Employer` sửa `Title`, `Description`, `Requirements` hoặc `JobSkills`, hệ thống làm mới `JdContentHash` (vô hiệu hóa cache so khớp cũ đối với các lượt `preview-match`/gợi ý mới). Các đơn đã nộp giữ nguyên điểm snapshot tại thời điểm nộp.

---

## 5. Vòng đời & State Machine đơn ứng tuyển (`BR-APP`)

```mermaid
stateDiagram-v2
    [*] --> Applied : Candidate nop don
    Applied --> Screening : Employer
    Applied --> Interview : Employer
    Applied --> Rejected : Employer
    Applied --> Withdrawn : Candidate

    Screening --> Interview : Employer
    Screening --> Offer : Employer
    Screening --> Rejected : Employer
    Screening --> Withdrawn : Candidate

    Interview --> Offer : Employer
    Interview --> Hired : Employer
    Interview --> Rejected : Employer
    Interview --> Withdrawn : Candidate

    Offer --> Hired : Employer
    Offer --> Rejected : Employer
    Offer --> Withdrawn : Candidate

    Hired --> [*]
    Rejected --> [*]
    Withdrawn --> [*]
```

- **`BR-APP-01` (Chống nộp đơn trùng):**
  - Mỗi cặp `(CandidateId, JobId)` chỉ có tối đa 1 bản ghi `JobApplication` chưa xóa mềm (unique index `ux_job_applications_candidate_job`). Nộp trùng trả `409 Conflict`.
  - Chỉ cho phép nộp đơn khi tin thỏa điều kiện công khai ở `BR-JOB-01`.
- **`BR-APP-02` (Chuyển trạng thái hợp lệ & lịch sử):**
  - Mọi lần đổi `Status` đều bắt buộc ghi 1 dòng vào `ApplicationStatusHistory` (`FromStatus`, `ToStatus`, `ChangedById`, `Reason?`, `ChangedAt`).
  - **Ma trận chuyển trạng thái hợp lệ:**

| Từ trạng thái | Sang trạng thái hợp lệ | Tác nhân được phép | Ghi chú |
| :--- | :--- | :--- | :--- |
| `Applied` | `Screening`, `Interview`, `Rejected` | `Employer` (Owner) | Chuyển trực tiếp hoặc qua sàng lọc. |
| `Screening` | `Interview`, `Offer`, `Rejected` | `Employer` (Owner) | — |
| `Interview` | `Offer`, `Hired`, `Rejected` | `Employer` (Owner) | — |
| `Offer` | `Hired`, `Rejected` | `Employer` (Owner) | — |
| `Applied` / `Screening` / `Interview` / `Offer` | `Withdrawn` | `Candidate` (Owner) | Chỉ rút khi đơn chưa kết thúc. |
| `Hired` / `Rejected` / `Withdrawn` | *(không cho phép)* | — | Trạng thái kết thúc (terminal). |

  - `Rating` (1–5), `EvaluationLabel`, `PrivateNotes` là ghi chú nội bộ của `Employer`, tuyệt đối không trả về cho `Candidate`.
- **`BR-APP-03` (Rút đơn & cấm ứng tuyển lại — *đã duyệt #4*):**
  - Ứng viên được rút đơn (`Withdrawn`) khi đơn đang ở `Applied`, `Screening`, `Interview` hoặc `Offer`.
  - Trong phạm vi MVP, **ứng viên KHÔNG được ứng tuyển lại vào cùng một tin tuyển dụng đã rút đơn** (API trả `409 Conflict`, giữ nguyên unique index `(CandidateId, JobId)` với `IsDeleted = false`).

---

## 6. Kiểm duyệt công ty & xử lý báo cáo tin (`BR-ADMIN`)

- **`BR-ADMIN-01` (Trạng thái xác minh công ty — `CompanyVerificationStatus`):**
  - Công ty mới tạo có trạng thái mặc định `Pending`.
  - `Admin` có thể chuyển `Pending` → `Verified` (duyệt) hoặc `Rejected` (từ chối), hoặc cập nhật qua `/api/admin/companies/{id}/status`. Ghi `VerifiedAt` khi duyệt và luôn ghi `AuditLog`.
  - *(Lưu ý: giá trị enum `Unverified` còn tồn tại trong `CompanyVerificationStatus.cs` vì tương thích ngược nhưng đã có migration `MigrateUnverifiedToPending` chuyển về `Pending`.)*
- **`BR-ADMIN-02` (Trạng thái báo cáo tin — `JobReportStatus`):**
  - Báo cáo do người dùng đã đăng nhập gửi (`POST /api/jobs/{id}/report`) khởi tạo ở `Pending`.
  - `Admin` chuyển trạng thái theo luồng `Pending` → `Reviewed` → `Resolved` hoặc `Dismissed` qua `PATCH /api/admin/job-reports/{id}/resolve`, ghi `ResolvedByAdminId`, `ResolvedAt`, `AdminNote` và `AuditLog`.
- **`BR-ADMIN-03` (Nhật ký quản trị bất biến):**
  - Mọi thao tác quản trị (khóa/mở khóa user, duyệt/từ chối/cấm/gỡ cấm tin, duyệt/từ chối công ty, xử lý báo cáo tin) bắt buộc ghi `AuditLog` (chỉ thêm mới, không cung cấp API sửa/xóa).
