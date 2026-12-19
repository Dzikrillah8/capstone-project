# Hasil Uji End-to-End — Sun Orange Caravan

**Tanggal uji:** 14 Desember 2026, 21.29–21.50 WIB
**Penguji:** Nadilah (AI Engineer), dijalankan di Chrome lokal
**Branch / commit:** `feature/ai-service` @ `5ae548c` = `develop` @ `fa56870` (update Faren 14 Des) + fitur saran ringkasan AI
**Lingkungan lokal:** Windows, Node 24, PostgreSQL (bawaan Odoo), backend `localhost:5000`, frontend `localhost:5173`, ai-service `127.0.0.1:8000` (`/health` → `random_forest`), Gemini `gemini-3.5-flash-lite`

**Akun uji**
| Peran | Akun | Catatan |
|---|---|---|
| Owner | `owner@sunorangecaravan.id` / `@owner.caravan` | Akun bawaan `seed:owner` |
| Staf | `staf.uji@example.test` / `@staf.uji` | Dibuat 12 Des untuk pengujian |
| Staf sementara | `staf.hapus@example.test` | Dibuat lalu dihapus dalam uji ini |

**Berkas uji** (dibuat dari data DS `transaksi_clean_labeled.csv`, invoice diganti supaya tidak bentrok dengan data lama)
| Berkas | Isi | Kegunaan |
|---|---|---|
| `transaksi_uji_e2e.csv` | Data 1–14 Sep digeser ke 10–23 Nov, invoice `UJI-` (807 baris, 527 invoice) | Uji upload owner + cocokkan hasil AI dengan kunci jawaban |
| `transaksi_uji_staf.csv` | Data 15–17 Sep digeser ke 24–26 Nov, invoice `STF-` (167 baris) | Uji upload staf |
| `uji_satu_tanggal.csv` | 1–2 Des, invoice `SGL-` | Uji mode "Hanya Tanggal Tertentu" |
| `uji_kolom_kurang.csv` | Tanpa kolom `metode_bayar` | Uji validasi skema |
| `uji_bukan_csv.csv` | Isi PDF dengan ekstensi `.csv` | Uji validasi isi berkas |

---

## Ringkasan

| | Jumlah |
|---|---|
| Skenario diuji | 84 |
| ✅ Sesuai | 59 |
| ⚠️ Jalan, dengan catatan | 5 |
| ❌ Gagal / belum ada | 20 |

Skenario yang gagal atau bercatatan berasal dari 19 temuan (A1–A5, B1–B8, C1–C6); beberapa temuan muncul di lebih dari satu halaman.

**Hasil AI (bagian AE)**
| Upload | Anomali di kunci DS | Terdeteksi benar | Terlewat | Salah tandai |
|---|---|---|---|---|
| Owner (`transaksi_uji_e2e.csv`) | 37 (harga 13, qty 13, duplikat 11) | 37 | 0 | 1 (`duplikat_mirip`, skor 0,79) |
| Staf (`transaksi_uji_staf.csv`) | 7 (harga 1, qty 3, duplikat 3) | 7 | 0 | 0 |

Ringkasan Gemini keluar dengan format Indonesia dan kalimat saran (contoh: *"Ke depannya, pastikan stok bahan Pure Local selalu cukup karena paling banyak dipesan."*).

---

## Status checklist Tech Stack ASAH (A26-CS024)

Dicocokkan dengan worksheet *Asah 2026 Worksheet Capstone – A26-CS024 – Tech Stack* berdasarkan hasil uji ini dan isi repo. Kolom Data Science hanya diisi untuk item yang tersentuh pengujian.

**Ringkasan:** dari 6 item Main Quest Full-Stack dan 7 item Main Quest Gen AI, yang belum terpenuhi adalah **akses online (deploy) di kedua kolom** dan **tampilan HP** di Full-Stack.

### Main Quest (wajib)

