# AI Service – Capstone A26-CS024 (Sun Orange Caravan)

Layanan AI untuk aplikasi rekapitulasi transaksi **Sun Orange Caravan – Juice & Smoothies Bar**. Dikerjakan oleh tim Next-Gen AI Engineer (Nadilah Nur Salsabilah & Fahri Khusaini).

Layanan ini menyediakan dua fitur:
1. **Deteksi anomali** – menandai transaksi janggal sebagai "data perlu diperiksa".
2. **Ringkasan naratif** – menyusun kalimat ringkasan penjualan dengan Gemini.

> Status: **v0.2**. Endpoint deteksi anomali masih memakai aturan sederhana (dummy) agar tim Full-Stack bisa integrasi lebih dulu. Akan diganti model ML terpilih dari eksperimen di `notebooks/`.

---

## 1. Masalah yang diselesaikan

Staf Sun Orange Caravan memindahkan transaksi dari POS KasirQ ke spreadsheet secara manual, sehingga rawan salah input. Model deteksi anomali membantu pemilik menemukan transaksi yang perlu dicek ulang tanpa memeriksa ribuan baris satu per satu.

### Pembagian deteksi anomali

| Jenis anomali | Contoh | Ditangani oleh |
|---|---|---|
| `harga_beda_menu` | Harga tidak sesuai menu resmi | **AE (model ML)** |
| `qty_tidak_wajar` | Qty jauh di atas kebiasaan (mis. 40) | **AE (model ML)** |
| `duplikat_mirip` | Pesanan sama terinput 2x dengan invoice berbeda dalam beberapa menit | **AE (model ML)** |
| `total_tidak_sesuai` | Total ≠ harga × qty | DS (aturan pasti) |
| `duplikat_persis` | Baris identik (invoice & waktu sama) | DS (aturan pasti) |
| `data_kosong` | Ada kolom kosong | DS (aturan pasti) |

Hasil penandaan model digabung dengan penanda validasi DS, lalu ditampilkan sebagai jumlah "data perlu diperiksa" di dashboard.

---

## 2. Sumber data

Data **sintetis** buatan tim Data Science (pemilik UMKM tidak memberikan data asli; tidak ada data pelanggan).

| File | Isi |
|---|---|
| `data/transaksi_clean_labeled.csv` | 5.265 baris transaksi (Agu–Okt 2026), format sudah bersih, berlabel `is_anomaly` & `jenis_anomali` |
| `data/menu_master.csv` | 27 menu & harga resmi |

Kolom utama: `tanggal` (`YYYY-MM-DD HH:MM:SS`), `invoice`, `produk`, `harga`, `qty`, `total`, `metode_bayar`.

Sebaran label: `normal` 4.881 baris, tiap jenis anomali 64 baris (±7% anomali).

---

## 3. Preprocessing

1. **Filter** ke 4 kelas milik AE: `normal`, `harga_beda_menu`, `qty_tidak_wajar`, `duplikat_mirip` → 5.073 baris.
2. **Missing value**: hanya ada pada kelas `data_kosong` (milik DS), sehingga ikut terbuang saat filter. Tidak perlu imputasi.
3. **Tipe data**: `harga`, `qty`, `total` diubah ke integer; `tanggal` ke datetime.
4. **Feature engineering**:

| Fitur | Cara hitung | Untuk mendeteksi |
|---|---|---|
| `selisih_rasio` | \|harga ÷ harga menu − 1\| | `harga_beda_menu` |
| `qty` | Nilai qty langsung | `qty_tidak_wajar` |
| `menit_ke_baris_mirip` | Selisih menit ke baris sebelumnya dengan produk, harga, qty, total & metode bayar sama tetapi invoice berbeda (maks. 60) | `duplikat_mirip` |
| `ada_baris_mirip` | 1 jika `menit_ke_baris_mirip` ≤ 5 | `duplikat_mirip` |

5. **Scaling** dengan `StandardScaler` untuk algoritma berbasis jarak (KNN, SVC).

Fungsi feature engineering yang sama dipakai saat training dan di API, agar tidak terjadi *training–serving skew*.

---

## 4. Model & evaluasi

**Jenis masalah:** klasifikasi multiclass dengan data tidak seimbang (*imbalanced*).

**Algoritma yang dibandingkan:**

| Algoritma | Pendekatan | Catatan |
|---|---|---|
| K-Nearest Neighbors | Supervised | Perlu scaling |
| Decision Tree | Supervised | `class_weight="balanced"` |
| Random Forest | Supervised | `class_weight="balanced"` |
| SVC | Supervised | Perlu scaling, `class_weight="balanced"` |
| Gaussian Naive Bayes | Supervised | Baseline |
| Isolation Forest | Unsupervised | Pembanding tanpa label, karena data nyata UMKM tidak berlabel |

**Metrik:** precision, recall, F1 (biner anomali vs normal) dan F1-macro (per jenis). Accuracy tidak dipakai karena data imbalanced.

