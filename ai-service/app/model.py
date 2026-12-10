"""Deteksi anomali (3 jenis milik AE): harga_beda_menu, qty_tidak_wajar, duplikat_mirip.

Memakai model Random Forest dari models/anomaly_model.pkl, hasil
notebooks/anomaly_detection.ipynb. Fitur dihitung oleh app/features.py,
sama persis dengan saat training.

Bila file model belum ada, dipakai aturan sederhana (fallback) agar API tetap
bisa dicoba. Status model terlihat di GET /health.
"""
from pathlib import Path
from typing import List

import joblib
import pandas as pd

from app.features import build_features, load_menu
from app.schemas import DetectResult, Transaction

MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "anomaly_model.pkl"

_menu = load_menu()
_bundle = joblib.load(MODEL_PATH) if MODEL_PATH.exists() else None


def model_status() -> str:
    return "random_forest" if _bundle is not None else "fallback_aturan"


def _fallback(fitur: pd.DataFrame) -> List[tuple]:
    """Aturan sederhana, hanya dipakai bila model belum tersedia."""
    hasil = []
    for _, f in fitur.iterrows():
        if f["selisih_rasio"] > 0.01:
            hasil.append(("harga_beda_menu", 0.9))
        elif f["qty"] > 10:
            hasil.append(("qty_tidak_wajar", 0.85))
        elif f["ada_baris_mirip"]:
            hasil.append(("duplikat_mirip", 0.7))
        else:
            hasil.append(("normal", 0.05))
    return hasil


def detect(transactions: List[Transaction]) -> List[DetectResult]:
    df = pd.DataFrame([t.model_dump() for t in transactions])
    df = build_features(df, _menu)

    if _bundle is None:
        prediksi = _fallback(df)
    else:
        model, fitur = _bundle["model"], _bundle["fitur"]
        X = df[fitur]
        jenis = model.predict(X)
        # score = peluang transaksi BUKAN normal (0-1)
        idx_normal = list(model.classes_).index("normal")
        score = 1 - model.predict_proba(X)[:, idx_normal]
        prediksi = list(zip(jenis, score))

    return [
        DetectResult(
            invoice=t.invoice,
            is_anomaly=jenis != "normal",
            score=round(float(s), 3),
            jenis_anomali=None if jenis == "normal" else jenis,
        )
        for t, (jenis, s) in zip(transactions, prediksi)
    ]