| Kolom | Item | Status | Keterangan |
|---|---|---|---|
| Full-Stack | Menyelesaikan satu masalah UMKM yang jelas untuk pengguna yang spesifik | ✅ | Rekap transaksi POS + deteksi anomali untuk pemilik Sun Orange Caravan |
| Full-Stack | Minimal 2 fitur utama | ✅ | Unggah & rekap transaksi, deteksi anomali AI, ringkasan Gemini, laporan |
| Full-Stack | Hasil sesuai aksi/input pengguna | ✅ | Upload, filter, laporan per periode berjalan |
| Full-Stack | Tanda jelas saat aksi berhasil, gagal, atau diproses | ⚠️ | Sebagian besar ada; A2 (ganti kata sandi tanpa pesan) dan A4 (logout saat salah kata sandi lama) |
| Full-Stack | Mudah digunakan UMKM dengan panduan yang jelas | ⚠️ | A1 (Data Transaksi kosong), A3 (template salah kolom), C3 (panduan tidak muncul di 2 halaman) |
| Full-Stack | Dapat diakses publik secara online lewat browser, termasuk di ponsel | ❌ | Belum di-deploy; tampilan HP belum responsif (A5) |
| Gen AI | Menjelaskan masalah yang diselesaikan model di README | ✅ | README ai-service |
| Gen AI | Model AI sesuai data dari tim DS | ✅ | Random Forest dari `transaksi_clean_labeled.csv` |
| Gen AI | Preprocessing data sebelum dipakai model | ✅ | `build_features()` (4 fitur) |
| Gen AI | Mencantumkan sumber data dan library di README | ✅ | README ai-service |
| Gen AI | Fitur generatif AI dengan API proprietary | ✅ | Ringkasan penjualan Gemini + saran |
| Gen AI | Membandingkan minimal 2 model + alasan pemilihan di README | ✅ | RF vs KNN (+ 6 model awal) |
| Gen AI | REST API FastAPI yang dapat diakses **online** oleh backend | ❌ | API berjalan dan lolos uji E2E, tetapi masih lokal; tinggal deploy (Render) |

### Side Quest (opsional, nilai tambah)

**Full-Stack**

| Item | Status | Keterangan |
|---|---|---|
| Front-end dan back-end terpisah, terhubung lewat networking call | ✅ | React ↔ Express |
| Front-end memakai module bundler | ✅ | Vite |
| Back-end Express dengan URL `/api/v1/resource` | ✅ | Semua route di `/api/v1` |
| CSS framework & UI component modern | ✅ | Tailwind |
| Networking call memakai Axios | ✅ | `services/api.js` |
| Data tersimpan persisten | ✅ | PostgreSQL |
| Layanan Gen AI diakses lewat backend | ✅ | Frontend → backend → ai-service → Gemini |
| Hasil tim DS tampil pada fitur yang relevan | ❓ | Belum terlihat di aplikasi; konfirmasi ke DS |
| Riwayat hasil Gen AI tersimpan di database | ⚠️ | Tersimpan di `ai_summaries`, tetapi tampilan hanya ringkasan terakhir (B2) |
| Backend memvalidasi data dengan schema validation (Joi) | ⚠️ | Joi dipakai; validasi upload belum mengecek total struk & baris dobel (B7) |
| Menangani kegagalan aplikasi & layanan AI dengan pesan jelas | ⚠️ | Fallback Gemini berjalan; A2 dan A4 masih ada |
| Mockup dibuat sebelum pengembangan | ❓ | Tidak bisa dicek dari uji ini; konfirmasi ke FS |
| Antarmuka responsif dengan keputusan desain jelas | ❌ | A5 |
| Riwayat kode dikelola dengan Git & GitHub | ✅ | Repo `Dzikrillah8/capstone-project` |
| Kontrak API disepakati dengan tim Gen AI & DS | ✅ | Kontrak `/detect-anomaly` dan `/summary` |
| Deploy ke layanan gratis/free tier | ❌ | Belum di-deploy |

**Gen AI**

