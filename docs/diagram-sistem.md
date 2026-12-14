# Diagram Sistem — Sun Orange Caravan (POS Rekap)

Dokumen ini berisi diagram arsitektur, ERD, use case, activity, dan sequence untuk aplikasi rekap transaksi Sun Orange Caravan. Semua diagram disusun dari kode di branch `develop` (commit `e87dc28`, 10 Desember 2026) dan ditulis dengan [Mermaid](https://mermaid.js.org/), sehingga tampil langsung di GitHub.

**Daftar isi**
1. [Arsitektur sistem](#1-arsitektur-sistem)
2. [ERD database](#2-erd-database)
3. [Use case](#3-use-case)
4. [Activity diagram — unggah sampai laporan](#4-activity-diagram--unggah-sampai-laporan)
5. [Sequence diagram](#5-sequence-diagram)
   - [5.1 Login](#51-login)
   - [5.2 Unggah transaksi + deteksi anomali AI](#52-unggah-transaksi--deteksi-anomali-ai)
   - [5.3 Ringkasan penjualan Gemini](#53-ringkasan-penjualan-gemini)
   - [5.4 Rekapitulasi & ekspor laporan](#54-rekapitulasi--ekspor-laporan)
   - [5.5 Kelola akun staf](#55-kelola-akun-staf)

---

## 1. Arsitektur sistem

```mermaid
flowchart LR
    subgraph Pengguna
        OW([Owner])
        ST([Staf / Kasir])
    end

    subgraph FE["Frontend — React + Vite"]
        UI["Halaman: Login, Dashboard,<br/>Unggah, Rekapitulasi,<br/>Log Audit, Pengaturan"]
    end

    subgraph BE["Backend — Node.js + Express 5"]
        API["REST API /api/v1<br/>auth · transactions · dashboard<br/>recap · users · audit-logs"]
        MW["Middleware<br/>JWT verifyToken · authorizeRole<br/>multer (upload berkas)"]
        SVC["Services<br/>fileParsers · transactionNormalizer<br/>aiClient · auditLogger · emailService"]
    end

    subgraph AI["ai-service — Python FastAPI"]
        DET["POST /detect-anomaly<br/>Random Forest (anomaly_model.pkl)"]
        SUM["POST /summary<br/>prompt terstruktur + saran"]
        HLT["GET /health"]
    end

    DB[("PostgreSQL<br/>sun_orange_caravan")]
    GEM["Google Gemini API<br/>gemini-3.5-flash-lite"]
    SMTP["SMTP (Gmail)<br/>notifikasi keamanan akun"]
    POS[/"Berkas POS KasirQ<br/>.csv · .xlsx · .db"/]

    OW --> UI
    ST --> UI
    POS -. diunggah .-> UI
    UI -- "HTTP + Bearer JWT (axios)" --> API
    API --> MW --> SVC
    SVC -- SQL --> DB
    SVC -- "HTTP JSON" --> DET
    SVC -- "HTTP JSON" --> SUM
    SUM -- "data agregat saja" --> GEM
    SVC -- "email" --> SMTP
```

**Catatan**
- Frontend tidak pernah memanggil ai-service atau Gemini secara langsung. Semua lewat backend, sehingga API key Gemini hanya ada di server ai-service.
- Fitur saran di `/summary` (`build_saran()`) berasal dari branch `feature/ai-summary-advice` yang belum di-merge ke `develop`.
- Ke Gemini hanya dikirim data agregat (total, jumlah transaksi, menu terlaris, persentase metode bayar). Tidak ada data per transaksi.

---

## 2. ERD database

Skema di bawah mengikuti file migration di `backend/migrations/`.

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
        varchar status "success | anomaly | balanced"
        timestamptz created_at
    }

    transactions {
        bigserial id PK
        varchar upload_id FK
        varchar receipt_no "nomor invoice"
        date transaction_date
        time transaction_time
        varchar cashier
        varchar shift
        varchar payment_method "tunai | qris | debit | transfer"
        varchar status "sukses | void"
        bigint total_amount
        boolean is_anomaly "hasil AI"
        varchar anomaly_type "harga_beda_menu | qty_tidak_wajar | duplikat_mirip"
        text anomaly_note "skor AI"
        timestamptz created_at
    }

    transaction_items {
        bigserial id PK
        bigint transaction_id FK
        varchar menu_name
        int qty "lebih dari 0"
        bigint unit_price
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
        varchar entity_type "AUTH | UPLOAD | USER | ..."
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
- `transactions` punya aturan unik `(receipt_no, transaction_date, cashier)` di migration. Kode upload saat ini memakai `(receipt_no, transaction_date)` dan tidak mengisi `cashier`, jadi migration perlu disesuaikan (lihat `laporan_temuan_e2e.md`, temuan nomor 3).
- Tabel `authentications` dibuat di migration tetapi belum dipakai kode (login memakai JWT tanpa disimpan).
- Relasi berhenti dengan aman: menghapus upload ikut menghapus transaksi dan itemnya (`CASCADE`), sedangkan menghapus user tidak menghapus log audit dan ringkasan (`SET NULL`). User yang masih punya upload tidak bisa dihapus (`RESTRICT`).

---

## 3. Use case

```mermaid
flowchart LR
    OW([Owner])
    ST([Staf / Kasir])
    AIS[["ai-service<br/>(sistem eksternal)"]]
    GEM[["Gemini API<br/>(sistem eksternal)"]]

    subgraph SYS["Sistem POS Rekap Sun Orange Caravan"]
        UC1(["Login"])
        UC2(["Unggah berkas transaksi POS"])
        UC3(["Validasi berkas"])
        UC4(["Deteksi anomali AI"])
        UC5(["Lihat dashboard & data perlu diperiksa"])
        UC6(["Buat ringkasan penjualan AI"])
        UC7(["Lihat rekapitulasi penjualan"])
        UC8(["Ekspor laporan PDF / Excel / CSV"])
        UC9(["Lihat log audit"])
        UC10(["Kelola akun staf"])
        UC11(["Ubah profil & kata sandi"])
    end

    OW --- UC1
    OW --- UC2
    OW --- UC5
    OW --- UC6
    OW --- UC7
    OW --- UC8
    OW --- UC9
    OW --- UC10
    OW --- UC11

    ST --- UC1
    ST --- UC2
    ST --- UC5
    ST --- UC6
    ST --- UC7
    ST --- UC8
    ST --- UC11

    UC2 -. "include" .-> UC3
    UC2 -. "include" .-> UC4
    UC4 --- AIS
    UC6 --- AIS
    AIS --- GEM
```

**Catatan hak akses**
- **Log audit** dan **kelola akun staf** hanya untuk owner (`authorizeRole("owner")`).
- Staf hanya melihat data dari berkas yang ia unggah sendiri. Owner melihat seluruh data.

---

## 4. Activity diagram — unggah sampai laporan

```mermaid
flowchart TD
    A([Mulai]) --> B["Pengguna login"]
    B --> C["Buka halaman Unggah Transaksi"]
    C --> D["Pilih berkas .csv / .xlsx / .db<br/>dan mode tanggal (satu hari / semua)"]
    D --> E["Backend memvalidasi berkas<br/>(POST /transactions/validate)"]
    E --> F{"Format, ekstensi,<br/>dan kolom wajib sesuai?"}
    F -- Tidak --> G["Tampilkan pesan error<br/>(INVALID_FILE / SCHEMA_MISMATCH / ...)"]
    G --> D
    F -- Ya --> H["Tampilkan ringkasan: jumlah transaksi,<br/>total nilai, metode bayar,<br/>baris ditolak validasi"]
    H --> I["Klik Simpan & Proses Rekap<br/>(POST /transactions/upload)"]
    I --> J{"Berkas yang sama<br/>sudah pernah diunggah?"}
    J -- Ya --> K["Tolak: DUPLICATE_FILE (409)"]
    J -- Tidak --> L["Simpan upload, transaksi baru,<br/>dan item ke PostgreSQL"]
    L --> M["Kirim transaksi ke ai-service<br/>POST /detect-anomaly"]
    M --> N{"ai-service<br/>merespons?"}
    N -- Ya --> O["Tandai transaksi anomali:<br/>is_anomaly, anomaly_type, skor"]
    N -- Tidak --> P["Lewati deteksi AI,<br/>kirim peringatan ke pengguna"]
    O --> Q["Perbarui statistik upload<br/>+ catat log audit UPLOAD_POS"]
    P --> Q
    Q --> R["Dashboard menampilkan KPI<br/>dan data perlu diperiksa"]
    R --> S{"Minta ringkasan AI?"}
    S -- Ya --> T["Backend hitung angka agregat<br/>→ ai-service /summary → Gemini"]
    T --> U["Ringkasan + saran tampil<br/>dan disimpan di ai_summaries"]
    S -- Tidak --> V
    U --> V["Buka Rekapitulasi, pilih periode<br/>(hanya transaksi non-anomali & sukses)"]
    V --> W{"Ekspor laporan?"}
    W -- Ya --> X["Unduh PDF / Excel / CSV"]
    W -- Tidak --> Y([Selesai])
    X --> Y
```

---

## 5. Sequence diagram

### 5.1 Login

```mermaid
sequenceDiagram
    autonumber
    actor U as Owner / Staf
    participant FE as Frontend (React)
    participant BE as Backend (Express)
    participant DB as PostgreSQL

    U->>FE: Pilih tab Owner/Staf, isi email & kata sandi
    FE->>BE: POST /api/v1/auth/login {identifier, password, role}
    BE->>BE: Validasi input (Joi)
    BE->>DB: SELECT user WHERE email / username
    DB-->>BE: Data user (hash password, role, is_active)

    alt Akun tidak ditemukan
        BE-->>FE: 404 USER_NOT_FOUND
    else Akun nonaktif
        BE-->>FE: 403 ACCOUNT_INACTIVE
    else Kata sandi salah
        BE-->>FE: 401 WRONG_PASSWORD
    else Tab peran tidak cocok
        BE->>DB: INSERT audit_logs (LOGIN_FAILED)
        BE-->>FE: 403 ROLE_MISMATCH
    else Berhasil
        BE->>BE: bcrypt.compare cocok, buat JWT (12 jam)
        BE->>DB: INSERT audit_logs (LOGIN_SUCCESS)
        BE-->>FE: 200 {accessToken, user}
        FE->>FE: Simpan token & user di localStorage
        FE-->>U: Arahkan ke Dashboard
    end
```

### 5.2 Unggah transaksi + deteksi anomali AI

```mermaid
sequenceDiagram
    autonumber
    actor U as Owner / Staf
    participant FE as Frontend
    participant BE as Backend
    participant DB as PostgreSQL
    participant AI as ai-service (FastAPI)
    participant RF as Model Random Forest

    U->>FE: Pilih berkas POS + mode tanggal
    FE->>BE: POST /transactions/validate (multipart, Bearer JWT)
    BE->>BE: Cek signature berkas, parse, cek kolom wajib,<br/>normalisasi baris, kelompokkan per invoice
    BE-->>FE: 200 ringkasan + baris yang ditolak validasi
    FE-->>U: Tampilkan Verifikasi Skema POS

    U->>FE: Klik "Simpan & Proses Rekap"
    FE->>BE: POST /transactions/upload
    BE->>BE: prepareUpload() (validasi ulang)
    BE->>DB: Cek file_hash + date_mode
    alt Berkas sudah pernah diunggah
        BE-->>FE: 409 DUPLICATE_FILE
    else Berkas baru
        BE->>DB: BEGIN
        BE->>DB: INSERT transaction_uploads
        BE->>DB: INSERT transactions ... ON CONFLICT DO NOTHING
        BE->>DB: INSERT transaction_items
        BE->>AI: POST /detect-anomaly {transactions: [invoice, tanggal,<br/>produk, harga, qty, total, metode_bayar]}
        AI->>AI: build_features(): selisih_rasio, qty,<br/>menit_ke_baris_mirip, ada_baris_mirip
        AI->>RF: predict_proba()
        RF-->>AI: Kelas + probabilitas
        AI-->>BE: 200 {results: [is_anomaly, score, jenis_anomali], total_anomali}
        opt ai-service tidak merespons / timeout
            BE->>BE: Lewati deteksi AI, siapkan warning
        end
        BE->>DB: UPDATE transactions SET is_anomaly, anomaly_type, anomaly_note
        BE->>DB: UPDATE transaction_uploads (total, duplikat, anomaly_count, status)
        BE->>DB: INSERT audit_logs (UPLOAD_POS)
        BE->>DB: COMMIT
        BE-->>FE: 201 {upload, summary, anomalies, warning}
        FE-->>U: Tampilkan hasil + jumlah data perlu diperiksa
    end
```

### 5.3 Ringkasan penjualan Gemini

```mermaid
sequenceDiagram
    autonumber
    actor U as Owner / Staf
    participant FE as Frontend (Dashboard)
    participant BE as Backend
    participant DB as PostgreSQL
    participant AI as ai-service /summary
    participant G as Gemini API

    U->>FE: Buka Dashboard
    FE->>BE: GET /dashboard/summary
    BE->>DB: Hitung KPI + ambil ringkasan AI terakhir
    BE-->>FE: KPI, breakdown anomali, aiSummary
    U->>FE: Klik "Perbarui"
    FE->>BE: POST /dashboard/summary/generate
    BE->>DB: Hitung periode, total pendapatan, jumlah transaksi,<br/>menu terlaris, % metode bayar, jumlah anomali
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
    BE-->>FE: 201 {kpi, aiSummary, warning}
    FE-->>U: Tampilkan ringkasan + waktu diperbarui
```

### 5.4 Rekapitulasi & ekspor laporan

```mermaid
sequenceDiagram
    autonumber
    actor U as Owner / Staf
    participant FE as Frontend (Rekapitulasi)
    participant BE as Backend
    participant DB as PostgreSQL

    U->>FE: Pilih Harian / Mingguan / Bulanan atau rentang tanggal
    FE->>BE: GET /recap?period&startDate&endDate
    BE->>DB: KPI, grafik per tanggal, rekap per produk, per metode bayar<br/>(WHERE is_anomaly = FALSE AND status = 'sukses')
    Note over BE,DB: Staf hanya melihat data dari upload miliknya
    DB-->>BE: Hasil agregasi
    BE-->>FE: 200 data rekap
    FE-->>U: Kartu KPI, grafik, tabel produk, metode bayar

    U->>FE: Klik "Ekspor Laporan" → pilih format
    alt PDF
        FE->>BE: GET /recap/export/pdf
        BE->>BE: Susun dokumen (pdfkit)
    else Excel
        FE->>BE: GET /recap/export/excel
        BE->>BE: Susun workbook
    else CSV
        FE->>BE: GET /recap/export/csv
        BE->>DB: Ambil data transaksi mentah
    end
    BE-->>FE: Berkas laporan
    FE-->>U: Berkas terunduh
```

### 5.5 Kelola akun staf

```mermaid
sequenceDiagram
    autonumber
    actor O as Owner
    participant FE as Frontend (Pengaturan)
    participant BE as Backend
    participant DB as PostgreSQL
    participant M as SMTP (email)

    O->>FE: Klik "+ Tambah Akun Staf", isi nama, email, kata sandi
    FE->>BE: POST /users (Bearer JWT owner)
    BE->>BE: authorizeRole("owner"), validasi Joi, hash bcrypt
    BE->>DB: INSERT users (role = staf)
    alt Email / username sudah dipakai
        BE-->>FE: 409 konflik
    else Berhasil
        BE->>DB: INSERT audit_logs (CREATE_USER)
        BE-->>FE: 201 data staf
    end

    O->>FE: Edit data staf (PUT /users/:id) atau ganti email / kata sandi
    FE->>BE: PATCH /users/:id/password
    BE->>DB: Cek akun, verifikasi kata sandi lama, UPDATE users
    BE->>DB: INSERT audit_logs (UPDATE_USER)
    opt Email atau kata sandi berubah & SMTP sudah diatur
        BE->>M: Kirim notifikasi keamanan akun
    end
    BE-->>FE: 200 berhasil

    O->>FE: Hapus akun staf
    FE->>BE: DELETE /users/:id
    BE->>DB: DELETE users WHERE role = 'staf'
    BE->>DB: INSERT audit_logs (DELETE_USER)
    BE-->>FE: 200 terhapus
```
