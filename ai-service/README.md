# AI Service – Capstone A26-CS024 (Sun Orange Caravan)

Layanan AI untuk aplikasi rekapitulasi transaksi **Sun Orange Caravan – Juice & Smoothies Bar**. Dikerjakan oleh tim Next-Gen AI Engineer (Nadilah Nur Salsabilah & Fahri Khusaini).

Layanan ini menyediakan dua fitur:
1. **Deteksi anomali** – menandai transaksi janggal sebagai "data perlu diperiksa".
2. **Ringkasan naratif** – menyusun kalimat ringkasan penjualan dengan Gemini.

> Status: **v0.3**. Model deteksi anomali (Random Forest) sudah dilatih di `notebooks/anomaly_detection.ipynb` dan dipakai endpoint `/detect-anomaly` lewat `models/anomaly_model.pkl`. Bila file model belum ada, API memakai aturan sederhana sebagai cadangan; statusnya terlihat di `GET /health`.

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

Data **sintetis** buatan tim Data Science. Pemilik UMKM tidak memberikan data transaksi asli, dan dataset tidak memuat data pelanggan.

| File | Isi |
|---|---|
| `data/transaksi_clean_labeled.csv` | 5.265 baris transaksi (Agu–Okt 2026), format sudah bersih, berlabel `is_anomaly` & `jenis_anomali` |
| `data/menu_master.csv` | 27 menu & harga resmi |

Kolom utama: `tanggal` (`YYYY-MM-DD HH:MM:SS`), `invoice`, `produk`, `harga`, `qty`, `total`, `metode_bayar`.

Sebaran label di seluruh dataset: `normal` 4.881 baris dan tiap jenis anomali 64 baris (6 jenis, ±7%). Setelah difilter ke kelas milik AE, tersisa **5.073 baris dengan 192 anomali (±3,8%)**.

---

## 3. Preprocessing & feature engineering

1. **Filter** ke 4 kelas milik AE: `normal`, `harga_beda_menu`, `qty_tidak_wajar`, `duplikat_mirip` → 5.073 baris.
2. **Missing value**: hanya ada pada kelas `data_kosong` (milik DS), sehingga ikut terbuang saat filter. Tidak perlu imputasi.
3. **Tipe data**: `harga`, `qty`, `total` diubah ke integer (sebelumnya terbaca float karena NaN di baris `data_kosong`); `tanggal` ke datetime.
4. **Feature engineering**: kolom mentah belum cukup untuk mendeteksi anomali, karena pola janggalnya baru terlihat bila dibandingkan dengan harga menu atau dengan baris lain. Karena itu dibuat 4 fitur turunan:

| Fitur | Cara hitung | Untuk mendeteksi |
|---|---|---|
| `selisih_rasio` | \|harga ÷ harga menu − 1\| | `harga_beda_menu` |
| `qty` | Nilai qty langsung | `qty_tidak_wajar` |
| `menit_ke_baris_mirip` | Selisih menit ke baris sebelumnya yang produk, harga, qty, total & metode bayarnya sama tetapi invoice berbeda (maks. 60) | `duplikat_mirip` |
| `ada_baris_mirip` | 1 jika `menit_ke_baris_mirip` ≤ 5, selain itu 0 | `duplikat_mirip` |

**Alasan pemilihan fitur:**
- **`selisih_rasio`**: harga normal tiap menu berbeda, sehingga harga mentah tidak bisa dibandingkan langsung. Dengan membandingkannya ke `menu_master`, semua menu memiliki skala yang sama (0 = sesuai menu). Nilai absolut dipakai karena harga anomali bisa lebih murah maupun lebih mahal.
- **`qty`**: qty normal berkisar 1–5, sedangkan qty tidak wajar jauh di atasnya, sehingga cukup dipakai langsung.
- **`menit_ke_baris_mirip`**: duplikat mirip terlihat normal bila dilihat per baris; anomalinya baru tampak bila dibandingkan dengan baris lain. Fitur ini meringkas hubungan antarbaris menjadi satu angka. Nilai dibatasi 60 menit agar baris tanpa kembaran tidak bernilai ekstrem.
- **`ada_baris_mirip`**: versi biner dari fitur sebelumnya.

**Kolom yang tidak dipakai:** `invoice` dan `row_id` hanya ID; `produk` dan `metode_bayar` sudah terwakili lewat `selisih_rasio` dan kunci pencarian duplikat; `total` sebanding dengan harga × qty. Karena semua fitur numerik dan label target dapat diterima langsung oleh scikit-learn, tidak diperlukan encoding.

