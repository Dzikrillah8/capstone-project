# Diagram Sistem — Sun Orange Caravan (POS Rekap)

Dokumen ini berisi diagram arsitektur, ERD, use case, activity, dan sequence untuk aplikasi rekap transaksi Sun Orange Caravan. Semua diagram disusun dari kode di branch `feature/ai-service` (commit `ffc6105`, 16 Desember 2026) dan ditulis dengan [Mermaid](https://mermaid.js.org/), sehingga tampil langsung di GitHub.

**Daftar isi**
1. [Arsitektur sistem](#1-arsitektur-sistem)
2. [ERD database](#2-erd-database)
3. [Use case](#3-use-case)
4. [Activity diagram — unggah, deteksi anomali, rekonsiliasi, sampai laporan](#4-activity-diagram--unggah-deteksi-anomali-rekonsiliasi-sampai-laporan)
5. [Sequence diagram](#5-sequence-diagram)
   - [5.1 Login](#51-login)
   - [5.2 Lupa & reset kata sandi Owner](#52-lupa--reset-kata-sandi-owner)
   - [5.3 Unggah transaksi + deteksi anomali (aturan lokal & AI)](#53-unggah-transaksi--deteksi-anomali-aturan-lokal--ai)
   - [5.4 Data transaksi & rekonsiliasi anomali (Perbaiki)](#54-data-transaksi--rekonsiliasi-anomali-perbaiki)
   - [5.5 Ringkasan penjualan Gemini](#55-ringkasan-penjualan-gemini)
   - [5.6 Rekapitulasi & ekspor laporan](#56-rekapitulasi--ekspor-laporan)
   - [5.7 Kelola akun staf & profil Owner](#57-kelola-akun-staf--profil-owner)

---

## 1. Arsitektur sistem

```mermaid
flowchart LR
    subgraph Pengguna
        OW(["Owner"])
        ST(["Staf / Kasir"])
    end

    subgraph FE["Frontend — React 19 + Vite 8"]
        UI["Halaman:<br/>Login · Reset Kata Sandi · Dashboard<br/>Unggah · Data Transaksi · Rekapitulasi<br/>Log Aktivitas · Pengaturan"]
        FESVC["Client HTTP & Guard<br/>api.js (axios + Bearer JWT)<br/>transaksiService.js · ProtectedRoute"]
    end

    subgraph BE["Backend — Node.js + Express 5"]
        API["REST API /api/v1<br/>health · auth · transactions · dashboard<br/>recap · users · audit-logs"]
        MW["Middleware<br/>authMiddleware (verifyToken, authorizeRole)<br/>uploadMiddleware (multer memory, maks 10 MB)"]
        SVC["Services & Utils<br/>fileParsers (csv-parse, exceljs, sql.js)<br/>transactionNormalizer · aiClient · auditLogger<br/>emailService · utils/mailer · dateValidation"]
    end

    subgraph AI["ai-service — Python FastAPI"]
        DET["POST /detect-anomaly<br/>features.py (menu_master.csv)<br/>model.py (Random Forest / fallback aturan)"]
        SUM["POST /summary<br/>summary.py (format ID + build_saran<br/>+ prompt few-shot)"]
        HLT["GET /health<br/>status layanan & model"]
    end

    DB[("PostgreSQL<br/>sun_orange_caravan")]
    GEM["Google Gemini API<br/>gemini-3.5-flash-lite"]
    SMTP["SMTP (Gmail)<br/>notifikasi keamanan &<br/>reset kata sandi Owner"]
    POS[/"Berkas POS KasirQ<br/>.csv · .xlsx · .db"/]

    OW --> UI
    ST --> UI
    POS -. "diunggah" .-> UI
    UI --> FESVC
    FESVC -- "HTTP + Bearer JWT" --> API
    API --> MW --> SVC
    SVC -- "SQL (pg Pool)" --> DB
    SVC -- "HTTP JSON" --> DET
    SVC -- "HTTP JSON" --> SUM
    SUM -- "data agregat saja" --> GEM
    SVC -- "nodemailer" --> SMTP
```

**Catatan**
- Frontend tidak pernah memanggil `ai-service` atau Gemini secara langsung; seluruh komunikasi melewati backend sehingga API key Gemini hanya berada di server `ai-service`.
- Parsing berkas `.db` (SQLite) dilakukan di memori menggunakan `sql.js` tanpa menulis berkas sementara ke disk.
- Fitur saran berbasis aturan (`build_saran()` di `ai-service/app/summary.py`) sudah terintegrasi penuh; ke Gemini hanya dikirim data agregat (periode, total pendapatan, jumlah transaksi, menu terlaris, persentase metode bayar, dan jumlah data perlu diperiksa), bukan data per transaksi.
- `ai-service/app/model.py` memakai model Random Forest (`models/anomaly_model.pkl`) dan memiliki fallback aturan sederhana bila berkas model tidak tersedia (status terpantau di `GET /health`).

---

## 2. ERD database

Skema di bawah mengikuti seluruh file migration di `backend/migrations/` (10 file migration hingga `1797258393373_add-password-reset-columns.js`).

```mermaid
erDiagram
    users ||--o{ transaction_uploads : "mengunggah (uploaded_by)"
    transaction_uploads ||--o{ transactions : "berisi (upload_id)"
    transactions ||--|{ transaction_items : "memiliki (transaction_id)"
    users |o--o{ ai_summaries : "membuat (created_by)"
    users |o--o{ audit_logs : "pelaku (actor_id)"

    users {
        varchar id PK "user-xxxx"
        varchar name
        varchar username UK
        varchar email UK
        text password "hash bcrypt"
        varchar role "owner | staf"
        varchar shift_role "default Kasir"
        boolean is_active
        text reset_password_token "hash SHA-256"
        timestamptz reset_password_expires "berlaku 15 menit"
        timestamp created_at
        timestamp updated_at
    }

    transaction_uploads {
        varchar id PK "upl-xxxx"
        varchar file_name
        varchar file_type "db | xlsx | csv"
        int file_size
        char file_hash "SHA-256, cegah unggah ganda"
        varchar uploaded_by FK
        varchar date_mode "single | all"
        date target_date
        varchar cashier
        varchar shift
        int total_transactions
        bigint total_value
        int duplicate_count
        int anomaly_count
        jsonb anomaly_details "baris ditolak saat normalisasi"
        varchar status "success | anomaly | balanced"
        timestamptz created_at
    }

    transactions {
        bigserial id PK
        varchar upload_id FK
        varchar receipt_no "unik bersama transaction_date"
        date transaction_date
        time transaction_time
        varchar payment_method "tunai | qris | debit | transfer"
        varchar status "sukses | void"
        bigint total_amount
        boolean is_anomaly "agregasi dari item"
        varchar anomaly_type "aturan lokal / hasil AI"
        text anomaly_note "keterangan anomali"
        timestamptz created_at
    }

    transaction_items {
        bigserial id PK
        bigint transaction_id FK
        varchar menu_name
        int qty "lebih dari 0"
        bigint unit_price "minimal 0"
        bigint line_total "total tercatat per baris"
        boolean is_anomaly "penanda per item"
        varchar anomaly_type "Total tidak cocok | Duplikat persis | jenis AI"
        text anomaly_note "alasan deteksi"
        numeric anomaly_score "skor AI 0.000-1.000"
    }

    ai_summaries {
        serial id PK
        varchar period_label
        text summary_text
        varchar created_by FK
        timestamp created_at
    }

    audit_logs {
        bigserial id PK
        varchar actor_id FK
        varchar actor_name
        varchar actor_role
        varchar action "LOGIN_SUCCESS, UPLOAD_POS, ..."
        varchar entity_type "AUTH | UPLOAD | TRANSACTION | USER | REPORT"
        varchar entity_id
        text description
        jsonb old_data
        jsonb new_data
        varchar ip_address
        text user_agent
        timestamptz created_at
    }

    authentications {
        text token
    }
```

**Catatan**
- Aturan unik `transactions` sudah diperbarui menjadi `(receipt_no, transaction_date)` dan kolom `cashier` serta `shift` pada `transactions` telah dihapus (`1797051823210_fix-transactions-unique.js`, `1797224676608_fix-transactions-constraints.js`).
- Deteksi anomali kini disimpan di level baris item (`transaction_items`: `line_total`, `is_anomaly`, `anomaly_type`, `anomaly_note`, `anomaly_score`) lalu diagregasi ke level struk (`transactions`), sedangkan baris yang ditolak saat normalisasi disimpan di `transaction_uploads.anomaly_details` (JSONB).
- Tabel `authentications` dibuat di migration awal tetapi belum digunakan karena sesi memakai stateless JWT.
- Aturan integritas referensial: menghapus upload ikut menghapus transaksi dan itemnya (`ON DELETE CASCADE`); menghapus user menjaga riwayat `audit_logs` dan `ai_summaries` (`ON DELETE SET NULL`); user yang masih memiliki data di `transaction_uploads` tidak dapat dihapus (`ON DELETE RESTRICT`).

---

## 3. Use case

```mermaid
flowchart LR
    OW(["Owner"])
    ST(["Staf / Kasir"])
    AIS[["ai-service<br/>(sistem eksternal)"]]
    GEM[["Gemini API<br/>(sistem eksternal)"]]
    SMTP[["SMTP Gmail<br/>(sistem eksternal)"]]

    subgraph SYS["Sistem POS Rekap Sun Orange Caravan"]
        UC1(["Login"])
        UC2(["Reset kata sandi via email"])
        UC3(["Unggah berkas transaksi POS"])
        UC4(["Validasi & normalisasi berkas"])
        UC5(["Deteksi anomali aturan & AI"])
        UC6(["Lihat dashboard & data perlu diperiksa"])
        UC7(["Lihat & cari data transaksi per item"])
        UC8(["Rekonsiliasi anomali (Perbaiki / Hapus)"])
        UC9(["Buat ringkasan penjualan AI"])
        UC10(["Lihat rekapitulasi penjualan"])
        UC11(["Ekspor laporan PDF / Excel / CSV"])
        UC12(["Lihat log aktivitas / audit"])
        UC13(["Kelola akun staf & profil Owner"])
    end

    OW --- UC1
    OW --- UC2
    OW --- UC3
    OW --- UC6
    OW --- UC7
    OW --- UC8
    OW --- UC9
    OW --- UC10
    OW --- UC11
    OW --- UC12
    OW --- UC13

    ST --- UC1
    ST --- UC3
    ST --- UC6
    ST --- UC7
    ST --- UC8
    ST --- UC9
    ST --- UC10
    ST --- UC11

    UC3 -. "include" .-> UC4
    UC3 -. "include" .-> UC5
    UC5 --- AIS
    UC9 --- AIS
    AIS --- GEM
    UC2 -. "tautan reset" .-> SMTP
    UC13 -. "notifikasi keamanan" .-> SMTP
```

**Catatan hak akses**
- **Log Aktivitas** (`/audit-log`), **Pengaturan** (`/pengaturan` — kelola akun staf & profil/sandi), dan **Lupa/Reset Kata Sandi via email** hanya untuk **Owner** (dijaga `ProtectedRoute allowedRoles=['owner']` di frontend serta `authorizeRole('owner')` / filter `role = 'owner'` di backend). Secara teknis, endpoint `PATCH /api/v1/users/:id/password` di backend tetap mengizinkan perubahan profil/sandi akun sendiri bagi user terautentikasi, namun akses halaman `/pengaturan` di antarmuka web dibatasi untuk Owner.
- **Scope data**: Staf hanya melihat data dari berkas yang ia unggah sendiri (`uploaded_by = req.user.id`). Owner melihat seluruh data.
- **Ekspor laporan**: Owner dapat mengekspor semua periode (Harian, Mingguan, Bulanan, Tahunan); Staf hanya diizinkan mengekspor laporan **Harian (1 tanggal)** (`403 FORBIDDEN_EXPORT` bila memilih periode atau rentang lebih dari 1 hari).

---

## 4. Activity diagram — unggah, deteksi anomali, rekonsiliasi, sampai laporan

```mermaid
flowchart TD
    A(["Mulai"]) --> B["Pengguna login ke sistem"]
    B --> C["Buka halaman Unggah Transaksi"]
    C --> D["Pilih berkas .csv / .xlsx / .db (maks 10 MB)<br/>dan mode tanggal (single / all)"]
    D --> E["Backend validasi berkas<br/>(POST /api/v1/transactions/validate)<br/>cek signature, parse, kolom wajib, normalisasi"]
    E --> F{"Berkas & kolom<br/>wajib valid?"}
    F -- "Tidak" --> G["Tampilkan error validasi<br/>(INVALID_FILE / FILE_UNREADABLE /<br/>SCHEMA_MISMATCH / NO_TRANSACTIONS)"]
    G --> D
    F -- "Ya" --> H["Tampilkan ringkasan Verifikasi Skema POS<br/>+ daftar baris ditolak normalisasi"]
    H --> I["Klik Simpan & Proses Rekap<br/>(POST /api/v1/transactions/upload)"]
    I --> J{"Berkas + mode tanggal<br/>sudah pernah diunggah?"}
    J -- "Ya" --> K["Tolak: 409 DUPLICATE_FILE"]
    J -- "Tidak" --> L["BEGIN SQL: simpan transaction_uploads (+ anomaly_details)<br/>dan transactions (ON CONFLICT DO NOTHING)"]
    L --> M{"Ada transaksi baru<br/>yang tersimpan?"}
    M -- "Tidak" --> N["ROLLBACK & tolak:<br/>409 NO_NEW_TRANSACTIONS"]
    M -- "Ya" --> O["Kirim item transaksi baru ke<br/>ai-service POST /detect-anomaly"]
    O --> P{"ai-service<br/>merespons?"}
    P -- "Ya" --> Q["Gabungkan hasil AI (harga_beda_menu, qty_tidak_wajar,<br/>duplikat_mirip + skor) dengan aturan lokal<br/>(Total tidak cocok & Duplikat persis)"]
    P -- "Tidak" --> R["Lewati deteksi AI & siapkan warning,<br/>tetap jalankan aturan lokal"]
    Q --> S["Simpan transaction_items, agregasi flag ke transactions,<br/>perbarui statistik upload + audit log UPLOAD_POS, COMMIT"]
    R --> S
    S --> T{"Status transaksi:<br/>Normal atau Anomali?"}
    T -- "Normal (is_anomaly = FALSE)" --> U["Tampil berstatus OK di /transaksi<br/>& langsung masuk perhitungan Rekapitulasi"]
    T -- "Anomali (is_anomaly = TRUE)" --> V["Tampil di banner Dashboard, filter Perlu diperiksa (/transaksi),<br/>& tombol Perbaiki (/unggah); dikecualikan dari Rekapitulasi"]
    V --> W{"Pengguna rekonsiliasi<br/>di modal Perbaiki?"}
    W -- "Bukan Anomali" --> X["PATCH /transactions/:id/anomaly<br/>hapus flag item & transaksi, refreshUploadStats,<br/>audit log UPDATE_TRANSACTION"]
    X --> U
    W -- "Tandai & Hapus" --> Y["DELETE /transactions/:id<br/>hapus transaksi & item (CASCADE), refreshUploadStats,<br/>audit log UPDATE_TRANSACTION"]
    W -- "Biarkan dulu" --> Z["Tetap dikecualikan dari Rekapitulasi"]
    U --> AA["Dashboard tampilkan KPI, breakdown anomali<br/>file terakhir & 5 riwayat unggahan"]
    Y --> AA
    Z --> AA
    AA --> AB{"Minta ringkasan AI?"}
    AB -- "Ya" --> AC["POST /api/v1/dashboard/summary/generate<br/>→ ai-service /summary → Gemini (atau fallback sistem)<br/>→ simpan ke ai_summaries"]
    AC --> AD
    AB -- "Tidak" --> AD["Buka Rekapitulasi (/rekapitulasi)<br/>pilih Harian / Mingguan / Bulanan / Tahunan<br/>(hanya is_anomaly = FALSE AND status = sukses)"]
    AD --> AE{"Ekspor laporan?"}
    AE -- "Ya" --> AF{"Hak akses periode<br/>sesuai peran?"}
    AF -- "Tidak (Staf non-Harian)" --> AG["Tolak: 403 FORBIDDEN_EXPORT"]
    AF -- "Ya" --> AH["Unduh PDF / Excel / CSV<br/>+ catat audit log EXPORT_REPORT"]
    AE -- "Tidak" --> AI(["Selesai"])
    AG --> AI
    AH --> AI
```

---

## 5. Sequence diagram

### 5.1 Login

```mermaid
sequenceDiagram
    autonumber
    actor U as Owner / Staf
    participant FE as Frontend (loginPage)
    participant BE as Backend (authController)
    participant DB as PostgreSQL

    U->>FE: Pilih tab Staf/Owner, isi email/username & kata sandi
    FE->>BE: POST /api/v1/auth/login {identifier, password, role}
    BE->>BE: Validasi input (Joi)
    alt Input tidak valid
        BE-->>FE: 400 VALIDATION_ERROR
    else Input valid
        BE->>DB: SELECT user WHERE email / username
        DB-->>BE: Data user (password hash, role, is_active)

        alt Akun tidak ditemukan
            BE-->>FE: 404 USER_NOT_FOUND
        else Akun nonaktif
            BE->>DB: INSERT audit_logs (LOGIN_FAILED)
            BE-->>FE: 403 ACCOUNT_INACTIVE
        else Kata sandi salah
            BE->>DB: INSERT audit_logs (LOGIN_FAILED)
            BE-->>FE: 401 WRONG_PASSWORD
        else Tab peran tidak cocok
            BE->>DB: INSERT audit_logs (LOGIN_FAILED)
            BE-->>FE: 403 ROLE_MISMATCH
        else Berhasil
            BE->>BE: bcrypt.compare cocok, buat JWT (ACCESS_TOKEN_AGE, default 12 jam)
            BE->>DB: INSERT audit_logs (LOGIN_SUCCESS)
            BE-->>FE: 200 {accessToken, user}
            FE->>FE: Simpan accessToken & user di localStorage
            FE-->>U: Arahkan ke /dashboard
        end
    end
```

### 5.2 Lupa & reset kata sandi Owner

```mermaid
sequenceDiagram
    autonumber
    actor O as Owner
    participant FE as Frontend (loginPage / resetPasswordPage)
    participant BE as Backend (authController)
    participant DB as PostgreSQL
    participant M as SMTP (utils/mailer)

    O->>FE: Klik "Lupa Password?" di tab Owner, isi email
    FE->>BE: POST /api/v1/auth/forgot-password {email}
    BE->>DB: SELECT user WHERE LOWER(email) AND role = 'owner'
    alt Email bukan Owner / tidak ditemukan
        BE-->>FE: 404 Email tidak terdaftar sebagai akun Owner
    else Akun Owner nonaktif
        BE-->>FE: 403 Akun Owner sedang dinonaktifkan
    else Akun Owner aktif
        BE->>BE: Buat token acak 32 byte & hash SHA-256 (kedaluwarsa 15 menit)
        BE->>DB: UPDATE users SET reset_password_token, reset_password_expires
        BE->>M: Kirim email tautan /reset-password?token=...
        BE->>DB: INSERT audit_logs (UPDATE_USER)
        BE-->>FE: 200 Tautan reset terkirim
    end

    O->>FE: Buka tautan email (/reset-password?token=...), isi kata sandi baru
    FE->>BE: POST /api/v1/auth/reset-password {token, newPassword}
    BE->>BE: Validasi token & kekuatan sandi (min 8 karakter, huruf + angka)
    BE->>DB: SELECT user WHERE reset_password_token = SHA256(token) AND expires > NOW()
    alt Token tidak valid / kedaluwarsa
        BE-->>FE: 400 Tautan tidak valid atau sudah kedaluwarsa
    else Token valid
        BE->>BE: bcrypt.hash(newPassword)
        BE->>DB: UPDATE users SET password, reset_password_token = NULL, reset_password_expires = NULL
        BE->>DB: INSERT audit_logs (UPDATE_USER)
        BE-->>FE: 200 Kata sandi diperbarui
        FE-->>O: Alihkan ke /login
    end
```

### 5.3 Unggah transaksi + deteksi anomali (aturan lokal & AI)

```mermaid
sequenceDiagram
    autonumber
    actor U as Owner / Staf
    participant FE as Frontend (unggahPage)
    participant BE as Backend (transactionController)
    participant DB as PostgreSQL
    participant AI as ai-service (FastAPI)
    participant RF as Model RF / Fallback (model.py)

    U->>FE: Pilih berkas POS (.csv/.xlsx/.db, maks 10 MB) + mode tanggal
    FE->>BE: POST /api/v1/transactions/validate (multipart, Bearer JWT)
    BE->>BE: prepareUpload() cek signature, fileParsers (csv-parse/exceljs/sql.js),<br/>cek kolom wajib, normalizeRows(), filterByDate()
    BE-->>FE: 200 {summary, anomalyCount, anomalies, skippedOtherDates}
    FE-->>U: Tampilkan Verifikasi Skema POS + baris ditolak

    U->>FE: Klik "Simpan & Proses Rekap"
    FE->>BE: POST /api/v1/transactions/upload
    BE->>BE: prepareUpload() (validasi & normalisasi ulang)
    BE->>DB: Cek file_hash + date_mode + target_date
    alt Berkas yang sama sudah pernah diunggah
        BE-->>FE: 409 DUPLICATE_FILE
    else Berkas baru
        BE->>DB: BEGIN
        BE->>DB: INSERT transaction_uploads (+ anomaly_details JSONB)
        BE->>DB: INSERT transactions ... ON CONFLICT (receipt_no, transaction_date) DO NOTHING
        alt Semua transaksi sudah ada di database
            BE->>DB: ROLLBACK
            BE-->>FE: 409 NO_NEW_TRANSACTIONS
        else Ada transaksi baru
            BE->>AI: POST /detect-anomaly {transactions: [invoice, tanggal,<br/>produk, harga, qty, total, metode_bayar]}
            AI->>AI: features.build_features() pakai menu_master.csv:<br/>selisih_rasio, qty, menit_ke_baris_mirip, ada_baris_mirip
            AI->>RF: model.detect() (predict + predict_proba atau _fallback)
            RF-->>AI: Jenis anomali & skor (0-1)
            AI-->>BE: 200 {results, total_anomali}
            opt ai-service timeout / tidak merespons
                BE->>BE: Lewati deteksi AI, siapkan warning
            end
            BE->>BE: Gabungkan flag per item: Total tidak cocok,<br/>Duplikat persis, dan hasil AI (flagsByItem)
            BE->>DB: INSERT transaction_items (line_total, is_anomaly,<br/>anomaly_type, anomaly_note, anomaly_score)
            BE->>DB: UPDATE transactions SET is_anomaly, anomaly_type, anomaly_note<br/>(agregasi dari item bermasalah)
            BE->>DB: UPDATE transaction_uploads (total_transactions, total_value,<br/>duplicate_count, anomaly_count, status)
            BE->>DB: INSERT audit_logs (UPLOAD_POS)
            BE->>DB: COMMIT
            BE-->>FE: 201 {warning, data: {upload, summary, duplicatesSkipped, anomalies}}
            FE-->>U: Perbarui riwayat unggahan + jumlah anomali
        end
    end
```

### 5.4 Data transaksi & rekonsiliasi anomali (Perbaiki)

```mermaid
sequenceDiagram
    autonumber
    actor U as Owner / Staf
    participant FE as Frontend (transaksiPage / unggahPage)
    participant BE as Backend (transactionController)
    participant DB as PostgreSQL

    Note over U,DB: A. Penelusuran Data Transaksi per Item (/transaksi)
    U->>FE: Buka halaman Data Transaksi & atur filter/pencarian
    FE->>BE: GET /api/v1/transactions/products
    FE->>BE: GET /api/v1/transactions?search&date&produk&metode&status&page&limit
    BE->>DB: Query transaction_items JOIN transactions JOIN transaction_uploads<br/>(Staf hanya melihat unggahannya sendiri)
    DB-->>BE: Daftar item + meta (totalRows, totalAnomali, totalPages)
    BE-->>FE: 200 {items, meta}
    U->>FE: Klik salah satu baris item
    FE->>BE: GET /api/v1/transactions/items/:itemId
    BE->>DB: Query detail item, skor/alasan anomali & itemLain di invoice yang sama
    BE-->>FE: 200 detail item + itemLain

    Note over U,DB: B. Rekonsiliasi Anomali via Modal "Perbaiki" (/unggah)
    U->>FE: Klik tombol "Perbaiki" pada riwayat unggahan
    FE->>BE: GET /api/v1/transactions/uploads/:uploadId/transactions?onlyAnomaly=true
    BE->>DB: Ambil transaksi anomali (+ items) & anomaly_details dari upload
    BE-->>FE: 200 {upload, transactions, rowAnomalies}

    alt Konfirmasi Bukan Anomali
        U->>FE: Klik "Bukan Anomali" → konfirmasi
        FE->>BE: PATCH /api/v1/transactions/:transactionId/anomaly {isAnomaly: false}
        BE->>DB: BEGIN, bersihkan flag di transactions & transaction_items
        BE->>DB: refreshUploadStats() (status menjadi balanced bila 0 anomali)
        BE->>DB: COMMIT & INSERT audit_logs (UPDATE_TRANSACTION)
        BE-->>FE: 200 {uploadId, upload}
    else Tandai Anomali & Hapus Baris
        U->>FE: Klik "Tandai" → konfirmasi hapus
        FE->>BE: DELETE /api/v1/transactions/:transactionId
        BE->>DB: BEGIN, DELETE FROM transactions (items terhapus CASCADE)
        BE->>DB: refreshUploadStats() & COMMIT
        BE->>DB: INSERT audit_logs (UPDATE_TRANSACTION)
        BE-->>FE: 200 {uploadId, upload}
    end
```

### 5.5 Ringkasan penjualan Gemini

```mermaid
sequenceDiagram
    autonumber
    actor U as Owner / Staf
    participant FE as Frontend (dashboardPage)
    participant BE as Backend (dashboardController)
    participant DB as PostgreSQL
    participant AI as ai-service (/summary)
    participant G as Gemini API

    U->>FE: Buka Dashboard
    par Muat ringkasan & riwayat terakhir
        FE->>BE: GET /api/v1/dashboard/summary
        BE->>DB: Hitung KPI, breakdown anomali upload terakhir,<br/>ambil ai_summaries terakhir milik user
        BE-->>FE: 200 {kpi, latestAnomalyBreakdown, aiSummary}
    and Muat 5 unggahan terakhir
        FE->>BE: GET /api/v1/transactions/uploads?page=1&limit=5
        BE->>DB: Query 5 upload terbaru (scoped role)
        BE-->>FE: 200 {uploads}
    end

    U->>FE: Klik "Perbarui" pada kartu Ringkasan Penjualan
    FE->>BE: POST /api/v1/dashboard/summary/generate
    BE->>DB: Hitung periode, total pendapatan, jumlah transaksi,<br/>menu terlaris, % metode bayar, jumlah data perlu diperiksa
    BE->>AI: POST /summary {periode, total_pendapatan, jumlah_transaksi,<br/>menu_terlaris, rekap_metode_bayar, jumlah_data_perlu_diperiksa}
    AI->>AI: Format angka & tanggal gaya Indonesia,<br/>build_saran() berbasis aturan, susun prompt few-shot
    AI->>G: generate_content(prompt)
    alt Gemini berhasil
        G-->>AI: Teks ringkasan
        AI-->>BE: 200 {ringkasan}
    else API key kosong / kuota habis / timeout
        G--xAI: Error
        AI-->>BE: 503 "Ringkasan sedang tidak tersedia"
        BE->>BE: Susun kalimat cadangan dari sistem + warning
    end
    BE->>DB: INSERT ai_summaries (period_label, summary_text, created_by)
    BE-->>FE: 201 {warning, data: {kpi, latestAnomalyBreakdown, aiSummary}}
    FE-->>U: Tampilkan ringkasan + waktu diperbarui
```

### 5.6 Rekapitulasi & ekspor laporan

```mermaid
sequenceDiagram
    autonumber
    actor U as Owner / Staf
    participant FE as Frontend (recapPage)
    participant BE as Backend (recapController)
    participant DB as PostgreSQL

    U->>FE: Pilih Harian / Mingguan / Bulanan / Tahunan & rentang tanggal
    FE->>BE: GET /api/v1/recap?period&startDate&endDate
    BE->>BE: Validasi tanggal (dateValidation)
    BE->>DB: KPI, grafik per periode, rekap per produk, per metode bayar<br/>(WHERE is_anomaly = FALSE AND status = 'sukses')
    Note over BE,DB: Staf hanya melihat data dari upload miliknya sendiri
    DB-->>BE: Hasil agregasi
    BE-->>FE: 200 {kpi, chartSeries, productRecaps, paymentRecaps}
    FE-->>U: Kartu KPI, grafik batang, tabel produk, metode bayar

    U->>FE: Klik "Ekspor Laporan" → pilih format
    BE->>BE: assertCanExportRecap() (Staf hanya boleh Harian 1 tanggal)
    alt Staf mencoba ekspor selain Harian 1 tanggal
        BE-->>FE: 403 FORBIDDEN_EXPORT
    else PDF
        FE->>BE: GET /api/v1/recap/export/pdf
        BE->>BE: Susun dokumen PDF (pdfkit)
        BE->>DB: INSERT audit_logs (EXPORT_REPORT)
        BE-->>FE: Berkas .pdf
    else Excel
        FE->>BE: GET /api/v1/recap/export/excel
        BE->>BE: Susun workbook 2 sheet (xlsx)
        BE->>DB: INSERT audit_logs (EXPORT_REPORT)
        BE-->>FE: Berkas .xlsx
    else CSV
        FE->>BE: GET /api/v1/recap/export/csv
        BE->>DB: Ambil data transaksi mentah per item
        BE->>BE: Konversi ke CSV (xlsx)
        BE->>DB: INSERT audit_logs (EXPORT_REPORT)
        BE-->>FE: Berkas .csv
    end
    FE-->>U: Berkas terunduh
```

### 5.7 Kelola akun staf & profil Owner

```mermaid
sequenceDiagram
    autonumber
    actor O as Owner
    participant FE as Frontend (settingsPage)
    participant BE as Backend (userController)
    participant DB as PostgreSQL
    participant M as SMTP (emailService)

    O->>FE: Buka halaman Pengaturan (/pengaturan)
    FE->>BE: GET /api/v1/users (Bearer JWT Owner)
    BE->>DB: SELECT daftar staf WHERE role = 'staf'
    BE-->>FE: 200 {employees}

    O->>FE: Klik "Tambah Akun Staf", isi nama, username/email, peran, sandi
    FE->>BE: POST /api/v1/users
    BE->>BE: authorizeRole('owner'), validasi Joi (sandi min 8 huruf+angka), hash bcrypt
    BE->>DB: INSERT users (role = 'staf')
    alt Username / email sudah dipakai (23505)
        BE-->>FE: 409 Username atau email sudah digunakan
    else Berhasil
        BE->>DB: INSERT audit_logs (CREATE_USER)
        BE-->>FE: 201 {employee}
    end

    O->>FE: Edit data staf (nama, username/email, shift_role, status aktif)
    FE->>BE: PUT /api/v1/users/:id
    BE->>DB: Ambil data lama, UPDATE users WHERE id AND role = 'staf'
    BE->>DB: INSERT audit_logs (UPDATE_USER, old_data & new_data)
    BE-->>FE: 200 {employee}

    O->>FE: Ubah profil/email/sandi Owner atau ganti sandi staf
    FE->>BE: PATCH /api/v1/users/:id/password
    BE->>DB: Cek akun, verifikasi currentPassword jika ubah akun sendiri, UPDATE users
    BE->>DB: INSERT audit_logs (UPDATE_USER)
    opt Email atau kata sandi berubah & SMTP terkonfigurasi
        BE->>M: sendSecurityCredentialAlert() ke email lama & baru
    end
    BE-->>FE: 200 {name, email, emailSent}

    O->>FE: Hapus akun staf
    FE->>BE: DELETE /api/v1/users/:id
    BE->>DB: DELETE users WHERE id AND role = 'staf'
    BE->>DB: INSERT audit_logs (DELETE_USER)
    BE-->>FE: 200 Akun staf berhasil dihapus
```
