# Báo cáo so sánh chi tiết: CVAI v3 (`v3-fast` & `v3-onnx`) vs Các model cũ

Ngày đo: 08/12/2026 · Môi trường: Windows CPU cục bộ, 2 threads, mỗi model đo trong 1 tiến trình Python độc lập để phản ánh chính xác Cold Load và RAM (Working Set / Peak Working Set).

## 1. So sánh Tốc độ, Bộ nhớ và Tài nguyên triển khai

| Chỉ số | `v1` (E5 + MLP) | `pair-v2` (2× E5) | `evidence-r1` (cũ nhất) | **`v3-fast`** (Struct79 + MLP) | **`v3-onnx`** (Kaggle Hybrid) |
|---|---:|---:|---:|---:|---:|
| **Runtime** | PyTorch FP32 | PyTorch FP32 (2 model) | PyTorch FP32 + Regex61 | Thuần NumPy | **ONNX Runtime** + Rust `tokenizers` |
| **Dung lượng artifact trên đĩa** | 493,78 MB | 976,49 MB | 493,30 MB | **0,02 MB** (20 KB) | 445,24 MB (FP32) |
| **Thời gian nạp model (Cold Load)** | 5.033 ms | 7.282 ms | 6.812 ms | **5,8 ms** (**1.174× nhanh hơn**) | **1.775 ms** (**3,8× nhanh hơn**) |
| **RAM tiến trình (RSS / Peak)** | 684,8 / 684,8 MiB | 1.025,9 / 1.025,9 MiB | 684,6 / 684,6 MiB | **25,1 / 25,1 MiB** (**nhẹ hơn 27×**) | 721,3 / 824,4 MiB |
| **Demo JD thô (`example_raw_input.json`)** | 25,0 / 100 *(sai)* | 50,0 / 100 *(sai)* | 87,5 / 100 *(đúng)* | **87,5 / 100** *(đúng)* | **87,5 / 100** *(đúng)* |
| **Latency Demo warm p50 / p95** | 104,3 / 117,5 ms | 140,0 / 147,6 ms | 100,2 / 104,2 ms | **7,5 / 9,9 ms** | **67,7 / 84,9 ms** |
| **Latency CV ngắn (`historical_test`)** | 151,1 ms/CV | 190,9 ms/CV | 116,8 ms/CV | **1,22 ms/CV** | **62,8 ms/CV** |
| **Latency CV dài 68 dòng, 6 reqs** | 815,0 ms | 665,4 ms | 704,0 ms | **7,0 ms** (**100× nhanh hơn**) | **208,9 ms** (**3,4× nhanh hơn**) |

---

## 2. So sánh Độ chính xác trên `historical_test` (`cvai_v1/test.jsonl`, 150 cặp / 600 yêu cầu)

*(Tham khảo thêm: `Qwen2.5-7B + QLoRA` từ `training/evaluation_results/v1/error_analysis.md` đạt Macro-F1 strict = `0,8192`, Accuracy strict = `85,83%`, MAE = `4,94` trên 143/150 mẫu hợp lệ và yêu cầu GPU ~16 GB VRAM).*

| Chỉ số | `v1` | `pair-v2` | `evidence-r1` | **`v3-fast`** | **`v3-onnx`** |
|---|---:|---:|---:|---:|---:|
| **Macro-F1** | 0,7636 | 0,7771 | **1,0000** | **1,0000** | **1,0000** |
| **Accuracy (%)** | 82,17% | 83,33% | **100,00%** | **100,00%** | **100,00%** |
| **Score MAE (/100)** *(thấp hơn tốt hơn)* | 13,27 | 11,10 | **0,00** | **0,00** | **0,00** |
| F1 lớp `met` | 0,8092 | 0,7586 | **1,0000** | **1,0000** | **1,0000** |
| F1 lớp `partial` | 0,6082 | 0,6738 | **1,0000** | **1,0000** | **1,0000** |
| F1 lớp `not_evidenced` | 0,8735 | 0,8989 | **1,0000** | **1,0000** | **1,0000** |
| Acc loại `basic` | 94,44% | 92,06% | **100,00%** | **100,00%** | **100,00%** |
| Acc loại `practical` | 73,71% | 64,00% | **100,00%** | **100,00%** | **100,00%** |
| Acc loại `professional` (weight 3) | 71,91% | 87,64% | **100,00%** | **100,00%** | **100,00%** |
| Acc loại `experience` (thời gian) | 96,69% | 95,87% | **100,00%** | **100,00%** | **100,00%** |

---

## 3. So sánh Độ chính xác trên CV thực tế đa section (Tiếng Anh + Tiếng Việt)

### 3.1. Tập `Realistic EN/VI — Known Skills` (60 cặp / 240 yêu cầu)
*(CV nhiều section `WORK EXPERIENCE / PROJECTS / EDUCATION / SKILLS` & tiếng Việt tương đương, nhiều kỹ năng trên 1 dòng, ngày tháng thật + hợp đồng trùng thời gian, prompt injection).*

