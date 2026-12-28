# Thiết kế Cơ sở dữ liệu & ERD — FutureCV (Phạm vi MVP)

> **Phiên bản tài liệu:** 1.1 (đồng bộ sau migration `20261228144408_DropNonMvpTables`)  
> **Hệ quản trị CSDL:** PostgreSQL 15+ (EF Core / Npgsql)  
> **Căn cứ phạm vi:** [FutureCV_Pham_vi_MVP.pdf](../FutureCV_Pham_vi_MVP.pdf)  
> **Tài liệu liên quan:** [ARCHITECTURE.md](./ARCHITECTURE.md) · [API_CONTRACT_MVP.md](./API_CONTRACT_MVP.md)

Tài liệu này đặc tả **Sơ đồ quan hệ thực thể (ERD)**, **Từ điển dữ liệu (Data Dictionary)**, **Danh mục Enum**, **Ràng buộc toàn vẹn & Chỉ mục** cho riêng phạm vi MVP, bám sát các thực thể thực tế trong `backend/src/FutureCV.Domain/Entities/` và `AppUser.cs`.

---

## 1. Sơ đồ ERD tổng thể (Phạm vi MVP)

```mermaid
erDiagram
    APP_USER {
        uuid Id PK
        varchar Email UK
        varchar PasswordHash
        varchar PhoneNumber
        timestamptz LockoutEnd
        timestamptz LastLoginAt
        timestamptz CreatedAt
        boolean IsDeleted
    }

    REFRESH_TOKEN {
        uuid Id PK
        uuid UserId FK
        varchar TokenHash UK
        timestamptz ExpiresAt
        timestamptz CreatedAt
        timestamptz RevokedAt
        uuid ReplacedByTokenId
    }

    CANDIDATE {
        uuid Id PK
        uuid UserId FK
        varchar FullName
        varchar Phone
        varchar Address
        varchar DesiredPosition
        integer DesiredSalaryMin
        integer DesiredSalaryMax
        boolean IsDeleted
    }

    EMPLOYER {
        uuid Id PK
        uuid UserId FK
        uuid CompanyId FK
        varchar FullName
        varchar Position
        varchar Phone
        boolean IsDeleted
    }

    COMPANY {
        uuid Id PK
        varchar Name
        varchar TaxCode
        varchar Industry
        varchar Scale
        varchar WebsiteUrl
        varchar VerifiedStatus
        timestamptz VerifiedAt
        boolean IsDeleted
    }

    CANDIDATE_CV {
        uuid Id PK
        uuid CandidateId FK
        varchar Title
        varchar FileUrl
        varchar PublicId
        varchar FileType
        bigint FileSizeBytes
        varchar ParseStatus
        boolean IsPrimary
        boolean IsDeleted
    }

    CV_PARSER {
        uuid Id PK
        uuid CvId FK
        text RawText
        jsonb ParsedDataJson
        varchar ModelVersion
        timestamptz ParsedAt
        text ErrorMessage
    }

    EXPERIENCE {
        uuid Id PK
        uuid CandidateId FK
        varchar CompanyName
        varchar Position
        date StartDate
        date EndDate
        boolean IsCurrent
        text Description
        boolean IsDeleted
    }

    EDUCATION {
        uuid Id PK
        uuid CandidateId FK
        varchar School
        varchar Degree
        varchar Major
        integer StartYear
        integer EndYear
        boolean IsDeleted
    }

    PROJECT {
        uuid Id PK
        uuid CandidateId FK
        uuid CvId FK
        varchar Name
        varchar Role
        timestamptz StartDate
        timestamptz EndDate
        boolean IsCurrent
        text Description
        boolean IsDeleted
    }

    SKILL {
        uuid Id PK
        varchar Name UK
        varchar Category
    }

    CANDIDATE_SKILL {
        uuid CandidateId PK, FK
        uuid SkillId PK, FK
        varchar Level
        integer Years
    }

    JOB_CATEGORY {
        uuid Id PK
        varchar Name
        uuid ParentId FK
    }

    JOB_LEVEL {
        uuid Id PK
        varchar Name
    }

    EMPLOYMENT_TYPE {
        uuid Id PK
        varchar Name
    }

    LOCATION {
        uuid Id PK
        varchar Name
        uuid ParentId FK
    }

    JOB {
        uuid Id PK
        uuid CompanyId FK
        uuid PostedById FK
        uuid CategoryId FK
        uuid LevelId FK
        uuid EmploymentTypeId FK
        uuid LocationId FK
        varchar Title
        text Description
        text Requirements
        varchar ApprovalStatus
        boolean IsActive
        boolean IsBanned
        boolean IsDeleted
    }

    JOB_SKILL {
        uuid JobId PK, FK
        uuid SkillId PK, FK
        boolean IsRequired
    }

    JOB_MATCH_CACHE {
        uuid Id PK
        uuid CvId FK
        uuid JobId FK
        varchar CvContentHash
        varchar JdContentHash
        varchar EngineVersion
        varchar Status
        integer MatchScore
        jsonb CriteriaEvidenceJson
        jsonb MatchedSkillsJson
        jsonb MissingSkillsJson
        text Explanation
        timestamptz ComputedAt
    }

    JOB_APPLICATION {
        uuid Id PK
        uuid CandidateId FK
        uuid JobId FK
        uuid CvId FK
        varchar Status
        integer MatchScore
        text MatchExplanation
        jsonb MatchedSkillsJson
        jsonb MissingSkillsJson
        timestamptz AppliedAt
        boolean IsDeleted
    }

    APPLICATION_STATUS_HISTORY {
        uuid Id PK
        uuid ApplicationId FK
        varchar FromStatus
        varchar ToStatus
        uuid ChangedById FK
        text Reason
        timestamptz ChangedAt
    }

    JOB_REPORT {
        uuid Id PK
        uuid JobId FK
        uuid ReporterUserId FK
        varchar Reason
        text Details
        varchar Status
        uuid ResolvedByAdminId FK
        timestamptz ResolvedAt
    }

    AUDIT_LOG {
        uuid Id PK
        uuid UserId FK
        varchar Action
        varchar EntityType
        varchar EntityId
        jsonb PayloadJson
        varchar IpAddress
        timestamptz CreatedAt
    }

    APP_USER ||--o{ REFRESH_TOKEN : "co phien"
    APP_USER ||--o| CANDIDATE : "ho so ung vien"
    APP_USER ||--o| EMPLOYER : "ho so nha tuyen dung"
    COMPANY ||--o{ EMPLOYER : "co nhan su"
    COMPANY ||--o{ JOB : "dang tin"
    CANDIDATE ||--o{ CANDIDATE_CV : "tai len (MVP: 1 active)"
    CANDIDATE_CV ||--o| CV_PARSER : "trich xuat"
    CANDIDATE ||--o{ EXPERIENCE : "kinh nghiem"
    CANDIDATE ||--o{ EDUCATION : "hoc van"
    CANDIDATE ||--o{ PROJECT : "du an"
    CANDIDATE_CV ||--o{ PROJECT : "nguon trich xuat"
    CANDIDATE ||--o{ CANDIDATE_SKILL : "so huu"
    SKILL ||--o{ CANDIDATE_SKILL : "tham chieu"
    JOB_CATEGORY ||--o{ JOB : "phan loai"
    JOB_LEVEL ||--o{ JOB : "cap bac"
    EMPLOYMENT_TYPE ||--o{ JOB : "hinh thuc"
    LOCATION ||--o{ JOB : "dia diem"
    JOB ||--o{ JOB_SKILL : "yeu cau"
    SKILL ||--o{ JOB_SKILL : "tham chieu"
    CANDIDATE_CV ||--o{ JOB_MATCH_CACHE : "duoc doi chieu"
    JOB ||--o{ JOB_MATCH_CACHE : "duoc doi chieu"
    CANDIDATE ||--o{ JOB_APPLICATION : "nop don"
    JOB ||--o{ JOB_APPLICATION : "nhan don"
    CANDIDATE_CV ||--o{ JOB_APPLICATION : "su dung"
    JOB_APPLICATION ||--o{ APPLICATION_STATUS_HISTORY : "lich su trang thai"
    JOB ||--o{ JOB_REPORT : "bi bao cao"
    APP_USER ||--o{ AUDIT_LOG : "ghi nhan thao tac"
```