| Item | Status | Keterangan |
|---|---|---|
| Memeriksa & menangani ketidakseimbangan kelas, dijelaskan di README | ✅ | `class_weight='balanced'` + perbandingan |
| Teknik peningkatan kinerja model (mis. hyperparameter) di README | ✅ | GridSearch, ablation fitur, scaler |
| Uji model dengan data uji yang disisihkan + metrik sesuai | ✅ | F1, F1-macro; uji E2E 44/44 |
| Model tambahan (mis. sentimen ulasan) | ❌ | Belum dikerjakan |
| Sistem RAG (generation + embedding + vector DB) | ❌ | Belum dikerjakan |
| Model sebagai klasifikasi intent (min. 4 intent) | ❌ | Belum dikerjakan |
| Prompt terstruktur (template, few-shot) | ✅ | Format Indonesia + 2 contoh few-shot + saran berbasis aturan |
| Chatbot menolak pertanyaan di luar konteks (uji 10 pertanyaan) | ❌ | Belum ada chatbot |
| SLM/LLM open-source yang di-host lokal | ❌ | Belum dikerjakan |
| Kontrak API dengan tim Full-stack sebelum pengembangan | ✅ | Disepakati sebelum integrasi |
| Menangani input tidak valid & kegagalan/kuota API generatif | ✅ | 400 untuk input salah, 503 saat Gemini gagal, backend menampilkan kalimat cadangan |
| Integrasi ke kanal UMKM (Telegram/WhatsApp) | ❌ | Belum dikerjakan |
| Dokumentasi API yang bisa dicoba (Swagger/OpenAPI) | ✅ | `/docs` FastAPI |

**Data Science (yang tersentuh pengujian)**

| Item | Status | Keterangan |
|---|---|---|
| Memeriksa ketepatan data dan hasil analisis sebelum dipakai | ⚠️ | Anomali `total_tidak_sesuai` dan `duplikat_persis` dari data DS lolos ke laporan aplikasi (B7); perlu dikoordinasikan DS + FS |
| Menyediakan data/hasil analisis yang bisa dipakai tim lain + cara pakainya | ✅ | Data berlabel, `menu_master.csv`, `ringkasan_acuan.json` dipakai untuk validasi model dan laporan |

### Prioritas untuk menutup checklist
1. Deploy ai-service ke Render (menutup Main Quest Gen AI).
2. FS deploy frontend, backend, dan database, lalu perbaiki A5 agar tampil baik di HP (menutup Main Quest Full-Stack).
3. FS membereskan A1–A4 (item "tanda jelas" dan "mudah digunakan").
4. Side quest Gen AI yang paling realistis: ringkasan otomatis ke Telegram.

---

## 1. Hasil uji Owner

### 1.1 Login & sesi
| Skenario | Hasil | Status |
|---|---|---|
| Form kosong | Muncul "Email wajib diisi." | ✅ |
| Akun tidak terdaftar | "Akun belum terdaftar…" | ✅ |
| Akun owner di tab Staf | "Akun ini terdaftar sebagai Owner. Silakan pindah ke tab Owner" | ✅ |
| Login dengan email | Masuk ke Dashboard | ✅ |
| Login dengan username `@owner.caravan` | Masuk ke Dashboard | ✅ |
| Tombol "Lupa PIN / Sandi?" | Toast "Hubungi Owner untuk reset Kata Sandi." | ✅ |
| Tombol "Bantuan Admin Operasional" | Toast berisi nomor WhatsApp contoh (`+62-811-9988-SUN`) | ⚠️ masih placeholder |
| Keluar + konfirmasi | Kembali ke halaman login | ✅ |

### 1.2 Dashboard
| Skenario | Hasil | Status |
|---|---|---|
| KPI (pendapatan, transaksi, qty, data perlu diperiksa) | Tampil | ⚠️ ikut menghitung transaksi anomali (lihat temuan B1) |
| Perbarui ringkasan AI | Berhasil, ada saran. Percobaan pertama Gemini sempat gagal sesaat, backend menampilkan peringatan + kalimat cadangan, percobaan kedua berhasil | ✅ |
| Ringkasan yang tampil setelah login | Menampilkan ringkasan terakhir yang dibuat **staf** (periode 24–26 Nov), padahal KPI owner mencakup semua data | ❌ temuan B2 |
| Banner "perlu diperiksa" | Rincian tidak konsisten dengan jumlah total | ❌ temuan B3 |
| Tombol Unggah Transaksi / Lihat Rekapitulasi / Lihat semua riwayat | Pindah ke halaman yang benar | ✅ |
| Tombol Cek Data Perlu Diperiksa / Periksa sekarang / Lihat daftar | Ke `/transaksi` → halaman putih kosong | ❌ temuan A1 |
| Panduan Rekap | Modal panduan muncul | ✅ |
| Lonceng notifikasi | Tidak terjadi apa-apa | ❌ temuan C2 |

