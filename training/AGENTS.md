# AGENTS.md — FutureCV Evidence AI (`training/` — CPU Offline `retrieval-mlp-r2`)

Hướng dẫn ngắn gọn cho AI Agent khi làm việc trong `training/`. Kế thừa đầy đủ quy tắc gốc tại [../AGENTS.md](../AGENTS.md) và [INTEGRATION.md](../INTEGRATION.md).

---

## 1. Phạm vi phân hệ

- `training/lightweight_cv/server.py` (cổng `8001`): Dịch vụ FastAPI CPU offline phục vụ mô hình `retrieval-mlp-r2` (encoder E5 đã fine-tune + MLP).
- Các endpoint hiện có:
  - `GET /health`
  - `POST /extract-pdf` (PDF base64 → `rawText`)
  - `POST /jobs/prepare` (chuẩn hóa JD theo `jd_parser_v2.py`)
  - `POST /review` (đối chiếu bằng chứng CV × JD)
- `training/tests/`: Bộ kiểm thử đơn vị và tích hợp cho parser, extractor, feature builder và policy `jd-evidence-v2.1`.

---

## 2. Quy tắc bắt buộc

1. **Bảo mật & Quyền riêng tư:**
   - Chỉ lắng nghe `127.0.0.1` / mạng nội bộ, **không** public cổng `8001`, tắt Browser CORS.
   - Mọi endpoint xử lý dữ liệu bắt buộc xác thực `X-Internal-API-Key` bằng `hmac.compare_digest`.
   - **KHÔNG** ghi log nội dung CV, `pdfBase64` hoặc khóa API.
   - **KHÔNG** lưu CV người dùng vào dữ liệu huấn luyện.
   - Luồng evidence offline **không** gọi LLM bên ngoài.
2. **Phòng vệ PDF DoS (`/extract-pdf`):**
   - Giới hạn cứng: `<= 5 MB`, `<= 50 trang`, `<= 30.000 ký tự`, worker timeout `15 giây`.
   - Không hỗ trợ OCR, tệp Word hoặc PDF khóa mật khẩu trong MVP.
3. **Bảo toàn benchmark & Artifact:**
   - **KHÔNG** thay đổi `jd_parser.py`, `evidence_features.py` hoặc checksum artifact đã đóng băng dùng cho benchmark huấn luyện (mọi cải tiến parser nằm ở `jd_parser_v2.py`).
   - Không commit trọng số mô hình vào Git (`/models/` đang được ignore); dùng `fetch_evidence_model.py` để tải từ GitHub Release.
4. **Chính sách `jd-evidence-v2.1` & Human-in-the-loop:**
   - Với JD *"khoảng N tháng"*, chỉ dùng quy tắc `exact_duration_evidence` khi CV có bằng chứng thời gian rõ ràng, đúng vai trò, được trả lương và đúng `N` tháng kèm đoạn trích nguyên văn. **Không tự đặt biên dung sai.**
   - Bằng chứng chưa rõ hoặc tiêu chí ngoài phạm vi mô hình → trả `status = "needs_review"`, `score = null` (HTTP `422` nếu cần), **tuyệt đối không** trả điểm giả `0`.
   - Giữ nguyên hợp đồng các endpoint hiện có trừ khi thay đổi được phê duyệt rõ ràng.
5. **Dependencies:** Không tự cài thêm pip package khi chưa được người dùng phê duyệt.

---

## 3. Lệnh kiểm chứng bắt buộc (chạy từ thư mục gốc repo)

```bash
pytest training/tests
```
