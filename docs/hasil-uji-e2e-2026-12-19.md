# Hasil Uji End-to-End (Black-Box, Alur Utuh) — Sun Orange Caravan

**Tanggal uji:** 19 Desember 2026, ±19.31–19.56 WIB  
**Metode:** *Black-Box End-to-End* (alur pengguna utuh tanpa membaca atau memeriksa kode sumber aplikasi)  
**URL target:** `https://sunorange-caravan.vercel.app`  
**Lingkungan browser:** Browser webview terotomasi — Desktop `1280 × 800 px` & simulasi ponsel `390 × 852 px`

**Akun uji**
| Peran | Akun | Catatan |
|---|---|---|
| Owner | `owner@sunorangecaravan.id` | Akun uji utama dari pengguna |
| Staf sementara | `staf.utuh@example.com` (`@staf.utuh`) | Dibuat untuk menguji alur Staf utuh; **gagal dihapus** karena bug `A1`, saat ini disetel **`Nonaktif`** agar login terblokir |

**Berkas uji**
| Berkas | Isi | Kegunaan |
|---|---|---|
| `transaksi_uji_e2e.csv` | `10–23 Nov 2026`, prefiks `UJI-` (sudah diunggah di sesi baseline awal; `516` trx tersisa sebelum `E2E-02`) | Alur utuh Owner: rekonsiliasi, dampak Rekapitulasi, Ringkasan AI, ekspor, dan audit |
| `transaksi_uji_staf.csv` | `120` baris (subset `22–23 Nov` digeser ke `24–25 Nov 2026`, prefiks `STF-`) | Alur utuh Staf dengan data nyata: 2× unggah tanggal tunggal, deteksi AI `qty = 47`, invalid produk kosong, duplikat, rekonsiliasi, Ringkasan AI nyata, ekspor Harian vs blokir multi-hari, dan agregasi lintas peran |
| `uji_kolom_kurang.csv` | Header tanpa kolom `metode_bayar` (1 baris) | Uji validasi skema wajib |
| `uji_bukan_csv.csv` | Isi header PDF palsu (`%PDF-1.4`) berekstensi `.csv` | Uji validasi isi berkas |

---

## Ringkasan

| Metrik | Jumlah |
|---|---|
| **Total test case alur utuh** | **21** |
| ✅ Sesuai | **12** |
| ⚠️ Jalan, dengan catatan | **8** |
| ❌ Gagal (bug) | **1** |

**Validasi matematis lintas modul (berhasil cocok sampai rupiah & item terakhir):**
- **Dampak `Bukan Anomali` (`E2E-02`, `UJI-20261112-0040`, `Local Yakult`, `12 × Rp 15.000`):** Rekapitulasi `10–23 Nov` naik persis **`+Rp 180.000`**, **`+1 transaksi`**, **`+12 qty`**.
- **Dampak `Tandai & Hapus` (`E2E-03`, `UJI-20261112-0027`, tercatat `Rp 18.000`):** Dashboard & Data Transaksi turun **`-Rp 18.000`**, **`-1 transaksi`**, **`-1 qty`**, sedangkan Rekapitulasi bersih tetap tidak berubah (`Rp 23.416.000` / `461` trx / `1.134` qty).
- **Agregasi lintas peran Staf → Owner (`E2E-16` vs `E2E-18`, `24–25 Nov 2026`):** Rekapitulasi Owner dan Staf sama-sama menampilkan **`Rp 3.490.000`**, **`70 transaksi`**, **`175 qty`** (`QRIS 51,4%`, `Tunai 37,4%`, `Transfer 11,2%`), dan **`118` baris `STF-`** di `/transaksi`.
- **Total bersih Bulanan Owner (`E2E-21`):** `Agu–Okt (Rp 151.352.000 / 3.145 trx)` + `10–23 Nov (Rp 23.416.000 / 461 trx)` + `24–25 Nov (Rp 3.490.000 / 70 trx)` = **`Rp 178.258.000` / `3.676 transaksi` / `8.649 qty`** (identik dengan tampilan `/rekapitulasi` Bulanan).

