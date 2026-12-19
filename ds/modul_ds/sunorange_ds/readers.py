"""Membaca file unggahan (.csv / .xlsx / .db) menjadi satu struktur yang sama.

Semua nilai dibaca sebagai TEKS agar tidak ada baris/nilai yang berubah diam-diam.
Kesalahan file -> FileStructureError dengan `kode` dan pesan yang jelas untuk pengguna.
"""
import io
import os
import sqlite3
import tempfile
from pathlib import Path

import pandas as pd

from .config import ALIAS, KOLOM

EXT_CSV, EXT_XLSX, EXT_DB = {".csv"}, {".xlsx"}, {".db", ".sqlite", ".sqlite3"}


class FileStructureError(ValueError):
    """File tidak bisa diproses. `kode` dipakai sebagai kode error API."""

    def __init__(self, pesan, kode="FILE_TIDAK_VALID"):
        super().__init__(pesan)
        self.kode = kode
        self.pesan = pesan


def _ke_teks(df):
    return df.astype(object).where(df.notna(), "").astype(str)


def _baca_csv(data):
    for enc in ("utf-8-sig", "latin-1"):
        try:
            teks = data.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    try:
        return pd.read_csv(io.StringIO(teks), sep=None, engine="python",
                           dtype=str, keep_default_na=False)
    except (pd.errors.EmptyDataError, pd.errors.ParserError) as e:
        raise FileStructureError("File CSV kosong atau tidak bisa dibaca.", "FILE_KOSONG") from e


def _baca_xlsx(data):
    try:
        df = pd.read_excel(io.BytesIO(data), dtype=str, engine="openpyxl")
    except Exception as e:  # file rusak / bukan xlsx
        raise FileStructureError("File Excel rusak atau bukan format .xlsx yang valid.",
                                 "FILE_RUSAK") from e
    return df.fillna("")


def _baca_db(data):
    fd, tmp = tempfile.mkstemp(suffix=".db")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        con = sqlite3.connect(tmp)
        try:
            tabel = {r[0] for r in con.execute(
                "SELECT name FROM sqlite_master WHERE type='table'")}
            butuh = {"transaksi", "detail_transaksi"}
            if not butuh <= tabel:
                raise FileStructureError(
                    "Database tidak memiliki tabel yang dibutuhkan: "
                    + ", ".join(sorted(butuh - tabel)) + ".", "TABEL_DB_TIDAK_ADA")
            kol_t = {r[1] for r in con.execute("PRAGMA table_info(transaksi)")}
            kol_d = {r[1] for r in con.execute("PRAGMA table_info(detail_transaksi)")}
            hilang = ([f"transaksi.{c}" for c in ("invoice", "tanggal", "metode_bayar") if c not in kol_t]
                      + [f"detail_transaksi.{c}" for c in
                         ("invoice", "nama_produk", "harga", "qty", "subtotal") if c not in kol_d])
            if hilang:
                raise FileStructureError("Kolom database tidak ditemukan: " + ", ".join(hilang) + ".",
                                         "KOLOM_HILANG")
            df = pd.read_sql_query(
                """SELECT t.tanggal AS tanggal, d.invoice AS invoice, d.nama_produk AS produk,
                          d.harga AS harga, d.qty AS qty, d.subtotal AS total,
                          t.metode_bayar AS metode_bayar
                   FROM detail_transaksi d LEFT JOIN transaksi t ON t.invoice = d.invoice
                   ORDER BY d.id""", con)
            return df
        finally:
            con.close()
    except sqlite3.DatabaseError as e:
        raise FileStructureError("File bukan database SQLite yang valid.", "FILE_RUSAK") from e
    finally:
        os.remove(tmp)


def _normalisasi_kolom(df):
    nama = (df.columns.astype(str).str.strip().str.lower()
            .str.replace(r"[\s\-]+", "_", regex=True))
    df = df.copy()
    df.columns = [ALIAS.get(c, c) for c in nama]
    df = df.loc[:, ~pd.Index(df.columns).duplicated()]
    return df


def read_file(source, filename=None):
    """source: path (str/Path) atau bytes isi file; filename wajib bila source = bytes.
    Mengembalikan DataFrame teks dengan kolom persis `KOLOM` (kolom lain diabaikan)."""
    if isinstance(source, (bytes, bytearray)):
        data = bytes(source)
        if not filename:
            raise FileStructureError("Nama file diperlukan untuk mengenali formatnya.",
                                     "FORMAT_TIDAK_DIDUKUNG")
    else:
        path = Path(source)
        filename = filename or path.name
        data = path.read_bytes()
    ext = Path(filename).suffix.lower()
    if not data:
        raise FileStructureError("File kosong.", "FILE_KOSONG")

    if ext in EXT_CSV:
        df = _baca_csv(data)
    elif ext in EXT_XLSX:
        df = _baca_xlsx(data)
    elif ext in EXT_DB:
        df = _baca_db(data)
    else:
        raise FileStructureError(
            f"Format '{ext or 'tanpa ekstensi'}' tidak didukung. Gunakan .db, .csv, atau .xlsx.",
            "FORMAT_TIDAK_DIDUKUNG")

    if df.empty:
        raise FileStructureError("File tidak berisi baris transaksi.", "FILE_KOSONG")

    df = _normalisasi_kolom(df)
    hilang = [c for c in KOLOM if c not in df.columns]
    if hilang:
        raise FileStructureError(
            "Kolom wajib tidak ditemukan: " + ", ".join(hilang)
            + ". Kolom yang ada di file: " + ", ".join(map(str, df.columns)) + ".",
            "KOLOM_HILANG")
    return _ke_teks(df[KOLOM]).reset_index(drop=True)
