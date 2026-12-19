# Web Project

React dan Node.js + Express.

## Tech Stack

- Frontend: React + Vite
- Backend: Node.js + Express
- Database: PostgreSQL

## Project Structure

- frontend: React application
- backend: Express API

## Installation

### Frontend

cd frontend
npm install
npm run dev

### Backend

cd backend
npm install
npm run dev

# Full-Stack Service (Frontend & Backend) 

## 1. Masalah & Ruang Lingkup Aplikasi

* Rekapitulasi penjualan dari KasirQ sebelumnya dilakukan manual ke *spreadsheet*, rawan salah input, duplikasi, dan keterlambatan laporan.


* Aplikasi memisahkan hak akses **`owner`** (agregat seluruh unggahan) dan **`staf`** (cakupan unggahan milik akun terkait), dengan alur utama:
* Autentikasi & validasi *role* (`owner` / `staf`)
* Validasi & unggah berkas transaksi (`.csv`, `.xlsx`, `.db` / SQLite) dengan deteksi duplikat berkas & filter tanggal (`single` / `all`)
* Dashboard KPI (`totalRevenue`, `totalTransactions`, `totalQtySold`, `anomalyCount`), *breakdown* anomali unggahan terbaru, dan ringkasan naratif AI
* Daftar item transaksi, rekonsiliasi anomali (tandai bukan anomali / hapus baris dengan *audit log*), riwayat unggahan, dan ekspor PDF/rekapitulasi


## 2. Arsitektur & Kontrak Integrasi

* **Frontend (React + Vite):** `[https://sunorange-caravan.vercel.app/](https://sunorange-caravan.vercel.app/)` — *networking* via **Axios** (dengan *bearer token* JWT interceptor) dan komponen UI/CSS modern.


* **Backend (Node.js + Express):** `[https://sun-orange-be.vercel.app/](https://sun-orange-be.vercel.app/)` — REST API berkonvensi `/api/v1/...` (validasi *schema* menggunakan **Joi**, transaksi SQL atomik via `pg`, pencatatan `audit_logs`).


* **AI Service (FastAPI):** `[https://sun-orange-ai-service-ai-service.vercel.app](https://sun-orange-ai-service-ai-service.vercel.app)` — dipanggil **dari backend** (`aiClient.js`) agar API key tidak terekspos di browser:

* `POST /detect-anomaly` → menggabungkan penanda model ML dengan aturan validasi (`total_tidak_sesuai`, `duplikat_persis`, `data_kosong`)
* `POST /summary` → ringkasan naratif berbasis angka sistem; bila gagal/kuota habis (HTTP `503` / *connection refused*), backend mencatat *warning* dan tetap menyajikan ringkasan *fallback* sistem
* **Penyimpanan Riwayat AI:** Hasil ringkasan disimpan ke tabel `ai_summaries` (`created_by`, `period_label`, `summary_text`, `created_at`) untuk audit dan pembacaan dashboard.

## 3. Struktur Folder Utama

```text
capstone-project/
├── frontend/                  # React + Vite (root directory Vercel frontend)
│   └── src/
│       ├── pages/             # Dashboard, Upload, Riwayat, Transaksi, Audit Log
│       └── services/          # Konfigurasi Axios & interceptor JWT
├── backend/                   # Node.js + Express (root directory Vercel backend)
│   └── src/
│       ├── controllers/       # dashboardController.js, transactionController.js, ...
│       ├── services/          # aiClient.js, fileParsers.js, transactionNormalizer.js, auditLogger.js
│       └── migrations/        # Skema & constraint PostgreSQL (Supabase)
└── ai-service/                # FastAPI (Random Forest + Gemini)

```

## 4. Environment Variables

* **Frontend (`frontend/.env`):** `VITE_API_URL` (mengarah ke URL backend `/api/v1`).
* **Backend (`backend/.env`):** `DATABASE_URL` (Supabase/PostgreSQL), `JWT_SECRET`, `AI_SERVICE_URL`, `AI_SERVICE_TIMEOUT_MS`, konfigurasi CORS origin frontend, serta variabel SMTP (jika notifikasi aktif).

## 5. Menjalankan Secara Lokal (Windows PowerShell)

```powershell
# Backend
cd backend
npm install
npm run dev   # atau node src/server.js (http://localhost:5000)

# Frontend (terminal terpisah)
cd frontend
npm install
npm run dev   # Vite dev server

```

## 6. Deployment Vercel (Branch `main`)

* **Frontend Project:** Root Directory = `frontend`, Framework = `Vite`, Output = `dist`, Production Branch = `main`.


* **Backend Project:** Root Directory = `backend`, Production Branch = `main`, *env* DB/JWT/CORS/AI terpasang.


* **Catatan Lingkungan:** AI Service lokal (`127.0.0.1:8000`) tidak dapat diakses dari *deployment* Vercel; pastikan `AI_SERVICE_URL` di produksi mengarah ke URL AI Service daring.

## 7. Verifikasi & Batasan Diketahui

* **Konsistensi scope & anomali:** Rekonsiliasi `dashboardController.js` (`totalAnomalies` dari `breakdownSum`, alias `counts.duplicateCount`) dan `transactionController.js` (`uploaded_by` terisi `req.user.id` saat unggah) sudah diverifikasi; unggahan lama/riwayat dengan `uploaded_by` `NULL` hanya muncul pada cakupan `owner`.
* **Ekspor & sinkronisasi:** Perlu pengecekan lanjutan pada kelengkapan tata letak ekspor PDF (tabel/grafik/kop) dan *re-test* setelah perubahan *branch* `main`.
