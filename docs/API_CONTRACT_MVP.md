# Hợp đồng API (API Contract) — FutureCV (Phạm vi MVP)

> **Phiên bản tài liệu:** 1.1 (đồng bộ với Controllers và AI Services hiện tại)  
> **Căn cứ phạm vi:** [FutureCV_Pham_vi_MVP.pdf](../FutureCV_Pham_vi_MVP.pdf)  
> **Tài liệu liên quan:** [ARCHITECTURE.md](./ARCHITECTURE.md) · [ERD_MVP.md](./ERD_MVP.md)

Tài liệu này đặc tả chi tiết **External REST API** (giữa React Frontend và ASP.NET Core API) theo 5 nhóm chức năng MVP, và **Unified Internal AI API** (giữa ASP.NET Core API và Python FastAPI AI Service) cho 2 động cơ AI cốt lõi.

---

## 1. Quy ước chung (Conventions)

### 1.1. Base URL & Giao thức
| Kênh giao tiếp | Base URL (tham khảo local) | Ghi chú |
| :--- | :--- | :--- |
| **External API (Public)** | `https://localhost:7000/api` (`http://localhost:5000/api`) | Giao thức JSON UTF-8, CORS giới hạn đúng origin của Frontend. |
| **Internal AI API (Private)** | `http://127.0.0.1:8001` hoặc hostname Docker nội bộ | Chỉ gọi từ Backend, tắt CORS trình duyệt, không public ra Internet. |

### 1.2. Xác thực & Phân quyền
- **External API:** Sử dụng JWT Access Token kết hợp Refresh Token lưu trong **`HttpOnly` Cookie** (thông qua `TokenCookieService`), kèm phân quyền RBAC theo 3 vai trò: `Candidate`, `Employer`, `Admin`.
- **Ownership Check:** Mọi endpoint thao tác trên tài nguyên cá nhân/doanh nghiệp (`cvs`, `applications`, `jobs` của employer) đều kiểm tra quyền sở hữu ở tầng Backend trước khi đọc/ghi hoặc cấp signed URL.
- **Internal AI API:** Bắt buộc gửi header `X-Internal-API-Key` (so khớp hằng thời gian `hmac.compare_digest`) và khuyến nghị kèm `X-Correlation-Id` để truy vết log.

### 1.3. Định dạng Response & Phân trang
Bám sát `ApiControllerBase.cs` và `PagedResult<T>` hiện có trong Backend:
- **Thành công (`200 OK` / `201 Created`):** Trả trực tiếp payload JSON của đối tượng `Data`.
- **Phân trang (`PagedResult<T>`):**

```json
{
  "items": [],
  "totalCount": 42,
  "pageIndex": 1,
  "pageSize": 10,
  "totalPages": 5,
  "hasPreviousPage": false,
  "hasNextPage": true
}
```

- **Lỗi (mapped từ `ServiceErrorType`):**

```json
{
  "message": "Mô tả lỗi ngắn gọn, an toàn để hiển thị cho người dùng."
}
```

### 1.4. Bảng mã HTTP sử dụng
| Mã HTTP | Ý nghĩa | Trường hợp áp dụng |
| :--- | :--- | :--- |
| `200` | OK | Truy vấn/cập nhật/xóa thành công. |
| `201` | Created | Đăng ký, tạo tin tuyển dụng, nộp đơn ứng tuyển, tải CV thành công. |
| `400` | Bad Request | Dữ liệu đầu vào không hợp lệ, sai định dạng tệp (không phải PDF hoặc > 5 MB). |
| `401` | Unauthorized | Chưa đăng nhập, token hết hạn hoặc thiếu/sai `X-Internal-API-Key`. |
| `403` | Forbidden | Sai vai trò RBAC hoặc không có quyền sở hữu tài nguyên. |
| `404` | Not Found | Không tìm thấy tài nguyên (`Job`, `CandidateCv`, `JobApplication`, `User`). |
| `409` | Conflict | Email đã tồn tại, ứng viên đã ứng tuyển trùng tin tuyển dụng. |
| `422` | Unprocessable Entity | Dữ liệu CV/JD chưa đủ điều kiện phân tích (chuyển về trạng thái `needs_review`, không gán điểm giả định). |
| `500` | Internal Server Error | Lỗi hạ tầng không mong muốn (DB, Cloudinary). |
| `503` | Service Unavailable | AI Service bận, timeout hoặc chưa cấu hình (`status: "unavailable"`). |

