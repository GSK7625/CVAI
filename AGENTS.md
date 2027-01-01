# AGENTS.md — Quy tắc dự án FutureCV (CVAI) & Giao thức vận hành AI Agent

> **CHỈ THỊ BẮT BUỘC CHO MỌI AI AGENT (Cursor, Copilot, Claude, Windsurf, Antigravity, Aider, v.v.):**
>
> Bạn đang làm việc trong repository **FutureCV (CVAI)**. Bạn BẮT BUỘC phải đọc, hiểu và tuân thủ nghiêm ngặt mọi quy tắc trong tài liệu này.
>
> ⚠️ **GIAO THỨC XÁC NHẬN BẮT BUỘC Ở LƯỢT ĐẦU TIÊN:**
> Trong **phản hồi đầu tiên** cho bất kỳ nhiệm vụ hoặc yêu cầu nào của người dùng, trước khi tạo hoặc chỉnh sửa bất kỳ dòng code nào, bạn **BẮT BUỘC** phải xuất khối kiểm tra tuân thủ sau:
>
> ```markdown
> ### 🛡️ Kiểm tra tuân thủ AGENTS.md
> - **Phạm vi nhiệm vụ:** [Mô tả ngắn gọn nhiệm vụ được giao và giới hạn phạm vi]
> - **Module/File tác động:** [Liệt kê cụ thể các thư mục/file dự kiến chỉnh sửa]
> - **Tài liệu kiến trúc đã đọc:** [Ví dụ: docs/ARCHITECTURE.md, docs/API_CONTRACT_MVP.md, docs/ERD_MVP.md, backend/AGENTS.md]
> - **Kế hoạch đề xuất:** [Kế hoạch triển khai từng bước]
> - **Trạng thái:** ⏸️ Đang chờ người dùng phê duyệt trước khi chỉnh sửa code.
> ```
>
> **TUYỆT ĐỐI KHÔNG chỉnh sửa hoặc tạo bất kỳ code nào cho đến khi người dùng phê duyệt rõ ràng kế hoạch triển khai.**

---

## 1. Bối cảnh dự án, Phạm vi MVP & Kiến trúc

**FutureCV (CVAI)** là nền tảng tuyển dụng ứng dụng AI để đối chiếu **CV PDF** với **JD**, gồm:
- **Frontend:** React 19, React Router v8, TypeScript, Tailwind CSS v4, TanStack Query, Zustand, Vite 8.
- **Core Backend:** ASP.NET Core **.NET 8** (Clean Architecture), EF Core + Npgsql, **PostgreSQL 15+**, **Cloudinary Private Storage** (signed URL).
- **Stateless AI Service:** Python 3.11+ FastAPI theo Hexagonal Architecture (`backend-ai/`).
- **Offline CPU Evidence AI:** Mô hình `retrieval-mlp-r2` (encoder E5 đã fine-tune + MLP) chạy nội bộ qua FastAPI (`training/lightweight_cv/`).

### 1.1 Cấu trúc Repository
- `frontend/`: React 19 + React Router v8 + TypeScript + Tailwind CSS v4.
  - Các feature nghiệp vụ nằm trong `app/features/` (`auth`, `candidate`, `hr`, `admin`).
  - Route guards theo vai trò nằm trong `app/guards/`, layouts trong `app/layouts/`, routes trong `app/routes/`.
  - Component dùng chung nằm trong `app/components/`, tiện ích/HTTP/state dùng chung nằm trong `app/lib/`, `app/services/`, `app/stores/`.
- `backend/`: ASP.NET Core (.NET 8) Clean Architecture — solution `backend/FutureCV.sln` (dùng `Directory.Build.props` và `Directory.Packages.props` Central Package Management).
  - `src/FutureCV.Domain/`: Entities (Rich Domain Model), Enums, Domain Exceptions — **0 dependencies**.
  - `src/FutureCV.Application/`: Use Cases, DTOs, Validators (FluentValidation), Interfaces — các feature: `Auth`, `Candidate`, `Employer`, `Job`, `JobApplication`, `AiMatching`, `Admin`.
  - `src/FutureCV.Infrastructure/`: EF Core (`ApplicationDbContext`, Configurations, Migrations), Identity, JWT/Cookie, Cloudinary private storage, Email, internal AI HTTP clients.
  - `src/FutureCV.Api/`: Entry point, thin Controllers (`ApiControllerBase`), middlewares, Swagger/OpenAPI.
  - `aspire/`: Local orchestration (`FutureCV.AppHost`, `FutureCV.ServiceDefaults`).
  - `tests/`: 4 project độc lập — `UnitTests/` (`FutureCV.UnitTests`), `ContractTests/` (`FutureCV.ContractTests`), `IntegrationTests/` (`FutureCV.IntegrationTests` kèm `Common/`), `ArchitectureTests/` (`FutureCV.ArchitectureTests`).
