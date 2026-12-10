"""Preprocessing & feature engineering untuk deteksi anomali.

Satu-satunya tempat fitur dihitung. Dipakai bersama oleh:
- notebooks/anomaly_detection.ipynb (training)
- notebooks/evaluasi_data_uji.ipynb (evaluasi data uji tambahan)
- app/model.py (prediksi lewat API)

Dengan begitu fitur saat training dan saat prediksi selalu sama
(mencegah training-serving skew).
"""
from pathlib import Path

import pandas as pd

MENU_PATH = Path(__file__).resolve().parent.parent / "data" / "menu_master.csv"

# Urutan fitur yang masuk ke model
FITUR = ["selisih_rasio", "qty", "menit_ke_baris_mirip", "ada_baris_mirip"]

KOLOM_WAJIB = ["tanggal", "invoice", "produk", "harga", "qty", "total", "metode_bayar"]
KUNCI_DUPLIKAT = ["produk", "harga", "qty", "total", "metode_bayar"]
BATAS_MENIT = 60      # nilai maksimum menit_ke_baris_mirip (baris tanpa kembaran)
JEDA_DUPLIKAT = 5     # menit; kembaran dalam jeda ini ditandai ada_baris_mirip = 1


def load_menu(path: Path = MENU_PATH) -> pd.DataFrame:
    return pd.read_csv(path)


def build_features(df: pd.DataFrame, df_menu: pd.DataFrame) -> pd.DataFrame:
    """Tambahkan 4 kolom fitur ke salinan df. Urutan baris df tidak berubah.

    df wajib punya kolom KOLOM_WAJIB, dengan format yang sudah dibersihkan
    (tanggal YYYY-MM-DD HH:MM:SS, harga/qty/total berupa angka).
    """
    kurang = [k for k in KOLOM_WAJIB if k not in df.columns]
    if kurang:
        raise ValueError(f"Kolom tidak ditemukan: {', '.join(kurang)}")

    df = df.copy()
    try:
        df["tanggal"] = pd.to_datetime(df["tanggal"], format="%Y-%m-%d %H:%M:%S")
    except (ValueError, TypeError):
        raise ValueError(
            "Format tanggal harus YYYY-MM-DD HH:MM:SS (contoh: 2026-08-01 10:33:25)"
        ) from None

    # Fitur 1: selisih harga dari harga menu (0 = sesuai menu).
    # Produk yang tidak ada di menu dianggap 0 (tidak bisa dibandingkan).
    harga_menu = df_menu.set_index("produk")["harga"]
    rasio = df["harga"] / df["produk"].map(harga_menu)
    df["selisih_rasio"] = (rasio - 1).abs().fillna(0.0)

    # Fitur 3: jarak menit ke baris sebelumnya yang isinya sama tetapi invoice berbeda.
    urut = df.sort_values("tanggal", kind="stable")
    g = urut.groupby(KUNCI_DUPLIKAT, dropna=False)
    gap_menit = (urut["tanggal"] - g["tanggal"].shift()).dt.total_seconds() / 60
    beda_invoice = urut["invoice"] != g["invoice"].shift()
    menit = gap_menit.where(beda_invoice).fillna(BATAS_MENIT).clip(upper=BATAS_MENIT)
    df["menit_ke_baris_mirip"] = menit.reindex(df.index)

    # Fitur 4: penanda biner duplikat (<= 5 menit)
    df["ada_baris_mirip"] = (df["menit_ke_baris_mirip"] <= JEDA_DUPLIKAT).astype(int)

    return df
