"""Deteksi anomali (3 jenis milik AE): harga_beda_menu, qty_tidak_wajar, duplikat_mirip.

SEKARANG: versi DUMMY berbasis aturan + fitur, supaya FS bisa langsung integrasi.
NANTI: ganti bagian klasifikasi dengan model ML terlatih (file .pkl di folder models/),
fitur dari `build_features()` tetap dipakai sebagai preprocessing.
"""
import csv
from datetime import datetime
from pathlib import Path
from typing import Dict, List

from app.schemas import DetectResult, Transaction

MENU_PATH = Path(__file__).resolve().parent.parent / "data" / "menu_master.csv"
QTY_MAKS_WAJAR = 10        # data normal qty 1-5
JEDA_DUPLIKAT_DETIK = 300  # baris isi sama, invoice beda, <= 5 menit


def load_menu() -> Dict[str, int]:
    with open(MENU_PATH, newline="", encoding="utf-8") as f:
        return {row["produk"]: int(row["harga"]) for row in csv.DictReader(f)}


MENU = load_menu()


def build_features(transactions: List[Transaction]) -> List[dict]:
    """Preprocessing: ubah transaksi jadi fitur yang dipakai model."""
    rows = sorted(
        enumerate(transactions),
        key=lambda x: datetime.strptime(x[1].tanggal, "%Y-%m-%d %H:%M:%S"),
    )
    last_seen = {}  # isi baris -> (waktu, invoice) terakhir
    feats = [None] * len(transactions)

    for idx, trx in rows:
        waktu = datetime.strptime(trx.tanggal, "%Y-%m-%d %H:%M:%S")
        harga_menu = MENU.get(trx.produk)
        key = (trx.produk, trx.harga, trx.qty, trx.total, trx.metode_bayar)

        ada_mirip = 0
        if key in last_seen:
            t_prev, inv_prev = last_seen[key]
            if (waktu - t_prev).total_seconds() <= JEDA_DUPLIKAT_DETIK and inv_prev != trx.invoice:
                ada_mirip = 1
        last_seen[key] = (waktu, trx.invoice)

        feats[idx] = {
            "rasio_harga": trx.harga / harga_menu if harga_menu else 1.0,
            "qty": trx.qty,
            "ada_baris_mirip": ada_mirip,
        }
    return feats


def detect(transactions: List[Transaction]) -> List[DetectResult]:
    results = []
    for trx, f in zip(transactions, build_features(transactions)):
        jenis, score = None, 0.05
        if abs(f["rasio_harga"] - 1) > 0.01:
            jenis, score = "harga_beda_menu", 0.9
        elif f["qty"] > QTY_MAKS_WAJAR:
            jenis, score = "qty_tidak_wajar", 0.85
        elif f["ada_baris_mirip"]:
            jenis, score = "duplikat_mirip", 0.7
        results.append(
            DetectResult(invoice=trx.invoice, is_anomaly=jenis is not None,
                         score=score, jenis_anomali=jenis)
        )
    return results
