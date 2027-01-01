# FutureCV (CVAI)

**FutureCV** là nền tảng tuyển dụng ứng dụng trí tuệ nhân tạo để đối chiếu **CV PDF** với **bản mô tả công việc (JD)**, giúp ứng viên hiểu rõ mức độ đáp ứng yêu cầu kèm bằng chứng cụ thể và hỗ trợ nhà tuyển dụng ưu tiên hồ sơ nhanh chóng, minh bạch.

---

## 1. Phạm vi MVP & Nguyên tắc cốt lõi

### 5 nhóm chức năng cốt lõi
| Mã | Nhóm chức năng | Mô tả |
| :--- | :--- | :--- |
| **01** | **Tài khoản & hồ sơ** | Đăng ký, đăng nhập (`HttpOnly` Cookie JWT + Refresh Token), phân quyền theo vai trò (`Candidate`, `Employer`, `Admin`), quản lý hồ sơ cá nhân và hồ sơ công ty. |
| **02** | **Quản lý & phân tích CV** | Ứng viên tải lên, xem trước qua signed URL ngắn hạn (2 phút) và thay thế **1 CV PDF active**; hệ thống trích xuất văn bản gốc và cấu trúc (`skills`, `experiences`, `educations`, `projects`). |
| **03** | **Tìm việc & ứng tuyển** | Tìm kiếm, lọc, xem chi tiết việc làm, **gợi ý việc làm theo CV**, phân tích điểm phù hợp kèm đoạn trích dẫn bằng chứng và kỹ năng chưa thể hiện, ứng tuyển và theo dõi trạng thái hồ sơ. |
| **04** | **Quản lý tuyển dụng** | Nhà tuyển dụng đăng/sửa/đóng tin, xem danh sách hồ sơ **xếp hạng theo điểm phù hợp (`NULLS LAST`)**, xem lại đúng snapshot CV đã nộp và cập nhật trạng thái ứng tuyển theo quy trình. |
| **05** | **Quản trị hệ thống** | Quản trị viên theo dõi thống kê, quản lý người dùng, khóa/mở khóa tài khoản vi phạm (thu hồi phiên tức thời), kiểm duyệt tin tuyển dụng, xử lý báo cáo và truy vết `AuditLog`. |

### 2 động cơ AI cốt lõi
1. **AI CV Parser:** Trích xuất `RawText` và `StructuredCv` từ PDF (phòng vệ DoS: `<= 5 MB`, `<= 50 trang`, `<= 30.000 ký tự`, worker timeout `15 giây`).
2. **AI Matching Engine:** Đối chiếu cặp `(CV, JD)` qua `UnifiedAiMatchingAdapter` và lưu đệm trong `JobMatchCache` để tái sử dụng nhất quán cho gợi ý việc làm, xem trước độ phù hợp (`preview-match`), nộp đơn và xếp hạng ứng viên.

### Nguyên tắc kiến trúc bất biến
- **Single Entry Point:** Frontend chỉ giao tiếp với `FutureCV.Api`, không gọi trực tiếp sang dịch vụ AI và không chứa khóa nội bộ trong biến `VITE_*`.
- **Stateless AI & Bảo mật nội bộ:** Dịch vụ AI không kết nối PostgreSQL, bắt buộc header `X-Internal-API-Key` (so khớp hằng thời gian). Tệp CV PDF lưu ở **Cloudinary private ACL** và chỉ truy cập qua signed URL ngắn hạn sau khi kiểm tra quyền sở hữu.
- **Human-in-the-loop:** AI không tự động từ chối hay tuyển ứng viên. Khi thiếu bằng chứng hoặc ngoài phạm vi mô hình, kết quả trả `matchScore = null` (*“Cần kiểm tra”*), **không phải `0` điểm**.
- **Graceful Degradation:** Khi dịch vụ AI bận, tắt hoặc timeout, các luồng nghiệp vụ lõi (tìm việc, ứng tuyển, quản lý tuyển dụng) vẫn hoạt động bình thường.

---

## 2. Kiến trúc tổng thể & Công nghệ

```mermaid
flowchart TD
    U["Người dùng (Candidate / Employer / Admin)"] --> FE["Web App (React 19, React Router v8, TypeScript)"]
    FE -->|"HTTPS REST + HttpOnly Cookie JWT"| API["Core Backend (ASP.NET Core .NET 8 - Clean Architecture)"]

    API -->|"EF Core / Npgsql"| DB[("PostgreSQL 15+")]
    API -->|"Private Upload & Signed URL (2 phút)"| CL["Cloudinary Private Storage"]
    API -->|"SMTP"| MAIL["Email Service"]

    API -->|"Internal HTTP + X-Internal-API-Key"| AI_EVID["Offline CPU Evidence AI (FastAPI - retrieval-mlp-r2, cổng 8001)"]
    API -->|"Internal HTTP + X-Internal-API-Key"| AI_SVC["Stateless AI Service (FastAPI Hexagonal, cổng 8000)"]
```