**Temuan paling menonjol:**
1. **`A1` (🔴 Prioritas Tinggi):** Akun staf yang sudah memiliki data operasional (unggahan, transaksi, ringkasan AI, dan jejak audit) **gagal dihapus** dari UI dengan pesan `"Gagal menghapus akun staf."` (yang juga keliru memakai **ikon centang hijau**). Pada uji sebelumnya, akun staf kosong tanpa data (`Staf Uji Blackbox`) berhasil dihapus.
2. **`B1` (🟠):** **Dashboard KPI & Ringkasan Penjualan AI** masih ikut menghitung transaksi anomali (`Rp 256.915.000` / `4.062` trx vs Rekapitulasi bersih `Rp 178.258.000` / `3.676` trx; di Staf bahkan mengubah *menu terlaris* menjadi `Mango Sky Bowl` akibat 1 transaksi anomali `qty = 47`).
3. **`B3` (🟠):** Saat Staf mengunggah `transaksi_uji_staf.csv` dengan mode *Hanya Tanggal Tertentu* `2026-11-24`, baris invalid **`STF-20261125-0026`** (tanggal **`25 Nov`**, produk kosong) ikut muncul dan terhitung sebagai anomali di unggahan **`24 Nov`**.

---

## 1. Hasil Pengujian End-to-End (Alur Utuh)

### Alur 1 — Siklus Utuh Owner (`E2E-01` – `E2E-05`)

| ID | Skenario | Hasil yang Diharapkan (*Expected*) | Hasil Aktual | Status |
|---|---|---|---|---|
| **E2E-01** | Login Owner → catat *baseline* Dashboard, `/unggah`, `/transaksi`, dan `/rekapitulasi` (`10–23 Nov 2026`). | Login sukses; seluruh angka *baseline* konsisten sebagai acuan pembanding. | Login sukses. `/unggah`: `516` trx / `71` anomali. `/transaksi`: `6.003` baris / `384` perlu diperiksa. `/rekapitulasi` `10–23 Nov`: `Rp 23.236.000` / `460` trx / `1.122` qty. Namun **Dashboard KPI** (`Rp 251.645.000` / `3.985` trx / `11.944` qty / `380` anomali) ikut menghitung anomali, banner `71` ≠ rincian `46`, dan Ringkasan AI lama masih berhenti di `29 Okt 2026`. | ⚠️ temuan B1/B2 |
| **E2E-02** | Modal **Perbaiki** → **Bukan Anomali** pada 1 item `UJI-` tunggal (`UJI-20261112-0040`, `Local Yakult`, `12 × Rp 15.000 = Rp 180.000`, `QRIS`, skor AI `1.00`) → cek 4 halaman. | Anomali turun 1; status `/transaksi` → `OK`; **Rekapitulasi `10–23 Nov` naik tepat sebesar transaksi tersebut**. | `/unggah`: `71 → 70` anomali. `/transaksi`: `UJI-20261112-0040` berstatus `OK`, `Perlu diperiksa 384 → 383`. `/dashboard`: `Data Perlu Diperiksa 380 → 379`, banner `pola janggal (AI) 26 → 25`. `/rekapitulasi` `10–23 Nov`: `Rp 23.236.000 → Rp 23.416.000` (**`+Rp 180.000`**), `460 → 461` (**`+1`**), `1.122 → 1.134` (**`+12`**), `Local Yakult` #20 → #15 (`31 → 43`). | ✅ |
| **E2E-03** | Modal **Perbaiki** → **Tandai & Hapus** pada 1 item `UJI-` lain (`UJI-20261112-0027`, `Pure Sunkiss`, tercatat `Rp 18.000`, aturan *total tidak cocok*) → cek 4 halaman. | Baris terhapus dari `/transaksi`; transaksi & anomali turun 1; Rekapitulasi bersih tidak berubah. | `/unggah`: `516 → 515` trx, `70 → 69` anomali. `/transaksi`: `0 baris`, total `6.003 → 6.002`, `Perlu diperiksa 383 → 382`. `/dashboard`: `Rp 251.645.000 → Rp 251.627.000` (**`-Rp 18.000`**), `3.985 → 3.984`, `11.944 → 11.943`, `379 → 378`, `total tidak cocok 12 → 11`. `/rekapitulasi` `10–23 Nov`: tetap `Rp 23.416.000` / `461` trx / `1.134` qty. | ✅ |
| **E2E-04** | Dashboard Owner → klik **Perbarui** pada **Ringkasan Penjualan (Gemini AI)** pasca-unggah `10–23 Nov` & pasca-rekonsiliasi. | Toast berhasil; narasi AI Bahasa Indonesia + saran mencakup sampai **`23 November 2026`**. | Toast `"Ringkasan penjualan berhasil diperbarui oleh AI."` (`19:35:40 WIB`). Narasi mencakup **`1 Agustus – 23 November 2026`** + saran stok `Pure Local`. Namun angka yang diringkas ikut menghitung anomali (`Rp251.627.000`, `3.984 transaksi`, `378 data yang perlu diperiksa`). | ⚠️ temuan B1 |
| **E2E-05** | Rekapitulasi `10–23 Nov` → ekspor **PDF**, **Excel**, **CSV** → cek **Log Aktivitas** & **Lihat Diff**. | 3 berkas terunduh; seluruh aksi `Bukan Anomali`, `Tandai & Hapus`, dan 3 ekspor tercatat berurutan dengan JSON *diff*. | Ketiga berkas terunduh (`Laporan_Penjualan_...pdf`, `Rekap_Penjualan_...xlsx`, `Slip_Raw_POS_...csv`) dan 5 baris log tercatat berurutan lengkap dengan JSON *diff* (`is_anomaly: true → false`; `deleted: true, ditandai_anomali: true`). Catatan: toast CSV tidak terlihat & deskripsi log memakai `(Harian)` untuk rentang kustom. | ⚠️ temuan C3/C4 |

