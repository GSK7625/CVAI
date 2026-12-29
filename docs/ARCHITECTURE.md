# Tài liệu Kiến trúc Hệ thống — FutureCV (Phạm vi MVP)

> **Phiên bản tài liệu:** 1.1 (đồng bộ với mã nguồn sau dọn dẹp MVP)  
> **Căn cứ phạm vi:** [FutureCV_Pham_vi_MVP.pdf](../FutureCV_Pham_vi_MVP.pdf)  
> **Mục đích:** Đặc tả kiến trúc hệ thống chuẩn phục vụ báo cáo kỹ thuật, thiết kế chi tiết và triển khai phiên bản MVP.

---

## 1. Giới thiệu & Phạm vi MVP

### 1.1. Mục tiêu hệ thống
**FutureCV** là nền tảng tuyển dụng ứng dụng trí tuệ nhân tạo để đối chiếu **hồ sơ ứng viên (CV)** với **bản mô tả công việc (JD)**, hướng tới hai mục tiêu chính:
- **Ứng viên:** Tìm được vị trí phù hợp, hiểu rõ mức độ đáp ứng yêu cầu và biết những kỹ năng CV chưa thể hiện rõ đối với từng công việc.
- **Nhà tuyển dụng:** Xác định nhanh các hồ sơ cần ưu tiên xem trước thông qua xếp hạng có giải thích bằng chứng; con người giữ quyền quyết định tuyển dụng cuối cùng.

### 1.2. Năm nhóm chức năng cốt lõi
| Mã | Nhóm chức năng | Mô tả phạm vi MVP |
| :--- | :--- | :--- |
| **01** | **Tài khoản và hồ sơ** | Đăng ký, đăng nhập, quản lý thông tin cá nhân; nhà tuyển dụng quản lý hồ sơ công ty; phân quyền theo vai trò (`Candidate`, `Employer`, `Admin`). |
| **02** | **Quản lý và phân tích CV** | Ứng viên tải lên, xem trước và thay thế **một** CV dạng PDF đang hoạt động; AI trích xuất kỹ năng, kinh nghiệm, học vấn và dự án. |
| **03** | **Tìm việc và ứng tuyển** | Tìm kiếm, lọc, xem chi tiết việc làm, ứng tuyển và theo dõi trạng thái hồ sơ; AI gợi ý việc làm, giải thích điểm phù hợp và chỉ ra kỹ năng CV chưa thể hiện. |
| **04** | **Quản lý tuyển dụng** | Nhà tuyển dụng đăng, sửa, đóng tin; xem CV và cập nhật trạng thái ứng tuyển; AI xếp hạng hồ sơ theo từng tin và giải thích kết quả. |
| **05** | **Quản trị hệ thống** | Quản trị viên quản lý tài khoản, khóa tài khoản vi phạm và kiểm duyệt tin tuyển dụng. |

### 1.3. Hai động cơ AI cốt lõi
1. **AI CV Parser:** Chuyển nội dung CV dạng PDF thành dữ liệu có cấu trúc (`skills`, `experiences`, `educations`, `projects`) để hệ thống có thể đối chiếu với yêu cầu tuyển dụng.
2. **AI Matching Engine:** Tính điểm phù hợp cho từng cặp `(CV, JD)` kèm bằng chứng giải thích và danh sách kỹ năng chưa thể hiện. Hệ thống sử dụng **cùng một kết quả** cho cả ba nghiệp vụ: gợi ý việc làm, xếp hạng ứng viên và đề xuất cải thiện CV theo từng vị trí.

### 1.4. Ngoài phạm vi MVP
Phiên bản đầu **không** bao gồm:
- Soạn CV trực tuyến (CV Builder).
- Lưu trữ nhiều phiên bản CV trên một ứng viên.
- Chấm điểm chất lượng CV tổng quát (không gắn với JD cụ thể).
- Tư vấn nghề nghiệp qua chatbot.
- *(Tính năng lưu việc làm `SavedJob`: có thể bổ sung ở giai đoạn sau).*

