from pathlib import Path

import pandas as pd

# Struktur transaksi standar (disepakati dengan tim AE dan FS)
KOLOM = ["tanggal", "invoice", "produk", "harga", "qty", "total", "metode_bayar"]

METODE = {"tunai": "Tunai", "cash": "Tunai", "qris": "QRIS",
          "transfer": "Transfer", "tf": "Transfer"}

# Nama kolom lain yang mungkin muncul di file ekspor / template -> nama standar
ALIAS = {
    "nama_produk": "produk", "nama_menu": "produk", "menu": "produk", "item": "produk",
    "no_invoice": "invoice", "nomor_invoice": "invoice", "no_transaksi": "invoice",
    "invoice_no": "invoice",
    "waktu": "tanggal", "tanggal_transaksi": "tanggal", "tgl": "tanggal",
    "tanggal_waktu": "tanggal", "date": "tanggal",
    "harga_jual": "harga", "harga_satuan": "harga", "price": "harga",
    "jumlah": "qty", "kuantitas": "qty", "quantity": "qty",
    "subtotal": "total", "nilai_penjualan": "total", "total_harga": "total",
    "metode_pembayaran": "metode_bayar", "pembayaran": "metode_bayar",
    "payment": "metode_bayar",
}

MENU_PATH = Path(__file__).parent / "data" / "menu_master.csv"


def muat_menu(path=None):
    return pd.read_csv(path or MENU_PATH)