5. **Scaling** dengan `StandardScaler`, hanya untuk KNN (berbasis jarak), di dalam `make_pipeline` agar scaling hanya dipelajari dari data latih.

Feature engineering ditulis satu kali di `app/features.py` (fungsi `build_features`) dan dipakai bersama oleh notebook training, notebook evaluasi, dan API, agar tidak terjadi *training–serving skew*.

---

## 4. Model & evaluasi

**Jenis masalah:** klasifikasi multiclass (4 kelas) dengan data tidak seimbang.

**Pembagian data:** 70% train dan 30% test, `stratify` berdasarkan `jenis_anomali`, `random_state=42` (±19 baris uji per jenis anomali). Validation set terpisah tidak dibuat; fungsinya digantikan **Stratified 5-Fold Cross-Validation yang dijalankan hanya di data train**, sehingga data test tidak ikut dilihat saat memilih model dan hanya dipakai untuk penilaian akhir.

**Metrik:** precision, recall, F1 (biner: anomali vs normal) dan F1-macro (rata-rata F1 per kelas). Accuracy tidak dipakai karena data tidak seimbang: model yang selalu menebak `normal` pun mendapat accuracy ±96%.

**Model yang dibandingkan:**

| Model | Cara kerja | Setelan |
|---|---|---|
| Random Forest | *Ensemble* 200 decision tree dengan sampel & subset fitur acak, hasil ditentukan voting | `n_estimators=200`, `class_weight="balanced"` |
| K-Nearest Neighbors | Label mayoritas dari 5 transaksi paling mirip di data latih | `n_neighbors=5`, `StandardScaler` |

### Hasil perbandingan

| Model | Precision | Recall | F1 | F1-macro | CV F1 (5-fold, data train) | CV F1-macro |
|---|---|---|---|---|---|---|
| **Random Forest** | 0,950 | 1,000 | 0,974 | 0,981 | 0,978 ± 0,013 | 0,985 |
| KNN | 0,950 | 1,000 | 0,974 | 0,981 | 0,982 ± 0,016 | 0,987 |

**Confusion matrix (test set, sama untuk kedua model):**

| Aktual \ Prediksi | normal | harga_beda_menu | qty_tidak_wajar | duplikat_mirip |
|---|---|---|---|---|
| normal | 1.462 | 0 | 0 | 3 |
| harga_beda_menu | 0 | 19 | 0 | 0 |
| qty_tidak_wajar | 0 | 0 | 19 | 0 |
| duplikat_mirip | 0 | 0 | 0 | 19 |

Semua anomali tertangkap (recall 1,000). Satu-satunya kesalahan adalah 3 transaksi normal yang ditebak `duplikat_mirip` (lihat bagian Keterbatasan).

**Learning curve (F1-macro validasi, CV di data train):**

| Jumlah data latih | Random Forest | KNN |
|---|---|---|
| 284 | 0,976 ± 0,016 | 0,879 ± 0,068 |
| 649 | 0,976 ± 0,016 | 0,969 ± 0,027 |
| 1.014 | 0,980 ± 0,016 | 0,980 ± 0,016 |
| 2.840 | 0,987 ± 0,011 | 0,987 ± 0,011 |

Garis train dan validasi kedua model berdekatan, sehingga tidak ada tanda *overfitting*. Random Forest sudah stabil sejak data latih sedikit, sedangkan KNN baru stabil setelah ±1.000 baris.

### Model terpilih: Random Forest

Kedua model setara secara statistik: hasil di test set identik, dan selisih CV F1 (0,004) lebih kecil dari simpangan bakunya (±0,013–0,016). Random Forest dipilih karena pertimbangan praktis:

1. **Dapat dijelaskan** lewat *feature importance*: `qty` 0,33, `selisih_rasio` 0,33, `menit_ke_baris_mirip` 0,20, `ada_baris_mirip` 0,13.
2. **Tidak bergantung pada scaling**, sehingga lebih sederhana disajikan lewat API.
3. **Prediksi lebih efisien.** KNN harus menyimpan seluruh data latih dan membandingkan setiap transaksi baru dengan semuanya.
4. **Tidak sensitif terhadap pilihan `k`.**
5. **Lebih stabil saat data sedikit**, sesuai learning curve. Ini relevan untuk UMKM yang datanya masih terbatas.

Model disimpan di `models/anomaly_model.pkl` beserta urutan fiturnya.

### Eksperimen awal: 6 model

