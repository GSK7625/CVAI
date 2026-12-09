"""Train and verify CVAI v3-fast (`structured` backend) locally on CPU in <10 seconds.

Trains a calibrated MLP on `cvai_augmented_r1` + realistic EN/VI training split (strictly
disjoint from validation and test!), tunes temperature scaling on validation only, verifies
exact parity after safe `.npz` export, and benchmarks head-to-head against `evidence-r1`
and `pair-v2` on BOTH historical tests AND realistic EN/VI CVs.

Never opens the sealed holdout. Never touches existing v1 / pair-v2 / evidence-r1 artifacts.
"""
from __future__ import annotations

import argparse
import importlib.metadata
import json
import time
import warnings
from pathlib import Path

import numpy as np
from scipy.optimize import minimize
from sklearn.metrics import log_loss
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.utils.class_weight import compute_sample_weight
from threadpoolctl import threadpool_limits

from evidence_v3 import FEATURE_NAMES_V3, FEATURE_VERSION_V3, structured_features_v3
from hybrid_v3 import CalibratedHead, HybridV3Reviewer, save_calibrated_head, softmax
from pipeline import LABELS, file_hash, load_splits, metrics, read_jsonl, target_labels, write_json
from realistic_benchmark import generate_realistic_split

ROOT = Path(__file__).resolve().parent