| Phân hệ | Công nghệ chính |
| :--- | :--- |
| **Frontend** (`frontend/`) | React 19, React Router v8, TypeScript, Tailwind CSS v4, TanStack Query, Zustand, Vite 8 |
| **Core Backend** (`backend/`) | ASP.NET Core .NET 8 (Clean Architecture: `Domain` → `Application` → `Infrastructure` → `Api`), EF Core + Npgsql, PostgreSQL 15+, FluentValidation, Cloudinary |
| **Stateless AI Service** (`backend-ai/`) | Python 3.11+, FastAPI, Hexagonal Architecture (`ruff`, `mypy --strict`, `pytest`) |
| **Offline CPU Evidence AI** (`training/lightweight_cv/`) | FastAPI, PyTorch CPU, encoder E5 fine-tune + MLP (`retrieval-mlp-r2`), `jd_parser_v2` (`jd-evidence-v2.1`), PyMuPDF |

---

## 3. Cấu trúc Repository

| Thư mục / Tệp | Vai trò |
| :--- | :--- |
| [`frontend/`](frontend) | Ứng dụng web React 19 tổ chức theo `app/features/` (`auth`, `candidate`, `hr`, `admin`), route guards và layouts |
| [`backend/`](backend) | Solution `FutureCV.sln` (.NET 8 Clean Architecture, Central Package Management tại `Directory.Packages.props`) |
| [`backend-ai/`](backend-ai/README.md) | Dịch vụ Python FastAPI phi trạng thái theo Hexagonal Architecture |
| [`training/`](training/README.md) | Mã huấn luyện, inference và server CPU Evidence AI (`training/lightweight_cv/server.py`) cùng bộ kiểm thử `training/tests/` |
| [`evaluation/`](evaluation) | Báo cáo và phân tích lỗi đánh giá mô hình (`e5-v1`, `evidence-r1`) |
| `models/` | Thư mục lưu trọng số mô hình cục bộ (tự tải từ GitHub Release qua script) |
| [`docs/`](docs) | Bộ tài liệu kiến trúc, hợp đồng API, ERD, quy tắc nghiệp vụ, checklist E2E và runbook triển khai |
| [`scripts/`](scripts) | Script `start-local.ps1` khởi chạy nhanh 3 dịch vụ trên Windows PowerShell |

---

## 4. Hướng dẫn cài đặt & chạy cục bộ

### Yêu cầu môi trường
- **.NET 8 SDK**
- **Node.js 20+** (kèm `npm`)
- **Python 3.11+**
- **PostgreSQL 15+** và tài khoản **Cloudinary** (cho lưu trữ CV PDF private)

### Khởi chạy nhanh bằng `scripts/start-local.ps1`
1. Cài dependencies cho Python venv (mô hình CPU `retrieval-mlp-r2`) và Frontend:
   ```powershell
   python -m venv .venv
   .venv/Scripts/Activate.ps1
   python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
   python -m pip install -r training/lightweight_cv/requirements.txt

   cd frontend
   npm ci
   cd ..
   ```
2. Cấu hình chuỗi kết nối PostgreSQL, Cloudinary, JWT và mục `EvidenceAi` (`Enabled: true`, `BaseUrl: "http://127.0.0.1:8001"`, `ApiKey` tối thiểu 32 ký tự) trong `backend/src/FutureCV.Api/appsettings.Development.json` (tệp này đã được Git bỏ qua).
3. Mở 3 terminal tại thư mục gốc repository và chạy lần lượt:
   ```powershell
   # Terminal 1: Dịch vụ model CPU offline (lần đầu tự tải trọng số retrieval-mlp-r2)
   ./scripts/start-local.ps1 model

   # Terminal 2: ASP.NET Core Backend API (kiểm tra GET /health)
   ./scripts/start-local.ps1 backend

   # Terminal 3: React Frontend
   ./scripts/start-local.ps1 frontend
   ```

Xem hướng dẫn chi tiết về biến môi trường, tải file ZIP model thủ công, Cloudinary signed URL và quy tắc `jd-evidence-v2.1` tại [INTEGRATION.md](INTEGRATION.md).

---

## 5. Kiểm thử & Xác minh chất lượng