- `backend-ai/`: Python 3.11+ FastAPI Stateless AI Service theo Hexagonal Architecture (`app/api/`, `app/application/`, `app/domain/`, `app/ports/`, `app/infrastructure/`, `app/contracts/`, `app/prompts/`), tests tại `tests/` (`unit`, `integration`, `contract`, `architecture`), cấu hình lint/type/test trong `pyproject.toml` (`ruff`, `mypy`, `pytest`).
- `training/`, `evaluation/`, `models/`: Mã huấn luyện/inference và server Evidence AI CPU offline (`training/lightweight_cv/`, `server.py` cổng `8001`), kiểm thử tại `training/tests/`, báo cáo đánh giá tại `evaluation/`, trọng số cục bộ tại `models/`.
- `scripts/`: Script chạy môi trường local `scripts/start-local.ps1` (`model`, `backend`, `frontend`) và các file CV PDF mẫu.
- `docs/` & tài liệu gốc: `docs/ARCHITECTURE.md`, `docs/API_CONTRACT_MVP.md`, `docs/ERD_MVP.md`, `INTEGRATION.md`, `backend/AGENTS.md`.

### 1.2 Tài liệu kiến trúc bắt buộc đọc trước khi code
AI Agent BẮT BUỘC phải kiểm tra và tuân thủ các tài liệu liên quan:
- **Kiến trúc tổng thể:** `docs/ARCHITECTURE.md` — 5 nhóm chức năng MVP, 2 động cơ AI cốt lõi (`AI CV Parser`, `AI Matching Engine`), nguyên tắc Single Entry Point & Stateless AI.
- **Hợp đồng API:** `docs/API_CONTRACT_MVP.md` — External REST API (`/api/...`, `HttpOnly` Cookie JWT, `ApiControllerBase`, `PagedResult<T>`, `ServiceResult<T>`) và Unified Internal AI API (`X-Internal-API-Key`, `X-Correlation-Id`).
- **Cơ sở dữ liệu & ERD:** `docs/ERD_MVP.md` — Mô hình PostgreSQL 15+, các bảng lõi MVP, danh mục enum, ràng buộc toàn vẹn và chỉ mục (1 CV PDF active/ứng viên, không nộp đơn trùng).
- **Quy chuẩn Backend:** `backend/AGENTS.md` — Quy tắc chi tiết cho .NET 8 Clean Architecture (*Rich Domain Model*, *UUID v7*, *Keep It Boring on Purpose*: không Generic Repository/UoW thừa, không MediatR, không AutoMapper, Central Package Management).
- **Tích hợp Evidence AI local:** `INTEGRATION.md` — Luồng model CPU `retrieval-mlp-r2`, bảo mật Cloudinary private ACL & signed URL, phòng vệ PDF DoS và quy tắc `jd-evidence-v2.1`.

### 1.3 Nguyên tắc kiến trúc & Phạm vi MVP bất biến
- **Phạm vi MVP (5 nhóm chức năng + 2 động cơ AI):**
  1. Tài khoản và hồ sơ (`Candidate`, `Employer`, `Admin`).
  2. Quản lý và phân tích **1 CV PDF active** cho mỗi ứng viên (tải mới sẽ thay thế CV hiện hành).
  3. Tìm việc và ứng tuyển.
  4. Quản lý tuyển dụng.
  5. Quản trị hệ thống.
  - **2 động cơ AI cốt lõi:** `AI CV Parser` (PDF → `RawText` + `StructuredCv`) và `AI Matching Engine` (dùng chung **một kết quả so khớp** cho gợi ý việc làm, giải thích/kỹ năng thiếu và xếp hạng hồ sơ).
  - **TUYỆT ĐỐI KHÔNG** tự ý thêm mới hoặc khôi phục các tính năng ngoài phạm vi MVP (`CV Builder`, nhiều phiên bản CV, `CvEvaluation` chấm điểm CV tổng quát, Career Chatbot, `SavedJob`) khi chưa có yêu cầu rõ ràng của người dùng.
