# Hasil Uji White-Box & Root-Cause Analysis — Sun Orange Caravan

**Tanggal uji:** 19 Desember 2026  
**Target kode:** `origin/main` @ commit `4749f07` *(Catatan: working tree lokal berada di branch `main` @ `557d792` sehingga seluruh inspeksi dilakukan read-only via `git show`/`git grep`/`git archive` terhadap `origin/main` tanpa mengubah kode sumber atau branch lokal.)*  
**Metode:** Audit kode sumber (*white-box*), penelusuran *foreign key* & *state flow*, serta pengujian unit & kontrak otomatis pada `transactionNormalizer.js` (Node.js) dan `ai-service` (FastAPI `TestClient` + pytest-style script).  
**Pasangan laporan:** [hasil-uji-e2e-2026-12-19.md](hasil-uji-e2e-2026-12-19.md) (hasil uji *black-box* alur utuh `E2E-01` – `E2E-21`)

---

## Ringkasan

Seluruh temuan *black-box* utama (**`A1`**, **`B1`–`B6`**, **`C1`–`C5`**, **`D1`–`D4`**) telah terverifikasi langsung ke baris kode penyebabnya di `origin/main @ 4749f07`, ditambah **5 temuan tambahan khusus *white-box*** yang belum terlihat dari UI.

| Jenis Uji Otomatis | Hasil |
|---|---|
| `transactionNormalizer.js` (`missingColumns`, `normalizeRows`, `filterByDate`, `parseDateTime`) | ✅ Seluruh pengujian berjalan & **membuktikan bug `B3` secara deterministik** |
| `ai-service` helper (`format_periode`, `format_rupiah`, `format_persen`, `build_saran`) | ✅ Lulus |
| `ai-service` FastAPI `TestClient` (`/health`, `/detect-anomaly`, `/summary`) | ✅ **7/7 skenario kontrak lulus** (`200`, `400`, `503`) |

---

## 1. Root-Cause Analysis Temuan Black-Box

### 🔴 A. Prioritas tinggi

| ID | Lokasi di `origin/main` | Penyebab Akar (*Root Cause*) | Saran Perbaikan |
|---|---|---|---|
| **A1** | `backend/migrations/1796790544297_create-table-transactions.js:15`<br>`backend/src/controllers/userController.js:290-335` (`deleteEmployee`) | Kolom `transaction_uploads.uploaded_by` memakai **`onDelete: "RESTRICT"`** (berbeda dari `ai_summaries.created_by` dan `audit_logs.actor_id` yang memakai `ON DELETE SET NULL`). `deleteEmployee()` langsung mengeksekusi `DELETE FROM users WHERE id = $1 AND role = 'staf'` tanpa menangani kode error FK PostgreSQL (`23503`), sehingga saat staf memiliki unggahan/transaksi, DB menolak dan blok `catch` membalas HTTP `500` `"Gagal menghapus akun staf."`. *(Itulah sebabnya akun kosong `Staf Uji Blackbox` berhasil dihapus, sedangkan `Staf Uji Utuh` gagal.)* | **Opsi terbaik:** ubah strategi hapus menjadi *soft-delete*/arsip atau buat migrasi agar `transaction_uploads.uploaded_by` mengizinkan `NULL` (`ON DELETE SET NULL`), sambil tetap menyimpan nama pengunggah jika perlu. Tangkap juga `err.code === '23503'` dengan respons `409 Conflict` berpesan jelas. |

### 🟠 B. Prioritas sedang

