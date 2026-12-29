# Ma trận Phân quyền & Bảo mật Truy cập — FutureCV (Phạm vi MVP)

> **Phiên bản tài liệu:** 1.0  
> **Căn cứ kiểm toán:** Các Controller trong `backend/src/FutureCV.Api/Controllers/`, guards trong `frontend/app/guards/` và [routes.ts](../frontend/app/routes.ts).  
> **Tài liệu liên quan:** [PRD.md](./PRD.md) · [BUSINESS_RULES.md](./BUSINESS_RULES.md) · [API_CONTRACT_MVP.md](./API_CONTRACT_MVP.md)

---

## 1. Các tác nhân & cơ chế xác thực

| Tác nhân | Cơ chế xác thực | Mô tả |
| :--- | :--- | :--- |
| **`Anonymous`** | Không yêu cầu | Khách chưa đăng nhập (chỉ truy cập trang/API công khai). |
| **`Candidate`** | JWT `HttpOnly` Cookie + Role `Candidate` | Ứng viên quản lý hồ sơ, 1 CV PDF active, xem gợi ý/khớp JD và ứng tuyển. |
| **`Employer`** | JWT `HttpOnly` Cookie + Role `Employer` | Nhà tuyển dụng quản lý công ty, tin tuyển dụng và hồ sơ nộp vào tin của công ty mình. |
| **`Admin`** | JWT `HttpOnly` Cookie + Role `Admin` | Quản trị viên quản lý tài khoản, kiểm duyệt tin/công ty, xử lý báo cáo và xem `AuditLog`. |
| **`Internal Service`** | Header `X-Internal-API-Key` (mạng nội bộ) | Giao tiếp server-to-server giữa `FutureCV.Api` và dịch vụ AI Python (`lightweight_cv` / `backend-ai`). |

**Quy ước mã lỗi bảo mật:**
- **`401 Unauthorized`:** Chưa đăng nhập, thiếu/hết hạn JWT cookie, tài khoản bị khóa/phiên bị thu hồi, hoặc thiếu/sai `X-Internal-API-Key`.
- **`403 Forbidden`:** Đã xác thực nhưng sai vai trò RBAC hoặc **không sở hữu tài nguyên** (Ownership Check thất bại).

---

## 2. Ma trận phân quyền External REST API

**Ký hiệu:** `✅` = Cho phép · `🔒` = Cho phép nhưng **bắt buộc Ownership Check** · `❌` = Từ chối (`401`/`403`) · `⚪` = Ngoài phạm vi MVP lõi.

### 2.1. `AuthController` (`/api/auth`)

| Method | Route | Anon | Candidate | Employer | Admin | Ghi chú |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `POST` | `/api/auth/register/candidate` | ✅ | ✅ | ✅ | ✅ | `[AllowAnonymous]` |
| `POST` | `/api/auth/register/employer` | ✅ | ✅ | ✅ | ✅ | `[AllowAnonymous]` |
| `POST` | `/api/auth/login` | ✅ | ✅ | ✅ | ✅ | `[AllowAnonymous]`; từ chối user bị khóa |
| `POST` | `/api/auth/refresh` | ✅ | ✅ | ✅ | ✅ | `[AllowAnonymous]`, đọc RefreshToken cookie |
| `POST` | `/api/auth/forgot-password`, `/reset-password` | ✅ | ✅ | ✅ | ✅ | `[AllowAnonymous]` |
| `POST` | `/api/auth/google/login`, `/google/register/*` | ✅ | ✅ | ✅ | ✅ | `[AllowAnonymous]` (nếu cấu hình OAuth) |
| `POST` | `/api/auth/logout`, `/logout-all` | ❌ | ✅ | ✅ | ✅ | `[Authorize]` |
| `POST` | `/api/auth/change-password` | ❌ | ✅ | ✅ | ✅ | `[Authorize]` |
| `POST` | `/api/auth/users/{userId}/disable`, `/enable` | ❌ | ❌ | ❌ | ✅ | `[Authorize(Roles = "Admin")]` |

### 2.2. `JobsController` (`/api/jobs`) & `SkillsController` (`/api/skills`)