### Alur 2 — Siklus Hidup Akun Staf oleh Owner (`E2E-06` – `E2E-09`)

| ID | Skenario | Hasil yang Diharapkan (*Expected*) | Hasil Aktual | Status |
|---|---|---|---|---|
| **E2E-06** | `/pengaturan`: uji sandi lemah (`12345`), buat `Staf Uji Utuh` (`staf.utuh@example.com`, `StafUtuh123!`), lalu uji email duplikat. | Sandi lemah & duplikat ditolak jelas; akun valid tampil `Aktif`. | Akun valid tersimpan (`@staf.utuh`, `Aktif`) & duplikat ditolak `"Username atau email sudah digunakan."`. Namun sandi lemah `12345` hanya diblokir validasi bawaan browser tanpa pesan error kustom di DOM. | ⚠️ temuan C5 |
| **E2E-07** | Modal **Ganti Kata Sandi** pada `Staf Uji Utuh` → ganti ke `StafUtuh456!`. | Tidak *reload*; modal menutup bersih dengan toast sukses. | Tidak *reload*, modal menutup bersih, toast: `"Perubahan (kata sandi) berhasil disimpan. Notifikasi keamanan dikirim ke staf.utuh@example.com."` | ✅ |
| **E2E-08** | Ubah status `Staf Uji Utuh` → `Nonaktif` → logout Owner → coba login Staf (`StafUtuh456!`). | Login ditolak karena akun dinonaktifkan. | Toast ubah status sukses; login ditolak: `"Akun Anda sedang dinonaktifkan oleh Owner. Hubungi Owner untuk mengaktifkan kembali."` | ✅ |
| **E2E-09** | Owner login → aktifkan kembali `Staf Uji Utuh` → `Aktif` → logout Owner. | Status kembali `Aktif` dan tersimpan. | Toast sukses; tabel menampilkan `Staf Uji Utuh (@staf.utuh) | Staf | Aktif`; logout kembali ke `/login`. | ✅ |

### Alur 3 — Siklus Operasional Utuh Staf dengan Data Nyata (`E2E-10` – `E2E-17`)