Sebelum memilih dua model di atas, dicoba 6 algoritma dengan fitur dan metrik yang sama (CV pada eksperimen ini masih dijalankan di seluruh data):

| Model | Pendekatan | Precision | Recall | F1 | F1-macro |
|---|---|---|---|---|---|
| Decision Tree | Supervised | 0,966 | 1,000 | 0,983 | 0,987 |
| KNN | Supervised | 0,950 | 1,000 | 0,974 | 0,981 |
| Random Forest | Supervised | 0,950 | 1,000 | 0,974 | 0,981 |
| SVC | Supervised | 0,919 | 1,000 | 0,958 | 0,971 |
| Isolation Forest | Unsupervised | 0,542 | 0,684 | 0,605 | – |
| Gaussian NB | Supervised | 0,039 | 1,000 | 0,075 | 0,495 |

Model supervised berbasis pohon dan jarak memberi hasil setara. Isolation Forest (tanpa label) jauh tertinggal dan tidak dapat menebak jenis anomali. Gaussian NB gagal karena mengasumsikan fitur berdistribusi normal, sedangkan fitur kami sebagian besar bernilai 0 dengan sedikit nilai ekstrem.

### Evaluasi pada data uji tambahan v2 (`testset_v2_clean_labeled.csv`)

Model `models/anomaly_model.pkl` (tanpa dilatih ulang) juga diuji pada data uji tambahan dari tim DS (`ds/dataset_sintetis/testset_v2_clean_labeled.csv`, 1.152 baris: 1.054 `normal`, 38 `duplikat_mirip`, 30 `harga_beda_menu`, 30 `qty_tidak_wajar`) di `notebooks/evaluasi_data_uji.ipynb` untuk menguji ketahanan terhadap pola anomali yang lebih sulit (*distribution shift*).

| Ringkasan (biner & macro) | Nilai |
|---|---|
| Precision (anomali) | 0,573 |
| Recall (anomali) | 0,439 |
| F1 (anomali) | 0,497 |
| F1-macro (4 kelas) | 0,547 |

| Kelas | Precision | Recall | F1 | Support | Ringkasan temuan |
|---|---|---|---|---|---|
| `duplikat_mirip` | 0,926 | 0,658 | 0,769 | 38 | Paling tahan; 13 lolos memiliki jeda mendekati 5 menit (`~4,87` mnt), hanya 2 *false positive* |
| `qty_tidak_wajar` | 0,375 | 0,600 | 0,462 | 30 | 12 lolos pada qty "nanggung" (7–10); 30 FP dari `normal_tapi_aneh` (`qty 11–15`) yang beririsan dengan data latih (`12–60`) |
| `harga_beda_menu` | 0,000 | 0,000 | 0,000 | 30 | Selisih harga tipis (5–15%) berada di bawah ambang split pohon yang dilatih pada selisih harga lebih besar |
| `normal` | 0,949 | 0,970 | 0,959 | 1.054 | 1.022/1.054 tepat (`30` FP ke `qty_tidak_wajar`, `2` FP ke `duplikat_mirip`) |

Model sengaja **tidak dilatih ulang pada set uji v2** untuk menghindari *data leakage*. Hasil ini menjadi bukti keterbatasan model saat distribusi pola bergeser: untuk operasional nyata nanti, data latih perlu diperkaya contoh batas (selisih harga 5–15% & jeda duplikat hingga 5 menit), sementara transaksi sah berjumlah besar tetap mengandalkan verifikasi manusia lewat tombol **Bukan Anomali** di aplikasi.

---

## 5. Penanganan data tidak seimbang

Anomali milik AE hanya ±3,8% dari data. Penanganan yang dilakukan:
- `class_weight="balanced"` pada Random Forest, agar kesalahan pada kelas anomali yang jarang diberi bobot lebih besar.
- `stratify` saat split dan Stratified K-Fold saat CV, agar proporsi tiap kelas sama di setiap bagian data.
- Metrik F1 dan F1-macro, bukan accuracy.

Teknik *oversampling* seperti SMOTE tidak dipakai karena recall sudah 1,000 tanpanya.

---

## 6. Peningkatan kinerja model

Semua angka di bawah memakai Random Forest kecuali disebutkan lain, dengan CV 5-fold di data train dan F1-macro di test set.

**Feature engineering (pengaruh terbesar):**