### 1.3 Unggah transaksi
| Skenario | Hasil | Status |
|---|---|---|
| Upload CSV valid, mode "Semua Data" | 517 transaksi tersimpan, 15 baris ditolak validasi, 38 ditandai AI | ✅ |
| Isi berkas bukan CSV | "Berkas tidak berisi data transaksi." | ✅ |
| Kolom wajib kurang | "Kolom wajib tidak ditemukan: metode_bayar." | ✅ |
| Upload ulang berkas yang sama | "Berkas yang sama sudah pernah diunggah untuk pilihan tanggal ini." | ✅ |
| Mode "Hanya Tanggal Tertentu" (1 Des) | Hanya transaksi 1 Des diproses (31), transaksi 2 Des dilewati | ✅ |
| Panel Verifikasi Skema POS | Jumlah, total nilai, metode bayar, periode tampil | ✅ |
| Riwayat: cari nama berkas | Berfungsi | ✅ |
| Riwayat: filter tanggal | 12 Des → hanya `transaksi_clean.csv` | ✅ |
| Riwayat: filter status | "Anomali Ditemukan" → 4 berkas; "Sukses Diimpor" → kosong | ✅ |
| Riwayat: Muat ulang | Berfungsi | ✅ |
| Tombol "Perbaiki (53)" | Membuka daftar 38 transaksi yang ditandai AI (baris yang ditolak validasi tidak ikut). Hanya bisa dilihat, belum ada aksi perbaikan | ⚠️ |
| Tombol "Rekonsiliasi ulang" | Hanya menampilkan toast, tidak memproses apa pun | ❌ temuan C1 |
| Unduh Template Spreadsheet | Berkas terunduh, tetapi kolomnya format lama | ❌ temuan A3 |
| Panduan Rekap | Muncul panduan khusus halaman unggah | ✅ |

### 1.4 Laporan / Rekapitulasi
| Skenario | Hasil | Status |
|---|---|---|
| Harian / Mingguan / Bulanan | Periode berubah sesuai (8–14 Des, 1–14 Des) | ✅ |
| Rentang tanggal 10–23 Nov | Rp24.595.500 dari 479 transaksi (acuan DS: Rp24.421.000 dari 485, selisih < 1%) | ✅ |
| Grafik, rekap per produk, per metode bayar | Tampil | ✅ |
| Hanya transaksi aman yang dihitung | Sesuai keterangan halaman | ✅ |
| Ekspor PDF | Terunduh (`Laporan_Penjualan_2026-11-01_sd_2026-11-30.pdf`), tetapi isinya hanya teks: tanpa tabel, grafik, kop, maupun ringkasan AI | ⚠️ temuan B8 |
| Ekspor Excel | Terunduh (2 sheet: Rekap Produk, Metode Bayar), tetapi kolom angka tersimpan sebagai teks | ⚠️ temuan C6 |
| Ekspor CSV ("Slip Raw POS") | Terunduh, 891 baris item dari 589 struk, transaksi yang ditandai AI sudah dikecualikan | ✅ |
| Kebersihan data di laporan | 14 struk dengan total ≠ jumlah subtotal dan 10 baris item dobel persis ikut dihitung | ❌ temuan B7 |
| Panduan Rekap | Muncul | ✅ |

