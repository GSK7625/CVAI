# AGENTS.md — FutureCV Frontend (React 19 + React Router v8 + TypeScript)

Hướng dẫn ngắn gọn cho AI Agent khi làm việc trong `frontend/`. Kế thừa đầy đủ quy tắc gốc tại [../AGENTS.md](../AGENTS.md) và các tài liệu chuẩn tại `docs/`.

---

## 1. Công nghệ & Cấu trúc thư mục

- **Stack:** React 19, React Router v8, TypeScript, Tailwind CSS v4, TanStack Query v5, Zustand v5, Vite 8.
- **Cấu trúc `frontend/app/`:**
  - `features/` — Nghiệp vụ chia theo domain (`auth`, `candidate`, `hr`, `admin`).
  - `guards/` — Bảo vệ route (`requireAuth.ts`, `requireRole.ts`, `hrWorkspace.ts`).
  - `layouts/` — `PublicLayout`, `AuthLayout`, `CandidateLayout`, `HRLayout`, `AdminLayout`.
  - `routes/` & `routes.ts` — Khai báo tuyến giao diện.
  - `components/ui/`, `components/shared/` — Primitives & component dùng chung.
  - `lib/`, `services/`, `stores/` — HTTP client, `errorMapper`, TanStack Query services, Zustand stores.

---

## 2. Quy tắc bắt buộc

1. **Một cửa ngõ duy nhất (Single Entry Point):**
   - Frontend **CHỈ** gọi `FutureCV.Api` (`/api/...`).
   - **TUYỆT ĐỐI KHÔNG** gọi trực tiếp `backend-ai` (`8000`) hay `training/lightweight_cv` (`8001`).
   - **TUYỆT ĐỐI KHÔNG** đưa `INTERNAL_API_KEY` hoặc bí mật backend vào biến `VITE_*` hay mã nguồn.
2. **Quản lý State & Auth Guards:**
   - Dùng **TanStack Query** cho server state & cache; dùng **Zustand** cho auth/UI state.
   - Bên ngoài React component (trong `guards/` hoặc loader), **phải gọi `useAuthStore.getState()`** (không gọi hook).
   - Guard frontend chỉ hỗ trợ UX — mọi quyền truy cập vẫn do Backend xác thực cuối cùng (`docs/AUTHORIZATION_MATRIX.md`).
3. **Hiển thị trạng thái AI & UI/UX chuẩn (`docs/UI_UX_GUIDELINES.md`):**
   - Dùng semantic tokens từ [app/app.css](./app/app.css) (*Midnight & Gold Professional*, font `Hanken Grotesk Variable`).
   - `matchScore = null` (`status = "needs_review"`) → hiển thị **“Cần kiểm tra”** (màu `warning`), **cấm hiển thị `0` hoặc `0%`**.
   - `status = "unavailable"` → hiển thị thông báo nhẹ + nút *Thử lại*, **không khóa nút Ứng tuyển**.
   - Ánh xạ lỗi API qua `app/lib/errorMapper.ts` sang tiếng Việt an toàn.
   - Khi gọi `preview-match`, luôn truyền `cvId` tường minh và đảm bảo request cũ không ghi đè kết quả cặp `(jobId, cvId)` mới.
4. **Phạm vi MVP & Dependencies:**
   - Không tự khôi phục hoặc thêm UI cho `CV Builder`, nhiều phiên bản CV, chấm điểm CV tổng quát, Chatbot, `SavedJob`, hoặc mở rộng `Certificates`.
   - **Không** tự cài thêm npm package khi chưa được người dùng phê duyệt.

---

## 3. Lệnh kiểm chứng bắt buộc (chạy từ `frontend/`)

```bash
npm run typecheck
npm run build
npm test
```

> Lưu ý: `npm test` chạy `node --test` trên các file kiểm thử đã khai báo trong `package.json`. Khi thêm file `*.test.ts` mới, báo người dùng để cập nhật script `test` (hoặc xin duyệt chỉnh `package.json`).