> **Ghi chú:** `JOB_MATCH_CACHE` đã được triển khai entity, configuration và áp dụng lên PostgreSQL qua migration `20261229023438_AddJobMatchCache` (cùng 3 chỉ mục hiệu năng ở migration `20261229082329_AddMvpPerformanceIndexes`). Bảng này lưu kết quả `AI Matching Engine` cho các cặp `(CV, JD)` chưa ứng tuyển (phục vụ gợi ý việc làm & xem trước điểm khớp nhất quán).

---

## 2. Từ điển dữ liệu chi tiết (Data Dictionary)

### 2.1. Nhóm 01 — Tài khoản và Hồ sơ

#### `APP_USER` (`AppUser : IdentityUser<Guid>`)
| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK` | Định danh người dùng (Identity). |
| `Email` | `varchar(256)` | `NOT NULL, UNIQUE` | Email đăng nhập. |
| `PasswordHash` | `text` | `NULL` | Mật khẩu đã băm. |
| `PhoneNumber` | `varchar(32)` | `NULL` | Số điện thoại. |
| `LockoutEnd` | `timestamptz` | `NULL` | Thời điểm hết hạn khóa tài khoản (dùng cho Admin khóa tài khoản). |
| `LastLoginAt` | `timestamptz` | `NULL` | Lần đăng nhập gần nhất. |
| `CreatedAt` / `UpdatedAt` | `timestamptz` | `NOT NULL` | Thời điểm tạo/cập nhật. |
| `IsDeleted` | `boolean` | `NOT NULL, DEFAULT false` | Cờ xóa mềm. |

*(Phân quyền `Candidate`, `Employer`, `Admin` dùng bảng chuẩn `AspNetRoles` / `AspNetUserRoles` của ASP.NET Core Identity.)*

#### `REFRESH_TOKEN` (`RefreshToken`)
| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK` | Định danh token. |
| `UserId` | `uuid` | `FK -> APP_USER.Id` | Chủ sở hữu token. |
| `TokenHash` | `varchar(128)` | `NOT NULL, UNIQUE` | Mã băm SHA-256 của Refresh Token. |
| `ExpiresAt` | `timestamptz` | `NOT NULL` | Thời điểm hết hạn. |
| `RevokedAt` | `timestamptz` | `NULL` | Thời điểm thu hồi. |
| `ReplacedByTokenId` | `uuid` | `NULL` | Token mới thay thế (rotation). |

