#!/usr/bin/env python3
"""
Cleaning + validasi aturan pasti - Sun Orange Caravan (A26-CS024)

Input : transaksi_raw.csv (format berantakan) + menu_master.csv
Output: transaksi_clean.csv  -> format standar + penanda "perlu diperiksa" dari aturan pasti
        laporan_cleaning.md  -> ringkasan apa yang dibersihkan & ditandai

Langkah:
  1. Baca semua kolom sebagai teks (tidak ada baris yang hilang)
  2. Standarkan: tanggal, harga/total, qty, nama produk, metode bayar
  3. Tandai (BUKAN dihapus): data kosong, duplikat persis, total != harga x qty
Pakai:  python clean_data.py --raw transaksi_raw.csv --menu menu_master.csv --out .

Bisa juga diimpor (notebook / skrip lain):  from clean_data import clean, buat_laporan, KOLOM
"""
import argparse
import os
import re

import pandas as pd

METODE = {"tunai": "Tunai", "cash": "Tunai", "qris": "QRIS",
          "transfer": "Transfer", "tf": "Transfer"}
KOLOM = ["tanggal", "invoice", "produk", "harga", "qty", "total", "metode_bayar"]


def parse_tanggal(v):
    v = str(v).strip()
    if not v:
        return pd.NaT
    if "/" in v:
        fmt = "%d/%m/%Y %H:%M:%S"
    elif re.match(r"^\d{4}-", v):
        fmt = "%Y-%m-%d %H:%M:%S"
    else:
        fmt = "%d-%m-%Y %H:%M:%S"
    return pd.to_datetime(v, format=fmt, errors="coerce")


def parse_rupiah(v):
    v = re.sub(r"[^0-9\-]", "", str(v))  # buang 'Rp', titik, spasi
    return int(v) if v not in ("", "-") else pd.NA


def clean(raw, menu):
    df = raw.copy()
    n_awal = len(df)
    df.insert(0, "row_id", range(1, n_awal + 1))

    df["tanggal"] = df["tanggal"].map(parse_tanggal)
    df["harga"] = pd.array(df["harga"].map(parse_rupiah), dtype="Int64")
    df["total"] = pd.array(df["total"].map(parse_rupiah), dtype="Int64")
    df["qty"] = pd.to_numeric(df["qty"].replace("", pd.NA), errors="coerce").astype("Int64")

    peta_menu = {n.casefold(): n for n in menu["produk"]}
    prod = df["produk"].astype(str).str.strip()
    df["produk"] = prod.str.casefold().map(peta_menu).fillna(prod).replace("", pd.NA)
    df["invoice"] = df["invoice"].astype(str).str.strip().replace("", pd.NA)
    met = df["metode_bayar"].astype(str).str.strip()
    df["metode_bayar"] = met.str.casefold().map(METODE).fillna(met).replace("", pd.NA)

    # ---- penanda aturan pasti (tidak ada baris dihapus)
    df["flag_data_kosong"] = df[KOLOM].isna().any(axis=1).astype(int)
    df["flag_duplikat_persis"] = df.duplicated(KOLOM, keep="first").astype(int)
    lengkap = df[["harga", "qty", "total"]].notna().all(axis=1)
    df["flag_total_tidak_sesuai"] = (
        lengkap & (df["total"] != df["harga"] * df["qty"])).astype(int)
    df["perlu_diperiksa_ds"] = df[["flag_data_kosong", "flag_duplikat_persis",
                                   "flag_total_tidak_sesuai"]].max(axis=1)
    assert len(df) == n_awal, "ada baris hilang!"
    df["tanggal"] = df["tanggal"].dt.strftime("%Y-%m-%d %H:%M:%S")
    return df


def buat_laporan(raw, df, menu):
    """Teks laporan cleaning (isi sama dengan laporan_cleaning.md)."""
    tak_dikenal = df["produk"].notna() & ~df["produk"].isin(menu["produk"])
    return f"""# Laporan Cleaning
- Baris masuk: {len(raw)} | baris keluar: {len(df)} (tidak ada yang dihapus)
- Tanggal gagal dibaca: {int(df.tanggal.isna().sum())}
- Produk tidak ada di menu: {int(tak_dikenal.sum())}
- Ditandai data kosong: {int(df.flag_data_kosong.sum())}
- Ditandai duplikat persis: {int(df.flag_duplikat_persis.sum())}
- Ditandai total != harga x qty: {int(df.flag_total_tidak_sesuai.sum())}
- Total baris perlu diperiksa (aturan DS): {int(df.perlu_diperiksa_ds.sum())}
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", default="transaksi_raw.csv")
    ap.add_argument("--menu", default="menu_master.csv")
    ap.add_argument("--out", default=".")
    a = ap.parse_args()
    raw = pd.read_csv(a.raw, dtype=str, keep_default_na=False)
    menu = pd.read_csv(a.menu)
    df = clean(raw, menu)
    os.makedirs(a.out, exist_ok=True)
    df.to_csv(f"{a.out}/transaksi_clean.csv", index=False)

    lap = buat_laporan(raw, df, menu)
    open(f"{a.out}/laporan_cleaning.md", "w", encoding="utf-8").write(lap)
    print(lap)


if __name__ == "__main__":
    main()