- **Một cửa ngõ duy nhất (Single Entry Point):** Frontend chỉ giao tiếp với `FutureCV.Api`. **TUYỆT ĐỐI KHÔNG** gọi trực tiếp `backend-ai` hay `training/lightweight_cv` từ trình duyệt; **TUYỆT ĐỐI KHÔNG** đưa `INTERNAL_API_KEY` vào `VITE_*` hoặc mã nguồn frontend.
- **Stateless AI & Bảo mật nội bộ:** Dịch vụ AI không kết nối PostgreSQL, không lưu phiên người dùng, chỉ lắng nghe nội bộ và bắt buộc xác thực header `X-Internal-API-Key` (so khớp hằng thời gian `hmac.compare_digest`). **KHÔNG** ghi log nội dung gốc CV (`rawText`, `pdfBase64`) hoặc khóa API.
- **Bảo mật CV PDF & Phòng chống DoS:** Tệp CV PDF lưu trên **Cloudinary private ACL**; chỉ xem/tải qua signed URL ngắn hạn (2 phút) sau khi Backend kiểm tra quyền sở hữu. Giới hạn PDF đầu vào: `<= 5 MB`, `<= 50 trang`, `<= 30.000 ký tự`, worker timeout `15 giây`.
- **Human-in-the-loop & Suy giảm nhẹ (Graceful Degradation):** `matchScore = null` (`status = needs_review`) mang nghĩa *"Cần kiểm tra"*, **không phải `0` điểm**. AI không bao giờ tự động từ chối/nhận ứng viên. Khi AI `unavailable` hoặc timeout, các luồng nghiệp vụ lõi (tìm việc, ứng tuyển, quản lý tuyển dụng) vẫn phải hoạt động bình thường.

---

## 2. Phạm vi & Giới hạn nhiệm vụ

- **Tập trung đơn phạm vi:** Chỉ chỉnh sửa các file nằm trong phạm vi nhiệm vụ được giao (không sửa chéo giữa `frontend/`, `backend/`, `backend-ai/`, `training/` nếu nhiệm vụ không yêu cầu).
- **Không thêm tính năng ngoài yêu cầu:** Không tự ý triển khai tính năng ngoài yêu cầu rõ ràng của người dùng hoặc vượt ngoài phạm vi MVP.
- **Không refactor ngoài yêu cầu:** Không tự ý dọn dẹp, đổi tên hoặc format lại các file không liên quan đến nhiệm vụ.
- **Kiểm soát thư viện phụ thuộc:** KHÔNG ĐƯỢC cài đặt thêm npm package, NuGet package hoặc pip package khi chưa có xác nhận rõ ràng từ người dùng. Riêng backend, **KHÔNG** khai báo `Version="..."` trực tiếp trong file `.csproj` (quản lý tập trung tại `backend/Directory.Packages.props`).

---

## 3. Quy trình trước khi code (Workflow Gate)

Mọi AI Agent BẮT BUỘC phải thực hiện đúng trình tự sau trước khi viết bất kỳ code triển khai nào:

1. **Hiểu rõ nhiệm vụ:** Đọc và nắm chắc toàn bộ yêu cầu cũng như tiêu chí nghiệm thu (acceptance criteria) của nhiệm vụ.
2. **Đọc tài liệu kỹ thuật:** Đọc các tài liệu liên quan (`docs/ARCHITECTURE.md`, `docs/API_CONTRACT_MVP.md`, `docs/ERD_MVP.md`, `backend/AGENTS.md`, `INTEGRATION.md`).
3. **Kiểm tra code hiện có:** Khảo sát các pattern đang dùng trong khu vực/feature mục tiêu để đảm bảo tính nhất quán.
4. **Xác định file tác động:** Xác định chính xác các file cần tạo mới, chỉnh sửa hoặc xóa.
5. **Đề xuất kế hoạch triển khai:** Trình bày kế hoạch triển khai từng bước rõ ràng cho người dùng.
6. **Hard Gate:** **TUYỆT ĐỐI KHÔNG chỉnh sửa bất kỳ code nào cho đến khi người dùng phê duyệt kế hoạch triển khai.**