| ID | Lokasi di `origin/main` | Penyebab Akar (*Root Cause*) | Saran Perbaikan |
|---|---|---|---|
| **B1** | `backend/src/controllers/dashboardController.js:6-79` (`computeDashboardMetrics`) | `kpiQuery`, `topMenuRes`, dan `paymentRes` hanya menerapkan `userFilter` (`WHERE u.uploaded_by = $1` untuk staf). Ketiganya **tidak menambahkan `is_anomaly = FALSE AND status = 'sukses'`**, berbeda dengan `recapController.js` (`buildRecapFilters`). Akibatnya KPI Dashboard **dan** `aiPayload` yang dikirim ke `/summary` Gemini selalu ikut menghitung transaksi anomali (termasuk `qty = 47` pada `STF-20261125-0038`). | Tambahkan kondisi `t.is_anomaly = FALSE AND t.status = 'sukses'` (atau buat konstanta kondisi bersama) pada `kpiQuery` (revenue/transactions/qty), `topMenuRes`, dan `paymentRes` — biarkan `anomalyCount` tetap menghitung `COUNT(DISTINCT t.id) FILTER (WHERE t.is_anomaly = TRUE)`. |
| **B2** | `backend/src/controllers/dashboardController.js:80-136` | Sumber hitungan banner tidak seragam: `totalAnomalies` mengambil `transaction_uploads.anomaly_count` (mencakup `jsonb_array_length(u.anomaly_details)` — baris ditolak validasi), sedangkan `emptyDataCount`, `mismatchTotalCount`, `aiPatternCount` hanya mengueri tabel **`transactions`**. Lebih parah lagi, baris `121` menulis **`AND anomaly_type NOT ILIKE '%duplikat%'`**, yang ikut **membuang anomali AI `duplikat_mirip`** dari `aiPatternCount`! Pada `STF-20261125` (`7` anomali), `1` validasi + `2` `duplikat_mirip` hilang dari rincian (`7` vs `1+0+1+2 = 4`). | Pisahkan kategori `validationErrorCount` (`jsonb_array_length(u.anomaly_details)`), hitung `duplikat_mirip` ke `aiPatternCount` (ubah filter menjadi `anomaly_type NOT ILIKE '%duplikat persis%'` atau pakai `anomaly_type = 'Duplikat persis'`), dan hitung `duplicateCount` dari sumber yang sama. |
| **B3** | `backend/src/controllers/transactionController.js:195-204, 292` | `normalizeRows(rawRows)` mengembalikan `anomalies` dari **seluruh tanggal di berkas CSV**. Saat `mode === "single"`, `filterByDate(transactions, date)` hanya menyaring `transactions` ke `scoped`, sedangkan **`anomalies` tidak pernah disaring berdasarkan `date`** sebelum disimpan ke `transaction_uploads.anomaly_details`. Terbukti deterministik pada `transaksi_uji_staf.csv`: `anomalies` masih memuat `STF-20261125-0026` (`2026-11-25`) pada unggahan `2026-11-24`. | Filter `anomalies` dengan `parseDate(a.tanggal) === date` saat `mode === "single"` (pertahankan baris yang tanggalnya memang tidak valid/kosong bila perlu ditandai). |
| **B4** | `frontend/src/pages/transaksiPage.jsx:358-367` | Panel `Detail transaksi` hanya berisi tampilan *read-only* dan tombol `Tutup`; tidak ada pemanggilan endpoint rekonsiliasi (`Bukan Anomali` / `Tandai & Hapus`) dari halaman ini. | Tambahkan tombol aksi rekonsiliasi (re-use modal/service dari `unggahPage.jsx`) ketika baris/detail berstatus `Perlu diperiksa`. |
| **B5** | `backend/src/controllers/authController.js:47-53`<br>`backend/src/controllers/transactionController.js:265-271, 326-332`<br>`backend/src/controllers/dashboardController.js` | Cabang `result.rowCount === 0` (`USER_NOT_FOUND`), `DUPLICATE_FILE`, `NO_NEW_TRANSACTIONS`, serta regenerasi ringkasan AI tidak memanggil `recordAuditLog()`. Untuk *logout*, prosesnya hanya menghapus `localStorage` di `sidebar.jsx:64-69` tanpa endpoint server. | Tambahkan `recordAuditLog` pada cabang `USER_NOT_FOUND`, unggahan ditolak (`409`), pembaruan ringkasan AI, dan (opsional) endpoint `POST /auth/logout` bila audit logout dibutuhkan. |
| **B6** | `frontend/src/App.jsx:57-64`<br>`frontend/src/components/sidebar.jsx:54-62` | Rute `/pengaturan` dibatasi `allowedRoles={["owner"]}` dan tidak ada rute `/profil` khusus bagi `staf`, padahal backend `userController.js` (`updateUserPassword`) sudah mengizinkan staf mengubah profil/kata sandinya sendiri (`req.user.id !== id`). | Tambahkan halaman/modal *Profil & Ganti Kata Sandi Saya* yang bisa diakses peran `staf`. |

### 🟡 C. Prioritas rendah

