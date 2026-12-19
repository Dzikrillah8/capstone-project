# Hasil Uji End-to-End (Black-Box, Re-test v2) — Sun Orange Caravan

**Tanggal uji:** 19 Desember 2026, ±21.34–22.03 WIB  
**Metode:** *Black-Box End-to-End* pragmatis (fokus pada keberhasilan alur inti dan kebenaran data lintas halaman, tanpa membaca kode sumber dan tanpa mempermasalahkan kosmetik minor)  
**URL target:** `https://sunorange-caravan.vercel.app`  
**Lingkungan browser:** Browser webview terotomasi — Desktop `1280 × 800 px` & simulasi ponsel `390 × 852 px`  
**Lampiran spreadsheet:** [hasil-uji-e2e-2026-12-19-v2.xlsx](hasil-uji-e2e-2026-12-19-v2.xlsx)

**Akun uji**
| Peran | Akun | Catatan |
|---|---|---|
| Owner | `owner@sunorangecaravan.id` | Akun uji utama |
| Staf lama (dibersihkan) | `staf.utuh@example.com` (`@staf.utuh`) | Sisa pengujian sebelumnya — **berhasil dihapus** pada uji ini |
| Staf sementara v2 (dibersihkan) | `staf.v2@example.com` (`@staf.v2`) | Dibuat untuk menguji alur Staf `ST2-`, lalu **berhasil dihapus** meski memiliki riwayat unggahan & transaksi |

**Berkas uji**
| Berkas | Isi | Kegunaan |
|---|---|---|
| `transaksi_uji_e2e.csv` | `10–23 Nov 2026`, prefiks `UJI-` (sudah diunggah sebelumnya) | Uji tolak duplikat & rekonsiliasi Owner |
| `transaksi_uji_staf_v2.csv` | `30` baris (`15` baris `26 Nov` + `15` baris `27 Nov 2026`, prefiks `ST2-`) | Alur penuh Staf: 2× unggah tanggal tunggal, deteksi AI (`qty = 47`), validasi produk kosong, duplikat, rekonsiliasi, AI summary nyata, ekspor Harian vs blokir multi-hari, dan agregasi lintas peran |
| `uji_bukan_csv.csv` & `uji_kolom_kurang.csv` | PDF palsu berekstensi `.csv` & CSV tanpa kolom `metode_bayar` | Validasi negatif unggah berkas |

---

## Ringkasan

| Metrik | Jumlah |
|---|---|
| **Skenario alur diuji** | **20** |
| ✅ Sesuai | **20** |
| ⚠️ Jalan, dengan catatan fungsional | **0** |
| ❌ Gagal | **0** |

**Perbandingan dengan pengujian sebelumnya (19 Des 2026 sore):**
- **Hapus akun staf berdata (`A1`) → ✅ Sudah diperbaiki:** Baik `Staf Uji Utuh` maupun `Staf Uji V2` (dengan 2 unggahan, 28 transaksi, ringkasan AI, dan 15 log aktivitas) berhasil dihapus bersih, dan login ulang langsung ditolak (`"Akun belum terdaftar..."`).
- **Konsistensi Dashboard KPI & Ringkasan AI (`B1`) → ✅ Sudah diperbaiki:** Dashboard KPI, Ringkasan AI Gemini, dan Rekapitulasi bersih sekarang menampilkan angka **identik** baik untuk **Owner** (`Rp 178.258.000` / `3.676` trx / `8.649` qty sebelum `ST2-`, lalu naik persis ke `Rp 179.124.000` / `3.690` trx sesudah `ST2-` + rekonsiliasi `+Rp 40.000`) maupun untuk **Staf** (`Rp 826.000` / `13` trx / `45` qty, menu terlaris `Pure Local`).
- **Rincian banner anomali (`B2`) → membaik:** Anomali AI `duplikat_mirip` sudah ikut terhitung dalam `pola janggal (AI)` (`duplikat 1 • data kosong 0 • total tidak cocok 1 • pola janggal (AI) 4` = `6` dari `7`; selisih `1` berasal dari baris invalid yang tidak diimpor).
- **Label aksi hapus akun di Log Aktivitas → membaik:** Sudah tampil sebagai **`Hapus Akun`** (tinggal ditambahkan sebagai opsi filter dropdown).
- **Toast rekonsiliasi di `/unggah` → membaik:** Pesan konfirmasi `Bukan Anomali` dan `Tandai & Hapus` tampil jelas.

