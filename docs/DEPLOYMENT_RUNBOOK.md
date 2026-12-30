# Hướng dẫn Cấu hình & Triển khai Production (Runbook) — FutureCV

> **Mã nhiệm vụ:** `T4.4`  
> **Tài liệu liên quan:** [ARCHITECTURE.md](./ARCHITECTURE.md) · [API_CONTRACT_MVP.md](./API_CONTRACT_MVP.md) · [INTEGRATION.md](../INTEGRATION.md) · [E2E_SMOKE_TEST_CHECKLIST.md](./E2E_SMOKE_TEST_CHECKLIST.md)

Tài liệu này tổng hợp các biến môi trường bắt buộc, quy trình chạy database migration, kiểm tra sức khỏe dịch vụ (health check) và quy trình rollback cho môi trường Production / Staging.

---

## 1. Biến môi trường bắt buộc theo phân hệ

> **Nguyên tắc bảo mật:** Tuyệt đối **không** commit secret thật vào Git, **không** đưa `INTERNAL_API_KEY` hay khóa cloud vào `VITE_*` của Frontend.

### 1.1. Core Backend (`FutureCV.Api` — .NET 8)

| Biến môi trường | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `ASPNETCORE_ENVIRONMENT` | Có | Đặt `Production` (Swagger chỉ bật khi `Development`). |
| `ConnectionStrings__DefaultConnection` | Có | Chuỗi kết nối PostgreSQL 15+ (`Host=...;Port=5432;Database=...;Username=...;Password=...`). |
| `Jwt__Key` | Có | Khóa bí mật ký JWT (ngẫu nhiên, tối thiểu 32 ký tự). Thiếu khóa API sẽ fail-fast khi khởi động. |
| `Jwt__Issuer` | Có | Issuer của JWT token (ví dụ `FutureCV.Api`). |
| `Jwt__Audience` | Có | Audience của JWT token (ví dụ `FutureCV.Client`). |
| `Cors__AllowedOrigins__0` | Có* | Origin được phép gọi API (ví dụ `https://futurecv.vn`). Bắt buộc cấu hình `Cors:AllowedOrigins` hoặc `FrontendUrl` ở non-dev. |
| `FrontendUrl` | Có* | URL gốc của Web App (dùng cho email links và CORS fallback). |
| `Cloudinary__CloudName` | Có | Tên Cloudinary cloud lưu CV PDF dạng private ACL. |
| `Cloudinary__ApiKey` | Có | API Key Cloudinary. |
| `Cloudinary__ApiSecret` | Có | API Secret Cloudinary (dùng ký signed URL 2 phút). |
| `InternalAi__ApiKey` | Có | Khóa xác thực callback nội bộ cho `InternalAiController` (fail-closed nếu thiếu). |
| `EvidenceAi__Enabled` | Tùy chọn | `true` / `false` (mặc định `false` để rollout/rollback an toàn). |
| `EvidenceAi__BaseUrl` | Khi bật | URL nội bộ của dịch vụ `training/lightweight_cv` (ví dụ `http://evidence-ai:8001`). Không public ra Internet. |
| `EvidenceAi__ApiKey` | Khi bật | Khóa dùng chung khớp với `INTERNAL_API_KEY` bên Evidence AI (tối thiểu 32 ký tự). |
| `AiService__BaseUrl` | Tùy chọn | URL nội bộ của `backend-ai` (mặc định `http://localhost:8000`). |
| `AiService__TimeoutSeconds` | Tùy chọn | Timeout HTTP client AI (mặc định `90`). |
| `SmtpSettings__*` | Tùy chọn | Cấu hình SMTP nếu bật luồng `forgot-password` / email thông báo. |

### 1.2. Evidence AI CPU (`training/lightweight_cv` — cổng `8001`)

| Biến môi trường | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `INTERNAL_API_KEY` | Có | Chuỗi ngẫu nhiên >= 32 ký tự; service từ chối khởi động nếu ngắn hơn. |
| `CVAI_ARTIFACT_DIR` | Có | Đường dẫn tới thư mục model `retrieval-mlp-r2` đã kiểm chứng SHA-256. |
| `CVAI_THREADS` | Tùy chọn | Số luồng CPU cho PyTorch/ONNX (mặc định `2`). |

### 1.3. Stateless AI Service (`backend-ai` — cổng `8000`)

- Cấu hình `INTERNAL_API_KEY` khớp với Backend.
- Chỉ lắng nghe trên mạng nội bộ (`127.0.0.1` hoặc internal container network), tắt CORS trình duyệt.
- Không cấp chuỗi kết nối PostgreSQL cho dịch vụ AI (nguyên tắc **Stateless AI**).

### 1.4. Frontend (`frontend/` — Vite)

- Chỉ cấu hình URL công khai của `FutureCV.Api` (không chứa API key hay token nội bộ).

---

## 2. Quy trình kiểm tra & áp dụng Database Migration

1. Sao lưu (backup) PostgreSQL trước khi nâng cấp:
   ```powershell
   pg_dump -Fc -h <host> -U <user> -d <db> > backup_before_deploy.dump
   ```
2. Kiểm tra danh sách migration chờ áp dụng:
   ```powershell
   dotnet ef migrations list --project backend/src/FutureCV.Infrastructure --startup-project backend/src/FutureCV.Api
   ```
3. Áp dụng migration:
   ```powershell
   dotnet ef database update --project backend/src/FutureCV.Infrastructure --startup-project backend/src/FutureCV.Api
   ```
4. Không bao giờ sửa file migration đã áp dụng trên Staging/Production; mọi thay đổi schema phải tạo migration mới.

---

## 3. Kiểm tra sau triển khai (Post-Deploy Verification)

1. **Health Check Backend:**
   - Gọi `GET /health` → kỳ vọng `HTTP 200` với `{"status":"healthy","checks":{"database":{"status":"healthy"}}}`.
2. **Health Check Evidence AI (nội bộ):**
   - Gọi `GET http://<internal-evidence-host>:8001/health` → kỳ vọng `{"status":"ok"}`.
3. **Kiểm tra bảo mật nhanh:**
   - Swagger (`/swagger`) phải trả `404` ở môi trường `Production`.
   - Gọi `InternalAiController` không kèm `X-Internal-API-Key` phải trả `401`.
   - CORS từ origin lạ phải bị từ chối.
4. **Rate Limiting:**
   - Đảm bảo reverse proxy (Nginx/Cloudflare) chuyển tiếp đúng IP client (`X-Forwarded-For`) để các policy `auth-strict` (10 req/phút/IP) và `ai-heavy` (20 req/phút/user) hoạt động chính xác.
5. Chạy nhanh các mục chính trong [E2E_SMOKE_TEST_CHECKLIST.md](./E2E_SMOKE_TEST_CHECKLIST.md).

---

## 4. Quy trình Rollback

- **Lỗi do Evidence AI (`8001`):** Đặt `EvidenceAi__Enabled=false` và restart `FutureCV.Api`. Hệ thống tự động suy giảm nhẹ / quay về chế độ cũ mà không làm gián đoạn luồng tìm việc và ứng tuyển.
- **Lỗi do phiên bản Backend/Frontend mới:** Quay lại image/release ổn định gần nhất.
- **Lỗi Database Schema:** Phục hồi từ bản `pg_dump` trước triển khai (chỉ thực hiện khi có xác nhận của người phụ trách dữ liệu).