| Method | Route | Anon | Candidate | Employer | Admin | Ghi chú |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `GET` | `/api/jobs`, `/api/jobs/home-highlights`, `/api/jobs/{id}` | ✅ | ✅ | ✅ | ✅ | Chỉ trả tin thỏa `BR-JOB-01` (công khai) |
| `GET` | `/api/jobs/categories`, `/levels`, `/employment-types`, `/locations` | ✅ | ✅ | ✅ | ✅ | Danh mục dùng chung |
| `GET` | `/api/skills` | ✅ | ✅ | ✅ | ✅ | `[AllowAnonymous]` |
| `POST` | `/api/jobs/{id}/report` | ❌ | ✅ | ✅ | ✅ | `[Authorize]` — báo cáo tin vi phạm |

### 2.3. `CandidateProfileController` & `CandidateApplicationsController` (`/api/candidate`)

*Tất cả endpoint đều gắn `[Authorize(Roles = "Candidate")]`.*

| Method | Route | Anon | Candidate | Employer | Admin | Điều kiện Ownership |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `GET` / `PUT` | `/api/candidate/profile`, `GET /profile/full` | ❌ | 🔒 | ❌ | ❌ | Theo `UserId` trong JWT |
| `POST` | `/api/candidate/profile/avatar` | ❌ | 🔒 | ❌ | ❌ | Theo `UserId` trong JWT |
| `POST` / `GET` | `/api/candidate/cvs` | ❌ | 🔒 | ❌ | ❌ | Theo `CandidateId` hiện tại |
| `GET` / `PATCH` / `DELETE` | `/api/candidate/cvs/{id}`, `/{id}/title` | ❌ | 🔒 | ❌ | ❌ | `cv.CandidateId == currentCandidateId` |
| `GET` | `/api/candidate/cvs/{id}/preview-url` | ❌ | 🔒 | ❌ | ❌ | `cv.CandidateId == currentCandidateId`; cấp signed URL 2 phút |
| `GET` | `/api/candidate/cvs/{id}/structured-data` | ❌ | 🔒 | ❌ | ❌ | `cv.CandidateId == currentCandidateId` |
| `POST` | `/api/candidate/cvs/{id}/analyze` | ❌ | 🔒 | ❌ | ❌ | `cv.CandidateId == currentCandidateId`; kích hoạt phân tích lại CV |
| `POST`/`PUT`/`DELETE` | `/educations`, `/experiences`, `/skills`, `/projects` | ❌ | 🔒 | ❌ | ❌ | Bản ghi thuộc `currentCandidateId` |
| `POST`/`PUT`/`DELETE` | `/api/candidate/certificates` | ❌ | ⚪ | ❌ | ❌ | Đã gỡ khỏi Controller (ngoài MVP lõi) |
| `GET` | `/api/candidate/jobs/suggestions` | ❌ | 🔒 | ❌ | ❌ | Theo CV active của `currentCandidateId` |
| `POST` | `/api/candidate/jobs/{jobId}/preview-match` | ❌ | 🔒 | ❌ | ❌ | `cvId` truyền vào phải thuộc `currentCandidateId` |
| `POST` | `/api/candidate/jobs/{jobId}/apply` | ❌ | 🔒 | ❌ | ❌ | `cvId` thuộc `currentCandidateId`; chống trùng `409` |
| `GET` | `/api/candidate/applications`, `/{id}` | ❌ | 🔒 | ❌ | ❌ | `app.CandidateId == currentCandidateId` |
| `PATCH` | `/api/candidate/applications/{id}/withdraw` | ❌ | 🔒 | ❌ | ❌ | `app.CandidateId == currentCandidateId` & chưa kết thúc |

### 2.4. `EmployerProfileController`, `EmployerJobsController` & `EmployerApplicationsController`

*Tất cả endpoint đều gắn `[Authorize(Roles = "Employer")]`.*