---

## 2. Kiến trúc tổng thể (System Context & Container View)

FutureCV áp dụng mô hình **Modular Monolith** cho lớp nghiệp vụ lõi (ASP.NET Core .NET 8) kết hợp **Stateless AI Compute Service** (Python FastAPI) tách biệt hoàn toàn khỏi cơ sở dữ liệu và trình duyệt người dùng.

```mermaid
flowchart TD
    C["Ứng viên (Candidate)"] --> FE["Web App (React 19, React Router v8, TypeScript)"]
    E["Nhà tuyển dụng (Employer)"] --> FE
    A["Quản trị viên (Admin)"] --> FE

    FE -->|"HTTPS / REST + HttpOnly Cookie JWT"| API["ASP.NET Core API (.NET 8 - Modular Monolith)"]

    API -->|"EF Core / Npgsql"| DB[("PostgreSQL 15+")]
    API -->|"Private Upload & Signed URL"| ST["Cloudinary (Private PDF Storage)"]
    API -->|"SMTP / Email"| MAIL["Email Service"]

    API -->|"Internal HTTP + X-Internal-API-Key"| AI["Python FastAPI (Stateless AI Service)"]

    subgraph AI_CORE["Hai động cơ AI cốt lõi (Stateless)"]
        AI --> PARSER["AI CV Parser (PDF -> StructuredCv)"]
        AI --> MATCH["AI Matching Engine (CV x JD -> Score, Evidence, Gaps)"]
    end

    PARSER -->|"PyMuPDF / Model Runtime"| RT["Model Runtime (E5+MLP CPU / LLM Provider)"]
    MATCH --> RT
```

### Nguyên tắc kiến trúc bất biến
1. **Một cửa ngõ duy nhất (Single Entry Point):** Frontend chỉ giao tiếp với `ASP.NET Core API`, tuyệt đối không gọi trực tiếp sang AI Service.
2. **Dịch vụ AI phi trạng thái (Stateless AI):** AI Service không kết nối PostgreSQL, không sử dụng ORM và không lưu phiên người dùng. Mọi dữ liệu đầu vào được Backend truyền sang; kết quả trả về do Backend lưu trữ và kiểm soát vòng đời.
3. **Một nguồn kết quả so khớp dùng chung (Unified Matching Result):** Cùng một kết quả từ **AI Matching Engine** trên cặp `(CV, JD)` phục vụ nhất quán cho gợi ý việc làm, giải thích/chỉ ra kỹ năng thiếu cho ứng viên và xếp hạng hồ sơ cho nhà tuyển dụng.
4. **Con người giữ quyền quyết định (Human-in-the-loop):** Điểm AI và nhận xét chỉ hỗ trợ sắp xếp thứ tự ưu tiên và đối chiếu bằng chứng; trạng thái `needs_review` (hoặc `score = null`) được trả về khi thiếu bằng chứng thay vì gán điểm giả định. Nhà tuyển dụng là người quyết định cuối cùng.

---

## 3. Kiến trúc chi tiết từng tầng (Component View)

### 3.1. Frontend (`frontend/`)
- **Công nghệ:** React 19, React Router v8, TypeScript, Tailwind CSS v4, TanStack Query (quản lý server state & cache), Zustand (quản lý auth/UI state).
- **Cấu trúc phân hệ & Route Guards** (tại `frontend/app/features/` và `frontend/app/guards/`):
  - **Public / Auth:** Đăng ký, đăng nhập, tìm kiếm, lọc và xem chi tiết tin tuyển dụng.
  - **Candidate Workspace (`requireRole: Candidate`):** Hồ sơ cá nhân, quản lý **1 CV PDF** (tải lên, xem trước qua signed URL, thay thế), danh sách việc làm gợi ý, bảng giải thích điểm phù hợp & kỹ năng chưa thể hiện, ứng tuyển và theo dõi trạng thái hồ sơ.
  - **Employer Workspace (`requireRole: Employer`):** Hồ sơ công ty, đăng / sửa / đóng tin tuyển dụng, danh sách ứng viên đã xếp hạng theo điểm phù hợp kèm giải thích AI, xem CV PDF và cập nhật trạng thái ứng tuyển.
  - **Admin Workspace (`requireRole: Admin`):** Quản lý tài khoản, khóa/mở khóa tài khoản vi phạm, kiểm duyệt tin tuyển dụng (duyệt / từ chối / cấm tin).