| ID | Skenario | Hasil yang Diharapkan (*Expected*) | Hasil Aktual | Status |
|---|---|---|---|---|
| **E2E-10** | Uji salah sandi Staf & tab Owner → login valid (`StafUtuh456!`) → cek sidebar, akses `/audit-log` & `/pengaturan`, dan isolasi awal. | Error jelas; login sandi baru sukses; hanya 4 menu; rute terlarang dialihkan; angka/riwayat awal `0`. | Salah sandi & salah tab ditolak tepat; login sandi baru sukses; 4 menu tampil (`Log Aktivitas` & `Pengaturan` tersembunyi & dialihkan ke `/dashboard`); seluruh KPI/riwayat/`/transaksi` awal `0`. *(Catatan: tidak ada menu ubah sandi mandiri untuk Staf — temuan B6.)* | ✅ |
| **E2E-11** | Unggah `transaksi_uji_staf.csv` mode **Hanya Tanggal Tertentu** (`2026-11-24`). | Hanya membaca transaksi `24 Nov`, simpan berhasil, tampil di Riwayat Unggahan Staf. | Pratinjau akurat (`39` trx, `Rp 1.671.000`, `40` dilewati) & simpan berhasil (`"Berkas berhasil disimpan & rekap sedang diproses. (5 anomali ditandai)"`). **Catatan bug:** hitungan `5` anomali ikut menyertakan 1 baris invalid dari **`25 Nov`** (`STF-20261125-0026`, produk kosong). | ⚠️ temuan B3 |
| **E2E-12** | Unggah `transaksi_uji_staf.csv` mode **Hanya Tanggal Tertentu** (`2026-11-25`). | Diterima; `40` trx tersimpan; AI menangkap `qty = 47` & validasi menolak produk kosong. | Simpan berhasil (`40` trx, `7` anomali): AI menangkap `STF-20261125-0038` (`Mango Sky Bowl qty=47`, skor `1.00`) plus `STF-20261125-0041/0009/0040/0020/0022`, dan validasi menolak `STF-20261125-0026` (produk kosong, baris 104). | ✅ |
| **E2E-13** | Unggah ulang `transaksi_uji_staf.csv` untuk tanggal `2026-11-25`. | Ditolak sebagai duplikat; riwayat tetap 2 baris. | Ditolak: `"Berkas yang sama sudah pernah diunggah untuk pilihan tanggal ini."` Riwayat tetap `2 dari 2 berkas terproses`. | ✅ |
| **E2E-14** | `/transaksi` Staf (cek isolasi `STF-` & detail item) → modal **Perbaiki** (`24 Nov`): 1× **Bukan Anomali** & 1× **Tandai & Hapus**. | Hanya baris `STF-` tampil; rekonsiliasi memperbarui status & menghapus baris di `/unggah` dan `/transaksi`. | Awal: `119` baris `STF-`, `Perlu diperiksa (10)`. `Bukan Anomali` (`STF-20261124-0039`, `Mango Sky`, `Rp 25.000`) → `OK`; `Tandai & Hapus` (`STF-20261124-0018`, `Pure Local`, `Rp 13.000`) → toast hapus sukses & `0 baris`. Akhir: `24 Nov` `38` trx / `3` anomali; `/transaksi` `118` baris / `8` anomali. *(Catatan: baris invalid `25 Nov` ikut muncul di modal `24 Nov`, dan `/transaksi` tetap read-only.)* | ⚠️ temuan B3/B4 |
| **E2E-15** | Dashboard Staf nyata → klik **Perbarui** pada **Ringkasan Penjualan (Gemini AI)**. | KPI non-zero milik Staf; narasi AI Bahasa Indonesia untuk **`24–25 November 2026`** + saran praktis. | KPI: `Rp 5.288.000`, `78` trx, `239` qty, `8` anomali. AI (`19:46:16 WIB`): *"Selama 24–25 November 2026, total pendapatan mencapai Rp5.288.000 dari 78 transaksi, dengan Mango Sky Bowl sebagai menu terlaris..."* + saran stok & QRIS. Namun karena anomali `qty=47` ikut dihitung, total & menu terlaris berbeda dari Rekapitulasi bersih (`Rp 3.490.000`, `Jus Alpukat`). | ⚠️ temuan B1 |
| **E2E-16** | Rekapitulasi & Ekspor Staf: **Harian `2026-11-24`** (PDF/Excel/CSV) → rentang **`24–25 Nov`** & **Bulanan**. | Harian `24 Nov` ekspor aktif & terunduh; rentang >1 hari & Bulanan ekspor `disabled`. | `24 Nov`: `Rp 1.566.000` / `36` trx / `76` qty; ekspor PDF, Excel, dan CSV aktif & terunduh. `24–25 Nov` (`Rp 3.490.000` / `70` trx / `175` qty) dan `Bulanan`: tombol `Ekspor Laporan` **`disabled`**. | ✅ |
| **E2E-17** | Logout sesi Staf melalui modal konfirmasi. | Kembali bersih ke `/login`. | Modal `"Konfirmasi Keluar"` tampil; kembali ke `/login`. | ✅ |

### Alur 4 — Verifikasi Lintas Peran & Pembersihan di Sisi Owner (`E2E-18` – `E2E-20`)