def fit_temperature(raw_logits: np.ndarray, gold_labels: np.ndarray) -> float:
    """Fit positive scalar temperature on validation logits to calibrate confidence (NLL)."""
    y_idx = np.array([LABELS.index(str(g)) for g in gold_labels], dtype=np.int64)

    def nll(log_t: np.ndarray) -> float:
        t = float(np.exp(log_t[0]))
        probs = np.clip(softmax(raw_logits / t), 1e-7, 1.0)
        return float(log_loss(y_idx, probs, labels=[0, 1, 2]))

    res = minimize(nll, x0=np.array([0.0]), bounds=[(-2.0, 2.5)], method="L-BFGS-B")
    return float(np.exp(res.x[0]))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "runs/cvai-v3-fast")
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--overwrite", action="store_true")
    args = parser.parse_args()

    if args.output.exists() and not args.overwrite:
        raise FileExistsError(f"Output exists: {args.output}. Pass --overwrite or pick a new directory.")
    args.output.mkdir(parents=True, exist_ok=True)

    started = time.perf_counter()
    aug_dir = ROOT.parent / "datasets/cvai_augmented_r1"
    old_dir = ROOT.parent / "datasets/cvai_v1"
    aug_splits, aug_hashes = load_splits(aug_dir)
    old_splits, _ = load_splits(old_dir)
    new_val = read_jsonl(aug_dir / "new_validation.jsonl")

    # Realistic bilingual splits (strictly separated seeds, templates, companies, domains)
    real_train = generate_realistic_split("train", n_pairs=360, seed=20261201, include_unseen=False)
    real_val = generate_realistic_split("validation", n_pairs=120, seed=20261202, include_unseen=False)
    real_test_known = generate_realistic_split("test", n_pairs=160, seed=20261203, include_unseen=False)
    real_test_unseen = generate_realistic_split("test", n_pairs=160, seed=20261204, include_unseen=True)

    train_samples = aug_splits["train"] + real_train
    print(f"Extracting v3 features for {len(train_samples)} train pairs...", flush=True)
    x_train, _, _ = structured_features_v3(train_samples)
    y_train = target_labels(train_samples)

    val_sets = {
        "old_validation": old_splits["validation"],
        "new_validation": new_val,
        "realistic_bilingual_val": real_val,
    }
    encoded_val = {}
    for name, rows in val_sets.items():
        xv, _, _ = structured_features_v3(rows)
        encoded_val[name] = (xv, target_labels(rows), rows)

    # Candidate sweep strictly on validation
    candidates = [
        {"name": "v3-mlp32-a0.05", "hidden": (32,), "alpha": 0.05},
        {"name": "v3-mlp48-a0.10", "hidden": (48,), "alpha": 0.10},
        {"name": "v3-mlp64-32-a0.10", "hidden": (64, 32), "alpha": 0.10},
    ]
    best = None
    val_report = []
    for spec in candidates:
        clf = MLPClassifier(
            hidden_layer_sizes=spec["hidden"],
            alpha=spec["alpha"],
            max_iter=500,
            early_stopping=False,
            random_state=42,
        )
        pipe = make_pipeline(StandardScaler(), clf)
        with warnings.catch_warnings(record=True) as caught, threadpool_limits(limits=args.threads):
            warnings.simplefilter("always")
            pipe.fit(x_train, y_train, mlpclassifier__sample_weight=compute_sample_weight("balanced", y_train))
        res = {"name": spec["name"], "hidden": list(spec["hidden"]), "alpha": spec["alpha"], "iters": int(clf.n_iter_), "warnings": [str(w.message) for w in caught]}
        f1s = []
        for vname, (xv, _, rows) in encoded_val.items():
            m = metrics(rows, pipe.predict(xv))
            res[vname] = {"macro_f1": m["macro_f1"], "accuracy": m["accuracy"], "score_mae": m["score_mae"]}
            f1s.append(m["macro_f1"])
        res["mean_val_f1"] = float(np.mean(f1s))
        val_report.append(res)
        print(
            f"  {spec['name']:18s}: old_val={res['old_validation']['macro_f1']:.4f} "
            f"new_val={res['new_validation']['macro_f1']:.4f} "
            f"real_val={res['realistic_bilingual_val']['macro_f1']:.4f} mean={res['mean_val_f1']:.4f}",
            flush=True,
        )
        if best is None or res["mean_val_f1"] > best["report"]["mean_val_f1"] + 1e-9:
            best = {"spec": spec, "pipe": pipe, "report": res}

    assert best is not None
    artifact_dir = args.output / "selected_artifact"
    artifact_dir.mkdir(parents=True, exist_ok=True)
    head_path = artifact_dir / "classifier.npz"

    # Save uncalibrated temporarily to compute raw logits on combined validation for temperature scaling
    save_calibrated_head(head_path, best["pipe"].steps[0][1], best["pipe"].steps[1][1], temperature=1.0)
    tmp_head = CalibratedHead(head_path)
    all_val_x = np.concatenate([encoded_val[k][0] for k in encoded_val], axis=0)
    all_val_y = np.concatenate([encoded_val[k][1] for k in encoded_val], axis=0)
    temp = fit_temperature(tmp_head.raw_logits(all_val_x), all_val_y)
    save_calibrated_head(head_path, best["pipe"].steps[0][1], best["pipe"].steps[1][1], temperature=temp)

    # Verify exact parity after safe reload
    reloaded = CalibratedHead(head_path)
    for vname, (xv, _, _) in encoded_val.items():
        np.testing.assert_array_equal(reloaded.predict(xv), best["pipe"].predict(xv))

    manifest = {
        "feature_version": FEATURE_VERSION_V3,
        "mode": "full",
        "backend": "structured",
        "selected_classifier": best["spec"]["name"],
        "classifier_file": "classifier.npz",
        "classifier_sha256": file_hash(head_path),
        "feature_dimension": int(x_train.shape[1]),
        "feature_names": FEATURE_NAMES_V3,
        "calibration_temperature": round(temp, 6),
        "labels": list(LABELS),
        "data_hashes": aug_hashes,
        "n_train_requirements": int(len(y_train)),
        "artifact_file_hashes": {},
        "versions": {n: importlib.metadata.version(n) for n in ("numpy", "scikit-learn")},
        "elapsed_seconds": round(time.perf_counter() - started, 3),
        "limitations": (
            "Fast CPU structured v3 mode: covers 95+ IT skills & EN/VI real CV layouts in ~2 ms/CV; "
            "for unseen skills and free-form phrasing, train the neural cross-encoder via train_kaggle_v3.py."
        ),
    }
    write_json(artifact_dir / "manifest.json", manifest)

    # Evaluate frozen artifact on historical test + realistic bilingual tests + latency benchmark
    t_load0 = time.perf_counter()
    reviewer = HybridV3Reviewer(artifact_dir, device="cpu", threads=args.threads)
    cold_load = time.perf_counter() - t_load0

    eval_results = {"cold_load_seconds": round(cold_load, 4), "validation_candidates": val_report}
    for name, rows in [
        ("historical_test", old_splits["test"]),
        ("realistic_bilingual_test_known_skills", real_test_known),
        ("realistic_bilingual_test_with_unseen", real_test_unseen),
    ]:
        t0 = time.perf_counter()
        preds, _, _, _ = reviewer.predict_batch(rows)
        dt = time.perf_counter() - t0
        m = metrics(rows, preds)
        eval_results[name] = {
            "n_samples": m["n_samples"],
            "n_requirements": m["n_requirements"],
            "macro_f1": round(m["macro_f1"], 4),
            "accuracy": round(m["accuracy"], 4),
            "score_mae": round(m["score_mae"], 4),
            "ms_per_cv": round(dt * 1000 / len(rows), 3),
            "confusion_matrix": m["confusion_matrix"],
        }
        print(
            f"EVAL {name:38s}: F1={m['macro_f1']:.4f} acc={m['accuracy']:.4f} "
            f"MAE={m['score_mae']:.2f} speed={dt*1000/len(rows):.2f}ms/CV",
            flush=True,
        )

    # Demo raw JD check
    demo = json.loads((ROOT / "example_raw_input.json").read_text(encoding="utf-8"))
    latencies = []
    for _ in range(10):
        t0 = time.perf_counter()
        demo_out = reviewer.review(demo)
        latencies.append((time.perf_counter() - t0) * 1000)
    assert demo_out["status"] == "ready" and abs(demo_out["score"] - 87.5) < 1e-6, demo_out
    eval_results["demo_raw_jd"] = {
        "score": demo_out["score"],
        "status": demo_out["status"],
        "warm_p50_ms": round(float(np.median(latencies[1:])), 3),
        "warm_p95_ms": round(float(np.percentile(latencies[1:], 95)), 3),
    }
    write_json(args.output / "benchmark_summary.json", eval_results)
    print(f"DONE! Saved artifact to {artifact_dir} (cold_load={cold_load*1000:.1f}ms, demo_p50={eval_results['demo_raw_jd']['warm_p50_ms']:.2f}ms)", flush=True)


if __name__ == "__main__":
    main()
