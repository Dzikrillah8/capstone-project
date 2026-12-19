# Pemeriksaan Ketepatan Data - Bagian Data Science

**Tim A26-CS024 - Sun Orange Caravan** | Data: **sintetis** (bukan data asli UMKM)
Bukti kode: `modul_ds/sunorange_ds/`, `modul_ds/tests/`, `analisis_penjualan.ipynb` (bagian 3)

## 1. Tujuan dan ruang lingkup
Memastikan hasil **pembersihan data**, **penanda "perlu diperiksa" (aturan pasti)**, dan **rekapitulasi penjualan** dari modul `sunorange_ds` benar sebelum dipakai di solusi akhir. Pemeriksaan ini tidak menilai model AI (itu bagian tim AI Engineer) dan tidak membuktikan kecocokan dengan data operasional nyata.

## 2. Sumber pembanding
| Pembanding | Isi | Asal |
|---|---|---|
| `dataset_sintetis/kunci_jawaban_raw.csv` | Nilai bersih dan label jenis anomali tiap baris | Dibuat bersamaan dengan data oleh `generate_synthetic.py` |
| `dataset_sintetis/ringkasan_acuan.json`, `rekap_acuan_harian.csv` | Total pendapatan, transaksi, qty, per produk, per metode bayar, per hari dari baris normal | Dihitung dari kunci jawaban |
| Hitung manual (pandas `groupby`) | Total yang dihitung ulang tanpa memakai fungsi modul | `analisis_penjualan.ipynb` bagian 3c |

## 3. Hasil pemeriksaan
**3.1 Integritas baris dan format.** File mentah (`transaksi_raw.csv`) berisi 5.265 baris; hasil cleaning juga 5.265 baris, jadi tidak ada baris yang hilang. Isi tujuh kolom standar dibandingkan dengan kunci jawaban:

| index | baris_sama_dengan_kunci | total_baris |
|---|---|---|
| tanggal | 5.265 | 5.265 |
| invoice | 5.265 | 5.265 |
| produk | 5.265 | 5.265 |
| harga | 5.265 | 5.265 |
| qty | 5.265 | 5.265 |
| total | 5.265 | 5.265 |
| metode_bayar | 5.265 | 5.265 |

**3.2 Penanda aturan pasti.** Baris bermasalah ditandai, tidak dihapus.

| aturan | seharusnya | ditandai_benar | salah_tandai | terlewat |
|---|---|---|---|---|
| data_kosong | 64 | 64 | 0 | 0 |
| duplikat_persis | 64 | 64 | 0 | 0 |
| total_tidak_sesuai | 64 | 64 | 0 | 0 |

Tidak ada baris normal yang salah ditandai. Total baris ditandai: 192.

**3.3 Rekapitulasi.** Modul dibandingkan dengan hitung manual dan angka acuan (penanda model AI disimulasikan sempurna dengan label sintetis):

| index | modul_ds | hitung_manual_pandas | acuan_json | semua_sama |
|---|---|---|---|---|
| total_pendapatan | 159.373.000 | 159.373.000 | 159.373.000 | True |
| jumlah_transaksi | 3.315 | 3.315 | 3.315 | True |
| total_qty | 7.723 | 7.723 | 7.723 | True |

Rekap per produk (27 produk) juga sama dengan hitung manual: **Ya**.

**3.4 Format file `.db`.** Pembacaan `.db` menghasilkan 5.265 baris, sama dengan CSV. Jumlah baris yang ditandai 185 (CSV: 192). Selisih 7 baris terjadi karena di database metode bayar disimpan per invoice (tabel header), sehingga 7 baris "data kosong" yang kosong di kolom metode bayar justru terisi. Ini sifat struktur `.db` sintetis, bukan kesalahan modul.

**3.5 Rekonsiliasi dengan uji end-to-end aplikasi (laporan 14 Desember).** Rekap aplikasi untuk 10 sampai 23 November berbeda sedikit dari acuan DS. Simulasi di notebook (bagian 3d) membandingkan tiga angka:

| index | acuan DS (buang per baris) | simulasi aplikasi lama (buang struk utuh) | hasil uji E2E (laporan 14 Des) |
|---|---|---|---|
| pendapatan (Rp) | 24.421.000 | 24.615.500 | 24.595.500 |
| jumlah transaksi | 485 | 479 | 479 |

Penjelasannya: pada versi aplikasi yang diuji, satu struk dibuang seluruhnya bila ada satu itemnya yang ditandai AI, sedangkan acuan DS membuang per baris, dan aturan DS (total tidak cocok, duplikat persis) belum diterapkan di aplikasi. Simulasi ini menghasilkan jumlah transaksi yang sama persis dengan aplikasi (479). Selisih pendapatan Rp20.000 (0,08%) belum dapat dijelaskan sepenuhnya.

## 4. Temuan dan tindak lanjut
| No | Temuan | Tindak lanjut | Status |
|---|---|---|---|
| 1 | Aplikasi dan acuan DS membuang data dengan satuan berbeda (struk utuh vs baris) | Sepakati satuan pembuangan; acuan per struk bisa dibuat bila diperlukan | Perlu dibahas dengan FS |
| 2 | Aturan total tidak cocok dan duplikat persis belum aktif di aplikasi saat uji 14 Des | Kode backend terbaru memuat kedua aturan; **perlu uji ulang** | Menunggu uji ulang |
| 3 | `.db` sintetis menyimpan metode bayar per invoice | Dicatat sebagai keterbatasan | Selesai |
| 4 | Selisih Rp20.000 pada rekonsiliasi belum terjelaskan | Cek ulang setelah perbaikan terbaru | Terbuka |

## 5. Keterbatasan
- Kunci jawaban dibuat dari generator yang sama dengan datanya (sirkular). Pemeriksaan ini membuktikan kode sesuai spesifikasi, bukan bahwa spesifikasi cocok dengan data asli KasirQ.
- Struktur `.db` KasirQ adalah asumsi; belum diuji pada file asli.
- Angka penanda AI dalam pemeriksaan adalah simulasi; hasil model sebenarnya ada di `ai-service/`.

## 6. Tes otomatis
`modul_ds/tests/` berisi 42 tes (pembaca file, cleaning, rekap). Jalankan `pytest` dari folder `modul_ds/` lalu isi hasilnya:

> Hasil `pytest`: **[tempel ringkasan, misalnya "42 passed"]**, dijalankan pada [tanggal].

## 7. Cara mengulang pemeriksaan
```bash
pip install -r requirements.txt
cd modul_ds && pytest          # tes modul
cd ..                          # lalu buka analisis_penjualan.ipynb dan jalankan semua sel
```