| ID | Skenario | Hasil yang Diharapkan (*Expected*) | Hasil Aktual | Status |
|---|---|---|---|---|
| **E2E-18** | Login Owner → cek isolasi Ringkasan AI Owner, agregasi Rekapitulasi `24–25 Nov`, dan `/transaksi` (`STF-`). | Ringkasan AI Owner tidak tertimpa Staf; transaksi bersih `STF-` ikut teragregasi persis. | Ringkasan AI Owner tetap **`1 Agustus – 23 November 2026`** (`Rp251.627.000`, `19:35:40 WIB`). KPI Owner naik tepat `+Rp 5.288.000` / `+78` trx → `Rp 256.915.000` / `4.062` trx / `12.182` qty / `386` anomali. Rekapitulasi `24–25 Nov` cocok persis (`Rp 3.490.000` / `70` trx / `175` qty), dan `/transaksi` menampilkan **`118 baris` `STF-`**. | ✅ |
| **E2E-19** | Cek **Log Aktivitas** untuk seluruh rantai aktivitas Staf & Owner + **Lihat Diff**. | Seluruh aktivitas tercatat kronologis beserta JSON *diff*. | Seluruh **15 aktivitas** `Staf Uji Utuh` tercatat urut (`Buat Akun`, ubah sandi, nonaktif, gagal login, aktif, salah sandi/tab, login, 2× unggah `STF-`, 2× rekonsiliasi, 3× ekspor Harian) + JSON *diff* lengkap. Namun percobaan **unggah duplikat yang ditolak (`E2E-13`) tidak tercatat**. | ⚠️ temuan B5 |
| **E2E-20** | Hapus akun `Staf Uji Utuh` di `/pengaturan` → cek Log Aktivitas → coba login ulang. | Akun terhapus, tercatat di log, login ulang ditolak. | **GAGAL DIHAPUS (reproduksi konsisten saat uji ulang `19:57 WIB`):** klik `Ya, Hapus Akun` sempat berubah ke `Menghapus...` (~400 ms) lalu kembali ke `Ya, Hapus Akun`, modal tetap terbuka, dan muncul toast **`"Gagal menghapus akun staf."`** dengan ikon centang hijau (`check_circle`). Berlaku saat status `Aktif` maupun `Nonaktif`. Sebagai pengaman, akun dibiarkan **`Nonaktif`** sehingga login ulang terblokir `"Akun Anda sedang dinonaktifkan oleh Owner..."`. | ❌ temuan A1 |

### Alur 5 — Validasi Berkas Negatif & Responsivitas Ponsel (`E2E-21`)

| ID | Skenario | Hasil yang Diharapkan (*Expected*) | Hasil Aktual | Status |
|---|---|---|---|---|
| **E2E-21** | Owner: unggah `uji_bukan_csv.csv`, `uji_kolom_kurang.csv`, unduh template → perjalanan ponsel `390 × 852 px` di 7 halaman + drawer/modal. | Berkas invalid ditolak spesifik; template terunduh; semua halaman `390 px` bebas overflow halaman & terbaca utuh. | Kedua berkas invalid ditolak (`Simpan & Proses Rekap` `disabled`); `template_transaksi_kasirq.csv` terunduh. Seluruh 7 halaman (`/dashboard`, `/unggah`, `/transaksi`, `/rekapitulasi`, `/audit-log`, `/pengaturan`, `/login`), drawer hamburger, detail transaksi, dan modal muat rapi pada `390 / 390 / 390 px` tanpa overflow halaman. | ✅ |

---

## 2. Daftar Temuan

*(Seluruh temuan dan saran ditulis murni dari perilaku yang teramati secara black-box.)*

### 🔴 A. Prioritas tinggi
| No | Halaman / Bagian | Temuan | Saran |
|---|---|---|---|
| **A1** | Pengaturan (`/pengaturan`) — Hapus Akun Staf | Akun staf yang **sudah memiliki riwayat operasional** (`Staf Uji Utuh`: 2 unggahan, 78 transaksi, 1 ringkasan AI, 15 log aktivitas) **gagal dihapus** lewat tombol `Ya, Hapus Akun` baik saat status `Aktif` maupun `Nonaktif` (reproduksi konsisten pada uji ulang **`19 Des 2026, 19:57 WIB`**: tombol sempat `Menghapus...` ~400 ms lalu kembali, modal tetap terbuka, toast `"Gagal menghapus akun staf."`, tanpa detail error tambahan di UI/konsol). Sebaliknya, akun staf tanpa data (`Staf Uji Blackbox` pada uji sebelumnya) berhasil dihapus. | Tangani penghapusan akun yang sudah memiliki data dengan mekanisme yang aman (misalnya pertahankan jejak riwayat unggahan/transaksi/audit atau ubah tombol menjadi *Nonaktifkan / Arsipkan* dengan pesan yang menjelaskan alasannya kepada Owner). |