| Fitur yang dipakai | CV F1-macro | F1-macro test |
|---|---|---|
| Kolom mentah (`harga`, `qty`, `total`) | 0,552 | 0,545 |
| 4 fitur tanpa `selisih_rasio` | 0,622 | 0,611 |
| 4 fitur tanpa `menit_ke_baris_mirip` | 0,976 | 0,971 |
| 4 fitur tanpa `ada_baris_mirip` | 0,985 | 0,981 |
| **4 fitur lengkap** | **0,985** | **0,981** |

Feature engineering menaikkan F1-macro dari ±0,55 ke ±0,98. `selisih_rasio` adalah fitur terpenting, sedangkan `ada_baris_mirip` tidak menambah informasi karena sudah tercakup di `menit_ke_baris_mirip`.

**Penyetelan hyperparameter (GridSearchCV):**

| Model | Setelan | CV F1-macro | F1-macro test |
|---|---|---|---|
| Random Forest | Default (`n_estimators=200`) | 0,985 | 0,981 |
| Random Forest | Terbaik: `n_estimators=400`, `max_depth=None`, `min_samples_leaf=1` | 0,987 | 0,981 |
| KNN | Default (`n_neighbors=5`) | 0,987 | 0,981 |
| KNN | Terbaik: `n_neighbors=1`, `weights=uniform` | 0,990 | 0,987 |

Kenaikannya kecil (0,002–0,003) dan masih dalam rentang simpangan baku, karena sisa kesalahan memang tidak dapat dibedakan oleh model apa pun. `n_neighbors=1` rawan *overfitting*, sehingga setelan default tetap dipakai.

**`class_weight`:** tanpa `class_weight` CV F1-macro 0,990 dan test 0,987; dengan `balanced` 0,985 dan 0,981. Selisihnya dalam rentang simpangan baku. `balanced` tetap dipakai untuk berjaga-jaga bila data nyata lebih tidak seimbang.

**Scaler untuk KNN:** `StandardScaler` dan `MinMaxScaler` memberi hasil identik (F1 test 0,974, CV 0,982); `RobustScaler` sedikit lebih rendah (0,966, CV 0,974).

---

## 7. Ringkasan naratif (Gemini)

Dashboard menampilkan 2–3 kalimat ringkasan penjualan yang mudah dipahami pemilik.

**Prinsip desain:**
- **Angka dihitung sistem, bukan AI.** Backend menghitung total pendapatan, jumlah transaksi, menu terlaris, dll., lalu mengirimkannya ke `/summary`. Gemini hanya menyusun kalimat, sehingga angka di ringkasan selalu sama dengan rekapitulasi.
- **Dipanggil dari server, bukan front-end**, agar API key tidak terekspos di browser.
- **Hanya data agregat yang dikirim** ke Gemini; tidak ada data per transaksi maupun data pelanggan.

**Model:** `gemini-3.5-flash-lite` (dapat diganti lewat environment variable `GEMINI_MODEL`).

**Prompt terstruktur** (lihat `app/summary.py`):

1. **Format angka di kode, bukan oleh AI.** Sebelum masuk prompt, angka dan tanggal diubah ke gaya Indonesia: `52000000` → `Rp52.000.000`, `1100` → `1.100`, `46.0` → `46%`, dan `2026-08-01 s/d 2026-08-31` → `1–31 Agustus 2026`. Metode bayar diurutkan dari persentase terbesar.
2. **Template dengan aturan tetap:** 3–4 kalimat, nada ramah dan sopan (sapaan "Kak"), salin angka persis tanpa menghitung ulang, sebutkan data perlu diperiksa (atau katakan semua aman bila 0), tidak menyimpulkan tren atau penyebab, tanpa Markdown dan emoji.
3. **Few-shot:** dua contoh data + ringkasan (periode satu minggu dengan 3 data perlu diperiksa, dan satu hari tanpa data bermasalah), agar gaya bahasa dan susunan kalimat konsisten.
4. **Saran praktis berbasis aturan:** kalimat terakhir berisi satu saran. Saran **tidak dikarang Gemini**, tetapi dipilih fungsi `build_saran()` dari data yang dikirim, lalu Gemini hanya merangkainya menjadi kalimat:

   | Kondisi data | Bahan saran |
   |---|---|
   | Ada menu terlaris | Pastikan stok bahan menu tersebut selalu cukup |
   | QRIS ≥ 50% | Pastikan kode QRIS dan koneksi internet di kasir lancar |
   | Tunai ≥ 50% | Siapkan uang kembalian yang cukup |
   | Transfer ≥ 50% | Cek mutasi rekening secara rutin |
   | Jumlah transaksi 0 | Unggah data transaksi kasir |

   Dengan cara ini saran selalu nyambung ke angka yang ada dan tidak mengarang informasi baru (misalnya "penjualan naik"). Format respons API tidak berubah, sehingga backend tidak perlu disesuaikan.

