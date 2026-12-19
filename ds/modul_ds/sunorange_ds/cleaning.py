"""Pembersihan format + validasi aturan pasti (jatah DS).

Prinsip: TIDAK ADA baris yang dihapus. Baris bermasalah hanya DITANDAI.
Pola janggal (harga beda menu, qty aneh, duplikat mirip) = jatah model AE;
hasilnya digabung lewat `gabung_penanda_ai`.
"""
import re
from datetime import datetime

import pandas as pd

from .config import KOLOM, METODE, muat_menu

_FORMAT_TANGGAL = [
    "%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%d/%m/%Y %H:%M:%S", "%d-%m-%Y %H:%M:%S",
    "%Y-%m-%d %H:%M", "%d/%m/%Y %H:%M", "%d-%m-%Y %H:%M",
    "%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y",
]
_ALASAN = {
    "flag_data_kosong": "data kosong",
    "flag_format_tidak_valid": "format nilai tidak valid",
    "flag_duplikat_persis": "duplikat persis",
    "flag_total_tidak_sesuai": "total tidak sama dengan harga x qty",
}


def parse_tanggal(v):
    v = str(v).strip()
    if not v:
        return None
    for fmt in _FORMAT_TANGGAL:
        try:
            return datetime.strptime(v, fmt)
        except ValueError:
            continue
    return None


def parse_rupiah(v):
    """'Rp 15.000' / '15.000' / '15000' / '15000.0' -> 15000 ; gagal -> None."""
    s = str(v).strip()
    if not s:
        return None
    if re.fullmatch(r"-?\d+\.0{1,2}", s):       # float hasil Excel: 15000.0
        return int(float(s))
    digit = re.sub(r"[^0-9]", "", s)
    if not digit:
        return None
    return int(digit) * (-1 if "-" in s else 1)


def bersihkan(raw, menu=None):
    """raw: DataFrame teks berkolom KOLOM (hasil read_file). Mengembalikan DataFrame bersih + penanda."""
    menu = menu if menu is not None else muat_menu()
    n = len(raw)
    df = raw[KOLOM].copy().astype(str)
    df.insert(0, "row_id", range(1, n + 1))
    ada = {c: df[c].str.strip() != "" for c in ["tanggal", "harga", "qty", "total"]}

    df["tanggal"] = pd.to_datetime([parse_tanggal(v) for v in df["tanggal"]], errors="coerce")
    for c in ("harga", "total"):
        df[c] = pd.array([parse_rupiah(v) for v in df[c]], dtype="Int64")
    q = pd.to_numeric(df["qty"].str.strip().replace("", pd.NA), errors="coerce")
    df["qty"] = q.where(q == q.round()).astype("Int64")

    peta = {m.casefold(): m for m in menu["produk"]}
    prod = df["produk"].str.strip()
    df["produk"] = prod.str.casefold().map(peta).fillna(prod).replace("", pd.NA)
    df["invoice"] = df["invoice"].str.strip().replace("", pd.NA)
    met = df["metode_bayar"].str.strip()
    df["metode_bayar"] = met.str.casefold().map(METODE).fillna(met).replace("", pd.NA)

    # ---- penanda aturan pasti
    df["flag_data_kosong"] = df[KOLOM].isna().any(axis=1).astype(int)
    tak_valid = pd.concat([ada[c] & df[c].isna() for c in ada], axis=1).any(axis=1)
    df["flag_format_tidak_valid"] = tak_valid.astype(int)
    df["flag_duplikat_persis"] = df.duplicated(KOLOM, keep="first").astype(int)
    lengkap = df[["harga", "qty", "total"]].notna().all(axis=1)
    beda = (df["total"] != df["harga"] * df["qty"]).fillna(False).astype(bool)
    df["flag_total_tidak_sesuai"] = (lengkap & beda).astype(int)
    df["flag_produk_tidak_dikenal"] = (
        df["produk"].notna() & ~df["produk"].isin(menu["produk"])).astype(int)  # info saja

    ds = list(_ALASAN)
    df["perlu_diperiksa_ds"] = df[ds].max(axis=1)
    df["perlu_diperiksa"] = df["perlu_diperiksa_ds"]
    if n:
        df["keterangan_periksa"] = df.apply(
            lambda r: "; ".join(t for c, t in _ALASAN.items() if r[c]), axis=1)
    else:
        df["keterangan_periksa"] = pd.Series(dtype=str)
    df["tanggal"] = df["tanggal"].dt.strftime("%Y-%m-%d %H:%M:%S")
    assert len(df) == n, "ada baris yang hilang saat cleaning"
    return df


def gabung_penanda_ai(df, row_ids_anomali):
    """Gabungkan baris yang ditandai model AE (daftar row_id) ke `perlu_diperiksa`."""
    out = df.copy()
    m = out["row_id"].isin(set(row_ids_anomali))
    out["flag_model_ai"] = m.astype(int)
    out["perlu_diperiksa"] = (out["perlu_diperiksa_ds"].astype(bool) | m).astype(int)
    tambah = "pola janggal (model AI)"
    out.loc[m, "keterangan_periksa"] = out.loc[m, "keterangan_periksa"].map(
        lambda k: f"{k}; {tambah}" if k else tambah)
    return out