### 🟠 B. Prioritas sedang
| No | Halaman / Bagian | Temuan | Saran |
|---|---|---|---|
| **B1** | Dashboard KPI & Ringkasan AI | Angka KPI Dashboard (`Rp 256.915.000` / `4.062` trx) dan narasi Ringkasan AI Gemini masih ikut menghitung transaksi berstatus *perlu diperiksa*, berbeda dari **Rekapitulasi Penjualan** (`Rp 178.258.000` / `3.676` trx). Pada Staf, 1 transaksi anomali `qty = 47` (`Mango Sky Bowl`) bahkan mengubah *menu terlaris* di Ringkasan AI menjadi `Mango Sky Bowl` (di Rekapitulasi bersih: `Jus Alpukat`). | Kecualikan transaksi anomali dari KPI Dashboard dan agregat yang dikirim ke Ringkasan AI (atau beri label eksplisit *total kotor sebelum rekonsiliasi* jika memang disengaja). |
| **B2** | Dashboard Owner (Banner Anomali) | Total anomali pada banner tidak sama dengan penjumlahan rincian kategori (`70` vs `8+0+12+25 = 45`; `69` vs `8+0+11+25 = 44`; `7` vs `1+0+1+2 = 4`). | Samakan dasar perhitungan antara angka banner, kartu KPI, dan rincian per kategori, serta tampilkan baris terpisah untuk baris *ditolak saat validasi*. |
| **B3** | Unggah Transaksi (Mode Tanggal Tunggal) | Saat Staf mengunggah `transaksi_uji_staf.csv` dengan mode **Hanya Tanggal Tertentu `2026-11-24`**, baris invalid **`STF-20261125-0026`** (tanggal **`25 Nov`**, produk kosong) ikut dihitung dan muncul pada daftar perbaikan **`24 Nov`** (`5` anomali alih-alih `4`). | Pastikan penyaringan tanggal juga diterapkan pada daftar baris invalid hasil validasi sehingga tidak bocor ke tanggal lain. |
| **B4** | Data Transaksi (`/transaksi`) | Halaman `/transaksi` dan drawer `Detail transaksi` masih bersifat *read-only* — tidak ada tombol `Perbaiki` / `Bukan Anomali` / `Tandai & Hapus` (aksi hanya tersedia lewat modal di `/unggah`). | Tambahkan tombol aksi rekonsiliasi langsung dari baris/drawer item *perlu diperiksa* di `/transaksi`. |
| **B5** | Log Aktivitas (`/audit-log`) | Percobaan **unggah duplikat yang ditolak** (`E2E-13`), login email tidak terdaftar, *logout*, dan pembuatan Ringkasan AI belum tercatat di Log Aktivitas. | Lengkapi pencatatan aktivitas tersebut agar jejak audit mencakup aksi yang gagal/ditolak maupun aktivitas AI. |
| **B6** | Peran Staf | Tidak tersedia menu/halaman profil bagi **Staf** untuk mengganti kata sandi sendiri secara mandiri. | Tambahkan dialog atau menu *Ganti Kata Sandi* sederhana untuk pengguna Staf. |

### 🟡 C. Prioritas rendah
| No | Halaman / Bagian | Temuan | Saran |
|---|---|---|---|
| **C1** | Pengaturan (`/pengaturan`) | Toast error `"Gagal menghapus akun staf."` tampil menggunakan **ikon `check_circle` hijau** pada *pill* biru gelap (*success style*) alih-alih gaya error. | Gunakan gaya/ikon error merah agar tidak menyesatkan pengguna. |
| **C2** | Modal `Perbaiki` (`/unggah`) | Toast konfirmasi rekonsiliasi tidak tampil konsisten (muncul pada `STF-20261124-0018`, namun tidak terlihat pada `UJI-20261112-0040`, `UJI-20261112-0027`, dan `STF-20261124-0039`). | Pastikan toast konfirmasi selalu ditampilkan setiap kali aksi `Bukan Anomali` atau `Tandai & Hapus` berhasil. |
| **C3** | Rekapitulasi (`/rekapitulasi`) | Toast konfirmasi unduhan **Excel** dan **CSV** tidak selalu tertangkap konsisten seperti toast PDF (`"Berkas PDF berhasil diunduh."`). | Seragamkan durasi dan pemicu toast sukses untuk PDF, Excel, dan CSV. |
| **C4** | Log Aktivitas (`/audit-log`) | Deskripsi catatan `Ekspor Laporan` mengikuti tombol preset aktif (misal `(Harian)`) meskipun pengguna mengekspor rentang tanggal kustom (`10–23 Nov 2026`). | Tampilkan label `"Kustom"` atau hanya rentang tanggal aktual ketika bukan preset standar. |
| **C5** | Pengaturan (`/pengaturan`) | Validasi kata sandi lemah (`12345`) saat menambah staf diblokir oleh validasi bawaan browser tanpa pesan error kustom yang menjelaskan syarat sandi di layar. | Tampilkan pesan *inline* eksplisit (mis. *"Minimal 8 karakter kombinasi huruf dan angka."*). |