| Phân hệ | Lệnh kiểm tra | Kết quả xác minh gần nhất |
| :--- | :--- | :--- |
| **Backend (.NET 8)** | `dotnet build backend/FutureCV.sln --nologo` & `dotnet test backend/FutureCV.sln --no-build --nologo` | **234/234 passed** (0 errors) |
| **Frontend (React 19 / TS)** | `cd frontend && npm run typecheck && npm run build && npm test` | **Typecheck PASS · Build SPA PASS · 42/42 passed** |
| **Stateless AI (`backend-ai/`)** | `pytest -q`, `ruff check .`, `mypy app` | **597/597 passed · Ruff sạch · Mypy sạch (69 files)** |
| **Evidence AI (`training/`)** | `pytest training/tests -q` | **123/123 passed** (+ **56 subtests passed**) |

Tổng cộng: **996 automated tests** (+ 56 subtests) passed, 0 failed.

---

## 6. Mô hình Offline CPU Evidence AI

### Bản mặc định local: `retrieval-mlp-r2`
- Tải tự động ở lần chạy `./scripts/start-local.ps1 model` hoặc tải thủ công từ [GitHub Release R2 (`cvai-retrieval-r2`)](https://github.com/GSK7625/CVAI/releases/tag/cvai-retrieval-r2) (~292 MB, kiểm tra SHA-256 trước khi cài).
- Dùng encoder E5 đã fine-tune để truy xuất top 3 đoạn CV cho từng tiêu chí JD (`jd_parser_v2.py`), MLP phân loại nhãn bằng chứng, xử lý mốc kinh nghiệm xấp xỉ theo chính sách `jd-evidence-v2.1`.
- Xem chi tiết thử nghiệm tại [training/README.md](training/README.md).

### Model v1: E5 + bộ phân loại
JD thô → tách yêu cầu, tự gán weight → E5 tìm đoạn CV → MLP phân loại `met / partial / not_evidenced` → code tính điểm và nhận xét tiếng Việt.

| Thành phần | Vị trí |
| :--- | :--- |
| Code train/inference/API v1 | [training/lightweight_cv](training/lightweight_cv) |
| Notebook Colab | [train_e5_classifier.ipynb](training/lightweight_cv/train_e5_classifier.ipynb) |
| Dữ liệu tổng hợp và rubric | [training/datasets/cvai_v1](training/datasets/cvai_v1) |
| Trọng số classifier + manifest | [artifact](training/lightweight_cv/artifact) |
| Encoder đầy đủ để chạy offline | [GitHub Release (`cvai-e5-v1.0.0`)](https://github.com/GSK7625/CVAI/releases/tag/cvai-e5-v1.0.0) |
| Đánh giá Colab | [evaluation/e5-v1](evaluation/e5-v1) |

Chạy thử CPU độc lập (Python 3.10–3.12):

```bash
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r training/lightweight_cv/requirements.txt
python training/lightweight_cv/fetch_model.py
python training/lightweight_cv/predict.py --artifact-dir training/lightweight_cv/artifact --input training/lightweight_cv/example_raw_input.json
```

`fetch_model.py` tải model từ Release, kiểm tra SHA-256 rồi bổ sung encoder vào artifact. [Hướng dẫn chi tiết](training/lightweight_cv/README.md).

### Kết quả và giới hạn mô hình v1
150 cặp test tổng hợp, 600 yêu cầu: **macro-F1 0,7636**, accuracy theo yêu cầu **82,17%**, MAE điểm phù hợp **13,27/100**. Chỉ 70/150 cặp đúng cả bốn nhãn. Xem [phân tích lỗi](evaluation/e5-v1/README.md); không suy ra độ chính xác trên CV/JD thật từ các số liệu tổng hợp này và không dùng điểm máy làm quyết định tuyển dụng tự động.

Nguồn encoder và ghi nhận bên thứ ba: [THIRD_PARTY.md](training/lightweight_cv/THIRD_PARTY.md).

---

## 7. Tài liệu kỹ thuật

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Kiến trúc hệ thống & phạm vi MVP
- [docs/API_CONTRACT_MVP.md](docs/API_CONTRACT_MVP.md) — Hợp đồng External REST API & Internal AI API
- [docs/ERD_MVP.md](docs/ERD_MVP.md) — Sơ đồ CSDL PostgreSQL, từ điển dữ liệu & chỉ mục
- [docs/E2E_SMOKE_TEST_CHECKLIST.md](docs/E2E_SMOKE_TEST_CHECKLIST.md) — Kịch bản kiểm thử E2E 3 vai trò & biên bản xác nhận
- [docs/DEPLOYMENT_RUNBOOK.md](docs/DEPLOYMENT_RUNBOOK.md) — Hướng dẫn triển khai & biến môi trường
- [INTEGRATION.md](INTEGRATION.md) — Chi tiết tích hợp CPU Evidence AI → ASP.NET Core → React
- [AGENTS.md](AGENTS.md) — Quy tắc làm việc & quy trình phát triển dự án
