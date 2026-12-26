# Hướng dẫn Chuẩn hóa Xử lý Lỗi & Suy giảm nhẹ — FutureCV

> **Tài liệu liên quan:** [API_CONTRACT_MVP.md](./API_CONTRACT_MVP.md) · [BUSINESS_RULES.md](./BUSINESS_RULES.md) · [UI_UX_GUIDELINES.md](./UI_UX_GUIDELINES.md) · [DEPLOYMENT_RUNBOOK.md](./DEPLOYMENT_RUNBOOK.md)

Tài liệu này thống nhất hợp đồng mã lỗi và hành vi suy giảm nhẹ (graceful degradation) xuyên suốt **Core Backend (`FutureCV.Api`) ↔ AI Services (`backend-ai` / `training/lightweight_cv`) ↔ React Frontend (`frontend/`)**.

---

## 1. Bảng ánh xạ `ServiceErrorType` ↔ HTTP Status (`ApiControllerBase.cs`)

| `ServiceErrorType` | HTTP Status | Định dạng JSON | Khi nào sử dụng |
| :--- | :---: | :--- | :--- |
| `Validation` (mặc định) | `400 Bad Request` | `{"message": "..."}` | Dữ liệu đầu vào sai định dạng, tệp CV không phải PDF / > 5 MB, chuyển trạng thái ứng tuyển không hợp lệ, từ chối tin bỏ trống lý do. |
| `Unauthorized` | `401 Unauthorized` | `{"message": "..."}` | Chưa đăng nhập, JWT hết hạn, phiên đã bị thu hồi do khóa tài khoản, hoặc thiếu/sai `X-Internal-API-Key`. |
| `Forbidden` | `403 Forbidden` | `{"message": "..."}` | Sai vai trò RBAC hoặc vi phạm kiểm tra quyền sở hữu tài nguyên (Ownership Check). |
| `NotFound` | `404 Not Found` | `{"message": "..."}` | Không tìm thấy `Job`, `CandidateCv`, `JobApplication`, `JobReport` hoặc user. |
| `Conflict` | `409 Conflict` | `{"message": "..."}` | Email/mã số thuế trùng, ứng tuyển trùng tin, nộp lại sau khi đã `Withdrawn`, báo cáo tin đang chờ xử lý. |
| `Infrastructure` | `500 Internal Server Error` | `{"message": "..."}` | Lỗi hạ tầng không mong muốn (DB, Cloudinary) hoặc lỗi nội bộ chưa phân loại. |

> **Ngoại lệ toàn cục (`GlobalExceptionHandler.cs`):**
> - `DomainException` → `400 Bad Request` theo chuẩn RFC 7807 `application/problem+json` (kèm `traceId`).
> - Ngoại lệ chưa xử lý → `500 Internal Server Error` (ẩn stack trace và chi tiết nội bộ ở môi trường `Production`).
> - Rate Limiting (`auth-strict`, `ai-heavy`) → `429 Too Many Requests` với `{"message": "Too many requests. Please try again later."}`.

---

## 2. Hợp đồng lỗi & Suy giảm nhẹ của AI Matching Engine

| Trạng thái / HTTP từ AI | Ý nghĩa | `matchScore` | Xử lý ở Backend | UX bắt buộc ở Frontend |
| :--- | :--- | :---: | :--- | :--- |
| `status = "ready"` (`200`) | So khớp thành công, đủ bằng chứng trong phạm vi mô hình. | `0..100` | Lưu vào `JobMatchCache` (theo `cvContentHash`, `jdContentHash`, `engineVersion`). | Hiển thị điểm, kỹ năng đáp ứng (`success`), kỹ năng thiếu (`warning`) và trích dẫn bằng chứng. |
| `status = "needs_review"` (`200` / `422` kèm `jd_profile`) | JD thiếu tiêu chí, có điều kiện ngoài phạm vi mô hình hoặc bằng chứng chưa rõ ràng. | **`null`** | Lưu `JobMatchCache` với `MatchScore = null`. **Không** ép thành `0`. | Badge màu `warning`: **“Cần kiểm tra”** kèm danh sách tiêu chí cần đối chiếu thủ công. Tuyệt đối **cấm** hiển thị `0` / `0%`. |
| `status = "unavailable"` (`429` / `503` / timeout) | AI bận, quá thời gian chờ, chưa cấu hình hoặc ngừng hoạt động. | **`null`** | **Không** lưu vào `JobMatchCache` (`BR-AI-06`). Trả trạng thái để thử lại. | Hiển thị banner nhẹ kèm nút **“Thử lại”**. **Không** khóa nút **“Ứng tuyển”** hay luồng duyệt CV/đổi trạng thái của HR. |
| `401 Unauthorized` | Thiếu hoặc sai `X-Internal-API-Key`. | — | Fail-closed, không lộ khóa ra log hoặc response body. | Không bao giờ xảy ra từ trình duyệt (Frontend không gọi trực tiếp AI). |

---

## 3. Quy tắc Xử lý Lỗi AI CV Parser (`BR-CV-04`)

1. **Lỗi định dạng/kích thước trước khi upload:** File không phải PDF hoặc `> 5 MB` bị từ chối sớm (`400`), **giữ nguyên** CV active hiện tại.
2. **Lỗi khi gọi AI trích xuất (`503`/timeout/`422`):**
   - CV PDF mới đã upload hợp lệ vẫn được giữ làm CV active ở trạng thái `Failed`.
   - `CvParser.ErrorMessage` lưu lý do an toàn để hiển thị; nút **“Thử phân tích lại”** gọi `POST /api/candidate/cvs/{id}/analyze`.
3. **Bảo toàn dữ liệu nhạy cảm trong log:**
   - Tuyệt đối **không** ghi `rawText`, `pdfBase64`, JWT token hay `X-Internal-API-Key` ra stdout/log ở bất kỳ tầng nào.

---

## 4. Chuẩn hóa Thông báo ở Frontend (`frontend/app/lib/errorMapper.ts`)

- Mọi lỗi API trả về (`{ message }` hoặc RFC 7807 `ProblemDetails`) đều đi qua `errorMapper.ts` để chuyển sang tiếng Việt tự nhiên, an toàn trước khi hiển thị bằng toast (`sonner`) hoặc inline alert.
- Không hiển thị JSON thô, mã lỗi nội bộ hoặc stack trace cho người dùng cuối.
- Phân biệt rõ trạng thái: lỗi thao tác dữ liệu (toast đỏ `danger`) vs. AI tạm thời không sẵn sàng (banner nhẹ kèm nút thử lại).
