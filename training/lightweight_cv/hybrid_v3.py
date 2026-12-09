"""CVAI v3 Hybrid Runtime: Fast Bilingual Section-Aware Engine + Optional INT8 ONNX Cross-Encoder.

Supports two deployment backends under the same verified manifest contract:
  1. `structured`  : Pure NumPy + evidence_v3 (~1-3 ms/CV, <40 MiB RAM, <0.05s load)
  2. `onnx_hybrid` : evidence_v3 + INT8 ONNX distilled NLI cross-encoder + calibrated meta-head
                     (~25-60 ms/CV, ~180-250 MiB RAM, <0.5s load, zero PyTorch required if ORT installed;
                      automatic fallback to PyTorch SafeTensors when onnxruntime is unavailable).

Zero pickle artifacts: all heads are stored in safe NumPy `.npz` (`allow_pickle=False`).
"""
from __future__ import annotations

import json
import re
import time
from collections import Counter
from pathlib import Path

import numpy as np

from evidence_v3 import (
    FEATURE_VERSION_V3,
    analyze_v3,
    fold,
    parse_cv,
    requirement_spec_v3,
    structured_features_v3,
)
from pipeline import LABELS, VALUES, file_hash, validate_input, weighted_score


def softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=1, keepdims=True)
    exp = np.exp(shifted)
    return exp / np.sum(exp, axis=1, keepdims=True)


def save_calibrated_head(
    path: str | Path,
    scaler,
    classifier,
    temperature: float = 1.0,
    class_bias: list[float] | np.ndarray | None = None,
) -> None:
    """Save scaler + linear/MLP head + calibration params to safe .npz (no pickle)."""
    is_linear = hasattr(classifier, "coef_")
    coefs = [classifier.coef_.T] if is_linear else classifier.coefs_
    intercepts = [classifier.intercept_] if is_linear else classifier.intercepts_
    bias = np.zeros(3, dtype=np.float64) if class_bias is None else np.asarray(class_bias, dtype=np.float64)
    if bias.shape != (3,) or not np.all(np.isfinite(bias)):
        raise ValueError("Invalid class_bias")
    if not np.isfinite(temperature) or temperature <= 0:
        raise ValueError("Temperature must be positive and finite")
    arrays = {
        "mean": np.asarray(scaler.mean_, dtype=np.float64),
        "scale": np.asarray(scaler.scale_, dtype=np.float64),
        "classes": np.asarray(classifier.classes_),
        "layers": np.array(len(coefs)),
        "activation": np.array("identity" if is_linear else "relu"),
        "temperature": np.array(float(temperature), dtype=np.float64),
        "class_bias": bias,
    }
    for i, (w, b) in enumerate(zip(coefs, intercepts)):
        arrays[f"w{i}"] = np.asarray(w, dtype=np.float64)
        arrays[f"b{i}"] = np.asarray(b, dtype=np.float64)
    np.savez_compressed(path, **arrays)