### 1.5 Log Audit
| Skenario | Hasil | Status |
|---|---|---|
| Kartu ringkasan (aktivitas, login berhasil/gagal, perubahan) | Tampil | ✅ |
| Filter jenis aksi (Unggah Data POS) | 4 catatan | ✅ |
| Filter modul (Manajemen User) | Berfungsi | ✅ |
| Pencarian ("Staf Uji") | 4 catatan | ✅ |
| Filter tanggal (12 Des) | 6 catatan, sesuai | ✅ |
| Lihat Diff | Modal data sebelum/sesudah + user agent | ✅ |
| Muat Ulang Log | Berfungsi | ✅ |
| Pencatatan login gagal | Hanya tercatat untuk salah tab peran; salah kata sandi & akun tidak terdaftar **tidak tercatat** | ❌ temuan B4 |
| Pencatatan ekspor laporan | 3 ekspor tidak tercatat, padahal ada filter "Ekspor Laporan" | ❌ temuan B4 |
| Panduan Rekap | Tidak muncul | ❌ temuan C3 |

### 1.6 Pengaturan
| Skenario | Hasil | Status |
|---|---|---|
| Tambah staf: kata sandi lemah | "Kata sandi awal harus minimal 8 karakter kombinasi huruf dan angka." | ✅ |
| Tambah staf: email sudah dipakai | "Username atau email sudah digunakan." | ✅ |
| Tambah staf valid | Akun muncul di tabel, tercatat `CREATE_USER` | ✅ |
| Cari staf | Berfungsi | ✅ |
| Edit staf (nama + status Nonaktif) | Tersimpan, tercatat `UPDATE_USER` | ✅ |
| Login dengan akun nonaktif | "Akun Anda sedang dinonaktifkan oleh Owner…" | ✅ |
| Ganti kata sandi staf lewat modal | Halaman reload, **tidak tersimpan**, pesan error tidak muncul | ❌ temuan A2 |
| Ganti kata sandi staf lewat API langsung | 200, tersimpan | ✅ (backend benar) |
| Hapus staf + konfirmasi | Akun hilang dari tabel, tercatat `DELETE_USER` | ✅ |
| Ubah nama owner | Tersimpan, header ikut berubah (sudah dikembalikan) | ✅ |
| Ubah email owner dengan format salah | Diblok validasi browser | ✅ |
| Ganti kata sandi owner dengan kata sandi lama salah | Owner langsung **ter-logout** (kata sandi tidak berubah) | ❌ temuan A4 |
| Panduan Rekap | Tidak muncul | ❌ temuan C3 |

### 1.7 Data Transaksi
| Skenario | Hasil | Status |
|---|---|---|
| Buka menu Data Transaksi | Halaman putih kosong, rute `/transaksi` belum ada di `develop` | ❌ temuan A1 |

### 1.8 Tampilan HP (lebar 390–393 px)
Dicek dengan bingkai selebar 390 px dan mode perangkat Chrome DevTools (iPhone 16, 393 × 852).

| Skenario | Hasil | Status |
|---|---|---|
| Halaman Login | Kartu login tampil utuh di tengah | ✅ |
| Dashboard | Sidebar 240 px tetap terbuka; konten terjepit dan terpotong; lebar halaman 493 px (bisa digeser ke samping) | ❌ temuan A5 |
| Unggah Transaksi | Sama, lebar halaman 512 px; teks pecah per kata | ❌ temuan A5 |
| Laporan | Sama, lebar halaman 526 px; kartu KPI dan filter terpotong | ❌ temuan A5 |

---

## 2. Hasil uji Staf

| Skenario | Hasil | Status |
|---|---|---|
| Salah kata sandi | "Kata sandi salah…" | ✅ |
| Akun staf di tab Owner | "Akun ini terdaftar sebagai Staf…" | ✅ |
| Login dengan email dan username `@staf.uji` | Berhasil | ✅ |
| Menu sidebar | Hanya Dashboard, Unggah Transaksi, Data Transaksi, Laporan | ✅ |
| Buka `/audit-log` atau `/pengaturan` lewat URL | Dialihkan ke Dashboard | ✅ |
| API Log Audit / daftar user / tambah user | Ditolak 403 | ✅ |
| API ubah akun owner | Ditolak 403 | ✅ |
| Dashboard sebelum upload | Semua 0 (staf hanya melihat upload miliknya) | ✅ sesuai desain |
| Upload CSV | 117 transaksi, AI 7/7 benar | ✅ |
| Ringkasan AI | Keluar dengan saran stok Sunkiss Honey | ✅ |
| Riwayat upload | Hanya berkas milik staf | ✅ |
| Laporan Nov | Hanya data staf (Rp4.954.000, 110 transaksi) | ✅ |
| Ekspor CSV | 200, hanya berisi invoice `STF-` | ✅ |
| Membuka transaksi dari upload milik owner lewat API (pakai ID upload) | **200, data terbuka** | ❌ temuan B5 |
| Ganti kata sandi sendiri | Tidak ada menu di tampilan (Pengaturan disembunyikan) | ❌ temuan B6 |
| Data Transaksi | Halaman kosong | ❌ temuan A1 |
| Keluar | Berhasil | ✅ |