| ID | Lokasi di `origin/main` | Penyebab Akar (*Root Cause*) | Saran Perbaikan |
|---|---|---|---|
| **C1** | `frontend/src/pages/settingsPage.jsx:154-159, 459-461, 1547-1554` | `showToast(msg)` hanya menyimpan string tunggal tanpa tipe (`success`/`error`). Elemen toast di baris `1549-1551` me-*hardcode* ikon hijau `check_circle` (`text-[#4edea3]`), sehingga pesan error `"Gagal menghapus akun staf."` tampil seperti sukses. | Ubah state menjadi `{ message, type: 'success' | 'error' }` dan tampilkan ikon/warna merah untuk `error`. |
| **C2** | `frontend/src/pages/unggahPage.jsx:192-196, 256-260, 1250-1257` | `toast` pada `unggahPage.jsx` **sebenarnya ada** dengan durasi `3000 ms` (`z-[60]`), dan dipanggil untuk kedua aksi rekonsiliasi. Namun saat *re-render* cepat atau ketika browser menunggu navigasi/fetch, durasi 3 detik dapat hilang sebelum terbaca; selain itu `clearTimeout` + *timer* tunggal menimpa pesan jika dua aksi berdekatan. | Naikkan durasi toast menjadi `4000–5000 ms` atau gunakan antrean toast. *(Catatan: tombol `replay` di baris `1186-1199` ternyata **memang hanya memanggil `showToast("Proses ulang ...")`** tanpa memanggil API apa pun!)* |
| **C3** | `frontend/src/pages/recapPage.jsx:89-92, 194` | `showToast` pada `recapPage.jsx` memakai `setTimeout(..., 3000)` tanpa `clearTimeout` pada timer sebelumnya; bila dua ekspor beruntun atau toast lain muncul cepat, timer lama dapat menutup toast baru lebih cepat dari 3 detik. | Simpan `toastTimer` di `useRef` dan panggil `clearTimeout` setiap kali `showToast` dipicu. |
| **C4** | `backend/src/controllers/recapController.js:328, 392`<br>`frontend/src/pages/recapPage.jsx:173-179` | Backend menulis `getPeriodNameIndo(period)` dari query `period` yang selalu mengikuti preset aktif (`daily`/`weekly`/`monthly`/`yearly`), meskipun pengguna mengubah `startDate`/`endDate` secara kustom. | Gunakan `"Kustom"` pada backend/audit log bila rentang tanggal tidak sesuai preset standar, atau tampilkan hanya rentang tanggal aktual. |
| **C5** | `frontend/src/pages/settingsPage.jsx` (form tambah staf) & `backend/src/controllers/userController.js:12-23` | Form mengandalkan atribut HTML5 `minLength`/validasi bawaan browser sehingga input `"12345"` tertahan tanpa banner error *inline* kustom dari skema Joi. | Tambahkan validasi klien sebelum submit atau `noValidate` agar pesan error *inline* konsisten. |

### 🎨 D. Saran tampilan (UI/UX)

| ID | Lokasi di `origin/main` | Catatan White-Box |
|---|---|---|
| **D1** | `frontend/src/pages/transaksiPage.jsx:359` | Drawer `<aside>` memakai `fixed right-0 ... z-40 w-[320px] ... xl:sticky` — hanya berubah menjadi *sticky* pada breakpoint `xl` (`>= 1280px`), sehingga di layar `<= 1279px` ia melayang menutupi kontrol filter kanan. Turunkan ke `lg:sticky` atau tambah *backdrop*. |
| **D2** | `frontend/src/pages/auditLogPage.jsx`, `settingsPage.jsx` | Tabel lebar menggunakan `overflow-x-auto` yang aman dari page overflow di `390px`; untuk `/audit-log` di `1280px`, kolom dapat dirampingkan agar `IP Address` & `Lihat Diff` terlihat tanpa *scroll*. |
| **D3** | `frontend/src/pages/settingsPage.jsx` | Tombol `Ganti Kata Sandi` belum memakai `whitespace-nowrap`; kartu profil Owner memakai `truncate` pada container sempit. |
| **D4** | `frontend/src/components/sidebar.jsx:4-20` | `GUIDE_STEPS` didefinisikan statis di dalam `Sidebar` dan tidak menerima prop langkah spesifik per halaman, sehingga semua halaman menampilkan `"Panduan Singkat Unggah Transaksi"`. |

---

## 2. Audit Komponen yang Belum Teruji di Black-Box