### 3.2. Core Backend (`backend/` — Clean Architecture)
Tổ chức theo 4 tầng tách biệt phụ thuộc ngược (Dependency Inversion):

| Tầng | Project | Trách nhiệm & thành phần chính trong mã nguồn |
| :--- | :--- | :--- |
| **Presentation / Entry Point** | `FutureCV.Api` | Tiếp nhận HTTP REST, xác thực/phân quyền, Middleware xử lý lỗi tập trung, Swagger, CORS. Controllers gồm: `AuthController`, `JobsController`, `SkillsController`, `CandidateProfileController`, `CandidateApplicationsController`, `EmployerProfileController`, `EmployerJobsController`, `EmployerApplicationsController`, `AdminController`, `InternalAiController`. |
| **Application** | `FutureCV.Application` | Chứa các Use Cases cho 5 nhóm chức năng MVP, DTOs, Validators, và Interfaces (`IApplicationDbContext`, client giao tiếp AI, dịch vụ lưu trữ tệp). Chỉ phụ thuộc `FutureCV.Domain`. |
| **Domain** | `FutureCV.Domain` | Chứa Entities (kế thừa `BaseEntity`), Enums, Domain Exceptions và quy tắc nghiệp vụ cốt lõi. Không phụ thuộc bất kỳ framework bên ngoài nào. |
| **Infrastructure** | `FutureCV.Infrastructure` | Hiện thực hóa persistence với EF Core + PostgreSQL (`Npgsql`), Identity & `TokenCookieService` (JWT + RefreshToken), `CloudinaryFileStorage` (private ACL + signed URL), `EmailService`, và các HTTP Client nội bộ: `AiCvHttpClient`, `AiMatchingHttpClient`, `EvidenceReviewHttpClient`. |

### 3.3. AI Service Layer (`backend-ai/` & `training/lightweight_cv/`)
Được thiết kế theo **Hexagonal Architecture (Ports & Adapters)** nhằm tách biệt thuật toán lõi khỏi mô hình/nhà cung cấp cụ thể:

- **Tầng API (`app/api/`):** Router nội bộ, xác thực `X-Internal-API-Key`, gắn Correlation ID, xử lý ngoại lệ chuẩn hóa.
- **Tầng Application & Domain (`app/application/`, `app/domain/`):**
  - **AI CV Parser:** Tiếp nhận dữ liệu PDF (dạng stream/base64), trích xuất văn bản gốc (`RawText`) với cơ chế phòng vệ DoS (giới hạn 5 MB, tối đa 50 trang, giới hạn ký tự và worker timeout 15 giây), sau đó chuẩn hóa thành `StructuredCv` gồm `skills`, `experiences`, `educations`, `projects`.
  - **AI Matching Engine:**
    - Chuẩn hóa JD (tách tiêu chí/yêu cầu, mức ưu tiên, kỹ năng, kinh nghiệm và điều kiện bắt buộc/ưu tiên).
    - Tính điểm phù hợp `0–100` (hoặc `score = null` / trạng thái `needs_review` nếu yêu cầu chưa đủ bằng chứng hoặc ngoài phạm vi mô hình).
    - Trả về cấu trúc hợp nhất gồm: `matchScore`, `status`, `criteriaEvidence` (đoạn trích nguyên văn trong CV đối chiếu từng yêu cầu), `matchedSkills`, `missingSkills` và giải thích tiếng Việt.