---

## 4. Quy tắc trong khi code

- **Nguyên tắc thay đổi tối thiểu:** Chỉ thực hiện các thay đổi tối thiểu cần thiết để đáp ứng đúng nhiệm vụ được giao.
- **Giữ nguyên Public Interface:** Giữ nguyên các public API, contract và chữ ký hàm (method signatures) hiện có trừ khi breaking change đã được phê duyệt rõ ràng.
- **Tuân thủ kiến trúc từng phân hệ:**
  - **Backend (`backend/`):** Tuân thủ nghiêm ngặt Clean Architecture 4 tầng (`Domain` → `Application` → `Infrastructure` → `Api`) và `backend/AGENTS.md` (`Domain` độc lập 0 dependencies, Rich Domain Model, UUID v7, `ServiceResult<T>`, không sửa migration đã áp dụng — luôn tạo migration mới).
  - **AI Service (`backend-ai/`):** Tuân thủ Hexagonal Architecture (`api` → `application`/`domain` → `ports` → `infrastructure`), đảm bảo đạt chuẩn `ruff` và `mypy --strict`.
  - **Frontend (`frontend/`):** Tổ chức theo `app/features/`, áp dụng route guards theo vai trò (`Candidate`, `Employer`, `Admin`), dùng TanStack Query cho server state và Zustand cho auth/UI state.
- **Kiểm thử (Testing):** Bổ sung hoặc cập nhật test tương ứng với phân hệ thay đổi (`backend/tests/` gồm `UnitTests/`, `ContractTests/`, `IntegrationTests/`, `ArchitectureTests/`; test `node --test` ở `frontend/`, `backend-ai/tests/`, `training/tests/`).
- **Không ghi đè code/comment hiện có:** KHÔNG ĐƯỢC ghi đè, xóa bỏ hoặc làm mất các comment, docstring hay code do thành viên khác viết nếu không có chỉ thị rõ ràng.
- **Dừng ngay khi có xung đột:** Nếu phát hiện xung đột merge, xung đột phạm vi hoặc mâu thuẫn thiết kế, phải dừng lại ngay lập tức và báo cho người dùng.

---

## 5. Quy tắc Git & Branching

- **Không bao giờ Commit/Push trực tiếp lên `main`:** Mọi công việc BẮT BUỘC phải thực hiện trên một feature branch riêng biệt.
- **Quy ước đặt tên branch:** `feature/<area>-<task-name>` (ví dụ: `feature/backend-job-match-cache`, `feature/frontend-cv-preview`, `feature/ai-cv-parser-hardening`).
- **Quy tắc Commit Message (Bắt buộc cho mọi commit & push của Agent):**
  - **Tiêu đề tiếng Việt không dấu:** Dòng tiêu đề commit message BẮT BUỘC phải viết bằng tiếng Việt không dấu (ví dụ: `them bo dem ket qua so khop cv jd`, `sua loi xac thuc token`, `cap nhat giao dien xem truoc cv`).
  - **Chỉ 1 dòng tiêu đề duy nhất:** **TUYỆT ĐỐI KHÔNG** viết phần thân (commit body), mô tả dài dòng hay gạch đầu dòng. Chỉ dùng lệnh 1 dòng: `git commit -m "<tieu de tieng viet khong dau>"`.