---

## 3. Daftar temuan

### 🔴 A. Prioritas tinggi
| No | Temuan | Lokasi | Saran |
|---|---|---|---|
| A1 | Halaman Data Transaksi belum ada di `develop`; 4 tombol di dashboard dan menu sidebar mengarah ke layar kosong | `frontend/src/App.jsx` (tidak ada rute `/transaksi`) | Merge branch `add-feature` milik Lili, lalu tambahkan rute *catch-all* agar rute tak dikenal tidak tampil kosong |
| A2 | Modal "Ganti Kata Sandi" staf me-*reload* halaman saat tombol simpan diklik. Perubahan tidak tersimpan dan pesan error tidak muncul | `settingsPage.jsx` → `handlePasswordSubmit` tidak memanggil `e.preventDefault()` | Tambahkan `e.preventDefault();` di baris pertama fungsi |
| A3 | Template yang diunduh memakai kolom lama `no_struk, tanggal, jam, kasir, shift, menu, qty, harga, metode_bayar, status`, sedangkan backend mewajibkan `invoice, tanggal, produk, harga, qty, total, metode_bayar`. Template yang diisi pasti ditolak | `unggahPage.jsx` → `handleDownloadTemplate` | Samakan header dan baris contoh dengan `REQUIRED_COLUMNS` |
| A4 | Salah memasukkan kata sandi lama di profil owner membuat owner ter-logout | `services/api.js`: semua respons 401 dianggap sesi habis; backend membalas 401 untuk `WRONG_PASSWORD` | Ubah status salah kata sandi lama menjadi 400/422 di backend, atau abaikan 401 dari endpoint `/users/:id/password` di interceptor |
| A5 | Tampilan belum responsif di HP: sidebar selebar 240 px selalu tampil, tidak ada tombol menu, konten terjepit dan halaman melebar 493–526 px sehingga bisa digeser ke samping. Ini membuat item Main Quest Full-Stack "dapat diakses … termasuk di ponsel" belum terpenuhi | Pembungkus konten memakai `flex-1 pl-60 …` di semua ukuran layar; sidebar tidak disembunyikan | Ubah `pl-60` menjadi `pl-0 lg:pl-60`; beri sidebar `hidden lg:flex` + tombol ☰ di navbar untuk menu geser; pastikan grid kartu `grid-cols-1` di HP dan tabel dibungkus `overflow-x-auto` |