**Validasi:** Stratified K-Fold cross-validation (5 fold).


### Hasil perbandingan

> TODO: isi dari hasil notebook.

| Algoritma | Precision | Recall | F1 | F1-macro |
|---|---|---|---|---|
| KNN | | | | |
| Decision Tree | | | | |
| Random Forest | | | | |
| SVC | | | | |
| Gaussian NB | | | | |
| Isolation Forest | | | | – |

### Model terpilih & alasan

> TODO: tulis model terpilih dan alasannya (F1, kestabilan, kemampuan memprediksi jenis anomali, feature importance).

---
## 5. Preprocessing & feature engineering

Kolom mentah (`produk`, `harga`, `qty`) belum cukup untuk mendeteksi anomali, karena pola janggalnya baru terlihat bila dibandingkan dengan harga menu atau dengan baris lain. Karena itu dibuat 4 fitur turunan, masing-masing untuk satu jenis anomali:

| Fitur | Cara hitung | Untuk mendeteksi |
|---|---|---|
| `selisih_rasio` | \|harga ÷ harga menu − 1\| | `harga_beda_menu` |
| `qty` | Nilai qty langsung | `qty_tidak_wajar` |
| `menit_ke_baris_mirip` | Selisih menit ke baris sebelumnya yang produk, harga, qty, total & metode bayarnya sama tetapi invoice berbeda (maks. 60) | `duplikat_mirip` |
| `ada_baris_mirip` | 1 jika `menit_ke_baris_mirip` ≤ 5, selain itu 0 | `duplikat_mirip` |

**Alasan pemilihan fitur:**
- **`selisih_rasio`**: harga normal tiap menu berbeda, sehingga harga mentah tidak bisa dibandingkan langsung. Dengan membandingkannya ke `menu_master`, semua menu memiliki skala yang sama (0 = sesuai menu). Nilai absolut dipakai karena harga anomali bisa lebih murah maupun lebih mahal.
- **`qty`**: qty normal berkisar 1–5, sedangkan qty tidak wajar jauh di atasnya, sehingga cukup dipakai langsung tanpa transformasi.
- **`menit_ke_baris_mirip`**: duplikat mirip terlihat normal bila dilihat per baris; anomalinya baru tampak bila dibandingkan dengan baris lain. Fitur ini meringkas hubungan antarbaris menjadi satu angka. Nilai dibatasi 60 menit agar baris tanpa kembaran tidak bernilai ekstrem.
- **`ada_baris_mirip`**: versi biner dari fitur sebelumnya, memberi sinyal tegas bagi model yang kurang baik membaca batas dari nilai kontinu.

**Kolom yang tidak dipakai:** `invoice` dan `row_id` hanya ID; `produk` dan `metode_bayar` sudah terwakili lewat `selisih_rasio` dan kunci pencarian duplikat; `total` sudah sebanding dengan harga × qty.


---

## 5. Ringkasan naratif (Gemini)

Dashboard menampilkan 2–3 kalimat ringkasan penjualan yang mudah dipahami pemilik.

**Prinsip desain:**
- **Angka dihitung sistem, bukan AI.** Backend menghitung total pendapatan, jumlah transaksi, menu terlaris, dll., lalu mengirimkannya ke `/summary`. Gemini hanya menyusun kalimat, sehingga angka di ringkasan selalu sama dengan rekapitulasi.
- **Dipanggil dari server, bukan front-end**, agar API key tidak terekspos di browser.
- **Hanya data agregat yang dikirim** ke Gemini; tidak ada data per transaksi maupun data pelanggan.

**Model:** `gemini-2.5-flash` (dapat diganti lewat environment variable `GEMINI_MODEL`).

**Prompt** (lihat `app/summary.py`):
```
Kamu adalah asisten untuk pemilik UMKM jus dan smoothies.
Tulis ringkasan penjualan dalam 2-3 kalimat, bahasa Indonesia yang santai dan mudah dipahami.
Gunakan HANYA angka di bawah ini, jangan menambah atau menghitung angka baru.

Periode: ...
Total pendapatan: ...
Jumlah transaksi: ...
Menu terlaris: ...
Metode pembayaran (%): ...
Data perlu diperiksa: ...
```

**Penanganan kegagalan:** jika API key kosong, Gemini lambat, terkena rate limit, atau kuota habis, endpoint mengembalikan `503` dengan pesan `"Ringkasan sedang tidak tersedia"`. Backend cukup menampilkan pesan tersebut; fitur lain (rekap, deteksi anomali, unduh Excel) tetap berjalan.

---

## 6. Library

| Library | Kegunaan |
|---|---|
| pandas, numpy | Pengolahan data |
| scikit-learn | Model & evaluasi |
| joblib | Menyimpan model (`models/*.pkl`) |
| FastAPI, uvicorn, pydantic | REST API |
| google-genai | Gemini API untuk ringkasan naratif |
| python-dotenv | Membaca API key dari `.env` |