### 🎨 D. Saran tampilan (UI/UX)
| No | Halaman | Saran |
|---|---|---|
| **D1** | Data Transaksi & Unggah | Panel `Detail transaksi` di desktop menutupi dropdown `Status` dan tombol `Reset filter`; lebar tombol `Perbaiki (N)` berubah mengikuti jumlah digit; dropdown status di `/unggah` menampilkan panah ganda. |
| **D2** | Ponsel (`390 px`) — Log Aktivitas & Pengaturan | Tabel `/audit-log` (`1.234 px`) & `/pengaturan` (`651 px`) membutuhkan *scroll* horizontal di dalam pembungkusnya, dan *padding* samping `/pengaturan` (`32 px`) lebih lebar daripada halaman lain (`24 px`). |
| **D3** | Pengaturan | Tombol `Ganti Kata Sandi` pada tabel staf terlipat menjadi 2 baris, dan kartu profil Owner memotong nama/email panjang dengan elipsis (`...`). |
| **D4** | Panduan Rekap | Tombol `Panduan Rekap` di semua halaman membuka judul `"Panduan Singkat Unggah Transaksi"`; sebaiknya isi disesuaikan per halaman aktif. |

---

## 3. Yang Belum Diuji

| Bagian | Alasan |
|---|---|
| Inspeksi isi berkas hasil unduhan (`template_transaksi_kasirq.csv`, PDF, Excel, CSV) | Webview mengonfirmasi unduhan terpicu dengan nama berkas tepat, namun tidak mengekspos *path* berkas lokal untuk dibaca isinya secara otomatis. Perlu pengecekan manual isi template, format angka Excel, dan tata letak PDF. |
| Unggah berkas `.xlsx` dan `.db` (backup KasirQ) | Belum tersedia berkas uji `.xlsx` dan `.db` pada rangkaian ini. |
| Pengiriman email nyata (SMTP reset sandi & notifikasi keamanan staf) | Pengujian tidak memicu email reset Owner dan memakai domain dummy `@example.com`. |
| Uji *fallback* saat layanan AI/Gemini mati | Tidak dapat dikondisikan dari pengujian *black-box* murni (memerlukan perubahan server/env). |

---

## 4. Data Uji yang Tertinggal di Lingkungan *Deploy*

- **Database demo (`sunorange-caravan.vercel.app`):**
  - Unggahan Owner: `transaksi_uji_e2e.csv` (`515` transaksi, `69` anomali tersisa setelah rekonsiliasi `E2E-02` & `E2E-03`).
  - Unggahan Staf (`STF-`): 2 berkas `transaksi_uji_staf.csv` (`24 Nov`: `38` trx / `3` anomali; `25 Nov`: `40` trx / `7` anomali).
  - Akun staf sementara **`Staf Uji Utuh` (`staf.utuh@example.com`, `@staf.utuh`)** masih ada di database dalam status **`Nonaktif`** (login terblokir) karena **bug `A1`** mencegah penghapusan akun staf yang memiliki data.
  - Jejak aktivitas pengujian tercatat di `/audit-log` (`83` total catatan pada akhir `E2E-21`), dan *timestamp* Ringkasan AI Owner terakhir diperbarui `19 Des 2026, 19:35:40 WIB`.
- **Akun Owner:** Email, kata sandi, dan nama tampilan (`Owner Sun Orange Caravan`) **tidak berubah**.
- **Lokal:** Tidak ada perubahan pada kode sumber aplikasi; laporan tersimpan di `docs/hasil-uji-e2e-2026-12-19.md`.