### 🟠 B. Prioritas sedang
| No | Temuan | Saran |
|---|---|---|
| B1 | KPI dashboard dan data yang dikirim ke ringkasan AI ikut menghitung transaksi anomali (Rp259.455.000), sedangkan Laporan hanya menghitung transaksi aman | Tambahkan `is_anomaly = FALSE AND status = 'sukses'` di `computeDashboardMetrics` |
| B2 | Kartu ringkasan owner menampilkan ringkasan terakhir yang dibuat siapa pun, termasuk staf, sehingga isinya bisa beda periode dengan KPI owner | Owner mengambil ringkasan miliknya sendiri, atau simpan cakupan data (semua/per staf) di `ai_summaries` |
| B3 | Rincian "perlu diperiksa" tidak konsisten: banner 53, rincian "duplikat 0 • data kosong 0 • total tidak cocok 0 • AI 38", tombol "Perbaiki (53)" hanya menampilkan 38 | Simpan jumlah per jenis validasi di `transaction_uploads`, atau tampilkan "15 ditolak saat validasi" sebagai baris sendiri |
| B4 | Log audit belum lengkap: salah kata sandi dan akun tidak terdaftar tidak dicatat sebagai `LOGIN_FAILED`; ekspor laporan tidak dicatat (`EXPORT_REPORT`); pembuatan ringkasan AI tidak dicatat; filter aksi belum punya opsi "Buat Akun"/"Hapus Akun" dan label `CREATE_USER` tampil mentah | Panggil `recordAuditLog` di cabang-cabang tersebut dan lengkapi opsi filter |
| B5 | Staf bisa membuka transaksi dari upload milik owner jika tahu ID upload-nya, padahal daftar riwayatnya sudah dibatasi | Di `getUploadTransactions`, cek `uploaded_by = req.user.id` untuk role staf |
| B6 | Staf tidak punya tampilan untuk mengganti kata sandi sendiri (backend sudah mengizinkan) | Tambahkan halaman/menu profil untuk staf |
| B7 | Validasi upload belum mengecek **total struk vs jumlah subtotal** dan **baris item dobel persis**. Di ekspor November ada 14 struk dengan total tidak cocok (contoh `UJI-20261112-0037`: Coco Paradise 4 × Rp25.000 = Rp100.000, total tercatat Rp25.000) dan 10 baris dobel persis (contoh `UJI-20261111-0019`: Pure Local 5 cup tercatat dua kali). Semuanya ikut dihitung sebagai pendapatan. Ini juga penyebab rincian "total tidak cocok 0" dan "duplikat 0" di dashboard selalu nol. Model AI memang tidak dilatih untuk dua jenis ini karena di data DS keduanya ditangani lewat aturan | Tambahkan dua aturan di `transactionNormalizer.js`: tandai struk bila `total ≠ Σ(harga × qty)`, dan tandai baris yang sama persis (invoice, produk, harga, qty) dalam satu struk |
| B8 | Ekspor PDF hanya berisi teks (judul, 3 angka ringkasan, total per metode bayar, daftar produk berpoin). Belum ada tabel, grafik harian, diagram metode bayar, kop/logo, nomor halaman, waktu cetak, ringkasan AI, maupun jumlah data perlu diperiksa | Cara cepat: tombol Cetak di halaman Laporan dengan `window.print()` + CSS cetak, sehingga PDF sama persis dengan tampilan dashboard. Cara backend: susun kop, kartu KPI, tabel bergaris, dan grafik batang dengan `pdfkit`, lalu sertakan ringkasan AI terakhir |

### 🟡 C. Prioritas rendah
| No | Temuan | Saran |
|---|---|---|
| C1 | Tombol "Rekonsiliasi ulang" hanya menampilkan toast | Sambungkan ke proses ulang di backend, atau sembunyikan dulu |
| C2 | Lonceng notifikasi tidak berfungsi, padahal titik merah selalu tampil | Sambungkan ke daftar anomali terbaru, atau sembunyikan dulu (lihat D3) |
| C3 | Panduan Rekap tidak muncul di halaman Log Audit dan Pengaturan (muncul di Dashboard, Unggah, Laporan) | Sambungkan `onOpenGuide` dan isi panduannya di dua halaman tersebut |
| C4 | Tombol "Bantuan Admin Operasional" menampilkan nomor WhatsApp contoh | Ganti dengan kontak asli atau teks netral |
| C5 | Endpoint ganti kata sandi menolak email berdomain `.test`, sedangkan tambah staf menerimanya (validasi Joi tidak sama) | Samakan aturan validasi email di kedua skema |
| C6 | Ekspor Excel menyimpan kolom `No` dan `Pendapatan (Rp)` sebagai teks (`'1575000'`), sehingga tidak bisa dijumlah dan tidak tampil sebagai Rupiah. Hanya ada 2 sheet, tanpa ringkasan KPI dan data harian | Simpan sebagai angka dengan format `"Rp"#,##0`, tambahkan sheet "Ringkasan" dan "Harian" |

### 🎨 D. Saran tampilan (UI/UX)
Masukan dari penguji saat memakai aplikasi. Bukan bug, tetapi membuat tampilan lebih rapi dan konsisten.