| Method | Route | Anon | Candidate | Employer | Admin | Điều kiện Ownership |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `GET` / `PUT` / `POST` | `/api/employer/profile`, `/avatar` | ❌ | ❌ | 🔒 | ❌ | Theo `UserId` trong JWT |
| `GET` / `POST` / `PUT` | `/api/employer/company`, `/logo` | ❌ | ❌ | 🔒 | ❌ | Công ty gắn với `currentEmployer.CompanyId` |
| `POST` / `GET` | `/api/employer/jobs` | ❌ | ❌ | 🔒 | ❌ | Lọc/tạo theo `currentEmployer.CompanyId` |
| `GET` / `PUT` / `PATCH` / `DELETE` | `/api/employer/jobs/{id}`, `/{id}/status` | ❌ | ❌ | 🔒 | ❌ | `job.CompanyId == currentEmployer.CompanyId` |
| `GET` | `/api/employer/jobs/{jobId}/applications`, `/pipeline` | ❌ | ❌ | 🔒 | ❌ | `job.CompanyId == currentEmployer.CompanyId` |
| `GET` | `/api/employer/applications/{id}` | ❌ | ❌ | 🔒 | ❌ | `app.Job.CompanyId == currentEmployer.CompanyId` |
| `GET` | `/api/employer/applications/{id}/cv-preview-url` | ❌ | ❌ | 🔒 | ❌ | `app.Job.CompanyId == currentEmployer.CompanyId`; cấp signed URL 2 phút cho đúng `app.CvId` snapshot |
| `PUT` | `/api/employer/applications/{id}/evaluation` | ❌ | ❌ | 🔒 | ❌ | `app.Job.CompanyId == currentEmployer.CompanyId` |
| `PATCH` | `/api/employer/applications/{id}/status` | ❌ | ❌ | 🔒 | ❌ | `app.Job.CompanyId == currentEmployer.CompanyId` & chuyển trạng thái hợp lệ |

### 2.5. `AdminController` (`/api/admin`)

*Tất cả endpoint đều gắn `[Authorize(Roles = "Admin")]`.*

| Method | Route | Anon | Candidate | Employer | Admin | Ghi chú |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `GET` | `/api/admin/users` | ❌ | ❌ | ❌ | ✅ | Lọc/tìm kiếm/phân trang |
| `POST` | `/api/admin/users/{id}/lock`, `/unlock` | ❌ | ❌ | ❌ | ✅ | Khóa thu hồi ngay RefreshToken + ghi `AuditLog` |
| `GET` | `/api/admin/companies` | ❌ | ❌ | ❌ | ✅ | Danh sách công ty |
| `PUT` / `POST` | `/api/admin/companies/{id}/status`, `/approve`, `/reject` | ❌ | ❌ | ❌ | ✅ | Ghi `AuditLog` |
| `GET` | `/api/admin/jobs` | ❌ | ❌ | ❌ | ✅ | Danh sách tin kiểm duyệt |
| `PATCH` / `POST` | `/api/admin/jobs/{id}/approval`, `/ban`, `/unban` | ❌ | ❌ | ❌ | ✅ | Ghi `AuditLog` |
| `GET` / `PATCH` | `/api/admin/job-reports`, `/{id}`, `/{id}/resolve` | ❌ | ❌ | ❌ | ✅ | Xử lý báo cáo + ghi `AuditLog` |
| `GET` | `/api/admin/audit-logs` | ❌ | ❌ | ❌ | ✅ | Chỉ đọc |
| `GET` | `/api/admin/dashboard` | ❌ | ❌ | ❌ | ✅ | Thống kê quản trị |

---

## 3. Quy tắc Ownership & cách ly dữ liệu

1. **CV PDF (`CandidateCv`) & Signed URL (2 phút):**
   - `Candidate` chỉ được lấy signed URL cho CV có `CandidateId` của chính mình.
   - `Employer` **không** được xem CV tùy ý theo `cvId`; chỉ được gọi qua `/api/employer/applications/{id}/cv-preview-url` với đơn đã nộp vào `Job` thuộc `CompanyId` của mình, và Backend cấp signed URL trỏ đúng `application.CvId` (kể cả khi `CandidateCv` đó đã bị soft-delete do ứng viên thay CV mới).
   - `Admin` không có endpoint mặc định xem nội dung CV PDF của ứng viên trong MVP.
2. **Đơn ứng tuyển (`JobApplication`):**
   - `Candidate` chỉ xem/rút đơn do chính mình nộp; **không** được xem `Rating`, `EvaluationLabel`, `PrivateNotes` của nhà tuyển dụng.
   - `Employer` chỉ xem/đánh giá/đổi trạng thái đơn thuộc các tin của `CompanyId` mình.
3. **Tin tuyển dụng (`Job`) & Công ty (`Company`):**
   - `Employer` chỉ tạo/sửa/đóng/xóa tin của `CompanyId` mình; không được tự sửa `ApprovalStatus = Approved` hoặc gỡ cờ `IsBanned`.
4. **Dữ liệu tài khoản khác:**
   - Tuyệt đối không tin cậy `candidateId`, `employerId`, `companyId` hay `userId` gửi từ body/query string; luôn suy ra danh tính từ JWT Claims đã xác thực.

---

## 4. Ma trận phân quyền tuyến giao diện Frontend (`frontend/app/routes.ts` & `guards/`)