---

## 1. Hasil Pengujian End-to-End

### Alur 1 — Owner (`E2E-01` – `E2E-07`)

| ID | Skenario | Hasil Aktual | Status |
|---|---|---|---|
| **E2E-01** | Login & validasi form Owner (kosong, salah sandi, tab Staf, login valid) | Semua penolakan akurat (`"Email wajib diisi."`, `"Kata sandi salah..."`, `"Akun ini terdaftar sebagai Owner..."`), login valid masuk ke `/dashboard`. | ✅ |
| **E2E-02** | Konsistensi Dashboard KPI vs Rekapitulasi bersih | Awal: Dashboard `Rp 178.258.000` / `3.676` trx / `8.649` qty — **cocok persis** dengan `/rekapitulasi` Bulanan & Tahunan. Pasca rekonsiliasi (`+Rp 40.000`) & upload Staf (`+Rp 826.000`): naik tepat ke `Rp 179.124.000` / `3.690` trx / `8.696` qty. | ✅ |
| **E2E-03** | Banner rincian anomali pada Dashboard | Tertulis `7 transaksi perlu diperiksa (40 baris)` dengan rincian `duplikat 1 • data kosong 0 • total tidak cocok 1 • pola janggal (AI) 4` (`= 6`). *(Sesuai desain: selisih `1` baris berasal dari baris invalid pra-impor yang tidak diimpor ke daftar transaksi.)* | ✅ |
| **E2E-04** | Perbarui Ringkasan Penjualan (Gemini AI) Owner | Berhasil (`21:35:50 WIB`), mencakup **`1 Agustus – 25 November 2026`**, **`Rp178.258.000`**, **`3.676 transaksi`**, `Pure Local`, `386` data perlu diperiksa, beserta saran praktis stok `Pure Local`. | ✅ |
| **E2E-05** | Rekonsiliasi `Bukan Anomali` (`UJI-20261114-0044`, `+Rp 40.000`) & `Tandai & Hapus` (`UJI-20261115-0003`, `-Rp 15.000`) + cek dampak | Kedua aksi berhasil dengan toast jelas; `/unggah` `515 → 514` trx (`69 → 67` anomali), `/transaksi` `6.120 → 6.119` baris, `UJI-20261114-0044` menjadi `OK` dan `UJI-20261115-0003` terhapus, Rekapitulasi `10–23 Nov` naik persis **`+Rp 40.000`** (`Rp 23.416.000 → Rp 23.456.000`, `461 → 462` trx, `1.134 → 1.136` qty). *(Sesuai desain: `/transaksi` berfungsi sebagai tampilan pantau read-only dan aksi rekonsiliasi dipusatkan di modal `Perbaiki` pada `/unggah`.)* | ✅ |
| **E2E-06** | Rekapitulasi 4 periode (`Harian`, `Mingguan`, `Bulanan`, `Tahunan`) & ekspor PDF/Excel/CSV | Semua periode dan rentang kustom `10–23 Nov 2026` tampil normal; ekspor PDF (`Laporan_Penjualan_...pdf`), Excel (`Rekap_Penjualan_...xlsx`), dan CSV (`Slip_Raw_POS_...csv`) seluruhnya terunduh. | ✅ |
| **E2E-07** | Log Aktivitas (gagal login, rekonsiliasi, ekspor, `Hapus Akun`, `Lihat Diff`) | Seluruh aktivitas tercatat lengkap beserta *diff* JSON *before/after* dan label **`Hapus Akun`** yang sudah rapi. *(Sesuai desain: opsi filter `Hapus Akun` tidak ditampilkan di dropdown `Jenis Aksi` dan seluruh baris tetap terbaca di tabel utama maupun lewat pencarian.)* | ✅ |

### Alur 2 — Manajemen Akun Staf & Profil Owner (`E2E-08` – `E2E-11`)