### 1.5. Ràng buộc đặc thù của phạm vi MVP
1. **Một CV PDF active cho mỗi ứng viên:** Khi ứng viên gọi `POST /api/candidate/cvs` với tệp PDF mới, hệ thống thay thế (đánh dấu `IsPrimary = true` cho bản mới và soft-delete/deactivate bản cũ).
2. **Ý nghĩa của `matchScore = null`:** Khi `AI Matching Engine` trả `status: "needs_review"`, `matchScore` là `null` — **không phải `0` điểm**. Frontend phải hiển thị trạng thái *“Cần kiểm tra”*.
3. **Human-in-the-loop:** Không API nào tự động chuyển trạng thái ứng tuyển (`Rejected`/`Hired`) dựa trên điểm AI.

---

## 2. External REST API (Frontend ↔ ASP.NET Core)

### 2.1. Nhóm 01 — Tài khoản và Hồ sơ

| Method | Route | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register/candidate` | Public | Đăng ký tài khoản ứng viên. |
| `POST` | `/api/auth/register/employer` | Public | Đăng ký tài khoản nhà tuyển dụng. |
| `POST` | `/api/auth/login` | Public | Đăng nhập, cấp cặp JWT & RefreshToken cookie. |
| `POST` | `/api/auth/refresh` | Public (Cookie) | Làm mới Access Token từ Refresh Token hợp lệ. |
| `POST` | `/api/auth/logout` | Auth | Đăng xuất và thu hồi Refresh Token hiện tại. |
| `POST` | `/api/auth/change-password` | Auth | Đổi mật khẩu tài khoản hiện tại. |
| `GET` | `/api/candidate/profile` | Candidate | Lấy hồ sơ cá nhân ứng viên. |
| `PUT` | `/api/candidate/profile` | Candidate | Cập nhật thông tin cá nhân ứng viên. |
| `POST` | `/api/candidate/profile/avatar` | Candidate | Tải lên ảnh đại diện (JPG/PNG <= 5 MB). |
| `GET` | `/api/employer/profile` | Employer | Lấy hồ sơ nhà tuyển dụng. |
| `PUT` | `/api/employer/profile` | Employer | Cập nhật hồ sơ nhà tuyển dụng. |
| `GET` | `/api/employer/company` | Employer | Lấy thông tin công ty của nhà tuyển dụng. |
| `POST` | `/api/employer/company` | Employer | Tạo hồ sơ công ty mới (mặc định `Pending`). |
| `PUT` | `/api/employer/company` | Employer | Cập nhật hồ sơ công ty. |
| `POST` | `/api/employer/company/logo` | Employer | Tải lên logo công ty (JPG/PNG <= 5 MB). |

*(Các route bổ sung hiện có như `forgot-password`, `reset-password`, `logout-all`, `google/*` được giữ nguyên nếu cấu hình SMTP/OAuth sẵn sàng.)*

---

### 2.2. Nhóm 02 — Quản lý và Phân tích CV (1 CV PDF active)

| Method | Route | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/candidate/cvs` | Candidate | Tải lên hoặc **thay thế** CV PDF duy nhất đang hoạt động (`multipart/form-data`, chỉ nhận PDF <= 5 MB, <= 50 trang). |
| `GET` | `/api/candidate/cvs` | Candidate | Lấy CV PDF hiện hành của ứng viên (MVP: tối đa 1 bản `IsPrimary = true`). |
| `GET` | `/api/candidate/cvs/{id}/preview-url` | Candidate (Owner) | Cấp **signed URL ngắn hạn (2 phút)** từ Cloudinary private ACL để xem trước PDF inline. |
| `GET` | `/api/candidate/cvs/{id}/structured-data` | Candidate (Owner) | Lấy dữ liệu đã trích xuất (`skills`, `experiences`, `educations`, `projects`). |
| `POST` | `/api/candidate/cvs/{id}/analyze` | Candidate (Owner) | **[Planned — Chưa có trong `CandidateProfileController` hiện tại]** Dự kiến kích hoạt **AI CV Parser** để trích xuất `RawText` và `StructuredCv` từ PDF (không chấm điểm tổng quát). *Hiện tại, PDF được trích xuất qua luồng callback nội bộ (`POST /api/internal/cvs/{cvId}/ai-callback`) hoặc lazy-extract khi ứng viên gọi `preview-match`.* |

*(Các endpoint CV & hồ sơ phụ trợ khác đang có trong `CandidateProfileController`: `GET /api/candidate/cvs/{id}`, `PATCH /api/candidate/cvs/{id}/title`, `DELETE /api/candidate/cvs/{id}`.)*

#### Ví dụ: `POST /api/candidate/cvs` (`201 Created`)
- **Request:** `multipart/form-data` với trường `file` (`.pdf`, `application/pdf`, `<= 5 MB`).
- **Response (`201 Created`):**

```json
{
  "id": "8e4f9a21-6c30-4f7a-9b1c-2d3e4f5a6b7c",
  "title": "CV_Backend_DotNet.pdf",
  "fileType": "PDF",
  "fileSizeBytes": 245120,
  "parseStatus": "Pending",
  "isPrimary": true,
  "createdAt": "2026-12-28T14:20:00Z"
}
```

#### Ví dụ: `GET /api/candidate/cvs/{id}/structured-data` (`200 OK`)

```json
{
  "cvId": "8e4f9a21-6c30-4f7a-9b1c-2d3e4f5a6b7c",
  "parseStatus": "Completed",
  "modelVersion": "cv-parser-v1",
  "parsedAt": "2026-12-28T14:20:04Z",
  "skills": ["C#", ".NET 8", "PostgreSQL", "Docker"],
  "experiences": [
    {
      "companyName": "TechCorp VN",
      "position": "Backend Developer",
      "startDate": "2024-06-01",
      "endDate": null,
      "isCurrent": true,
      "description": "Phát triển REST API bằng ASP.NET Core và PostgreSQL."
    }
  ],
  "educations": [
    {
      "school": "ĐH Bách Khoa",
      "degree": "Cử nhân",
      "major": "Kỹ thuật Phần mềm",
      "startYear": 2020,
      "endYear": 2024
    }
  ],
  "projects": [
    {
      "name": "FutureCV",
      "role": "Backend Engineer",
      "description": "Hệ thống đối chiếu CV với JD dùng FastAPI và .NET 8."
    }
  ]
}
```

---

### 2.3. Nhóm 03 — Tìm việc và Ứng tuyển

| Method | Route | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/jobs` | Public | Tìm kiếm & lọc tin tuyển dụng đã duyệt/đang mở (`keyword`, `categoryId`, `levelId`, `employmentTypeId`, `locationId`, `salaryMin`, `salaryMax`, `pageIndex`, `pageSize`). |
| `GET` | `/api/jobs/{id}` | Public | Xem chi tiết tin tuyển dụng. |
| `GET` | `/api/jobs/categories` | Public | Danh mục ngành nghề. |
| `GET` | `/api/jobs/levels` | Public | Danh mục cấp bậc. |
| `GET` | `/api/jobs/employment-types` | Public | Danh mục hình thức làm việc. |
| `GET` | `/api/jobs/locations` | Public | Danh mục địa điểm. |
| `GET` | `/api/skills` | Public | Danh mục kỹ năng dùng chung. |
| `GET` | `/api/candidate/jobs/suggestions` | Candidate | Gợi ý việc làm phù hợp với CV hiện hành (dùng kết quả từ `AI Matching Engine`). |
| `POST` | `/api/candidate/jobs/{jobId}/preview-match` | Candidate | Phân tích mức độ phù hợp giữa CV chỉ định và JD, trả điểm, giải thích bằng chứng và kỹ năng chưa thể hiện. |
| `POST` | `/api/candidate/jobs/{jobId}/apply` | Candidate | Nộp đơn ứng tuyển cho tin tuyển dụng (kèm `cvId`, `coverLetter?`). Trả `409` nếu đã ứng tuyển. |
| `GET` | `/api/candidate/applications` | Candidate | Danh sách hồ sơ đã ứng tuyển và trạng thái hiện tại (`PagedResult`). |
| `GET` | `/api/candidate/applications/{id}` | Candidate (Owner) | Chi tiết hồ sơ ứng tuyển và lịch sử trạng thái. |
| `PATCH` | `/api/candidate/applications/{id}/withdraw` | Candidate (Owner) | Rút hồ sơ ứng tuyển (chuyển sang `Withdrawn`). |

*(Các endpoint phụ trợ khác đang có trong `JobsController`: `GET /api/jobs/home-highlights`, `POST /api/jobs/{id}/report`.)*

#### Ví dụ: `POST /api/candidate/jobs/{jobId}/preview-match` (`200 OK`)
- **Request:**

```json
{
  "cvId": "8e4f9a21-6c30-4f7a-9b1c-2d3e4f5a6b7c"
}
```

- **Response (`200 OK`):**

```json
{
  "jobId": "3f1c2b4a-9e8d-4a7b-8c6d-1e2f3a4b5c6d",
  "cvId": "8e4f9a21-6c30-4f7a-9b1c-2d3e4f5a6b7c",
  "matchSource": "evidence",
  "status": "ready",
  "matchScore": 78,
  "scoreScope": "recognized_skills_and_experience",
  "matchedSkills": ["C#", ".NET 8", "PostgreSQL"],
  "missingSkills": ["Redis", "Kubernetes"],
  "improvementSuggestions": [
    "Bổ sung dự án hoặc kinh nghiệm sử dụng Redis (caching) nếu có.",
    "Làm rõ quy mô triển khai thực tế với PostgreSQL."
  ],
  "explanation": "CV đáp ứng tốt nền tảng .NET 8 và PostgreSQL; chưa có bằng chứng rõ về Redis và Kubernetes.",
  "criteriaEvidence": [
    {
      "criterion": "Kinh nghiệm ASP.NET Core / .NET 8",
      "required": true,
      "weight": 0.35,
      "verdict": "met",
      "evidenceQuotes": ["Phát triển REST API bằng ASP.NET Core và PostgreSQL."]
    },
    {
      "criterion": "Kinh nghiệm tối ưu với Redis",
      "required": false,
      "weight": 0.15,
      "verdict": "not_evidenced",
      "evidenceQuotes": []
    }
  ]
}
```

> Khi `AI Service` không sẵn sàng, endpoint trả `status: "unavailable"`, `matchScore: null` và thông báo cho phép thử lại; người dùng vẫn có thể ứng tuyển bình thường qua `POST /api/candidate/jobs/{jobId}/apply`.

---

### 2.4. Nhóm 04 — Quản lý tuyển dụng

| Method | Route | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/employer/jobs` | Employer | Đăng tin tuyển dụng mới (mặc định `Draft` hoặc gửi duyệt `Pending`). |
| `GET` | `/api/employer/jobs` | Employer | Danh sách tin tuyển dụng của công ty (`PagedResult`). |
| `GET` | `/api/employer/jobs/{id}` | Employer (Owner) | Xem chi tiết tin tuyển dụng. |
| `PUT` | `/api/employer/jobs/{id}` | Employer (Owner) | Sửa nội dung tin tuyển dụng (khi sửa `Description`/`Requirements`, làm mới `jdContentHash` để vô hiệu hóa cache cũ). |
| `PATCH` | `/api/employer/jobs/{id}/status` | Employer (Owner) | Đóng/mở tin tuyển dụng (`isActive: true | false`). |
| `GET` | `/api/employer/jobs/{jobId}/applications` | Employer (Owner) | Danh sách hồ sơ ứng tuyển **xếp hạng theo `matchScore` giảm dần** (đưa các hồ sơ `needs_review` hiển thị rõ để kiểm tra thủ công). |
| `GET` | `/api/employer/applications/{id}` | Employer (Owner) | Xem chi tiết 1 hồ sơ ứng tuyển, giải thích kết quả AI và lịch sử trạng thái. |
| `GET` | `/api/employer/applications/{id}/cv-preview-url` | Employer (Owner) | Cấp **signed URL ngắn hạn (2 phút)** xem trước PDF CV của ứng viên đã nộp vào tin của công ty. |
| `PATCH` | `/api/employer/applications/{id}/status` | Employer (Owner) | Cập nhật trạng thái hồ sơ ứng tuyển (ghi nhận vào `ApplicationStatusHistories`). |

*(Các endpoint phụ trợ khác đang có trong `EmployerJobsController` & `EmployerApplicationsController`: `DELETE /api/employer/jobs/{id}`, `PUT /api/employer/applications/{id}/evaluation`, `GET /api/employer/jobs/{jobId}/pipeline`.)*

#### Ví dụ: `GET /api/employer/jobs/{jobId}/applications?sortBy=matchScore&order=desc&pageIndex=1&pageSize=10` (`200 OK`)

```json
{
  "items": [
    {
      "applicationId": "a1b2c3d4-0001-4000-8000-000000000001",
      "candidateId": "c1b2c3d4-0002-4000-8000-000000000002",
      "candidateName": "Nguyễn Văn A",
      "cvId": "8e4f9a21-6c30-4f7a-9b1c-2d3e4f5a6b7c",
      "status": "Screening",
      "appliedAt": "2026-12-28T10:15:00Z",
      "matchStatus": "ready",
      "matchScore": 82,
      "matchExplanation": "Đáp ứng đầy đủ .NET 8, PostgreSQL và có dự án thực tế; thiếu Redis.",
      "matchedSkills": ["C#", ".NET 8", "PostgreSQL"],
      "missingSkills": ["Redis"]
    }
  ],
  "totalCount": 1,
  "pageIndex": 1,
  "pageSize": 10,
  "totalPages": 1,
  "hasPreviousPage": false,
  "hasNextPage": false
}
```

#### Ví dụ: `PATCH /api/employer/applications/{id}/status` (`200 OK`)
- **Request:**

```json
{
  "status": "Interview",
  "reason": "Đáp ứng yêu cầu kỹ thuật cốt lõi, mời phỏng vấn vòng 1."
}
```

---

### 2.5. Nhóm 05 — Quản trị hệ thống

| Method | Route | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/users` | Admin | Danh sách tài khoản người dùng (`search`, `role`, `isLocked`, phân trang). |
| `POST` | `/api/admin/users/{id}/lock` | Admin | Khóa tài khoản vi phạm (kèm `reason?`), thu hồi phiên hoạt động và ghi `AuditLog`. |
| `POST` | `/api/admin/users/{id}/unlock` | Admin | Mở khóa tài khoản và ghi `AuditLog`. |
| `GET` | `/api/admin/jobs` | Admin | Danh sách tin tuyển dụng để kiểm duyệt (`approvalStatus`, `isBanned`, phân trang). |
| `PATCH` | `/api/admin/jobs/{id}/approval` | Admin | Duyệt (`Approved`) hoặc từ chối (`Rejected` kèm `rejectionReason`) tin tuyển dụng. |
| `POST` | `/api/admin/jobs/{id}/ban` | Admin | Cấm/gỡ khẩn cấp tin tuyển dụng vi phạm (kèm `reason`). |
| `POST` | `/api/admin/jobs/{id}/unban` | Admin | Gỡ lệnh cấm tin tuyển dụng. |
| `GET` | `/api/admin/audit-logs` | Admin | Truy vết nhật ký thao tác quản trị (`userId`, `action`, `entityType`, phân trang). |

*(Các endpoint phụ trợ khác đang có trong `AdminController`: `GET /api/admin/companies`, `PUT /api/admin/companies/{id}/status`, `POST /api/admin/companies/{id}/approve`, `POST /api/admin/companies/{id}/reject`, `GET /api/admin/job-reports`, `GET /api/admin/job-reports/{id}`, `PATCH /api/admin/job-reports/{id}/resolve`, `GET /api/admin/dashboard`.)*

---

## 3. Internal AI API Contract (ASP.NET Core ↔ Python FastAPI)

Hiện tại repository đang có **hai dịch vụ AI chạy song song** với bộ route riêng. Mục 3.2 liệt kê **đúng các endpoint đang tồn tại trong mã nguồn** để tránh gọi nhầm route; Mục 3.3 đặc tả **hợp đồng hợp nhất mục tiêu (Planned)** nhằm chuẩn hóa giao tiếp sau này.

### 3.1. Header bắt buộc
- `X-Internal-API-Key: <chuoi-bi-mat-toi-thieu-32-ky-tu>`
- `X-Correlation-Id: <guid>`
- `Content-Type: application/json`

### 3.2. Endpoints nội bộ hiện đang chạy trong mã nguồn (Current Implemented Endpoints)

| Dịch vụ | Method | Route thực tế | Mục đích |
| :--- | :--- | :--- | :--- |
| `training/lightweight_cv/server.py` (cổng `8001`, cờ `EvidenceAi:Enabled`) | `GET` | `/health` | Liveness/readiness của dịch vụ CPU `retrieval-mlp-r2`. |
| `training/lightweight_cv/server.py` (cổng `8001`) | `POST` | `/extract-pdf` | Trích xuất `rawText` từ PDF base64 (giới hạn 5 MB, 50 trang, 30.000 ký tự, timeout 15 giây). |
| `training/lightweight_cv/server.py` (cổng `8001`) | `POST` | `/jobs/prepare` | Chuẩn hóa JD theo `jd_parser_v2.py` thành `jd_profile`. |
| `training/lightweight_cv/server.py` (cổng `8001`) | `POST` | `/review` | Chấm bằng chứng đối chiếu `(CV, JD)` bằng mô hình E5 + MLP CPU offline. |
| `backend-ai` (cổng `8000`) | `GET` | `/health` | Liveness probe. |
| `backend-ai` (cổng `8000`) | `GET` | `/ready` | Readiness probe. |
| `backend-ai` (cổng `8000`) | `POST` | `/api/v1/cv/analyze` | Tải PDF (`multipart/form-data`) để trích xuất cấu trúc CV. |
| `backend-ai` (cổng `8000`) | `POST` | `/api/v1/cv/analyze-text` | Phân tích văn bản CV đã trích xuất sẵn. |
| `backend-ai` (cổng `8000`) | `POST` | `/api/v1/cv/improve` | Alias tương thích của `/api/v1/cv/analyze-text`. |
| `backend-ai` (cổng `8000`) | `POST` | `/api/v1/job/match` | So khớp 1 CV có cấu trúc với 1 JD. |
| `backend-ai` (cổng `8000`) | `POST` | `/api/v1/candidates/rank` | Xếp hạng danh sách ứng viên cho 1 JD (dùng chung engine với `/api/v1/job/match`). |

### 3.3. Hợp đồng hợp nhất mục tiêu (Target Unified Contract — [Target / Planned])

Các route `/api/internal/ai/...` dưới đây **chưa được triển khai trong mã nguồn hiện tại**; đây là hợp đồng đích để hợp nhất hai dịch vụ AI đứng sau ASP.NET Core:

| Method | Route thống nhất **[Target / Planned]** | Ánh xạ từ mã nguồn hiện tại | Mục đích |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | `health.py` / `server.py` | Liveness probe. |
| `GET` | `/ready` | `health.py` | Readiness probe (xác nhận model/weights đã nạp). |
| `POST` | `/api/internal/ai/cv/parse` | `/extract-pdf` (`lightweight_cv`) + `/api/v1/cv/analyze` (`backend-ai`) | **AI CV Parser:** Trích xuất `rawText` và `structuredCv` từ PDF (giới hạn 5 MB, 50 trang, 30.000 ký tự, timeout 15 giây). |
| `POST` | `/api/internal/ai/matching/evaluate` | `/review` (`lightweight_cv`) + `/api/v1/job/match` (`backend-ai`) | **AI Matching Engine (1–1):** Tính điểm phù hợp, giải thích bằng chứng và kỹ năng thiếu cho cặp `(CV, JD)`. |
| `POST` | `/api/internal/ai/matching/rank` | `/api/v1/candidates/rank` (`backend-ai`) | **AI Matching Engine (batch):** Xếp hạng danh sách ứng viên cho 1 JD hoặc danh sách JD cho 1 CV, dùng chung cùng công thức tính điểm của `/evaluate`. |

### 3.4. Payload chi tiết mục tiêu: `POST /api/internal/ai/cv/parse` **[Target / Planned]**
- **Request:**

```json
{
  "cvId": "8e4f9a21-6c30-4f7a-9b1c-2d3e4f5a6b7c",
  "pdfBase64": "<base64-pdf-content>",
  "languageHint": "vi"
}
```

- **Response (`200 OK`):**

```json
{
  "status": "completed",
  "engineVersion": "cv-parser-v1",
  "pageCount": 2,
  "rawText": "Nguyễn Văn A - Backend Developer...",
  "structuredCv": {
    "skills": ["C#", ".NET 8", "PostgreSQL"],
    "experiences": [
      {
        "companyName": "TechCorp VN",
        "position": "Backend Developer",
        "startDate": "2024-06-01",
        "endDate": null,
        "isCurrent": true,
        "description": "Phát triển REST API bằng ASP.NET Core."
      }
    ],
    "educations": [
      {
        "school": "ĐH Bách Khoa",
        "degree": "Cử nhân",
        "major": "Kỹ thuật Phần mềm",
        "startYear": 2020,
        "endYear": 2024
      }
    ],
    "projects": [
      {
        "name": "FutureCV",
        "role": "Backend Engineer",
        "description": "Hệ thống đối chiếu CV với JD."
      }
    ]
  }
}
```

### 3.5. Payload chi tiết mục tiêu: `POST /api/internal/ai/matching/evaluate` **[Target / Planned]**
- **Request:**

```json
{
  "cvId": "8e4f9a21-6c30-4f7a-9b1c-2d3e4f5a6b7c",
  "jobId": "3f1c2b4a-9e8d-4a7b-8c6d-1e2f3a4b5c6d",
  "cv": {
    "rawText": "Nguyễn Văn A - Backend Developer...",
    "structuredCv": {
      "skills": ["C#", ".NET 8", "PostgreSQL"],
      "experiences": [],
      "educations": [],
      "projects": []
    }
  },
  "jd": {
    "title": "Backend Developer (.NET)",
    "requirementsText": "Thành thạo .NET 8, PostgreSQL. Ưu tiên biết Redis.",
    "descriptionText": "Xây dựng API tuyển dụng...",
    "requiredSkills": ["C#", ".NET 8", "PostgreSQL"],
    "preferredSkills": ["Redis"]
  }
}
```

- **Response (`200 OK`):**

```json
{
  "status": "ready",
  "engineVersion": "retrieval-mlp-r2",
  "reviewPolicyVersion": "jd-evidence-v2.1",
  "matchScore": 78,
  "scoreScope": "recognized_skills_and_experience",
  "matchedSkills": ["C#", ".NET 8", "PostgreSQL"],
  "missingSkills": ["Redis"],
  "improvementSuggestions": [
    "Thể hiện rõ kinh nghiệm sử dụng Redis nếu có trong dự án thực tế."
  ],
  "explanation": "Đáp ứng các kỹ năng bắt buộc (.NET 8, PostgreSQL); chưa có bằng chứng về Redis.",
  "criteriaEvidence": [
    {
      "criterion": "Thành thạo .NET 8",
      "required": true,
      "weight": 0.4,
      "verdict": "met",
      "evidenceQuotes": ["Backend Developer - Phát triển API với .NET 8"]
    }
  ],
  "unresolvedCriteria": []
}
```

### 3.6. Quy tắc xử lý lỗi & Graceful Degradation
- **`HTTP 422` (từ AI):** Dữ liệu JD không tách được điều kiện hoặc PDF không đọc được văn bản → Backend trả về `status: "needs_review"`, `matchScore: null`, giữ lại `unresolvedCriteria` để người dùng đối chiếu.
- **`HTTP 503` / Timeout:** Backend **không** đánh lỗi `500` cho toàn trang; trả `status: "unavailable"`, `matchScore: null` kèm tùy chọn thử lại. Luồng ứng tuyển và quản lý tuyển dụng vẫn hoạt động bình thường.
- **Không ghi log nhạy cảm:** Không log `rawText`, `pdfBase64` hoặc giá trị `X-Internal-API-Key`.

---

## 4. Danh mục API ngoài phạm vi MVP & Trạng thái dọn dẹp

Bảng dưới đây đối chiếu trạng thái các endpoint ngoài phạm vi MVP trong mã nguồn hiện tại:

| Endpoint | Trạng thái trong mã nguồn | Lý do loại trừ khỏi MVP |
| :--- | :--- | :--- |
| `POST /api/v1/assistant/chat` (`backend-ai`) | **Đã gỡ bỏ khỏi mã nguồn** | Tư vấn nghề nghiệp qua chatbot — ngoài phạm vi MVP. |
| `GET /api/candidate/cvs/{id}/analysis` *(điểm chất lượng tổng quát)* | **Đã gỡ bỏ khỏi mã nguồn** | Chấm điểm CV tổng quát không gắn JD — ngoài phạm vi MVP. |
| `PUT /api/candidate/cvs/{id}/select` | **Đã gỡ bỏ khỏi mã nguồn** | Quản lý nhiều phiên bản CV — MVP chỉ dùng 1 CV PDF active. |
| `PUT /api/candidate/cvs/{id}/structured-data` & `/revert` | **Đã gỡ bỏ khỏi mã nguồn** | Phục vụ luồng soạn/chỉnh sửa CV trực tuyến — ngoài phạm vi MVP. |
| `POST /api/candidate/jobs/{jobId}/save`, `GET /api/candidate/saved-jobs` | **Đã gỡ bỏ khỏi mã nguồn** | Tính năng lưu việc làm — ghi chú *có thể bổ sung sau*. |
| `GET /api/employer/jobs/{jobId}/pipeline/export`, `analytics` | **Đã gỡ bỏ khỏi mã nguồn** | Báo cáo/xuất CSV nâng cao — không thuộc phạm vi MVP lõi. |
| `POST/PUT/DELETE /api/candidate/certificates` | **Vẫn còn trong `CandidateProfileController`** | Không bắt buộc trong bản chốt MVP — khuyến nghị ẩn ở UI/tắt khi phát hành. |