- **Tầng Ports & Adapters (`app/ports/`, `app/infrastructure/`):** Cho phép hoán đổi linh hoạt giữa mô hình chạy CPU nội bộ (`retrieval-mlp-r2` sử dụng encoder E5 đã fine-tune + bộ phân loại MLP tại `training/lightweight_cv/`), nhà cung cấp LLM/Embedding (OpenAI/Gemini) hoặc Mock Provider khi kiểm thử cục bộ.

---

## 4. Luồng xử lý nghiệp vụ cốt lõi (Core Data Flows)

### 4.1. Luồng tải lên / thay thế CV PDF & AI CV Parser

```mermaid
sequenceDiagram
    participant C as Ứng viên (React)
    participant BE as ASP.NET Core API
    participant CL as Cloudinary (Private)
    participant DB as PostgreSQL
    participant AI as AI CV Parser (FastAPI)

    C->>BE: POST /api/candidate/cvs (file PDF)
    BE->>BE: Kiểm tra định dạng PDF, dung lượng <= 5 MB, quyền sở hữu
    BE->>CL: Upload private PDF (thay thế CV active theo phạm vi MVP)
    CL-->>BE: Trả về PublicId và URL private
    BE->>DB: Lưu CandidateCv (IsPrimary = true, ParseStatus = Pending) và CvParser
    BE->>AI: POST /parse (PDF bytes/base64, X-Internal-API-Key)
    alt Phân tích thành công
        AI-->>BE: RawText và StructuredCv (Skills, Experience, Education, Projects)
        BE->>DB: Cập nhật CvParser, ParseStatus = Completed, đồng bộ dữ liệu có cấu trúc
        BE-->>C: Trả về thông tin CV đã trích xuất
    else AI bận hoặc lỗi định dạng
        AI-->>BE: HTTP 422 / 503 / timeout
        BE->>DB: Ghi ErrorMessage, giữ trạng thái Pending/Failed
        BE-->>C: Thông báo trạng thái lỗi và cho phép thử lại
    end
```

### 4.2. Luồng AI Matching Engine (dùng chung cho Gợi ý, Giải thích & Xếp hạng)

```mermaid
sequenceDiagram
    participant U as Ứng viên / Nhà tuyển dụng
    participant BE as ASP.NET Core API
    participant DB as PostgreSQL
    participant AI as AI Matching Engine (FastAPI)

    U->>BE: Gợi ý việc làm / Phân tích khớp JD / Xếp hạng ứng viên
    BE->>BE: Xác thực JWT, kiểm tra vai trò và quyền sở hữu CV/Job
    BE->>DB: Đọc CV (RawText + StructuredCv) và Job (Requirements, Description, JobSkills)
    BE->>DB: Kiểm tra cache kết quả khớp theo phiên bản (cvId, cvHash, jobId, jdHash)
    alt Đã có kết quả khớp còn hiệu lực
        DB-->>BE: Trả về kết quả đã lưu
    else Chưa có cache hoặc CV/JD đã cập nhật
        BE->>AI: POST /match hoặc /review (X-Internal-API-Key)
        alt Tính toán thành công
            AI-->>BE: Score (hoặc null), Status, CriteriaEvidence, MatchedSkills, MissingSkills
            BE->>DB: Lưu kết quả khớp (JobApplication / bảng cache khớp CV-JD)
        else AI unavailable hoặc timeout
            AI-->>BE: 503 / timeout
            BE-->>U: Trả status = unavailable (luồng ứng tuyển vẫn hoạt động)
        end
    end
    BE-->>U: Trả điểm phù hợp, giải thích bằng chứng, kỹ năng thiếu hoặc danh sách xếp hạng
```

---

## 5. Mô hình dữ liệu cốt lõi (Data Architecture & ERD)