#### `CANDIDATE` (`Candidate : BaseEntity`)
| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK` | Định danh hồ sơ ứng viên. |
| `UserId` | `uuid` | `FK -> APP_USER.Id, UNIQUE` | Tài khoản liên kết. |
| `FullName` | `varchar(200)` | `NOT NULL` | Họ và tên. |
| `Phone` / `Address` | `varchar` | `NULL` | Liên hệ & địa chỉ. |
| `AvatarUrl` / `AvatarPublicId` | `varchar` | `NULL` | Ảnh đại diện Cloudinary. |
| `DateOfBirth` / `Gender` | `date` / `varchar` | `NULL` | Ngày sinh, giới tính. |
| `Summary` | `text` | `NULL` | Tóm tắt bản thân. |
| `DesiredPosition` | `varchar(200)` | `NULL` | Vị trí mong muốn. |
| `DesiredSalaryMin` / `Max` | `integer` | `NULL` | Khoảng lương mong muốn. |
| `DesiredLocationId` | `varchar` | `NULL` | Địa điểm mong muốn. |
| `IsDeleted` | `boolean` | `NOT NULL, DEFAULT false` | Cờ xóa mềm. |

#### `COMPANY` (`Company : BaseEntity`) & `EMPLOYER` (`Employer : BaseEntity`)
- **`COMPANY`:** `Id (PK)`, `Name (NOT NULL)`, `TaxCode`, `LogoUrl`, `Scale`, `Industry`, `WebsiteUrl`, `Address`, `Description`, `VerifiedStatus (CompanyVerificationStatus)`, `VerifiedAt`, `IsDeleted`.
- **`EMPLOYER`:** `Id (PK)`, `UserId (FK -> APP_USER.Id, UNIQUE)`, `CompanyId (FK -> COMPANY.Id)`, `FullName (NOT NULL)`, `Position`, `Gender`, `Phone`, `AvatarUrl`, `AvatarPublicId`, `IsDeleted`.

---

### 2.2. Nhóm 02 — Quản lý và Phân tích CV

#### `CANDIDATE_CV` (`CandidateCv : BaseEntity`)
| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK` | Định danh tệp CV. |
| `CandidateId` | `uuid` | `FK -> CANDIDATE.Id` | Ứng viên sở hữu CV. |
| `Title` | `varchar(255)` | `NULL` | Tên hiển thị tệp PDF. |
| `FileUrl` | `text` | `NULL` | URL private Cloudinary. |
| `PublicId` | `varchar(255)` | `NULL` | Public ID trên Cloudinary để cấp signed URL. |
| `FileType` | `varchar(16)` | `DEFAULT 'PDF'` | Loại tệp (MVP chỉ nhận `PDF`). |
| `FileSizeBytes` | `bigint` | `NULL` | Dung lượng (ràng buộc `<= 5242880` bytes / 5 MB). |
| `Source` | `varchar(32)` | `DEFAULT 'Upload'` | Nguồn tạo (MVP chỉ dùng `Upload`). |
| `ParseStatus` | `varchar(32)` | `DEFAULT 'Pending'` | Trạng thái phân tích AI CV Parser. |
| `ParsedAt` | `timestamptz` | `NULL` | Lần phân tích gần nhất. |
| `IsPrimary` | `boolean` | `NOT NULL` | Đánh dấu CV active duy nhất (MVP). |
| `IsDeleted` | `boolean` | `NOT NULL, DEFAULT false` | Cờ xóa mềm (khi thay thế CV mới). |

