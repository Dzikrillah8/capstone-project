# AI Service – Capstone A26-CS024 (Sun Orange Caravan)

Layanan AI untuk aplikasi rekapitulasi transaksi:
1. **Deteksi anomali** – menandai transaksi janggal sebagai "data perlu diperiksa"
2. **Ringkasan naratif** – menyusun kalimat ringkasan penjualan dengan Gemini

> Status: **v0.2 (dummy)**. Deteksi anomali masih berbasis aturan + fitur supaya tim Full-Stack bisa integrasi duluan. Akan diganti model ML terlatih.

Jenis anomali yang dideteksi service ini: `harga_beda_menu`, `qty_tidak_wajar`, `duplikat_mirip`. Jenis lain (`total_tidak_sesuai`, `duplikat_persis`, `data_kosong`) ditangani aturan validasi tim DS.

## Cara menjalankan

```bash
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # lalu isi GEMINI_API_KEY
uvicorn app.main:app --reload
```

Buka http://127.0.0.1:8000/docs untuk mencoba endpoint.

## Endpoint

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/health` | Cek service hidup |
| POST | `/detect-anomaly` | Deteksi anomali transaksi |
| POST | `/summary` | Ringkasan naratif (Gemini) |

### Kode error
- `400` – format data salah / kolom kurang
- `500` – model gagal memproses
- `503` – Gemini lambat / kuota habis (fitur lain tetap jalan)

## Struktur folder

```
ai-service/
├── app/
│   ├── main.py      # endpoint FastAPI
│   ├── schemas.py   # format request/response (kontrak API)
│   ├── model.py     # deteksi anomali (dummy -> nanti model ML)
│   └── summary.py   # ringkasan Gemini
├── data/            # menu_master.csv (menu & harga resmi)
├── models/          # file model terlatih (.pkl)
├── notebooks/       # eksperimen & perbandingan model
├── requirements.txt
└── .env.example
```

## TODO
- [x] Format data & daftar menu dari tim DS
- [ ] Konfirmasi perubahan kontrak API ke tim FS
- [ ] Preprocessing + bandingkan minimal 2 model (tabel metrik di README)
- [ ] Deploy (Render/Railway/Hugging Face Spaces)