| No | Halaman | Saran | Cara |
|---|---|---|---|
| D1 | Log Audit | Kolom **"Pelaku"** terasa kaku/teknis | Ganti menjadi **"Pengguna"** atau **"Dilakukan oleh"**, dan samakan dengan placeholder pencarian ("Cari nama pelaku…") |
| D2 | Pengaturan | Tombol **"+ Tambah Akun Staf"** sudah punya ikon tambah orang, jadi tanda "+" di teks berulang | Ubah teks menjadi **"Tambah Akun Staf"** |
| D3 | Semua halaman | **Ikon lonceng notifikasi** selalu ada titik oranye, tetapi tidak berisi apa pun (lihat C2) | Kalau belum ada isi yang direncanakan, **hapus dulu** ikon lonceng beserta titiknya. Kalau mau dipertahankan, isi dengan hal yang berguna, misalnya "upload baru berisi X anomali" atau "ringkasan AI siap" |
| D4 | Unggah Transaksi → Riwayat | Lebar tombol **"Perbaiki (2)" … "Perbaiki (253)"** berubah-ubah mengikuti jumlah digit, sehingga kolom terlihat tidak rata | Beri lebar tetap, misalnya `min-w-[136px] justify-center`, atau pindahkan angka ke badge terpisah sehingga teks tombol selalu "Perbaiki" |
| D5 | Unggah Transaksi | Kotak **"Peringatan Audit"** teksnya rata kiri dan terlihat menggantung di kotak yang lebar | Ratakan ke tengah di layar besar: `justify-center text-center` pada layar `lg`. Di HP sebaiknya tetap rata kiri (`text-left lg:text-center`) karena teks beberapa baris lebih mudah dibaca rata kiri |

#### Tangkapan layar

**D1: kolom "Pelaku" di Log Audit**
![D1 kolom Pelaku](img/ui-d1-pelaku.png)

**D2: tombol "+ Tambah Akun Staf"**
![D2 tombol Tambah Akun Staf](img/ui-d2-tambah-staf.png)

**D3: ikon lonceng notifikasi dengan titik oranye**
![D3 ikon notifikasi](img/ui-d3-notifikasi.png)

**D4: lebar tombol "Perbaiki" berbeda-beda**
![D4 tombol Perbaiki](img/ui-d4-tombol-perbaiki.png)

**D5: kotak "Peringatan Audit" rata kiri**
![D5 peringatan audit](img/ui-d5-peringatan-audit.png)

### Catatan untuk AE
- Model mendeteksi **44 dari 44** anomali di dua berkas uji, dengan 1 salah tandai `duplikat_mirip` (skor 0,79). Ini sesuai keterbatasan yang sudah ditulis di README ai-service.
- Gemini sempat gagal sekali lalu berhasil pada percobaan berikutnya. Mekanisme cadangan backend sudah menangani dengan benar.

---

## 4. Yang belum diuji

| Bagian | Alasan |
|---|---|
| Upload `.xlsx` dan `.db` | Belum ada berkas uji dengan format tersebut |
| Email notifikasi keamanan (SMTP) | SMTP belum diatur di `.env` lokal |
| Mengubah email dan kata sandi owner sampai berhasil | Sengaja tidak dilakukan agar akun owner tidak terkunci |
| Paginasi riwayat upload dan log audit | Data masih kurang dari satu halaman |
| Tampilan HP untuk Log Audit, Pengaturan, dan modal-modal | Baru Login, Dashboard, Unggah, dan Laporan yang dicek; perlu diulang setelah A5 diperbaiki |

---

## 5. Data uji yang tertinggal di laptop penguji

- **Database lokal** (`sun_orange_caravan`): tiga upload baru (`transaksi_uji_e2e.csv`, `transaksi_uji_staf.csv`, `uji_satu_tanggal.csv`), ringkasan AI baru, dan catatan log audit. Akun `Staf Hapus` sudah dihapus; akun `Staf Uji` masih ada.
- **Folder Downloads:** `Laporan_Penjualan_2026-11-01_sd_2026-11-30.pdf`, berkas Excel dan CSV laporan, serta `template_transaksi_kasirq.csv`.
- **Repo:** folder `_uji_e2e/` berisi `transaksi_uji_e2e.csv`. Jangan di-commit.
