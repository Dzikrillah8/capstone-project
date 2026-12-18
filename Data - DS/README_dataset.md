# Dataset Sintetis Transaksi - Sun Orange Caravan (Capstone A26-CS024)

> **DATA INI SINTETIS.** Dibuat otomatis oleh `generate_synthetic.py`. Bukan data transaksi asli
> Sun Orange Caravan (pemilik tidak berkenan memberikan data). Tidak ada data pelanggan.

## Cara pembuatan
- Menu & harga: foto menu resmi Sun Orange Caravan (27 item, 4 seri). Lihat `menu_master.csv`.
- Periode: 2026-08-01 s/d 2026-10-29 (90 hari), jam buka 10.00-20.59. Akhir pekan lebih ramai
  (rata-rata ~46 invoice/hari vs ~34 di hari kerja). Seed acak: `42` (hasil bisa diulang).
- Satu invoice berisi 1-3 produk (60%/30%/10%). Qty normal 1-5 (62% di antaranya qty 1).
  Metode bayar per invoice: Tunai ~42%, QRIS ~46%, Transfer ~12% (asumsi, bukan data asli).
- Popularitas produk diberi bobot (mis. Pure Local, Mango Sky, Berry Crush lebih laku) - asumsi tim.
- Anomali disisipkan ~7.5% dari seluruh baris, merata di 6 jenis.

## Ringkasan isi
- Total baris: **5265** | invoice unik: 3491 | baris anomali: **384** (7.29%)
- Sebaran jenis anomali:
  - `normal`: 4881
  - `duplikat_mirip`: 64
  - `duplikat_persis`: 64
  - `harga_beda_menu`: 64
  - `total_tidak_sesuai`: 64
  - `data_kosong`: 64
  - `qty_tidak_wajar`: 64

## Berkas
| Berkas | Untuk | Isi |
|---|---|---|
| `transaksi_raw.csv` | DS (tes cleaning) & FS (tes unggah) | Format berantakan, tanpa label |
| `kunci_jawaban_raw.csv` | DS | Nilai bersih + label per baris raw (`row_id` = nomor baris data, mulai 1) |
| `transaksi_clean_labeled.csv` | AE (training) | Format standar + `is_anomaly`, `jenis_anomali` |
| `kasirq_backup_sintetis.db` | FS (tes unggah .db) | SQLite, struktur **asumsi** (lihat bawah) |
| `rekap_acuan_harian.csv`, `ringkasan_acuan.json` | DS/semua (uji akurasi) | Angka acuan dari baris `normal` saja |
| `menu_master.csv` | semua | Menu & harga resmi |

## Kamus data (`transaksi_clean_labeled.csv`)
| Kolom | Tipe | Format / nilai | Keterangan |
|---|---|---|---|
| `row_id` | integer | 1..N | Nomor urut baris |
| `tanggal` | datetime | `YYYY-MM-DD HH:MM:SS` | Waktu transaksi |
| `invoice` | teks | `INV-YYYYMMDD-NNNN` | Nomor invoice; 1 invoice bisa >1 baris (1 baris = 1 item) |
| `produk` | teks | nama menu persis `menu_master.csv` | |
| `harga` | integer | Rupiah, tanpa "Rp"/titik | Harga satuan |
| `qty` | integer | >= 1 pada data normal | Jumlah item |
| `total` | integer | Rupiah | Seharusnya `harga x qty` |
| `metode_bayar` | teks | `Tunai` / `QRIS` / `Transfer` | Per invoice |
| `is_anomaly` | 0/1 | | 1 = baris sengaja dibuat janggal |
| `jenis_anomali` | teks | lihat tabel bawah | `normal` bila `is_anomaly = 0` |

### Jenis anomali
| Nilai | Cara disisipkan | Pemilik deteksi (usulan) |
|---|---|---|
| `harga_beda_menu` | harga dikali 0.5/0.6/1.5/1.75/2.0 (total ikut konsisten) | AE (model) |
| `qty_tidak_wajar` | qty diacak 12-60 (total ikut konsisten) | AE (model) |
| `duplikat_mirip` | salinan baris: invoice berbeda, waktu +1-3 menit, isi sama | AE (model) |
| `total_tidak_sesuai` | total != harga x qty (lupa kali qty / +10% / dikurangi 2-5 rb) | DS (aturan pasti) |
| `duplikat_persis` | salinan baris identik (invoice, waktu, isi sama) | DS (aturan pasti) |
| `data_kosong` | satu kolom (produk/harga/qty/metode_bayar/total) dikosongkan | DS (aturan pasti) |

Catatan untuk AE: pada baris `data_kosong` nilai kosong tetap ada (NaN) di `clean_labeled`.
Untuk evaluasi model pola, saring `jenis_anomali` ke 3 jenis milik AE + `normal`.
Pada duplikat, **hanya salinannya** yang berlabel anomali; baris aslinya `normal`.

### Format berantakan di `transaksi_raw.csv`
Tanggal: 3 format (acak per invoice) (`YYYY-MM-DD HH:MM:SS` 60%, `DD/MM/YYYY HH:MM:SS` 20%, `DD-MM-YYYY HH:MM:SS` 20%).
Harga/total: `15000`, `Rp 15.000`, atau `15.000`. Produk kadang huruf besar semua / kecil + spasi.
Metode bayar kadang `tunai`, `Cash`, `qris`, `TF`, dst. Nilai kosong berupa string kosong.

## Struktur `kasirq_backup_sintetis.db` (ASUMSI)
Struktur asli KasirQ belum diketahui; ini tebakan yang masuk akal. Sesuaikan jika ada contoh asli.
- `transaksi(id, invoice, tanggal, metode_bayar, total_bayar)`
- `detail_transaksi(id, invoice, nama_produk, harga, qty, subtotal)`

## Angka acuan (uji akurasi rekap)
Dihitung dari baris `normal` saja. Jika pipeline membuang semua baris yang ditandai,
total di aplikasi harus sama dengan `ringkasan_acuan.json`:
- Total pendapatan acuan: Rp 159,373,000 | invoice: 3315 | total qty: 7723

## Keterbatasan
- Pola penjualan (jam ramai, bobot menu, porsi metode bayar) adalah asumsi, bukan perilaku pelanggan asli.
- Hanya 1 perangkat kasir; tidak ada transaksi batal/refund, diskon, topping/add-on, atau nama pelanggan.
- Seri smoothie bowl hanya memakai harga 30rb sesuai menu; kemungkinan item menu lain di luar foto belum tercakup.
- Duplikat mirip memakai nomor invoice di urutan akhir hari, hanya penyederhanaan.
- Struktur .db adalah asumsi. Model yang dilatih di data ini perlu diuji ulang pada data nyata bila ada.
- Harga yang digunakan: harga pada foto menu, bisa berubah sewaktu-waktu.

## Cara pakai
```bash
pip install pandas numpy
python generate_synthetic.py --seed 42 --days 90 --rate 0.075 --out .
```