### 5.1. Ánh xạ 5 nhóm chức năng MVP với các thực thể trong mã nguồn
Dựa trên các thực thể hiện có tại `backend/src/FutureCV.Domain/Entities/`:

| Nhóm chức năng MVP | Thực thể cốt lõi (PostgreSQL) | Vai trò lưu trữ |
| :--- | :--- | :--- |
| **01. Tài khoản và hồ sơ** | `User` (ASP.NET Identity), `RefreshToken`, `Candidate`, `Employer`, `Company` | Quản lý xác thực, phiên làm mới token, phân quyền RBAC, hồ sơ ứng viên và doanh nghiệp (kèm `VerifiedStatus`). |
| **02. Quản lý và phân tích CV** | `CandidateCv`, `CvParser`, `CandidateSkill`, `Experience`, `Education`, `Project`, `Skill` | Lưu thông tin **1 CV PDF active** (`IsPrimary = true`), `RawText`, `ParsedDataJson`, và các thực thể trích xuất có cấu trúc. |
| **03. Tìm việc và ứng tuyển** | `Job`, `JobSkill`, `JobCategory`, `JobLevel`, `EmploymentType`, `Location`, `JobApplication`, `ApplicationStatusHistory` | Lưu tin tuyển dụng, tiêu chí lọc, đơn ứng tuyển và lịch sử thay đổi trạng thái hồ sơ. |
| **04. Quản lý tuyển dụng & AI Matching** | `JobApplication` (`MatchScore`, `MatchExplanation`, `MatchedSkillsJson`, `MissingSkillsJson`) và *(đề xuất bổ sung)* `JobMatchCache` cho các cặp chưa ứng tuyển | Lưu kết quả so khớp cặp `(CV, JD)` phục vụ cả xếp hạng ứng viên và giải thích/gợi ý việc làm; nhà tuyển dụng có thể ghi `Rating`, `EvaluationLabel`, `PrivateNotes`. |
| **05. Quản trị hệ thống** | `AuditLog`, `JobReport`, cùng các trường kiểm duyệt/khóa trên `Job` (`ApprovalStatus`, `IsBanned`, `RejectionReason`, `BannedReason`) và `User` | Kiểm duyệt tin tuyển dụng, khóa tài khoản vi phạm và truy vết thao tác quản trị. |

> **Trạng thái các bảng ngoài MVP:** Hai bảng `CVEvaluations` (chấm điểm CV tổng quát) và `SavedJobs` (lưu việc làm) đã được loại bỏ khỏi Domain và cơ sở dữ liệu ở migration `20261228144408_DropNonMvpTables.cs` (không còn trong `FutureCV.Domain/Entities/` hay `ApplicationDbContext.cs`). Hiện chỉ còn thực thể `Certificate` (`Certificates`) tồn tại trong DB nhưng nằm ngoài phạm vi MVP lõi.

### 5.2. Sơ đồ quan hệ thực thể cốt lõi (ERD — Phạm vi MVP)