Contoh hasil:

> Selama 1–31 Agustus 2026, penjualan mencapai Rp52.000.000 dari 1.100 transaksi, dengan Pure Local sebagai menu terlaris. Pembayaran paling banyak lewat QRIS (46%), disusul Tunai (42%) dan Transfer (12%). Ada 12 data yang perlu diperiksa, Kak, sebaiknya dicek sebelum laporan dikirim. Ke depannya, pastikan stok bahan Pure Local selalu cukup karena paling banyak dipesan.

> Contoh di atas adalah gambaran format yang diharapkan. Hasil sebenarnya dari Gemini dapat sedikit berbeda susunan kalimatnya, tetapi angkanya selalu sama dengan data yang dikirim.

**Penanganan kegagalan:** jika API key kosong, Gemini lambat, terkena rate limit, atau kuota habis, endpoint mengembalikan `503` dengan pesan `"Ringkasan sedang tidak tersedia"`. Backend cukup menampilkan pesan tersebut; fitur lain (rekap, deteksi anomali, unduh Excel) tetap berjalan.

---

## 8. Library

| Library | Kegunaan |
|---|---|
| pandas, numpy | Pengolahan data |
| scikit-learn | Model, evaluasi, cross-validation |
| matplotlib, seaborn | Visualisasi (confusion matrix, learning curve) |
| joblib | Menyimpan model (`models/anomaly_model.pkl`) |
| FastAPI, uvicorn, pydantic | REST API |
| google-genai | Gemini API untuk ringkasan naratif |
| python-dotenv | Membaca API key dari `.env` |

---

## 9. API