- **Khi Agent thực hiện Push:** Khi commit và push lên GitHub, Agent BẮT BUỘC phải kiểm tra chắc chắn đang đứng đúng feature branch được giao và tuân thủ tuyệt đối quy tắc commit 1 dòng tiếng Việt không dấu ở trên.
- **Không viết lại lịch sử Git:** TUYỆT ĐỐI KHÔNG force push (`--force`, `-f`) hoặc sửa lại lịch sử trên các branch dùng chung.
- **Không Auto-Merge:** TUYỆT ĐỐI KHÔNG tự động merge Pull Request.
- **Bảo vệ file cấu hình dùng chung:** KHÔNG ĐƯỢC chỉnh sửa các file cấu hình/hạ tầng dùng chung nếu chưa được phê duyệt trước: `backend/FutureCV.sln`, `backend/Directory.Packages.props`, `backend/Directory.Build.props`, `backend-ai/pyproject.toml`, `scripts/start-local.ps1`, các file migration EF Core đã áp dụng, và file cấu hình môi trường mẫu (`.env.example`, `appsettings.Development.json.example`).

---

## 6. Tiêu chí hoàn thành — Definition of Done (DoD)

Một nhiệm vụ CHỈ được coi là hoàn thành khi đáp ứng ĐẦY ĐỦ tất cả các điều kiện sau:

1. Mọi tiêu chí nghiệm thu do người dùng đặt ra đều được đáp ứng đầy đủ.
2. Các lệnh build, test và lint/typecheck liên quan tới phân hệ bị tác động đều pass:
   - **Backend:** `dotnet build backend/FutureCV.sln` và `dotnet test backend/FutureCV.sln`
   - **Frontend:** `cd frontend` → `npm run typecheck`, `npm run build` và `npm test`
   - **Backend AI (`backend-ai/`):** `pytest`, `ruff check .` và `mypy app`
   - **Training / Evidence AI (`training/`):** `pytest training/tests`
3. Không có bất kỳ file nào ngoài phạm vi được giao bị chỉnh sửa.
4. Mọi thay đổi được ghi nhận và tóm tắt rõ ràng.
5. Code sẵn sàng cho bước Code Review của con người.

---

## 7. Điều kiện bắt buộc dừng (Stop Conditions)

AI Agent BẮT BUỘC phải **dừng thực thi ngay lập tức và hỏi ý kiến phê duyệt của người dùng** khi:

- Yêu cầu nhiệm vụ, logic nghiệp vụ hoặc tiêu chí nghiệm thu bị mơ hồ hoặc mâu thuẫn nhau.
- Cần thay đổi kiến trúc hệ thống hoặc mở rộng vượt phạm vi MVP (thêm tính năng ngoài MVP, thêm service/engine mới).
- Cần thay đổi database schema, xóa/sửa migration cũ hoặc tác động bảng dữ liệu ảnh hưởng dữ liệu hiện có.
- Cần thay đổi hợp đồng External REST API hoặc Unified Internal AI API gây breaking change.
- Thay đổi dự kiến có nguy cơ làm hỏng chức năng hiện tại hoặc làm fail bộ test hiện có.

> 🚫 **AI Agent TUYỆT ĐỐI BỊ CẤM tự ý suy đoán hoặc tự quyết định trong các tình huống nêu trên.**

---

## 8. Mẫu báo cáo hoàn thành (Final Report Template)

Khi hoàn thành bất kỳ nhiệm vụ nào, AI Agent BẮT BUỘC phải trả về báo cáo tổng kết theo đúng mẫu sau:

```markdown
### 📋 Báo cáo hoàn thành nhiệm vụ

#### 1. Tính năng / Công việc đã thực hiện
- [Tóm tắt các chức năng đã hoàn thiện và các tiêu chí nghiệm thu đã đáp ứng]

#### 2. Các file đã thay đổi
- `[duong/dan/toi/file_moi]` (Created)
- `[duong/dan/toi/file_da_sua]` (Modified)
- `[duong/dan/toi/file_da_xoa]` (Deleted)

#### 3. Kết quả kiểm thử & xác minh
- **Build Status:** [Passed / Not run - ghi rõ câu lệnh]
- **Unit/Integration Tests:** [Passed / Not run - ghi rõ câu lệnh]
- **Lint/Type Check:** [Passed / Not run - ghi rõ câu lệnh]

#### 4. Rủi ro & Giới hạn
- [Nêu rõ các giới hạn, edge case, nợ kỹ thuật hoặc phụ thuộc nếu có]

#### 5. Sai lệch so với kế hoạch đã duyệt
- [Ghi rõ các điểm khác biệt so với kế hoạch ban đầu, hoặc ghi "Không có"]
```
