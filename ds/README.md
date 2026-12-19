# Bagian Data Science - Sun Orange Caravan (Tim A26-CS024)

Otomatisasi Rekapitulasi Transaksi Harian untuk **Sun Orange Caravan - Juice & Smoothies Bar**
(Capstone Asah 2026 led by Dicoding, supported by GoTo).

> **Semua data di folder ini SINTETIS.** UMKM tidak memberikan data transaksi asli. Tidak ada data pelanggan.
> Cara pembuatan, kamus data, dan keterbatasan: `dataset_sintetis/README_dataset.md`.

## Isi folder
| Lokasi | Isi | Untuk |
|---|---|---|
| `dataset_sintetis/` | Data sintetis (raw, clean berlabel, `.db`), kunci jawaban, angka acuan, data uji v2, kamus data | AE, FS, DS |
| `generate_synthetic.py`, `generate_testset_v2.py` | Pembuat data sintetis dan data uji v2 | DS |
| `clean_data.py` | Cleaning dan penanda aturan pasti (skrip) | DS |
| `modul_ds/` | Modul Python `sunorange_ds`: baca `.db/.csv/.xlsx`, cleaning, penanda "perlu diperiksa", rekap. Berisi 42 tes. Cara pakai: `modul_ds/README_modul_ds.md` | FS, DS |
| `analisis_penjualan.ipynb` | Analisis penjualan, pemeriksaan ketepatan, temuan (data sintetis) | Asesor, DS |
| `docs/PEMERIKSAAN_KETEPATAN_DATA.md` | Dokumen pemeriksaan ketepatan data | Asesor, DS |

## Mulai cepat
```bash
pip install -r requirements.txt
cd modul_ds && pytest                       # jalankan tes modul
cd ..
python generate_synthetic.py --seed 42 --days 90 --rate 0.075 --out dataset_sintetis
python clean_data.py --raw dataset_sintetis/transaksi_raw.csv --menu dataset_sintetis/menu_master.csv --out dataset_sintetis
```

## Panduan per tim
- **AE:** `dataset_sintetis/transaksi_clean_labeled.csv` untuk training; `dataset_sintetis/testset_v2_clean_labeled.csv` hanya untuk menguji model (bukan training).
- **FS:** `dataset_sintetis/transaksi_raw.csv` dan `kasirq_backup_sintetis.db` untuk uji unggah; cara memanggil modul dan kode error di `modul_ds/README_modul_ds.md`.

## Pembagian validasi
- **DS (aturan pasti):** data kosong, format tidak valid, duplikat persis, total tidak sama dengan harga x qty.
- **AE (model):** harga beda menu, qty tidak wajar, duplikat mirip.
- Keduanya digabung menjadi penanda **"perlu diperiksa"**; baris bertanda tidak dihitung di rekap.