```mermaid
erDiagram
    CANDIDATE {
        guid Id PK
        guid UserId FK
        string FullName
        string Phone
        string DesiredPosition
        bool IsDeleted
    }

    EMPLOYER {
        guid Id PK
        guid UserId FK
        guid CompanyId FK
        string FullName
        string Position
        bool IsDeleted
    }

    COMPANY {
        guid Id PK
        string Name
        string TaxCode
        string Industry
        string VerifiedStatus
        bool IsDeleted
    }

    CANDIDATE_CV {
        guid Id PK
        guid CandidateId FK
        string FileUrl
        string PublicId
        string FileType
        long FileSizeBytes
        string ParseStatus
        bool IsPrimary
        bool IsDeleted
    }

    CV_PARSER {
        guid Id PK
        guid CvId FK
        string RawText
        string ParsedDataJson
        string ModelVersion
        datetime ParsedAt
        string ErrorMessage
    }

    SKILL {
        guid Id PK
        string Name
    }

    JOB {
        guid Id PK
        guid CompanyId FK
        guid PostedById
        string Title
        string Description
        string Requirements
        string ApprovalStatus
        bool IsActive
        bool IsBanned
        bool IsDeleted
    }

    JOB_SKILL {
        guid JobId FK
        guid SkillId FK
    }

    CANDIDATE_SKILL {
        guid CandidateId FK
        guid SkillId FK
    }

    JOB_APPLICATION {
        guid Id PK
        guid CandidateId FK
        guid JobId FK
        guid CvId FK
        string Status
        int MatchScore
        string MatchExplanation
        string MatchedSkillsJson
        string MissingSkillsJson
        datetime AppliedAt
    }

    APPLICATION_STATUS_HISTORY {
        guid Id PK
        guid ApplicationId FK
        string FromStatus
        string ToStatus
        guid ChangedById
        datetime ChangedAt
    }

    AUDIT_LOG {
        guid Id PK
        guid UserId
        string Action
        string EntityType
        string EntityId
        datetime CreatedAt
    }

    COMPANY ||--o{ EMPLOYER : "co nhan su"
    COMPANY ||--o{ JOB : "dang tin"
    CANDIDATE ||--o{ CANDIDATE_CV : "tai len (MVP: 1 active)"
    CANDIDATE_CV ||--o| CV_PARSER : "phan tich"
    CANDIDATE ||--o{ CANDIDATE_SKILL : "so huu"
    SKILL ||--o{ CANDIDATE_SKILL : "duoc gan"
    JOB ||--o{ JOB_SKILL : "yeu cau"
    SKILL ||--o{ JOB_SKILL : "duoc gan"
    CANDIDATE ||--o{ JOB_APPLICATION : "nop don"
    JOB ||--o{ JOB_APPLICATION : "nhan don"
    CANDIDATE_CV ||--o{ JOB_APPLICATION : "su dung"
    JOB_APPLICATION ||--o{ APPLICATION_STATUS_HISTORY : "ghi nhan"
```

---

## 6. Kiến trúc bảo mật, hiệu năng & độ tin cậy

### 6.1. Bảo mật & Phân quyền
- **Xác thực & Phiên làm việc:** Sử dụng JWT kết hợp `RefreshToken` lưu trong **HttpOnly Cookie** (`TokenCookieService`), hạn chế rủi ro XSS đánh cắp token.
- **Phân quyền (RBAC & Ownership Check):** Tách biệt quyền truy cập theo 3 vai trò (`Candidate`, `Employer`, `Admin`). Mọi thao tác đọc/ghi CV, phân tích khớp, sửa/đóng tin hoặc cập nhật trạng thái ứng tuyển đều kiểm tra quyền sở hữu tài nguyên ở tầng Backend.
- **Bảo vệ tệp CV PDF:** Tệp được tải lên Cloudinary ở chế độ **private ACL**. Khi ứng viên hoặc nhà tuyển dụng có quyền cần xem trước/tải PDF, Backend kiểm tra quyền và cấp **signed URL ngắn hạn (2 phút)** thay vì mở truy cập công khai.
- **Bảo mật giao tiếp Backend ↔ AI:** Cổng dịch vụ AI không public ra Internet (chỉ lắng nghe `127.0.0.1` hoặc mạng Docker nội bộ), tắt Browser CORS và bắt buộc xác thực bằng header `X-Internal-API-Key` so khớp hằng thời gian (`hmac.compare_digest`).
- **Bảo vệ dữ liệu khi xử lý AI:**
  - Nếu gọi LLM bên ngoài: làm sạch thông tin định danh cá nhân (PII) qua `sanitize_free_text` và bọc văn bản CV/JD bằng thẻ phân tách (`<<<BEGIN UNTRUSTED DATA>>>...<<<END UNTRUSTED DATA>>>`) để chống tấn công Prompt Injection.
  - Nếu chạy mô hình CPU nội bộ (`retrieval-mlp-r2`): toàn bộ dữ liệu CV được xử lý offline trong hạ tầng máy chủ, không gửi ra dịch vụ bên thứ ba.
  - Không ghi log nội dung gốc CV hoặc khóa API nội bộ.