Base URL produksi (Vercel): `https://sun-orange-ai-service-ai-service.vercel.app` · Base URL lokal: `http://127.0.0.1:8000` · Dokumentasi interaktif: [`/docs`](https://sun-orange-ai-service-ai-service.vercel.app/docs)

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

`score`: peluang transaksi bukan normal menurut model (0–1), yaitu 1 − peluang kelas `normal` dari Random Forest. Format `tanggal` yang salah dikembalikan sebagai `400`.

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

## 10. Environment variable

Salin `.env.example` menjadi `.env`. File `.env` tidak ikut di-commit (sudah ada di `.gitignore`).

| Variable | Wajib | Default | Keterangan |
|---|---|---|---|
| `GEMINI_API_KEY` | Ya (untuk `/summary`) | – | API key dari Google AI Studio |
| `GEMINI_MODEL` | Tidak | `gemini-3.5-flash-lite` | Nama model Gemini |

---

## 11. Cara menjalankan (Windows)

Semua perintah dijalankan dari folder `ai-service`.

```powershell
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pip install scikit-learn joblib seaborn matplotlib ipykernel
copy .env.example .env          # lalu isi GEMINI_API_KEY
uvicorn app.main:app --reload
```

Bila muncul error *execution policy*, jalankan sekali: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. Setelah aktif, prompt terminal diawali `(.venv)`.

Buka http://127.0.0.1:8000/docs untuk mencoba endpoint lewat Swagger UI.

**Notebook:** buka `notebooks/anomaly_detection.ipynb` di VS Code, pilih kernel `ai-service/.venv`, lalu Run All. Model tersimpan di `models/anomaly_model.pkl`.

> `.venv` dan `.env` tidak ikut di-commit (sudah ada di `.gitignore`). Setiap anggota tim membuat `.venv` sendiri.

---

## 12. Pengujian API

Endpoint diuji lewat `/docs` (Swagger UI) pada 9 Desember 2026, dengan model Random Forest dan Gemini `gemini-3.5-flash-lite`. Seluruh endpoint utama (`GET /health`, `POST /detect-anomaly`, dan `POST /summary`) juga telah diverifikasi ulang pada deployment produksi Vercel pada 18 Desember 2026 dan seluruhnya lulus (`200 OK`, model `random_forest`).

| No | Endpoint | Skenario | Hasil yang diharapkan | Hasil |
|---|---|---|---|---|
| 1 | `GET /health` | Service berjalan | `200`, `{"status": "ok", "model": "random_forest"}` | ✅ `200`, model `random_forest` |
| 2 | `/detect-anomaly` | Data normal sesuai format | `200`, `is_anomaly: false` | ✅ `200`, `is_anomaly: false`, score 0 |
| 3 | `/detect-anomaly` | Harga tidak sesuai menu | `200`, `jenis_anomali: harga_beda_menu` | ✅ `harga_beda_menu` (harga 2× menu) |
| 4 | `/detect-anomaly` | Qty 40 | `200`, `jenis_anomali: qty_tidak_wajar` | ✅ `qty_tidak_wajar` |
| 5 | `/detect-anomaly` | Dua baris sama, invoice beda, selisih 2 menit | Baris kedua `duplikat_mirip` | ✅ baris kedua `duplikat_mirip`, `total_anomali: 3` (tes 2–5 dalam satu request) |
| 6 | `/detect-anomaly` | Kolom `qty` tidak dikirim | `400` | ✅ `400`, detail menunjuk `transactions[0].qty` (*Field required*) |
| 7 | `/detect-anomaly` | `transactions` kosong (`[]`) | `400` | ✅ `400`, minimal 1 transaksi |
| 8 | `/detect-anomaly` | Format tanggal salah (`01/08/2026`) | `400`, pesan format tanggal | ✅ `400`, "Format tanggal harus YYYY-MM-DD HH:MM:SS" |
| 9 | `/summary` | Data lengkap + API key valid | `200`, kalimat ringkasan, angka sama dengan input | ✅ `200`, angka & format Indonesia sesuai input |
| 10 | `/summary` | API key kosong / salah | `503`, `"Ringkasan sedang tidak tersedia"` | ✅ `503`, penyebab asli tercatat di log server |
| 11 | `/summary` | Field `total_pendapatan` tidak dikirim | `400` | ✅ `400` |

---

## 13. Struktur folder

```
ai-service/
├── app/
│   ├── main.py      # endpoint FastAPI
│   ├── schemas.py   # format request/response (kontrak API)
│   ├── features.py  # preprocessing & 4 fitur (dipakai notebook dan API)
│   ├── model.py     # load model .pkl & prediksi
│   └── summary.py   # ringkasan Gemini
├── data/            # dataset sintetis & menu resmi
├── models/          # anomaly_model.pkl (Random Forest + urutan fitur)
├── notebooks/       # anomaly_detection.ipynb (training & perbandingan), evaluasi_data_uji.ipynb
├── requirements.txt
└── .env.example
```

---

## 14. Keterbatasan

- **Data sintetis.** Anomali disisipkan tim DS dengan pola tertentu, sehingga skor tinggi belum menjamin performa yang sama pada data nyata.
- **Proporsi anomali.** Skor dihitung dengan proporsi anomali ±3,8%. Di data nyata anomali kemungkinan lebih jarang, sehingga precision bisa lebih rendah walau modelnya sama (contoh kasar: pada proporsi 0,5%, precision ±0,72).
- **False positive `duplikat_mirip`.** Transaksi sah yang kebetulan identik dengan transaksi lain dalam ≤ 5 menit tidak dapat dibedakan dari input ganda. Duplikat di data sintetis punya selisih waktu yang selalu bulat dan nomor invoice yang meloncat; pola ini sengaja **tidak** dipakai sebagai fitur karena tidak terjadi di POS nyata dan hanya akan membuat model menghafal cara data dibuat.
- **`harga_beda_menu` di jalur POS.** Harga di KasirQ diambil otomatis dari menu, sehingga perbedaan harga lebih mungkin berarti diskon atau menu yang belum diperbarui, bukan salah ketik. Fitur ini paling berguna untuk data yang diinput manual lewat template.
- **Jenis anomali terbatas.** Model hanya mengenali tiga jenis anomali yang ada di data latih.

---

## TODO

- [x] Format data & daftar menu dari tim DS
- [x] Eksperimen & perbandingan model di notebook
- [x] Isi tabel hasil & alasan pemilihan model
- [x] Sambungkan `app/model.py` ke `models/anomaly_model.pkl`
- [x] Commit `models/anomaly_model.pkl` versi final
- [x] Uji `/summary` dengan API key Gemini
- [x] Prompt terstruktur (format Indonesia + few-shot)
- [x] Saran praktis di ringkasan (berbasis aturan `build_saran()`)
- [x] Pengujian API (bagian 12): 11/11 skenario sesuai
- [x] Deploy di Vercel (`https://sun-orange-ai-service-ai-service.vercel.app`)
- [x] Uji model pada data uji tambahan dari tim DS (`ds/dataset_sintetis/testset_v2_clean_labeled.csv`, hasil di `notebooks/evaluasi_data_uji.ipynb`)
