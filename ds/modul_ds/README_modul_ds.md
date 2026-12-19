# Modul Data Science - Sun Orange Caravan (A26-CS024)

Modul Python untuk **membaca, membersihkan, memvalidasi, dan merekap** data transaksi dari file
unggahan `.db` (backup KasirQ), `.csv`, atau `.xlsx`. Dipakai oleh back-end (dibungkus FastAPI).

> Data yang dipakai untuk pengembangan dan tes adalah **data sintetis** (lihat `README_dataset.md`).

## Masalah yang diselesaikan
Rekap penjualan masih dilakukan manual dari file KasirQ ke spreadsheet: lama dan rawan salah.
Modul ini mengotomatiskan pembersihan + rekap dengan aturan pasti (bukan AI), supaya angka akurat.

## Pasang & jalankan
```bash
pip install -r requirements.txt
pytest                                   # jalankan semua tes
python -m sunorange_ds file.db --out .   # cek cepat satu file
```

## Cara pakai di kode
```python
from sunorange_ds import proses_file, ringkasan, rekap_produk, rekap_periode, filter_periode, FileStructureError

try:
    hasil = proses_file(bytes_unggahan, filename="backup.db")   # atau path file
except FileStructureError as e:
    print(e.kode, e.pesan)       # pesan jelas untuk pengguna

df = hasil["data"]               # semua baris + penanda; tidak ada yang dihapus
hasil["laporan"]                 # jumlah baris masuk/keluar & rincian penanda
ringkasan(df)                    # total_pendapatan, jumlah_transaksi, total_qty, jumlah_perlu_diperiksa
rekap_produk(df)                 # per produk, terurut menu terlaris
rekap_periode(filter_periode(df, "2026-08-01", "2026-08-31"), "mingguan")
```
Untuk menggabungkan hasil model AE: `gabung_penanda_ai(df, daftar_row_id_anomali)`.

## Alur
1. `read_file` membaca file apa pun menjadi satu struktur teks berkolom `tanggal, invoice, produk, harga, qty, total, metode_bayar`.
   Nama kolom alternatif (mis. `nama_produk`, `jumlah`) dikenali. Kolom lain diabaikan.
2. `bersihkan` menstandarkan tanggal (`YYYY-MM-DD HH:MM:SS`), harga/total (integer), qty, nama produk (sesuai menu), metode bayar (`Tunai/QRIS/Transfer`).
3. Penanda aturan pasti (DS): `flag_data_kosong`, `flag_format_tidak_valid`, `flag_duplikat_persis` (hanya salinannya), `flag_total_tidak_sesuai`.
   `flag_produk_tidak_dikenal` hanya informasi (tidak masuk `perlu_diperiksa`).
4. Pola janggal (harga beda menu, qty tidak wajar, duplikat mirip) = tim AE, digabung lewat `gabung_penanda_ai`.
5. `perlu_diperiksa` = DS **atau** AI. Rekap **hanya menghitung baris yang tidak ditandai**
   (`sertakan_perlu_diperiksa=True` untuk menghitung semuanya).

## Kolom keluaran `bersihkan`
`row_id`, 7 kolom standar, `flag_*`, `perlu_diperiksa_ds`, `perlu_diperiksa`, `keterangan_periksa` (alasan dalam teks, untuk lembar "data perlu diperiksa" di laporan Excel).

## Kode error (usulan untuk kontrak API)
| `kode` | Arti |
|---|---|
| `FORMAT_TIDAK_DIDUKUNG` | Ekstensi bukan .db/.csv/.xlsx |
| `FILE_KOSONG` | File kosong / tanpa baris transaksi |
| `FILE_RUSAK` | Bukan SQLite / Excel yang valid |
| `TABEL_DB_TIDAK_ADA` | `.db` tanpa tabel `transaksi` / `detail_transaksi` |
| `KOLOM_HILANG` | Kolom wajib tidak ada (pesan menyebut kolom yang hilang) |

## Asumsi struktur `.db` (belum terkonfirmasi dengan KasirQ asli)
`transaksi(id, invoice, tanggal, metode_bayar, total_bayar)` dan
`detail_transaksi(id, invoice, nama_produk, harga, qty, subtotal)`. Jika struktur asli berbeda, ubah `_baca_db` di `readers.py`.
Karena metode bayar disimpan per invoice di tabel header, di `.db` sintetis 7 baris
`data_kosong` yang kosong di `metode_bayar` justru terisi (kosong hanya terjadi di CSV/XLSX).

## Hasil verifikasi terhadap kunci jawaban
- 5.265 baris masuk = 5.265 keluar (tidak ada yang hilang), 7 kolom identik dengan kunci untuk CSV, XLSX, dan DB.
- Penanda DS tepat 100%: 64 kosong, 64 duplikat persis, 64 total salah; 0 baris normal salah ditandai.
- Rekap (setelah penanda AI disimulasikan sempurna) sama persis dengan `ringkasan_acuan.json` dan `rekap_acuan_harian.csv`:
  Rp 159.373.000, 3.315 transaksi, 7.723 qty.

## Struktur folder
```
sunorange_ds/   readers.py  cleaning.py  rekap.py  pipeline.py  config.py  data/menu_master.csv
tests/          test_readers.py  test_cleaning.py  test_rekap.py  conftest.py  data/ (data sintetis uji)
```

## Keterbatasan
- Tebakan struktur `.db` dan data sintetis; perlu diuji ulang pada file asli bila ada.
- Hanya 1 perangkat kasir, tanpa transaksi batal/diskon.
- Tanggal bentuk `DD/MM/YYYY` dan `DD-MM-YYYY` dianggap hari-dulu (format Indonesia).