---

## 7. API

Base URL lokal: `http://127.0.0.1:8000` · Dokumentasi interaktif: `/docs`

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/health` | Cek service hidup |
| POST | `/detect-anomaly` | Deteksi anomali transaksi |
| POST | `/summary` | Ringkasan naratif penjualan (Gemini) |

### `POST /detect-anomaly`

Request:
```json
{
  "transactions": [
    {
      "invoice": "INV-20260801-0001",
      "tanggal": "2026-08-01 10:33:25",
      "produk": "Mango Sky",
      "harga": 25000,
      "qty": 1,
      "total": 25000,
      "metode_bayar": "QRIS"
    }
  ]
}
```

Response:
```json
{
  "results": [
    {
      "invoice": "INV-20260801-0001",
      "is_anomaly": false,
      "score": 0.05,
      "jenis_anomali": null
    }
  ],
  "total_anomali": 0
}
```

`jenis_anomali`: `harga_beda_menu`, `qty_tidak_wajar`, `duplikat_mirip`, atau `null`.

### `POST /summary`

Angka dihitung sistem (backend); Gemini hanya menyusun kalimat.

Request:
```json
{
  "periode": "2026-08-01 s/d 2026-08-31",
  "total_pendapatan": 52000000,
  "jumlah_transaksi": 1100,
  "menu_terlaris": "Pure Local",
  "rekap_metode_bayar": {"Tunai": 42, "QRIS": 46, "Transfer": 12},
  "jumlah_data_perlu_diperiksa": 12
}
```

Response:
```json
{ "ringkasan": "Selama Agustus, penjualan mencapai Rp52 juta dari 1.100 transaksi..." }
```

### Kode error

| Kode | Arti |
|---|---|
| 400 | Format data salah / kolom kurang |
| 500 | Model gagal memproses |
| 503 | Gemini lambat / kuota habis (fitur lain tetap berjalan) |

### Contoh integrasi dari backend (Node.js + Express)

```js
const AI_SERVICE_URL = process.env.AI_SERVICE_URL; // mis. http://127.0.0.1:8000

async function detectAnomaly(transactions) {
  const res = await fetch(`${AI_SERVICE_URL}/detect-anomaly`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transactions }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error); // 400 / 500
  }
  return res.json(); // { results: [...], total_anomali }
}

async function getSummary(rekap) {
  const res = await fetch(`${AI_SERVICE_URL}/summary`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(rekap),
    signal: AbortSignal.timeout(30000),
  });
  if (res.status === 503) return null; // tampilkan "Ringkasan sedang tidak tersedia"
  return (await res.json()).ringkasan;
}
```

> Catatan: data yang dikirim ke `/detect-anomaly` sebaiknya sudah melewati pembersihan DS (format tanggal & angka standar).

---

## 8. Environment variable

Salin `.env.example` menjadi `.env`. File `.env` tidak ikut di-commit (sudah ada di `.gitignore`).

| Variable | Wajib | Default | Keterangan |
|---|---|---|---|
| `GEMINI_API_KEY` | Ya (untuk `/summary`) | – | API key dari Google AI Studio |
| `GEMINI_MODEL` | Tidak | `gemini-2.5-flash` | Nama model Gemini |

---

## 9. Cara menjalankan

```bash
cd ai-service
python -m venv venv
venv\Scripts\activate           # Mac/Linux: source venv/bin/activate
pip install -r requirements.txt
copy .env.example .env          # Mac/Linux: cp .env.example .env, lalu isi GEMINI_API_KEY
uvicorn app.main:app --reload
```

Buka http://127.0.0.1:8000/docs untuk mencoba endpoint.

---

## 8. Struktur folder

```
ai-service/
├── app/
│   ├── main.py      # endpoint FastAPI
│   ├── schemas.py   # format request/response (kontrak API)
│   ├── model.py     # deteksi anomali
│   └── summary.py   # ringkasan Gemini
├── data/            # dataset sintetis & menu resmi
├── models/          # model terlatih (.pkl)
├── notebooks/       # eksperimen & perbandingan model
├── requirements.txt
└── .env.example
```

---

## 9. Keterbatasan

- Model dilatih pada data sintetis; pola penjualan adalah asumsi tim DS dan perlu diuji ulang bila ada data nyata.
- `duplikat_mirip` sulit dibedakan dari pesanan sah yang kebetulan identik dalam waktu berdekatan, sehingga masih ada sedikit salah tandai (*false positive*).
- Model hanya mengenali jenis anomali yang ada di data latih.

---

## TODO

- [x] Format data & daftar menu dari tim DS
- [ ] Eksperimen & perbandingan model di notebook
- [ ] Isi tabel hasil & alasan pemilihan model
- [ ] Ganti logika dummy di `app/model.py` dengan model terpilih
- [ ] Uji `/summary` dengan API key Gemini
- [ ] Deploy (Render / Railway / Hugging Face Spaces)
