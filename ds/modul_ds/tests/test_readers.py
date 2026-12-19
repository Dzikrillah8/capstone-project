import sqlite3

import pandas as pd
import pytest

from sunorange_ds import KOLOM, FileStructureError, proses_file, read_file
from conftest import DATA


def _teks(s):
    return s.astype(object).where(s.notna(), "").astype(str).str.replace(r"\.0$", "", regex=True)


def test_baca_csv():
    df = read_file(DATA / "transaksi_raw.csv")
    assert list(df.columns) == KOLOM and len(df) == 5265


def test_baca_db():
    df = read_file(DATA / "kasirq_backup_sintetis.db")
    assert list(df.columns) == KOLOM and len(df) == 5265


def test_baca_xlsx(tmp_path):
    raw = pd.read_csv(DATA / "transaksi_raw.csv", dtype=str, keep_default_na=False)
    p = tmp_path / "template.xlsx"
    raw.to_excel(p, index=False)
    pd.testing.assert_frame_equal(read_file(p), read_file(DATA / "transaksi_raw.csv"))


def test_baca_dari_bytes_unggahan():
    isi = (DATA / "transaksi_raw.csv").read_bytes()
    assert len(read_file(isi, filename="export.csv")) == 5265


def test_tiga_format_menghasilkan_data_sama(tmp_path, kunci):
    raw = pd.read_csv(DATA / "transaksi_raw.csv", dtype=str, keep_default_na=False)
    x = tmp_path / "t.xlsx"
    raw.to_excel(x, index=False)
    hasil = [proses_file(DATA / "transaksi_raw.csv")["data"],
             proses_file(x)["data"],
             proses_file(DATA / "kasirq_backup_sintetis.db")["data"]]
    for i, h in enumerate(hasil):
        assert len(h) == 5265
        for c in KOLOM:
            sama = _teks(h[c]) == _teks(kunci[c])
            if i == 2 and c == "metode_bayar":
                # Di .db metode bayar disimpan per invoice (tabel header), jadi 7 baris
                # data_kosong yang kosong di metode_bayar terisi dari invoice yang sama.
                sama |= kunci["jenis_anomali"] == "data_kosong"
            assert sama.all(), c


def test_kolom_alias_dikenali(tmp_path):
    p = tmp_path / "a.csv"
    p.write_text("Waktu,No Invoice,Nama Produk,Harga Satuan,Jumlah,Subtotal,Metode Pembayaran\n"
                 "2026-08-01 10:00:00,INV-1,Pure Local,15000,1,15000,Tunai\n", encoding="utf-8")
    assert read_file(p).iloc[0]["produk"] == "Pure Local"


def test_csv_titik_koma(tmp_path):
    p = tmp_path / "a.csv"
    p.write_text("tanggal;invoice;produk;harga;qty;total;metode_bayar\n"
                 "2026-08-01 10:00:00;INV-1;Pure Local;15000;1;15000;Tunai\n", encoding="utf-8")
    assert len(read_file(p)) == 1


def test_error_format_tidak_didukung():
    with pytest.raises(FileStructureError) as e:
        read_file(b"%PDF-1.4 ...", filename="laporan.pdf")
    assert e.value.kode == "FORMAT_TIDAK_DIDUKUNG" and "pdf" in e.value.pesan


def test_error_txt():
    with pytest.raises(FileStructureError) as e:
        read_file(b"halo", filename="catatan.txt")
    assert e.value.kode == "FORMAT_TIDAK_DIDUKUNG"


def test_error_kolom_hilang(tmp_path):
    p = tmp_path / "a.csv"
    p.write_text("tanggal,invoice,produk,harga\n2026-08-01 10:00:00,INV-1,Pure Local,15000\n",
                 encoding="utf-8")
    with pytest.raises(FileStructureError) as e:
        read_file(p)
    assert e.value.kode == "KOLOM_HILANG"
    for c in ("qty", "total", "metode_bayar"):
        assert c in e.value.pesan


def test_error_file_kosong(tmp_path):
    p = tmp_path / "a.csv"
    p.write_bytes(b"")
    with pytest.raises(FileStructureError) as e:
        read_file(p)
    assert e.value.kode == "FILE_KOSONG"


def test_error_hanya_header(tmp_path):
    p = tmp_path / "a.csv"
    p.write_text("tanggal,invoice,produk,harga,qty,total,metode_bayar\n", encoding="utf-8")
    with pytest.raises(FileStructureError) as e:
        read_file(p)
    assert e.value.kode == "FILE_KOSONG"


def test_error_db_rusak(tmp_path):
    p = tmp_path / "a.db"
    p.write_bytes(b"ini bukan sqlite" * 50)
    with pytest.raises(FileStructureError) as e:
        read_file(p)
    assert e.value.kode == "FILE_RUSAK"


def test_error_xlsx_rusak(tmp_path):
    p = tmp_path / "a.xlsx"
    p.write_bytes(b"bukan excel")
    with pytest.raises(FileStructureError) as e:
        read_file(p)
    assert e.value.kode == "FILE_RUSAK"


def test_error_db_tanpa_tabel(tmp_path):
    p = tmp_path / "a.db"
    sqlite3.connect(p).close()
    con = sqlite3.connect(p)
    con.execute("CREATE TABLE lain(x INTEGER)")
    con.commit()
    con.close()
    with pytest.raises(FileStructureError) as e:
        read_file(p)
    assert e.value.kode == "TABEL_DB_TIDAK_ADA"


def test_error_db_kolom_hilang(tmp_path):
    p = tmp_path / "a.db"
    con = sqlite3.connect(p)
    con.execute("CREATE TABLE transaksi(id INTEGER, invoice TEXT, tanggal TEXT)")
    con.execute("CREATE TABLE detail_transaksi(id INTEGER, invoice TEXT, nama_produk TEXT)")
    con.commit()
    con.close()
    with pytest.raises(FileStructureError) as e:
        read_file(p)
    assert e.value.kode == "KOLOM_HILANG" and "metode_bayar" in e.value.pesan