Các guard hiện có tại `frontend/app/guards/`:
- `requireAuth(returnTo?)`: kiểm tra `useAuthStore.getState().user`; nếu chưa đăng nhập → chuyển hướng `/login?returnTo=<encoded>`.
- `requireRole(roles, returnTo?)`: gọi `requireAuth`, sau đó kiểm tra `roles.includes(user.role)`; nếu sai vai trò → chuyển hướng `/hr` (nếu là `employer`) hoặc `/` (các vai trò còn lại).
- `getHrWorkspaceRedirect(role, pathname)`: giữ user vai trò `employer` trong các màn hình workspace HR đã đăng ký (`/hr`, `/hr/jobs`, `/hr/pipeline`, `/hr/interviews`, `/hr/company`, `/hr/profile`).

| Nhóm tuyến (`routes.ts`) | Layout | Vai trò mong đợi | Ghi chú bảo vệ |
| :--- | :--- | :--- | :--- |
| `/`, `/jobs`, `/jobs/:jobId` | `PublicLayout` | Public | Ai cũng xem được. |
| `/jobs/:jobId/apply`, `/cv/upload` | `PublicLayout` | `Candidate` | Đặt trong `PublicLayout` — cần đảm bảo guard đăng nhập/`Candidate` ở loader/component; Backend vẫn chặn `401`/`403`. |
| `/login`, `/login-employer`, `/login-admin`, `/register`, `/forgot-password`, `/reset-password` | `AuthLayout` | `Anonymous` | Các trang xác thực. |
| `/candidate/*` (`applications`, `cvs`, `personal-info`, `security`, `email-settings`, `job-alerts`, `notifications`, `change-password`) | `CandidateLayout` | `Candidate` | Bảo vệ bằng `requireRole(["candidate"])` và Backend `[Authorize(Roles = "Candidate")]`. |
| `/hr/*` (`""`, `jobs`, `pipeline`, `company`, `profile`) | `HRLayout` | `Employer` | Bảo vệ bằng `requireRole(["employer"])`, `getHrWorkspaceRedirect` và Backend `[Authorize(Roles = "Employer")]`. |
| `/admin/*` (`""`, `users`, `companies`, `jobs`, `audit-logs`, `roles`, `config`) | `AdminLayout` | `Admin` | Bảo vệ bằng `requireRole(["admin"])` và Backend `[Authorize(Roles = "Admin")]`. |

> **Lưu ý:** Guard ở Frontend chỉ phục vụ trải nghiệm người dùng; **Backend API luôn là lớp kiểm tra bảo mật cuối cùng**.

---

## 5. Phân quyền kênh nội bộ (Backend ↔ AI Service)

| Kênh / Endpoint | Nguồn gọi hợp lệ | Xác thực | Yêu cầu bảo mật |
| :--- | :--- | :--- | :--- |
| `POST /api/internal/cvs/{cvId}/ai-callback` (`InternalAiController.cs`) | Dịch vụ AI nội bộ | `X-Internal-Api-Key` (`InternalAi:ApiKey`) | **Ghi nhận hiện trạng cần siết bảo mật:** Controller đang dùng `[AllowAnonymous]` và kiểm tra key **tùy chọn** (`if (!string.IsNullOrEmpty(configuredApiKey))`) bằng toán tử `!=`. Khuyến nghị **bắt buộc** cấu hình key trong mọi môi trường và chuyển sang so khớp hằng thời gian (`CryptographicOperations.FixedTimeEquals`). |
| `training/lightweight_cv` (`127.0.0.1:8001`: `/extract-pdf`, `/jobs/prepare`, `/review`) | Chỉ `FutureCV.Api` | `X-Internal-API-Key` (`hmac.compare_digest`) | Không public cổng `8001`, tắt Browser CORS, cấm gọi trực tiếp từ Frontend. |
| `backend-ai` (`127.0.0.1:8000`: `/api/v1/cv/*`, `/api/v1/job/match`, `/api/v1/candidates/rank`) | Chỉ `FutureCV.Api` | `X-Internal-API-Key` (`hmac.compare_digest`) | Không public cổng `8000`, tắt Browser CORS, không kết nối PostgreSQL. |
| Tuyệt đối cấm trên Frontend | Browser / `VITE_*` | — | **CẤM** lưu `INTERNAL_API_KEY` trong `VITE_*` hoặc gọi trực tiếp AI Service từ trình duyệt. |
