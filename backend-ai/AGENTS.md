# AGENTS.md — FutureCV AI Service (`backend-ai/` — Python FastAPI)

Hướng dẫn ngắn gọn cho AI Agent khi làm việc trong `backend-ai/`. Kế thừa đầy đủ quy tắc gốc tại [../AGENTS.md](../AGENTS.md) và [docs/API_CONTRACT_MVP.md](../docs/API_CONTRACT_MVP.md).

---

## 1. Kiến trúc Hexagonal (Ports & Adapters)

```text
app/api/ (routers, middleware, deps)
   └── app/application/ (use cases: cv_analyzer, matching_service, ranking_service)
          ├── app/domain/ (pure domain logic)
          └── app/ports/ (interfaces / protocols)
                 ▲
app/infrastructure/ (adapters: PDF parser, LLM/Embedding provider, mock provider)
app/contracts/ (Pydantic request/response schemas)
app/prompts/ (prompt templates)
```

- Không để `app/domain/` hoặc `app/application/` phụ thuộc ngược vào `app/api/` hay thư viện provider cụ thể trong `app/infrastructure/`.
- Các route hiện có: `/health`, `/ready`, `/api/v1/cv/analyze`, `/api/v1/cv/analyze-text`, `/api/v1/cv/improve`, `/api/v1/job/match`, `/api/v1/candidates/rank`.

---

## 2. Quy tắc bắt buộc

1. **Stateless AI:** Dịch vụ AI **KHÔNG** kết nối PostgreSQL, **KHÔNG** dùng ORM và **KHÔNG** lưu phiên người dùng.
2. **Bảo mật nội bộ:**
   - Chỉ lắng nghe nội bộ (`127.0.0.1` hoặc mạng Docker nội bộ), tắt Browser CORS.
   - Bắt buộc xác thực header `X-Internal-API-Key` bằng so khớp hằng thời gian (`hmac.compare_digest`).
   - Ghi nhận `X-Correlation-Id` để truy vết.
3. **Bảo vệ dữ liệu & chống Prompt Injection:**
   - **KHÔNG** ghi log nội dung gốc CV (`rawText`, `pdfBase64`) hoặc khóa API.
   - Khi gọi LLM bên ngoài, làm sạch PII và bọc văn bản CV/JD bằng thẻ phân tách untrusted data.
4. **Phòng vệ PDF DoS:**
   - Giới hạn PDF đầu vào: `<= 5 MB`, `<= 50 trang`, `<= 30.000 ký tự`, đọc chunked stream `64 KB`, worker timeout `15 giây`.
5. **Phạm vi MVP & Dependencies:**
   - **Không** khôi phục tính năng chatbot (`/api/v1/assistant/chat`) hoặc chấm điểm CV tổng quát ngoài phạm vi MVP.
   - **Không** chỉnh sửa `pyproject.toml` hoặc cài thêm pip package khi chưa được người dùng phê duyệt.
   - Dùng chung logic tính điểm `MatchingService` cho cả `/api/v1/job/match` và `/api/v1/candidates/rank`.
   - `matchScore = null` / `needs_review` mang nghĩa *"Cần kiểm tra"*, không gán điểm giả `0`.

---

## 3. Lệnh kiểm chứng bắt buộc (chạy từ `backend-ai/`)

```bash
pytest
ruff check .
mypy app
```

> Cấu hình `mypy` đang bật `strict = true` và `ruff` bật rule `ANN`, `S`, `ASYNC`, `PTH`. Mọi thay đổi phải đạt cả 3 lệnh trên trước khi báo hoàn thành.