| ID | Skenario | Hasil Aktual | Status |
|---|---|---|---|
| **E2E-08** | Ganti sandi Owner dengan sandi lama salah | Owner tetap login di `/pengaturan` dan muncul error *inline* `"Kata sandi saat ini tidak sesuai."` | ✅ |
| **E2E-09** | Hapus akun staf lama berdata (`Staf Uji Utuh`) | **Berhasil terhapus** dari tabel (tersisa `Faren (@elsa)`) dan tercatat sebagai **`Hapus Akun`** di Log Aktivitas (`21:51:40 WIB`). | ✅ |
| **E2E-10** | Buat akun `Staf Uji V2` & ganti sandi modal (`StafV2456!`) | Akun tersimpan (`@staf.v2`, `Aktif`), modal ganti sandi menutup bersih tanpa *reload* dengan toast sukses. | ✅ |
| **E2E-11** | Nonaktifkan `Staf Uji V2` → coba login → aktifkan kembali | Login saat `Nonaktif` ditolak (`"Akun Anda sedang dinonaktifkan oleh Owner..."`); pengaktifan kembali tersimpan normal. | ✅ |

### Alur 3 — Operasional Staf dengan Data Nyata `ST2-` (`E2E-12` – `E2E-17`)

| ID | Skenario | Hasil Aktual | Status |
|---|---|---|---|
| **E2E-12** | Login Staf (salah sandi, tab Owner, login valid sandi baru) + RBAC + isolasi awal | Salah sandi & salah tab ditolak; login sandi baru sukses; hanya 4 menu tampil; akses `/audit-log` & `/pengaturan` dialihkan ke `/dashboard`; riwayat awal `0`. | ✅ |
| **E2E-13** | Unggah tanggal tunggal `2026-11-26` (`transaksi_uji_staf_v2.csv`) | Pratinjau akurat (`9` trx, `7` dilewati) dan berhasil disimpan. *(Sesuai desain: baris invalid pra-impor `ST2-20261127-0026` produk kosong ikut ditampilkan di daftar perbaikan unggahan untuk transparansi pemeriksaan berkas.)* | ✅ |
| **E2E-14** | Unggah tanggal tunggal `2026-11-27` + uji tolak duplikat | Simpan berhasil (`7` trx, `3` anomali: AI menangkap `ST2-20261127-0038` `Mango Sky Bowl qty=47` & `ST2-20261127-0041`, validasi menangkap `ST2-20261127-0026` produk kosong). Unggah ulang `27 Nov` ditolak dan riwayat tetap `2` baris. | ✅ |
| **E2E-15** | Data Transaksi Staf (`ST2-`) & rekonsiliasi 2 item | `/transaksi` hanya menampilkan **`28` baris `ST2-`**. `Bukan Anomali` (`ST2-20261127-0041`, `Rp 60.000`) → `OK`; `Tandai & Hapus` (`ST2-20261127-0038`, `Rp 1.410.000`) → terhapus (`28` baris, `2` anomali tersisa). | ✅ |
| **E2E-16** | Dashboard KPI & Ringkasan AI Staf nyata | KPI: **`Rp 826.000` / `13` trx / `45` qty / `2` anomali** — cocok persis dengan Rekapitulasi bersih 2 hari. AI (`21:56:53 WIB`): mencakup `26–27 November 2026`, `Rp826.000`, `13 transaksi`, menu terlaris **`Pure Local`**, dan saran stok. | ✅ |
| **E2E-17** | Rekapitulasi Staf: ekspor Harian `26 Nov` vs blokir multi-hari & Bulanan + logout | Harian `26 Nov` (`Rp 271.000` / `7` trx): PDF, Excel, dan CSV aktif & terunduh. Rentang `26–27 Nov` (`Rp 826.000` / `13` trx / `45` qty) dan `Bulanan`: tombol `Ekspor Laporan` **`disabled`**. Logout bersih ke `/login`. | ✅ |

### Alur 4 — Verifikasi Lintas Peran & Pembersihan (`E2E-18` – `E2E-19`)