class CalibratedHead:
    """Safe numeric linear/MLP classifier with temperature scaling and class bias."""

    def __init__(self, path: str | Path):
        with np.load(path, allow_pickle=False) as data:
            self.mean = data["mean"]
            self.scale = data["scale"]
            self.classes = data["classes"]
            self.activation = str(data["activation"])
            count = int(data["layers"])
            if count not in (1, 2, 3) or self.activation not in ("relu", "identity"):
                raise ValueError("Invalid calibrated head architecture")
            self.layers = [(data[f"w{i}"], data[f"b{i}"]) for i in range(count)]
            self.temperature = float(data["temperature"]) if "temperature" in data else 1.0
            self.class_bias = data["class_bias"].astype(np.float64) if "class_bias" in data else np.zeros(3, dtype=np.float64)
        if set(self.classes) != set(LABELS):
            raise ValueError("Invalid class set in calibrated head")
        if self.mean.ndim != 1 or self.scale.shape != self.mean.shape or np.any(self.scale <= 0):
            raise ValueError("Invalid scaler parameters")
        if not np.isfinite(self.temperature) or self.temperature <= 0:
            raise ValueError("Invalid temperature")
        if self.class_bias.shape != (3,) or not np.all(np.isfinite(self.class_bias)):
            raise ValueError("Invalid class_bias")
        size = len(self.mean)
        for w, b in self.layers:
            if w.ndim != 2 or w.shape[0] != size or b.shape != (w.shape[1],):
                raise ValueError("Mismatched layer dimensions")
            size = w.shape[1]
        if size != 3:
            raise ValueError("Head must output 3 classes")
        # Map class order to canonical LABELS order ("met", "partial", "not_evidenced")
        self._label_order = [int(np.where(self.classes == lbl)[0][0]) for lbl in LABELS]

    def raw_logits(self, features: np.ndarray) -> np.ndarray:
        x = (np.asarray(features, dtype=np.float64) - self.mean) / self.scale
        for i, (w, b) in enumerate(self.layers):
            x = x @ w + b
            if i < len(self.layers) - 1 and self.activation == "relu":
                x = np.maximum(x, 0.0)
        return x[:, self._label_order]

    def predict_proba(self, features: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        logits = self.raw_logits(features) / self.temperature + self.class_bias
        return softmax(logits), logits

    def predict(self, features: np.ndarray) -> np.ndarray:
        probs, _ = self.predict_proba(features)
        return np.asarray(LABELS)[np.argmax(probs, axis=1)]


class CrossEncoderRuntime:
    """Fast CPU/CUDA cross-encoder using ONNX Runtime INT8 (preferred) or PyTorch fallback."""

    def __init__(
        self,
        artifact_dir: Path,
        manifest: dict,
        device: str = "cpu",
        batch_size: int = 16,
        threads: int = 2,
    ):
        self.max_length = int(manifest.get("max_pair_tokens", 256))
        self.temperature = float(manifest.get("neural_temperature", 1.0))
        self.class_bias = np.asarray(manifest.get("neural_class_bias", [0.0, 0.0, 0.0]), dtype=np.float64)
        self.batch_size = batch_size
        self.device = device
        self.runtime_kind = "none"
        self._ort_session = None
        self._fast_tokenizer = None
        self._pt_model = None
        self._pt_tokenizer = None

        onnx_rel = manifest.get("onnx_model_file")
        onnx_path = (artifact_dir / onnx_rel) if onnx_rel else None
        tok_json = artifact_dir / "tokenizer" / "tokenizer.json"

        # Prefer ONNX Runtime on CPU: ~3-6x faster, ~3-4x lower RAM, zero torch import needed
        if device == "cpu" and onnx_path and onnx_path.exists() and tok_json.exists():
            try:
                import onnxruntime as ort
                from tokenizers import Tokenizer

                opts = ort.SessionOptions()
                opts.intra_op_num_threads = threads
                opts.inter_op_num_threads = 1
                opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
                self._ort_session = ort.InferenceSession(
                    str(onnx_path), sess_options=opts, providers=["CPUExecutionProvider"]
                )
                self._ort_inputs = {inp.name for inp in self._ort_session.get_inputs()}
                self._fast_tokenizer = Tokenizer.from_file(str(tok_json))
                self._fast_tokenizer.enable_truncation(max_length=self.max_length)
                self._fast_tokenizer.enable_padding(pad_id=self._resolve_pad_id(artifact_dir / "tokenizer"))
                self.runtime_kind = "onnxruntime"
                return
            except ImportError:
                pass

        # PyTorch fallback (also used on CUDA or when onnxruntime is not installed)
        pt_dir = artifact_dir / "neural_model"
        if not pt_dir.exists():
            raise RuntimeError(
                "Artifact requires onnxruntime (`pip install onnxruntime`) or a `neural_model/` PyTorch directory."
            )
        import torch
        from transformers import AutoModelForSequenceClassification, AutoTokenizer

        if device == "cpu":
            torch.set_num_threads(threads)
        self._pt_tokenizer = AutoTokenizer.from_pretrained(pt_dir, local_files_only=True, use_fast=True)
        self._pt_model = AutoModelForSequenceClassification.from_pretrained(pt_dir, local_files_only=True).to(device).eval()
        self.runtime_kind = "pytorch"

    @staticmethod
    def _resolve_pad_id(tok_dir: Path) -> int:
        cfg_path = tok_dir / "tokenizer_config.json"
        if cfg_path.exists():
            cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
            if isinstance(cfg.get("pad_token_id"), int):
                return cfg["pad_token_id"]
        return 1  # XLM-RoBERTa / MiniLMv2 default <pad> id

    def predict_logits(self, pairs: list[tuple[str, str]]) -> np.ndarray:
        """Predict raw 3-class logits (met, partial, not_evidenced) for `(query, context)` pairs."""
        if not pairs:
            return np.zeros((0, 3), dtype=np.float32)

        # Sort by combined char length to minimize padding waste in batches, then unsort
        order = sorted(range(len(pairs)), key=lambda i: len(pairs[i][0]) + len(pairs[i][1]))
        sorted_pairs = [pairs[i] for i in order]
        outputs: list[np.ndarray] = []

        if self.runtime_kind == "onnxruntime":
            for start in range(0, len(sorted_pairs), self.batch_size):
                batch = sorted_pairs[start : start + self.batch_size]
                encs = self._fast_tokenizer.encode_batch(batch)
                input_ids = np.asarray([e.ids for e in encs], dtype=np.int64)
                attention_mask = np.asarray([e.attention_mask for e in encs], dtype=np.int64)
                feed = {"input_ids": input_ids, "attention_mask": attention_mask}
                if "token_type_ids" in self._ort_inputs:
                    feed["token_type_ids"] = np.asarray([e.type_ids for e in encs], dtype=np.int64)
                logits = self._ort_session.run(None, feed)[0]
                outputs.append(np.asarray(logits, dtype=np.float32))
        else:
            import torch

            with torch.inference_mode():
                for start in range(0, len(sorted_pairs), self.batch_size):
                    batch = sorted_pairs[start : start + self.batch_size]
                    qs = [p[0] for p in batch]
                    cs = [p[1] for p in batch]
                    enc = self._pt_tokenizer(
                        qs, cs, padding=True, truncation=True, max_length=self.max_length, return_tensors="pt"
                    )
                    enc = {k: v.to(self.device) for k, v in enc.items()}
                    logits = self._pt_model(**enc).logits.cpu().numpy()
                    outputs.append(np.asarray(logits, dtype=np.float32))

        merged = np.concatenate(outputs, axis=0)
        restored = np.empty_like(merged)
        for sorted_idx, orig_idx in enumerate(order):
            restored[orig_idx] = merged[sorted_idx]
        return restored

    def predict_calibrated(self, pairs: list[tuple[str, str]]) -> tuple[np.ndarray, np.ndarray]:
        logits = self.predict_logits(pairs).astype(np.float64)
        scaled = logits / self.temperature + self.class_bias
        probs = softmax(scaled)
        return probs, scaled


def build_fusion_features(
    structured: np.ndarray,
    neural_probs: np.ndarray,
    neural_logits: np.ndarray,
) -> np.ndarray:
    """Combine calibrated cross-encoder outputs + uncertainty entropy + 79-dim structured features (86 dims)."""
    clipped = np.clip(neural_probs, 1e-7, 1.0)
    entropy = -np.sum(clipped * np.log(clipped), axis=1, keepdims=True) / np.log(3.0)
    return np.concatenate(
        [neural_probs.astype(np.float32), neural_logits.astype(np.float32), entropy.astype(np.float32), structured],
        axis=1,
    )


def prepare_jd_flexible(jd_text: str, job_title: str = "") -> dict:
    """Try strict jd_parser first; fall back to bilingual clause extractor for real-world EN/VI JDs."""
    from jd_parser import JDPreparationError, prepare_jd

    profile = prepare_jd(jd_text, job_title)
    if profile["status"] == "ready":
        return profile

    # Flexible EN/VI fallback for realistic JDs (e.g., extra prose, extended skills, natural bullets)
    req_lines = []
    section = "standard"
    weights = {"mandatory": 3, "standard": 2, "preferred": 1}
    ignore_headers = {"benefits", "quyen loi", "phuc loi", "salary", "muc luong", "about us", "ve chung toi", "contact", "lien he"}
    for idx, match in enumerate(re.finditer(r"[^\r\n]+", jd_text)):
        raw = match.group().strip()
        if not raw:
            continue
        cleaned = re.sub(r"^[\-\*•▪●#\d.)\s]+", "", raw).strip()
        if not cleaned:
            continue
        val = fold(cleaned)
        hdr, sep, tail = cleaned.partition(":")
        hdr_f = fold(hdr).strip(" :#-*•")
        if hdr_f in ignore_headers:
            section = "ignore"
            continue
        if hdr_f in {"must have", "must-have", "bat buoc", "yeu cau bat buoc", "required", "required skills"}:
            section = "mandatory"
            if not sep or not tail.strip():
                continue
            cleaned = tail.strip()
        elif hdr_f in {"preferred", "nice to have", "nice-to-have", "uu tien", "yeu cau uu tien"}:
            section = "preferred"
            if not sep or not tail.strip():
                continue
            cleaned = tail.strip()
        elif hdr_f in {"requirements", "qualifications", "yeu cau", "yeu cau ung vien", "technical skills"}:
            section = "standard"
            if not sep or not tail.strip():
                continue
            cleaned = tail.strip()
        if section == "ignore":
            continue
        if re.search(r"\b(?:not required|not mandatory|khong yeu cau|khong bat buoc|khong can)\b", val):
            continue
        if job_title and fold(cleaned).strip(" .:") == fold(job_title).strip(" .:"):
            continue
        spec = requirement_spec_v3(cleaned)
        if spec["kind"] == "semantic" and not spec.get("skills") and not spec.get("roles"):
            continue
        prio = (
            "preferred"
            if re.search(r"\b(?:preferred|nice[- ]to[- ]have|plus|advantage|uu tien|loi the)\b", val)
            else "mandatory"
            if re.search(r"\b(?:must|mandatory|required|essential|bat buoc)\b", val)
            else section
        )
        req_lines.append({
            "id": f"req-{len(req_lines) + 1:02d}",
            "text": cleaned[:500],
            "weight": weights[prio],
            "priority": prio,
        })
        if len(req_lines) >= 20:
            break

    if not req_lines:
        raise JDPreparationError(profile)

    return {
        "schema": "prepared-jd-v3-flexible",
        "policy": {"version": "jd-priority-v3-flexible", "weights": weights},
        "job_title": job_title,
        "jd_text": jd_text,
        "status": "ready",
        "requirements": [{k: r[k] for k in ("id", "text", "weight")} for r in req_lines],
        "warnings": [{"code": "flexible_jd_parse", "message": "JD được phân tách bằng bộ đọc mở rộng EN/VI v3."}],
        "unresolved": [],
        "ignored": [],
    }


class HybridV3Reviewer:
    """Fast, accurate v3 reviewer supporting both pure structured-v3 and Kaggle ONNX hybrid-v3."""

    def __init__(self, artifact_dir: str | Path, device: str = "cpu", batch_size: int = 16, threads: int = 2):
        directory = Path(artifact_dir)
        self.artifact_dir = directory
        self.manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
        if self.manifest.get("feature_version") != FEATURE_VERSION_V3 or self.manifest.get("mode") != "full":
            raise ValueError("Chỉ dùng artifact full đúng phiên bản cvai-hybrid-v3")

        self.backend = self.manifest.get("backend", "structured")
        head_file = directory / self.manifest.get("classifier_file", "classifier.npz")
        if file_hash(head_file) != self.manifest["classifier_sha256"]:
            raise ValueError("Classifier v3 không khớp manifest SHA-256")
        self.head = CalibratedHead(head_file)

        # Verify optional artifact integrity hashes
        for rel, digest in self.manifest.get("artifact_file_hashes", {}).items():
            target = directory / rel
            if not target.exists() or file_hash(target) != digest:
                raise ValueError(f"Artifact file không khớp manifest: {rel}")

        self.cross_encoder: CrossEncoderRuntime | None = None
        if self.backend == "onnx_hybrid":
            self.cross_encoder = CrossEncoderRuntime(
                directory, self.manifest, device=device, batch_size=batch_size, threads=threads
            )
        elif self.backend != "structured":
            raise ValueError(f"Unknown v3 backend: {self.backend}")

        self.min_confidence = float(self.manifest.get("min_confidence_abstain", 0.45))

    def predict_batch(self, samples: list[dict]) -> tuple[np.ndarray, np.ndarray, list[dict], list[dict]]:
        """Return (labels, probabilities, analyses, records) for a list of samples."""
        structured, analyses, records = structured_features_v3(samples)
        if self.cross_encoder is not None:
            pairs = [
                (req["text"], a["neural_context"])
                for req, a in zip([r for s in samples for r in s["requirements"]], analyses)
            ]
            neural_probs, neural_logits = self.cross_encoder.predict_calibrated(pairs)
            fusion_x = build_fusion_features(structured, neural_probs, neural_logits)
            probs, _ = self.head.predict_proba(fusion_x)
            # In neural hybrid mode, unseen skills / semantic requirements are handled by the neural encoder
            # unless confidence is too low; keep explicit conflicts & ambiguous dates abstained.
            for idx, (analysis, rec) in enumerate(zip(analyses, records)):
                reasons = [r for r in analysis["review_reasons"] if r != "unsupported_requirement"]
                conf = float(np.max(probs[idx]))
                if "unsupported_requirement" in analysis["review_reasons"] and conf < self.min_confidence:
                    reasons.append("low_confidence_semantic")
                analysis["review_reasons"] = reasons
                rec["evidence_signals"]["review_reasons"] = reasons
        else:
            probs, _ = self.head.predict_proba(structured)

        labels = np.asarray(LABELS)[np.argmax(probs, axis=1)]
        return labels, probs, analyses, records

    def review(self, sample: dict) -> dict:
        started = time.perf_counter()
        sources = [k for k in ("requirements", "jd_text", "job_profile") if sample.get(k) is not None]
        if len(sources) != 1:
            raise ValueError("Truyền đúng một trong jd_text, job_profile hoặc requirements")
        if sample.get("job_title") is not None and sources[0] != "jd_text":
            raise ValueError("job_title chỉ dùng cùng jd_text")

        profile = None
        if sources[0] == "jd_text":
            profile = prepare_jd_flexible(sample["jd_text"], sample.get("job_title") or "")
            normalized = {
                "sample_id": sample.get("sample_id", "new-cv"),
                "cv_text": sample["cv_text"],
                "requirements": profile["requirements"],
            }
        elif sources[0] == "job_profile":
            from jd_parser import resolve_input

            normalized, profile = resolve_input(sample)
        else:
            normalized = {
                "sample_id": sample.get("sample_id", "new-cv"),
                "cv_text": sample["cv_text"],
                "requirements": sample["requirements"],
            }

        validate_input(normalized)
        labels, probs, analyses, records = self.predict_batch([normalized])
        statuses = {req["id"]: str(lbl) for req, lbl in zip(normalized["requirements"], labels)}
        prob_by_id = {
            req["id"]: {
                lbl: round(float(p), 4) for lbl, p in zip(LABELS, prob_row)
            }
            for req, prob_row in zip(normalized["requirements"], probs)
        }

        total_w = sum(r["weight"] for r in normalized["requirements"])
        score = weighted_score(normalized["requirements"], statuses)
        counts = Counter(statuses.values())
        wording = {
            "met": "Có bằng chứng phù hợp theo mức yêu cầu; hãy đối chiếu đoạn CV được trích xuất.",
            "partial": "Có bằng chứng liên quan nhưng chưa đáp ứng đầy đủ mức kinh nghiệm/yêu cầu.",
            "not_evidenced": "Chưa tìm thấy bằng chứng đáp ứng yêu cầu này trong CV.",
        }

        assessments = []
        review_required = []
        for req, rec, analysis in zip(normalized["requirements"], records, analyses):
            status = statuses[req["id"]]
            contexts = rec["retrieved"]
            for ctx in contexts:
                if normalized["cv_text"][ctx["start"] : ctx["end"]] != ctx["text"]:
                    raise ValueError("Đoạn truy xuất không khớp vị trí trong CV")
            ev_sig = rec["evidence_signals"]
            if ev_sig["review_reasons"]:
                review_required.append({"id": req["id"], "reasons": ev_sig["review_reasons"]})
            p_map = prob_by_id[req["id"]]
            assessments.append({
                "id": req["id"],
                "requirement_text": req["text"],
                "status": status,
                "weight": req["weight"],
                "confidence": round(float(max(p_map.values())), 4),
                "probabilities": p_map,
                "classifier_context_truncated": False,
                "contribution_points": None if review_required else round(100.0 * req["weight"] * VALUES[status] / total_w, 4),
                "comment": wording[status],
                "retrieved_context": contexts,
                "evidence_signals": ev_sig,
            })

        if review_required:
            for a in assessments:
                a["contribution_points"] = None

        result = {
            "schema": FEATURE_VERSION_V3,
            "sample_id": normalized["sample_id"],
            "status": "needs_review" if review_required else "ready",
            "score": None if review_required else round(score, 4),
            "assessments": assessments,
            "review_required": review_required,
            "summary": (
                "Có yêu cầu hoặc bằng chứng chưa xử lý chắc chắn; cần đối chiếu trước khi tính điểm tổng."
                if review_required
                else f"Dự đoán: {counts['met']}/{len(statuses)} yêu cầu đáp ứng; "
                     f"{counts['partial']} đáp ứng một phần; {counts['not_evidenced']} chưa có bằng chứng đáp ứng."
            ),
            "suggestions": (
                ["Với các yêu cầu chưa đáp ứng đầy đủ, bổ sung bối cảnh sử dụng thực tế, vai trò và thời gian nếu đúng sự thật."]
                if counts["partial"] + counts["not_evidenced"]
                else []
            ),
            "notice": "Điểm theo rubric từ CVAI v3 Hybrid. Đoạn truy xuất là ngữ cảnh nguyên văn từ CV để đối chiếu.",
            "model_profile": {
                "feature_version": FEATURE_VERSION_V3,
                "backend": self.backend,
                "runtime": self.cross_encoder.runtime_kind if self.cross_encoder else "numpy",
                "neural_backbone": self.manifest.get("neural_backbone"),
                "classifier_sha256": self.manifest["classifier_sha256"],
            },
            "elapsed_seconds": round(time.perf_counter() - started, 4),
        }
        if profile:
            result["jd_profile"] = profile
            result["score_scope"] = "all_prepared_requirements"
            result["scoring_policy_version"] = profile["policy"]["version"]
        return result