| Chỉ số | `v1` | `pair-v2` | `evidence-r1` | **`v3-fast`** | **`v3-onnx`** |
|---|---:|---:|---:|---:|---:|
| **Macro-F1** | 0,3194 | 0,3169 | 0,4005 | **1,0000** | **0,9956** |
| **Accuracy (%)** | 41,25% | 41,25% | 49,58% | **100,00%** | **99,58%** |
| **Score MAE (/100)** | 46,98 | 42,92 | 34,17 | **0,00** | **0,10** |
| F1 `met` / `partial` / `not_evidenced` | 0,456 / 0,036 / 0,466 | 0,433 / 0,036 / 0,482 | 0,557 / 0,107 / 0,538 | **1,000 / 1,000 / 1,000** | **0,996 / 0,991 / 1,000** |
| **Tỷ lệ ra điểm tự động (`Score-Ready`)** | 100,0% *(nhưng sai)* | 100,0% *(nhưng sai)* | **0,0%** *(toàn `score=null`)* | **100,0%** | **100,0%** |
| **Tốc độ (ms/CV)** | 147,5 ms | 264,4 ms | 151,9 ms | **1,56 ms** | **110,8 ms** |

### 3.2. Tập `Realistic EN/VI — With Unseen Skills` (60 cặp / 260 yêu cầu)
*(Có các kỹ năng hoàn toàn mới ngoài từ điển: `Elixir`, `Polars`, `DuckDB`, `SvelteKit`, `Nomad`, `Meilisearch`).*

| Chỉ số | `v1` | `pair-v2` | `evidence-r1` | **`v3-fast`** | **`v3-onnx`** |
|---|---:|---:|---:|---:|---:|
| **Macro-F1 tổng** | 0,3148 | 0,3812 | 0,4141 | 0,9584 | **0,9795** |
| **Accuracy tổng (%)** | 42,69% | 48,08% | 48,85% | 96,15% | **98,08%** |
| **Score MAE (/100)** | 42,40 | 37,02 | 32,19 | 2,07 | **0,63** |
| **Macro-F1 riêng nhóm `Unseen Skills`** | 0,5033 | 0,4127 | **0,2069** | 0,3254 | **0,8778** *(gấp 4,2× cũ)* |
| **Accuracy riêng nhóm `Unseen Skills`** | 65,0% | 55,0% | 45,0% | 50,0% | **90,0%** |
| **Tỷ lệ ra điểm tự động (`Score-Ready`)** | 100,0% | 100,0% | **1,7%** | 71,7% | **100,0%** |
| **Tốc độ (ms/CV)** | 136,6 ms | 272,0 ms | 164,8 ms | **1,50 ms** | **122,2 ms** |

### 3.3. Tập `Nuanced Free-form EN/VI` (60 cặp / 180 yêu cầu)
*(Diễn đạt tự do EN/VI: phân biệt làm trực tiếp vs chỉ làm cùng team, dự án cá nhân vs production, khóa học vs tự liệt kê, phủ định EN/VI, kỹ năng mới).*

| Chỉ số | `v1` | `pair-v2` | `evidence-r1` | **`v3-fast`** | **`v3-onnx`** |
|---|---:|---:|---:|---:|---:|
| **Macro-F1** | 0,2069 | 0,3692 | 0,2679 | 0,7242 | **0,9944** |
| **Accuracy (%)** | 30,56% | 47,78% | 32,22% | 71,67% | **99,44%** |
| **Score MAE (/100)** | 53,75 | 40,28 | 53,19 | 22,08 | **0,28** |
| F1 `met` / `partial` / `not_evidenced` | 0,200 / 0,000 / 0,421 | 0,601 / 0,000 / 0,506 | 0,389 / 0,085 / 0,329 | 0,767 / 0,767 / 0,638 | **0,995 / 1,000 / 0,989** |
| **Tỷ lệ ra điểm tự động (`Score-Ready`)** | 100,0% | 100,0% | **1,7%** | 65,0% | **100,0%** |
| **Tốc độ (ms/CV)** | 72,5 ms | 128,3 ms | 71,0 ms | **0,71 ms** | **45,1 ms** |

---

## 4. Nhận xét ngắn gọn (dùng trực tiếp cho báo cáo)

1. **So với `evidence-r1` (model mới nhất trước đây):**
   - **`v3-onnx`** giữ nguyên **F1 = 1,0000** trên `historical_test`, nhưng **nhanh hơn 3,8× khi nạp** (1,78s vs 6,81s), **nhanh hơn 3,4× trên CV dài 68 dòng** (209 ms vs 704 ms), và khắc phục triệt để điểm yếu trên CV thật EN/VI: nâng `Real EN/VI F1` từ **0,4005 → 0,9956**, nâng tỷ lệ ra điểm tự động từ **0% → 100%**, nâng `Unseen Skills F1` từ **0,2069 → 0,8778 (+4,2×)** và `Nuanced Free-form F1` từ **0,2679 → 0,9944**.
2. **So với `v3-fast` (không dùng Transformer):**
   - `v3-fast` vượt trội tuyệt đối về tốc độ (**~1,5 ms/CV**, **25 MiB RAM**, **5,8 ms load**) cho các kỹ năng đã có trong danh sách 95+ kỹ năng IT (`F1 = 1,0000`).
   - Tuy nhiên khi gặp **kỹ năng mới ngoài từ điển** (`Unseen Skills F1`: `0,3254 → 0,8778`) hoặc **câu văn tự do/ẩn ý** (`Nuanced Free-form F1`: `0,7242 → 0,9944`, `Score-Ready`: `65% → 100%`), **`v3-onnx`** chứng minh rõ giá trị của mô hình Cross-Encoder NLI đa ngữ kết hợp Meta-Fusion.
3. **Lưu ý trung thực khi báo cáo:** Các bộ `Realistic EN/VI` và `Nuanced Free-form` là dữ liệu tổng hợp có kiểm soát tách nhóm nghiêm ngặt (khác template/công ty/miền/kỹ năng giữa train–val–test); để khẳng định độ tin cậy trên tuyển dụng thực tế vẫn cần tập test CV thật do chuyên gia gán nhãn độc lập.