#### `CV_PARSER` (`CvParser : BaseEntity`)
| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK` | Định danh bản ghi phân tích. |
| `CvId` | `uuid` | `FK -> CANDIDATE_CV.Id, UNIQUE` | Quan hệ 1–1 với `CANDIDATE_CV`. |
| `RawText` | `text` | `NULL` | Văn bản gốc trích xuất từ PDF (tái sử dụng cho Matching). |
| `ParsedDataJson` | `jsonb` | `NULL` | Dữ liệu có cấu trúc (`skills`, `experiences`, `educations`, `projects`). |
| `ModelVersion` | `varchar(64)` | `NOT NULL` | Phiên bản `AI CV Parser`. |
| `ParsedAt` | `timestamptz` | `NOT NULL` | Thời điểm hoàn tất phân tích. |
| `ErrorMessage` | `text` | `NULL` | Thông báo lỗi nếu quá trình parse thất bại. |

#### Thực thể trích xuất có cấu trúc & Kỹ năng dùng chung
- **`EXPERIENCE`:** `Id`, `CandidateId (FK)`, `CompanyName`, `Position`, `StartDate (date)`, `EndDate (date)`, `IsCurrent`, `Description`, `IsDeleted`.
- **`EDUCATION`:** `Id`, `CandidateId (FK)`, `School`, `Degree`, `Major`, `StartYear`, `EndYear`, `Description`, `IsDeleted`.
- **`PROJECT`:** `Id`, `CandidateId (FK)`, `CvId (FK, NULL)`, `Name`, `Role`, `StartDate`, `EndDate`, `IsCurrent`, `ProjectUrl`, `Description`, `IsDeleted`.
- **`SKILL`:** `Id`, `Name (UNIQUE)`, `Category`.
- **`CANDIDATE_SKILL`:** Khóa chính tổ hợp `(CandidateId, SkillId)`, `Level (SkillLevel)`, `Years`.

---

### 2.3. Nhóm 03 & 04 — Việc làm, Ứng tuyển & AI Matching

#### `JOB` (`Job : BaseEntity`) & Bảng danh mục
- **Danh mục lookup:** `JOB_CATEGORY (Id, Name, ParentId)`, `JOB_LEVEL (Id, Name)`, `EMPLOYMENT_TYPE (Id, Name)`, `LOCATION (Id, Name, ParentId)`.
- **`JOB`:** `Id (PK)`, `CompanyId (FK)`, `PostedById`, `Title`, `Description`, `Requirements`, `Benefits`, `CategoryId (FK)`, `LevelId (FK)`, `EmploymentTypeId (FK)`, `LocationId (FK)`, `SalaryMin`, `SalaryMax`, `SalaryCurrency (DEFAULT 'VND')`, `ExperienceYearsMin`, `ExperienceYearsMax`, `Deadline`, `PositionsCount`, `ApprovalStatus (JobApprovalStatus)`, `ApprovedByAdminId`, `ApprovedAt`, `RejectionReason`, `IsActive`, `IsExpired`, `IsBanned`, `BannedAt`, `BannedByAdminId`, `BannedReason`, `ViewCount`, `IsDeleted`.
- **`JOB_SKILL`:** Khóa chính tổ hợp `(JobId, SkillId)`, `IsRequired (boolean)`.

#### `JOB_MATCH_CACHE` *(Đã triển khai — migration `20261229023438_AddJobMatchCache`)*
| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `Id` | `uuid` | `PK` | Định danh bản ghi cache so khớp. |
| `CvId` | `uuid` | `FK -> CANDIDATE_CV.Id` | CV được đối chiếu. |
| `JobId` | `uuid` | `FK -> JOB.Id` | Tin tuyển dụng được đối chiếu. |
| `CvContentHash` | `varchar(64)` | `NOT NULL` | SHA-256 của `RawText` + `ParsedDataJson`. |
| `JdContentHash` | `varchar(64)` | `NOT NULL` | SHA-256 của `Title` + `Requirements` + `Description` + `JobSkills`. |
| `EngineVersion` | `varchar(64)` | `NOT NULL` | Phiên bản `AI Matching Engine` (ví dụ `retrieval-mlp-r2`). |
| `Status` | `varchar(32)` | `NOT NULL` | `ready` \| `needs_review`. |
| `MatchScore` | `integer` | `NULL` | `0–100`; `NULL` khi `needs_review`. |
| `CriteriaEvidenceJson` | `jsonb` | `NULL` | Danh sách bằng chứng từng tiêu chí JD trích từ CV. |
| `MatchedSkillsJson` | `jsonb` | `NULL` | Kỹ năng đã đáp ứng. |
| `MissingSkillsJson` | `jsonb` | `NULL` | Kỹ năng CV chưa thể hiện. |
| `Explanation` | `text` | `NULL` | Giải thích tổng hợp tiếng Việt. |
| `ComputedAt` | `timestamptz` | `NOT NULL` | Thời điểm tính toán. |

#### `JOB_APPLICATION` (`JobApplication : BaseEntity`) & `APPLICATION_STATUS_HISTORY`
- **`JOB_APPLICATION`:** `Id (PK)`, `CandidateId (FK)`, `JobId (FK)`, `CvId (FK)`, `CoverLetter`, `Status (ApplicationStatus)`, `AppliedAt`, `Rating (1..5, NULL)`, `EvaluationLabel`, `PrivateNotes`, `MatchScore (0..100, NULL)`, `MatchExplanation`, `MatchedSkillsJson`, `MissingSkillsJson`, `IsDeleted`.
- **`APPLICATION_STATUS_HISTORY`:** `Id (PK)`, `ApplicationId (FK)`, `FromStatus`, `ToStatus (NOT NULL)`, `ChangedById`, `Reason`, `ChangedAt`.

---

### 2.4. Nhóm 05 — Quản trị hệ thống

- **`JOB_REPORT` (`JobReport : BaseEntity`):** `Id (PK)`, `JobId (FK)`, `ReporterUserId`, `Reason`, `Details`, `Status (JobReportStatus)`, `ResolvedByAdminId`, `ResolvedAt`, `AdminNote`, `IsDeleted`.
- **`AUDIT_LOG` (`AuditLog : BaseEntity`):** `Id (PK)`, `UserId`, `Action (NOT NULL)`, `EntityType`, `EntityId`, `PayloadJson`, `IpAddress`, `CreatedAt`.

---

## 3. Danh mục Enum hệ thống

| Enum | Giá trị hợp lệ | Sử dụng tại |
| :--- | :--- | :--- |
| `ApplicationStatus` | `Applied`, `Screening`, `Interview`, `Offer`, `Hired`, `Rejected`, `Withdrawn` | `JOB_APPLICATION.Status` |
| `JobApprovalStatus` | `Draft`, `Pending`, `Approved`, `Rejected` | `JOB.ApprovalStatus` |
| `CompanyVerificationStatus` | `Pending`, `Verified`, `Rejected`, `Unverified` | `COMPANY.VerifiedStatus` |
| `SkillLevel` | `Beginner`, `Intermediate`, `Advanced` | `CANDIDATE_SKILL.Level` |
| `JobReportStatus` | `Pending`, `Reviewed`, `Resolved`, `Dismissed` | `JOB_REPORT.Status` |
| `ParseStatus` *(string)* | `Pending`, `Processing`, `Completed`, `Failed` | `CANDIDATE_CV.ParseStatus` |

---

## 4. Ràng buộc toàn vẹn & Chỉ mục quan trọng cho MVP

```sql
-- 1. Ép buộc mỗi ứng viên chỉ có tối đa 1 CV PDF active trong phạm vi MVP
CREATE UNIQUE INDEX ux_candidate_cvs_one_active
ON "CandidateCvs" ("CandidateId")
WHERE "IsPrimary" = true AND "IsDeleted" = false;