| Komponen | Lokasi | Hasil Inspeksi Kode |
|---|---|---|
| **Template CSV (`Unduh Template Spreadsheet`)** | `frontend/src/pages/unggahPage.jsx:383-405` | Header sudah **diperbaiki**: `tanggal,invoice,produk,harga,qty,total,metode_bayar` (lolos `missingColumns()`). Menyertakan UTF-8 BOM + 3 baris contoh dengan tanggal WIB hari ini (`INV-YYYYMMDD-0001..0003`). |
| **Ekspor Excel (`.xlsx`)** | `backend/src/controllers/recapController.js:265-309` | Masih hanya membuat **2 sheet** (`Rekap Produk`, `Metode Bayar`) tanpa sheet Ringkasan/Harian. `SUM(...)::bigint` dan `ROW_NUMBER()` dari `pg` bertipe **string**, sehingga `XLSX.utils.json_to_sheet()` menyimpan nominal dan nomor urut sebagai **teks**, bukan angka berformat Rupiah. |
| **Ekspor CSV (`Slip Raw POS`)** | `backend/src/controllers/recapController.js:350-405` | Sudah menambahkan UTF-8 BOM (`"\uFEFF" + csvContent`) agar rapi saat dibuka di Excel, dan sudah dibatasi `assertCanExportRecap()` di sisi server (`403 FORBIDDEN_EXPORT`). |
| **Ekspor PDF (`pdfkit`)** | `backend/src/controllers/recapController.js:520-1000` | Sudah **jauh lebih lengkap** dibanding 14 Des: memiliki aksen kop oranye, kartu KPI, tabel metode bayar, tabel produk berpaginasi (`doc.addPage()`), dan warna konsisten. |
| **Parser `.db` / `.xlsx` / `.csv`** | `backend/src/services/fileParsers.js` | `.csv` mendukung BOM & delimiter `,`/`;`; `.xlsx` membuka rumus/richText via `unwrapCell()`; `.db` memakai `sql.js` di memori (`detail_transaksi JOIN transaksi`) dan selalu `db.close()` di blok `finally`. |
| **Auth, Interceptor `401`, & RBAC** | `frontend/src/services/api.js:24-33`<br>`backend/src/middlewares/authMiddleware.js` | Perbaikan lama `A4` terkonfirmasi: interceptor mengabaikan `401` bila URL memuat `/auth/login` atau `/password`. RBAC backend (`authorizeRole`) & frontend (`ProtectedRoute`) keduanya aktif. |
| **Fallback AI (`aiClient.js`)** | `backend/src/services/aiClient.js:64-72` | Jika `ai-service` mati/timeout (`AI_SERVICE_TIMEOUT_MS`, default `60000 ms`), `detectTransactionAnomalies` mengembalikan `emptyResult` beserta `warning` sehingga unggah tetap berjalan memakai aturan lokal. |

---

## 3. Hasil Uji Unit & Kontrak (White-Box Terotomasi)

### A. `transactionNormalizer.js` (Node.js)
```text
=== 1. missingColumns() TESTS ===
Valid header: []
Template header: []
Old alias header: []
Missing metode_bayar: [ 'metode_bayar' ]
Fake PDF header: [ 'invoice', 'tanggal', 'produk', 'harga', 'qty', 'metode_bayar' ]

=== 2. normalizeRows() + filterByDate() on transaksi_uji_staf.csv (B3 PROOF) ===
Total transactions (both dates): 79
Nov 24 kept / skipped: 39 / 40
Nov 25 kept / skipped: 40 / 39
duplicateCount: 1
anomalies (unfiltered across dates!): [{"row":104,"invoice":"STF-20261125-0026","reason":"Nama produk kosong.","tanggal":"2026-11-25 18:36:44","produk":null,"qty":1,"harga":15000,"total":15000,"metode_bayar":"Tunai"}]
Nov 24 local-rule flagged trx: STF-20261124-0011, STF-20261124-0018, STF-20261124-0034 (total tidak cocok)
Nov 25 local-rule flagged trx: STF-20261125-0020 (total tidak cocok), STF-20261125-0022 (duplikat persis)

=== 3. normalizeRows() on transaksi_uji_e2e.csv ===
Raw rows: 807 | Transactions: 517 | Anomalies (rejected): 15
duplicateCount: 8 | Flagged by local rules: 20 (mismatch: 12 | exact-dup: 8)

=== 4. parseDateTime Edge Cases ===
YYYY-MM-DD HH:MM:SS -> valid | DD/MM/YYYY HH:MM -> valid
2026-02-30 10:00:00 -> null | 2026-11-24 25:00:00 -> null
```