### 6.2. Phòng vệ tải trọng & Độ tin cậy
- **Phòng chống DoS tệp tải lên:** Giới hạn PDF tối đa **5 MB**, **50 trang**, **30.000 ký tự**, đọc theo phân đoạn nhỏ (stream) và cô lập worker trích xuất với **timeout 15 giây**. Không hỗ trợ OCR, tệp Word hoặc PDF khóa mật khẩu trong MVP.
- **Suy giảm nhẹ (Graceful Degradation):** Khi AI Service bận, timeout hoặc thiếu cấu hình, Backend trả về trạng thái `unavailable` kèm tùy chọn thử lại; các chức năng lõi (xem/tìm việc, ứng tuyển, duyệt tin, cập nhật trạng thái hồ sơ) vẫn hoạt động bình thường.
- **Truy vết & Audit:** Mọi request sang AI kèm Correlation ID; các thao tác quản trị (khóa tài khoản, kiểm duyệt/cấm tin) được lưu vào `AuditLog`.

### 6.3. Hiệu năng & Chiến lược Caching
- **Tái sử dụng text gốc:** Lưu `RawText` và `ParsedDataJson` trong `CvParser` sau lần trích xuất đầu tiên để tránh phân tích lại PDF mỗi khi đối chiếu với JD mới.
- **Cache kết quả Matching:** Khóa cache theo tổ hợp `(cvId, cvHash, jobId, jdHash)` (cùng phiên bản model/policy) giúp không gọi lại AI khi ứng viên xem lại JD hoặc khi nhà tuyển dụng mở lại danh sách xếp hạng.
- **Phân trang & lọc có chỉ mục:** Áp dụng lọc và phân trang trực tiếp tại PostgreSQL cho danh sách việc làm, danh sách ứng viên và màn hình quản trị.

---

## 7. Kiến trúc triển khai (Deployment View)

Hệ thống phân tách thành hai vùng mạng rõ rệt nhằm thu hẹp bề mặt tấn công:

```mermaid
flowchart LR
    INTERNET["Người dùng (Trình duyệt HTTPS)"]

    subgraph PUBLIC_ZONE["Public Zone / Ingress"]
        RP["Reverse Proxy / TLS Termination"]
        FE_C["Frontend Container (React Router SSR/Static)"]
        API_C["Backend API Container (ASP.NET Core .NET 8)"]
    end

    subgraph PRIVATE_ZONE["Private / Internal Network"]
        DB_C[("PostgreSQL 15+")]
        AI_C["AI Service Container (FastAPI - Internal Only)"]
    end

    subgraph EXTERNAL["External Services"]
        CL_EXT["Cloudinary (Private ACL Storage)"]
        MAIL_EXT["SMTP / Email Provider"]
        LLM_EXT["LLM API (tùy chọn khi bật chế độ cloud)"]
    end

    INTERNET --> RP
    RP --> FE_C
    RP --> API_C
    API_C --> DB_C
    API_C -->|"X-Internal-API-Key"| AI_C
    API_C --> CL_EXT
    API_C --> MAIL_EXT
    AI_C -.->|"Chỉ dùng khi cấu hình provider cloud"| LLM_EXT
```

**Cấu hình cổng triển khai tham khảo (môi trường phát triển nội bộ):**
- `frontend`: giao diện web giao tiếp với Backend qua biến cấu hình URL công khai (tuyệt đối không chứa `INTERNAL_API_KEY`).
- `backend` (`FutureCV.Api`): HTTP `5000` / HTTPS `7000` (Swagger chỉ bật ở môi trường phát triển).
- `ai-service` (`backend-ai` cổng `8000` hoặc `lightweight_cv` cổng `8001`): chỉ lắng nghe `127.0.0.1` / hostname nội bộ container, kích hoạt có kiểm soát bằng cờ cấu hình (`EvidenceAi:Enabled`).