-- 2. Ngăn ứng viên nộp đơn trùng vào cùng 1 tin tuyển dụng
CREATE UNIQUE INDEX ux_job_applications_candidate_job
ON "JobApplications" ("CandidateId", "JobId")
WHERE "IsDeleted" = false;

-- 3. Khóa cache duy nhất cho kết quả AI Matching Engine theo phiên bản nội dung
CREATE UNIQUE INDEX ux_job_match_cache_versioned
ON "JobMatchCaches" ("CvId", "CvContentHash", "JobId", "JdContentHash", "EngineVersion");

-- 4. Tăng tốc tìm kiếm & lọc tin tuyển dụng công khai
CREATE INDEX ix_jobs_public_listing
ON "Jobs" ("ApprovalStatus", "IsActive", "IsBanned", "IsDeleted", "CreatedAt" DESC);

-- 5. Tăng tốc xếp hạng hồ sơ ứng tuyển cho từng tin tuyển dụng (NULLS LAST)
CREATE INDEX ix_job_applications_ranking
ON "JobApplications" ("JobId", "MatchScore" DESC NULLS LAST, "AppliedAt" DESC)
WHERE "IsDeleted" = false;

-- 6. Truy vết thao tác quản trị theo thời gian
CREATE INDEX ix_audit_logs_created_at
ON "AuditLogs" ("CreatedAt" DESC);
```

---

## 5. Đối chiếu bảng hiện có trong repo với phạm vi MVP

| Nhóm bảng | Danh sách bảng | Hướng xử lý trong MVP |
| :--- | :--- | :--- |
| **Giữ nguyên & sử dụng cốt lõi** | `APP_USER`, `REFRESH_TOKEN`, `CANDIDATE`, `EMPLOYER`, `COMPANY`, `CANDIDATE_CV`, `CV_PARSER`, `EXPERIENCE`, `EDUCATION`, `PROJECT`, `SKILL`, `CANDIDATE_SKILL`, `JOB`, `JOB_SKILL`, `JOB_CATEGORY`, `JOB_LEVEL`, `EMPLOYMENT_TYPE`, `LOCATION`, `JOB_APPLICATION`, `APPLICATION_STATUS_HISTORY`, `JOB_REPORT`, `AUDIT_LOG` | Triển khai đầy đủ theo 5 nhóm chức năng MVP. |
| **Đã bổ sung & áp dụng migration** | `JOB_MATCH_CACHE` | Đã triển khai entity/configuration và áp dụng migration `20261229023438_AddJobMatchCache` (+ `20261229082329_AddMvpPerformanceIndexes` cho 3 index hiệu năng) lên PostgreSQL. |
| **Đã loại bỏ khỏi DB & Domain** | `CVEvaluations`, `SavedJobs` | Đã được xóa khỏi cơ sở dữ liệu và mã nguồn Domain bởi migration `20261228144408_DropNonMvpTables.cs` (không còn trong `ApplicationDbContext.cs` và `FutureCV.Domain/Entities/`). |
| **Còn trong DB nhưng ngoài MVP lõi** | `Certificates` (`DbSet<Certificate>`) | Đã gỡ khỏi Controller API (`CandidateProfileController`) và không có UI; chỉ giữ bảng DB để tương thích ngược cho đến khi có yêu cầu mở rộng hoặc xóa hẳn. |