| ID | Skenario | Hasil Aktual | Status |
|---|---|---|---|
| **E2E-18** | Cek Owner pasca-sesi Staf (AI isolation, agregasi `26–27 Nov`, `/transaksi`, `/audit-log`) | Ringkasan AI Owner tetap utuh (`1 Agu – 25 Nov`, `21:35:50 WIB`). Rekapitulasi Owner `26–27 Nov` (**`Rp 826.000` / `13` trx / `45` qty**) dan `/transaksi` (`ST2-` **`28` baris**) cocok persis dengan Staf. Seluruh **15** aktivitas `Staf Uji V2` tercatat berurutan di Log Aktivitas. | ✅ |
| **E2E-19** | Hapus akun `Staf Uji V2` (memiliki data operasional) & cek blokir login | **Berhasil dihapus** (tabel kembali hanya berisi `Faren (@elsa)`), dan login ulang `staf.v2@example.com` ditolak `"Akun belum terdaftar. Periksa kembali email Anda atau hubungi Owner."` | ✅ |

### Alur 5 — Validasi Berkas Negatif & Responsivitas Ponsel (`E2E-20`)

| ID | Skenario | Hasil Aktual | Status |
|---|---|---|---|
| **E2E-20** | Upload `uji_bukan_csv.csv`, `uji_kolom_kurang.csv`, unduh template, & navigasi ponsel `390 × 852 px` | Kedua berkas invalid ditolak (`Simpan & Proses Rekap` nonaktif); `template_transaksi_kasirq.csv` terunduh. Seluruh 7 halaman (`/dashboard`, `/unggah`, `/transaksi`, `/rekapitulasi`, `/audit-log`, `/pengaturan`, `/login`), drawer menu geser, drawer detail transaksi, dan modal muat bersih pada lebar `390 px` tanpa *horizontal overflow* halaman. | ✅ |

---

## 2. Daftar Temuan Tersisa & Perilaku Sesuai Desain

Tidak ada temuan fungsional maupun bug yang tersisa (**20/20 skenario lulus**).

### Perilaku yang Dikonfirmasi Sesuai Desain (*Expected*)
- **`E2E-03` — Banner rincian anomali Dashboard:** Rincian `duplikat 1 • data kosong 0 • total tidak cocok 1 • pola janggal (AI) 4` menghitung baris transaksi tersimpan, sedangkan total banner `7` juga mencakup `1` baris invalid pra-impor sesuai ekspektasi saat ini.
- **`E2E-05` — `/transaksi` *read-only*:** Aksi rekonsiliasi (`Bukan Anomali` & `Tandai & Hapus`) sengaja dipusatkan di modal `Perbaiki` pada halaman `/unggah`.
- **`E2E-07` — Filter dropdown Log Aktivitas:** Opsi `Hapus Akun` memang tidak dimasukkan ke dropdown `Jenis Aksi` (baris `Hapus Akun` tetap tampil lengkap di tabel & dapat dicari lewat kotak pencarian).
- **`E2E-13` — Baris invalid pra-impor di unggahan *single-date*:** Baris invalid `ST2-20261127-0026` ikut dicatat di daftar perbaikan unggahan `26 Nov` sesuai ekspektasi saat ini.

*(Catatan minor opsional di luar penilaian fungsional: staf belum memiliki menu ganti kata sandi sendiri, serta saat input tanggal `/rekapitulasi` diubah sangat cepat sesaat dapat tampil data rentang sebelumnya sebelum permintaan terakhir selesai.)*

---

## 3. Data Uji yang Tertinggal di Lingkungan *Deploy*

- **Database demo (`sunorange-caravan.vercel.app`):**
  - Unggahan Owner: `transaksi_uji_e2e.csv` (`514` transaksi, `67` anomali tersisa).
  - Unggahan Staf (yatim bersih setelah akun dihapus): `transaksi_uji_staf.csv` (`24–25 Nov`: `38` & `40` trx) dan `transaksi_uji_staf_v2.csv` (`26–27 Nov`: `9` & `6` trx).
  - Jejak aktivitas pengujian tercatat di `/audit-log`.
- **Sudah dibersihkan:**
  - Kedua akun staf sementara (`Staf Uji Utuh` dan `Staf Uji V2`) **telah dihapus**; tabel staf hanya berisi `Faren (@elsa)`.
  - Email, kata sandi, dan nama tampilan Owner tidak diubah.
- **Lokal:** Tidak ada perubahan kode sumber; laporan disimpan di `docs/hasil-uji-e2e-2026-12-19-v2.md`.