---

## 8. Đối chiếu với mã nguồn hiện tại & Lộ trình tinh gọn cho MVP

### 8.1. Các thành phần đã khớp với kiến trúc MVP
- Mô hình tổng thể **React Frontend → ASP.NET Core Clean Architecture → PostgreSQL + Cloudinary Private + Stateless FastAPI** đã được thiết lập đầy đủ trong repo.
- Cơ chế bảo mật nội bộ (`X-Internal-API-Key`), private PDF signed URL ngắn hạn (`2 phút`), phòng vệ PDF DoS và graceful degradation đã được tích hợp ở luồng `preview-match` (`INTEGRATION.md`).
- Ba nhóm vai trò (`Candidate`, `Employer`, `Admin`) và bộ thực thể miền cho 5 nhóm chức năng đã sẵn sàng trong `FutureCV.Domain`.

### 8.2. Hai điểm lệch phạm vi cần chốt trước khi phát hành MVP
| Hạng mục | Hiện trạng trong mã nguồn | Định hướng xử lý cho MVP |
| :--- | :--- | :--- |
| **1. Tồn tại song song 2 dịch vụ AI** | Có đồng thời 2 dịch vụ chưa hợp nhất route:<br>• `backend-ai` (cổng `8000`): `/health`, `/ready`, `/api/v1/cv/analyze`, `/api/v1/cv/analyze-text`, `/api/v1/cv/improve`, `/api/v1/job/match`, `/api/v1/candidates/rank` *(đã loại bỏ chatbot)*.<br>• `training/lightweight_cv` (cổng `8001`, cờ `EvidenceAi:Enabled`): `/health`, `/extract-pdf`, `/jobs/prepare`, `/review`. | Chốt **một hợp đồng API AI thống nhất** đứng sau ASP.NET Core (chọn 1 engine chính hoặc bọc sau một Adapter nội bộ) để đảm bảo cùng một kết quả điểm số và giải thích được dùng nhất quán cho cả gợi ý việc làm, giải thích kỹ năng thiếu và xếp hạng ứng viên. |
| **2. Các tính năng ngoài phạm vi MVP** | `CV Builder`, `CVEvaluations`, `SavedJobs` và `Chatbot` (`/api/v1/assistant/chat`) đã được dọn dẹp ở commit `8e0769e` và migration `20261228144408_DropNonMvpTables`. Ba API `POST/PUT/DELETE /api/candidate/certificates` cũng đã được gỡ khỏi `CandidateProfileController`; hiện chỉ còn bảng `Certificates` trong DB để tương thích ngược. | Giữ nguyên trạng thái ẩn/gỡ trên API và UI cho `Certificate`; duy trì ràng buộc nghiệp vụ mỗi ứng viên chỉ có **1 CV PDF active** (tải mới sẽ thay thế CV hiện tại). |

### 8.3. Các hạng mục khuyến nghị hoàn thiện tiếp theo
1. Đặc tả chi tiết hợp đồng API thống nhất giữa `FutureCV.Api` và `AI Service` (chuẩn hóa schema đầu ra cho `AI CV Parser` và `AI Matching Engine`).
2. Bổ sung bảng cache kết quả so khớp cặp `(CV, JD)` (ví dụ `JobMatchCache`) để hỗ trợ gợi ý việc làm nhanh và nhất quán trước khi ứng viên bấm ứng tuyển.
3. Thiết lập feature flags mặc định `false` cho toàn bộ tính năng ngoài phạm vi MVP và bổ sung kiểm thử E2E xuyên suốt 3 vai trò (`Candidate`, `Employer`, `Admin`).