### B. `ai-service` (Python FastAPI `TestClient` pada `origin/main`)
| Skenario | HTTP | Output Utama | Status |
|---|---|---|---|
| `GET /health` | `200` | `{'status': 'ok', 'model': 'random_forest'}` | ✅ |
| `POST /detect-anomaly` (5 baris campuran) | `200` | `total_anomali: 3` (`T-1` normal `0.0`, `T-2` `harga_beda_menu` `1.0`, `T-3` `qty_tidak_wajar` `1.0`, `T-4` normal `0.0`, `T-5` `duplikat_mirip` `1.0`) | ✅ |
| `POST /detect-anomaly` (tanpa `qty`) | `400` | `Format data salah atau kolom kurang` | ✅ |
| `POST /detect-anomaly` (`transactions: []`) | `400` | `Format data salah atau kolom kurang` | ✅ |
| `POST /detect-anomaly` (tanggal `25/11/2026`) | `400` | `Format tanggal harus YYYY-MM-DD HH:MM:SS ...` | ✅ |
| `POST /summary` (tanpa `total_pendapatan`) | `400` | `Format data salah atau kolom kurang` | ✅ |
| `POST /summary` (tanpa `GEMINI_API_KEY`) | `503` | `{'error': 'Ringkasan sedang tidak tersedia'}` | ✅ |

Helper unit tests (`format_periode`, `format_rupiah`, `format_persen`, `build_saran`): seluruhnya **lulus** (`build_saran` untuk `QRIS >= 50%` menghasilkan saran stok + koneksi QRIS persis seperti hasil *black-box* `E2E-15`).

---

## 4. Temuan Tambahan Khusus White-Box

1. **Pesan error `resetPassword` tidak cocok dengan regex (`authController.js:244-248`):** regex mewajibkan minimal **8 karakter kombinasi huruf dan angka** (`/^(?=.*[A-Za-z])(?=.*\d).{8,}$/`), tetapi pesan error tertulis `"Token tidak valid atau kata sandi baru minimal 6 karakter."`
2. **Duplikasi `res.setHeader` di `recapController.js`:** `exportRecapExcel` (baris `311-318` dan `331-338`) serta `exportRecapCsv` (baris `380-384` dan `397-401`) memanggil `res.setHeader` dua kali sebelum `res.send()` (dan sebelum `await recordAuditLog()`, sehingga bila audit log gagal melempar error, header attachment sudah terpasang).
3. **Tombol `replay` (`Proses ulang berkas`) adalah *stub* UI (`unggahPage.jsx:1186-1199`):** hanya memanggil `showToast("Proses ulang ...")` tanpa memanggil endpoint backend.
4. **Filter `DELETE_USER` hilang di `auditLogPage.jsx:6-38, 218-227`:** tidak ada entri `DELETE_USER` pada `ACTION_BADGES` maupun `<option>` dropdown `Jenis Aksi`, sehingga tampil sebagai kode mentah dan tidak bisa difilter.
5. **Race condition di `recapPage.jsx:110-144`:** `fetchRecapData` tidak memakai `AbortController` atau *request sequence counter*, sehingga respons permintaan tanggal lama yang lambat bisa menimpa hasil tanggal baru.

---

## 5. Rencana Prioritas Perbaikan

1. **P0 — Blokir fungsional:** Perbaiki penghapusan akun staf berdata (`A1` — migrasi `uploaded_by` `ON DELETE SET NULL` / *soft-delete* + tangani error `23503`) dan bedakan style toast error vs sukses (`C1`).
2. **P1 — Akurasi data & laporan:** Kecualikan anomali dari KPI Dashboard & `aiPayload` (`B1`), perbaiki rumus rincian banner Dashboard termasuk `duplikat_mirip` & `validationErrorCount` (`B2`), filter `anomalies` berdasarkan tanggal pada `mode === "single"` (`B3`), dan konversi angka `::bigint` ke `Number` di ekspor Excel (`recapController.js`).
3. **P2 — Kelengkapan alur & audit:** Tambahkan aksi rekonsiliasi di `/transaksi` (`B4`), lengkapi `DELETE_USER` di `auditLogPage.jsx`, perbaiki teks `"minimal 6 karakter"` → `"minimal 8 karakter kombinasi huruf dan angka"` di `authController.js`, tambahkan `AbortController` di `recapPage.jsx`, dan hapus duplikasi `res.setHeader`.
4. **P3 — Poles UX:** Menu ganti sandi mandiri Staf (`B6`), perbaiki fungsi/sembunyikan tombol `replay` (`unggahPage.jsx`), selaraskan toast `unggahPage.jsx`/`recapPage.jsx` (`C2`/`C3`), label periode kustom di log ekspor (`C4`), dan `GUIDE_STEPS` per halaman (`D4`).
