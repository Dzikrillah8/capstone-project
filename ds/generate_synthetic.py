#!/usr/bin/env python3
"""
Generator DATA SINTETIS transaksi Sun Orange Caravan - Juice & Smoothies Bar
Capstone Asah 2026 - Tim A26-CS024 (Data Science)

DATA INI 100% SINTETIS. Bukan data transaksi asli UMKM.
Menu & harga diambil dari menu resmi Sun Orange Caravan (foto menu).

Keluaran (folder --out):
  menu_master.csv                  daftar menu + harga resmi
  transaksi_raw.csv                file "mentah" ala ekspor (format berantakan, TANPA label)
  kunci_jawaban_raw.csv            nilai bersih + label per baris raw (row_id = urutan baris raw)
  transaksi_clean_labeled.csv      format sudah standar + label (untuk training tim AE)
  kasirq_backup_sintetis.db        SQLite menyerupai backup KasirQ (ASUMSI struktur)
  rekap_acuan_harian.csv           angka acuan (baris normal saja) untuk uji akurasi rekap
  ringkasan_acuan.json             total acuan keseluruhan
  README_dataset.md                penjelasan, kamus data, keterbatasan

Alur pipeline tim (jalankan berurutan; skrip ada di folder repo, keluaran di dataset_sintetis/):
  1. python generate_synthetic.py --seed 42 --days 90 --rate 0.075 --out dataset_sintetis
  2. python clean_data.py --raw dataset_sintetis/transaksi_raw.csv \\
         --menu dataset_sintetis/menu_master.csv --out dataset_sintetis
     -> transaksi_clean.csv + laporan_cleaning.md
  3. (opsional) python generate_testset_v2.py --out dataset_sintetis
     -> testset_v2_clean_labeled.csv (data uji model AE, seed 2026)
  4. buka analisis_penjualan.ipynb (membaca berkas di atas; memanggil build_base/inject dari skrip ini)

Catatan integrasi: nama fungsi build_base() dan inject() serta konstanta MENU, TIPE_ANOMALI,
JENIS_AE, JENIS_DS dipakai skrip lain / notebook - jangan diubah namanya tanpa memberi tahu tim.
"""
import argparse
import json
import os
import sqlite3
from datetime import datetime, timedelta

import numpy as np
import pandas as pd

# (nama, harga, kategori, bobot_popularitas)  -- sumber: foto menu Sun Orange Caravan
MENU = [
    # Smoothies series
    ("Triple Magic", 25000, "Smoothies", 5),
    ("Mango Sky", 25000, "Smoothies", 7),
    ("Berry Crush", 25000, "Smoothies", 6),
    ("Coco Paradise", 25000, "Smoothies", 4),
    ("Glowing Garden", 25000, "Smoothies", 3),
    ("Choco Bliss", 25000, "Smoothies", 5),
    ("Creamy Pink", 35000, "Smoothies", 3),
    ("Ocean Smooth", 25000, "Smoothies", 4),
    # Smoothie Bowl series (30k)
    ("Naga Bowl", 30000, "Smoothie Bowl", 3),
    ("Ocean Smooth Bowl", 30000, "Smoothie Bowl", 2),
    ("Mango Sky Bowl", 30000, "Smoothie Bowl", 3),
    # Press series
    ("Pure Sunkiss", 20000, "Press", 6),
    ("Pure Local", 15000, "Press", 9),
    ("Sunkiss Yakult", 20000, "Press", 5),
    ("Local Yakult", 15000, "Press", 6),
    ("Sunkiss Honey", 22000, "Press", 4),
    ("Local Honey", 17000, "Press", 5),
    ("Tropical Sunrise", 20000, "Press", 5),
    ("Tropical Sunset", 20000, "Press", 5),
    # Juice series
    ("Jus Mixberries", 20000, "Juice", 4),
    ("Jus Mangga", 16000, "Juice", 6),
    ("Jus Alpukat", 18000, "Juice", 6),
    ("Jus Nanas", 15000, "Juice", 3),
    ("Jus Strawberry", 15000, "Juice", 4),
    ("Jus Sirsak", 15000, "Juice", 3),
    ("Jus Naga", 15000, "Juice", 3),
    ("Jus Semangka", 15000, "Juice", 4),
]
HARGA = {m[0]: m[1] for m in MENU}
TIPE_ANOMALI = [
    "harga_beda_menu", "qty_tidak_wajar", "total_tidak_sesuai",
    "duplikat_persis", "duplikat_mirip", "data_kosong",
]
# Pembagian pemilik deteksi (urutan TIPE_ANOMALI di atas JANGAN diubah: memengaruhi hasil acak seed)
JENIS_AE = ["harga_beda_menu", "qty_tidak_wajar", "duplikat_mirip"]      # model pola janggal
JENIS_DS = ["total_tidak_sesuai", "duplikat_persis", "data_kosong"]      # aturan pasti
assert set(JENIS_AE) | set(JENIS_DS) == set(TIPE_ANOMALI)


#data normal
def build_base(rng, start, n_days):
    names = [m[0] for m in MENU]
    w = np.array([m[3] for m in MENU], float)
    w /= w.sum()
    hours = np.arange(10, 21)  # jam buka 10.00-20.59
    hw = np.array([2, 3, 4, 6, 5, 3, 3, 4, 5, 6, 4], float)
    hw /= hw.sum()
    rows, last_seq = [], {}
    for d in range(n_days):
        day = start + timedelta(days=d)
        lam = 46 if day.weekday() >= 5 else 34
        n_inv = max(10, int(rng.poisson(lam)))
        secs = np.sort(rng.choice(hours, size=n_inv, p=hw) * 3600
                       + rng.integers(0, 3600, size=n_inv))
        last_seq[day.date()] = n_inv
        for i, s in enumerate(secs, 1):
            ts = day + timedelta(seconds=int(s))
            inv = f"INV-{day:%Y%m%d}-{i:04d}"
            k = int(rng.choice([1, 2, 3], p=[.6, .3, .1]))
            items = rng.choice(len(names), size=k, replace=False, p=w)
            pay = str(rng.choice(["Tunai", "QRIS", "Transfer"], p=[.42, .46, .12]))
            for it in items:
                qty = int(rng.choice([1, 2, 3, 4, 5], p=[.62, .25, .08, .03, .02]))
                h = HARGA[names[it]]
                rows.append(dict(tanggal=ts, invoice=inv, produk=names[it], harga=h,
                                 qty=qty, total=h * qty, metode_bayar=pay))
    return pd.DataFrame(rows), last_seq


#sisip anomali
def inject(rng, base, last_seq, rate):
    df = base.copy().reset_index(drop=True)
    df["is_anomaly"] = 0
    df["jenis_anomali"] = "normal"
    df["_ord"] = np.arange(len(df)) * 10
    k = int(round(len(df) * rate / len(TIPE_ANOMALI)))
    idx = rng.choice(len(df), size=k * len(TIPE_ANOMALI), replace=False)
    groups = np.array_split(idx, len(TIPE_ANOMALI))
    extra, seq_counter = [], {}

    for tipe, g in zip(TIPE_ANOMALI, groups):
        for i in g:
            r = df.loc[i]
            if tipe == "harga_beda_menu":
                f = float(rng.choice([0.5, 0.6, 1.5, 1.75, 2.0]))
                h = int(round(r.harga * f / 500) * 500)
                df.loc[i, ["harga", "total"]] = [h, h * r.qty]
            elif tipe == "qty_tidak_wajar":
                q = int(rng.integers(12, 61))
                df.loc[i, ["qty", "total"]] = [q, q * r.harga]
            elif tipe == "total_tidak_sesuai":
                mode = int(rng.integers(0, 3))
                if mode == 0 and r.qty > 1:
                    t = r.harga                       # lupa dikali qty
                elif mode == 1:
                    t = int(round(r.total * 1.1 / 500) * 500)
                else:
                    t = max(1000, r.total - int(rng.choice([2000, 3000, 5000])))
                if t == r.total:
                    t = r.total + 1000
                df.loc[i, "total"] = t
            elif tipe == "data_kosong":
                col = str(rng.choice(["produk", "harga", "qty", "metode_bayar", "total"]))
                df[col] = df[col].astype(object)
                df.loc[i, col] = np.nan
            if tipe in ("duplikat_persis", "duplikat_mirip"):
                c = r.copy()
                if tipe == "duplikat_persis":
                    c["_ord"] = r["_ord"] + 1
                else:
                    c["tanggal"] = r.tanggal + timedelta(minutes=int(rng.integers(1, 4)))
                    dkey = r.tanggal.date()
                    seq_counter[dkey] = seq_counter.get(dkey, 0) + 1
                    c["invoice"] = f"INV-{r.tanggal:%Y%m%d}-{last_seq[dkey] + seq_counter[dkey]:04d}"
                    c["_ord"] = r["_ord"] + 2
                c["is_anomaly"], c["jenis_anomali"] = 1, tipe
                extra.append(c)
                continue
            df.loc[i, ["is_anomaly", "jenis_anomali"]] = [1, tipe]

    df = pd.concat([df, pd.DataFrame(extra)], ignore_index=True)
    df = df.sort_values("_ord", kind="stable").drop(columns="_ord").reset_index(drop=True)
    df.insert(0, "row_id", np.arange(1, len(df) + 1))
    for c in ["harga", "qty", "total"]:
        df[c] = pd.to_numeric(df[c]).astype("Int64")
    df["is_anomaly"] = df["is_anomaly"].astype(int)
    return df


#format "mentah"
def rupiah(v, style):
    if pd.isna(v):
        return ""
    v = int(v)
    dot = f"{v:,}".replace(",", ".")
    return {0: str(v), 1: f"Rp {dot}", 2: dot}[style]


def make_raw(rng, df):
    out = []
    date_fmts = ["%Y-%m-%d %H:%M:%S", "%d/%m/%Y %H:%M:%S", "%d-%m-%Y %H:%M:%S"]
    fmt_inv, ps_inv = {}, {}
    pay_var = {"Tunai": ["Tunai", "tunai", "Cash", "TUNAI"],
               "QRIS": ["QRIS", "qris", "Qris"],
               "Transfer": ["Transfer", "transfer", "TF"]}
    for _, r in df.iterrows():
        if r.invoice not in fmt_inv:  # format konsisten dalam satu invoice
            fmt_inv[r.invoice] = date_fmts[int(rng.choice(3, p=[.6, .2, .2]))]
            ps_inv[r.invoice] = int(rng.choice(3, p=[.5, .3, .2]))
        fmt, ps = fmt_inv[r.invoice], ps_inv[r.invoice]
        produk = r.produk
        if isinstance(produk, str):
            x = rng.random()
            if x < .08:
                produk = produk.upper()
            elif x < .16:
                produk = f"  {produk.lower()} "
        metode = r.metode_bayar
        if isinstance(metode, str) and rng.random() < .15:
            metode = str(rng.choice(pay_var[metode]))
        out.append(dict(
            tanggal=r.tanggal.strftime(fmt), invoice=r.invoice,
            produk="" if pd.isna(produk) else produk,
            harga=rupiah(r.harga, ps),
            qty="" if pd.isna(r.qty) else int(r.qty),
            total=rupiah(r.total, ps),
            metode_bayar="" if pd.isna(metode) else metode))
    return pd.DataFrame(out)


#sqlite KasirQ
def make_db(df, path):
    if os.path.exists(path):
        os.remove(path)
    con = sqlite3.connect(path)
    con.executescript("""
    CREATE TABLE transaksi(
        id INTEGER PRIMARY KEY, invoice TEXT, tanggal TEXT,
        metode_bayar TEXT, total_bayar INTEGER);
    CREATE TABLE detail_transaksi(
        id INTEGER PRIMARY KEY, invoice TEXT, nama_produk TEXT,
        harga INTEGER, qty INTEGER, subtotal INTEGER);
    """)
    d = df.copy()
    d["tanggal"] = d.tanggal.dt.strftime("%Y-%m-%d %H:%M:%S")
    d = d.astype(object).where(d.notna(), None)
    head = d.groupby("invoice", sort=False).agg(
        tanggal=("tanggal", "first"),
        metode_bayar=("metode_bayar", "first"),
        total_bayar=("total", lambda s: int(sum(v for v in s if v is not None)))
    ).reset_index()
    con.executemany(
        "INSERT INTO transaksi(invoice,tanggal,metode_bayar,total_bayar) VALUES (?,?,?,?)",
        head[["invoice", "tanggal", "metode_bayar", "total_bayar"]].values.tolist())
    con.executemany(
        "INSERT INTO detail_transaksi(invoice,nama_produk,harga,qty,subtotal) VALUES (?,?,?,?,?)",
        [(r.invoice, r.produk,
          None if r.harga is None else int(r.harga),
          None if r.qty is None else int(r.qty),
          None if r.total is None else int(r.total)) for r in d.itertuples()])
    con.commit()
    con.close()


#README
README = """# Dataset Sintetis Transaksi - Sun Orange Caravan (Capstone A26-CS024)

> **DATA INI SINTETIS.** Dibuat otomatis oleh `generate_synthetic.py`. Bukan data transaksi asli
> Sun Orange Caravan (pemilik tidak berkenan memberikan data). Tidak ada data pelanggan.

## Cara pembuatan
- Menu & harga: foto menu resmi Sun Orange Caravan ({n_menu} item, 4 seri). Lihat `menu_master.csv`.
- Periode: {start} s/d {end} ({days} hari), jam buka 10.00-20.59. Akhir pekan lebih ramai
  (rata-rata ~46 invoice/hari vs ~34 di hari kerja). Seed acak: `{seed}` (hasil bisa diulang).
- Satu invoice berisi 1-3 produk (60%/30%/10%). Qty normal 1-5 (62% di antaranya qty 1).
  Metode bayar per invoice: Tunai ~42%, QRIS ~46%, Transfer ~12% (asumsi, bukan data asli).
- Popularitas produk diberi bobot (mis. Pure Local, Mango Sky, Berry Crush lebih laku) - asumsi tim.
- Anomali disisipkan dengan target {rate:.1%} dari baris dasar, jumlahnya sama untuk tiap dari 6 jenis.
  Karena salinan duplikat menambah baris, proporsi akhir pada data adalah {pct_anom:.2f}%.

## Ringkasan isi
- Total baris: **{n_rows}** | invoice unik: {n_inv} | baris anomali: **{n_anom}** ({pct_anom:.2f}%)
- Sebaran jenis anomali:
{dist}

## Berkas
| Berkas | Untuk | Isi |
|---|---|---|
| `transaksi_raw.csv` | DS (tes cleaning) & FS (tes unggah) | Format berantakan, tanpa label |
| `kunci_jawaban_raw.csv` | DS | Nilai bersih + label per baris raw (`row_id` = nomor baris data, mulai 1) |
| `transaksi_clean_labeled.csv` | AE (training) | Format standar + `is_anomaly`, `jenis_anomali` |
| `kasirq_backup_sintetis.db` | FS (tes unggah .db) | SQLite, struktur **asumsi** (lihat bawah) |
| `rekap_acuan_harian.csv`, `ringkasan_acuan.json` | DS/semua (uji akurasi) | Angka acuan dari baris `normal` saja |
| `menu_master.csv` | semua | Menu & harga resmi |
| `transaksi_clean.csv`, `laporan_cleaning.md` | DS (analisis) | Keluaran `clean_data.py`: format standar + kolom penanda aturan pasti (`flag_*`, `perlu_diperiksa_ds`), tanpa label jawaban |
| `testset_v2_clean_labeled.csv` | AE (uji model) | Keluaran `generate_testset_v2.py` (lihat bagian Data uji v2) |
| `analisis_penjualan.ipynb` | DS | Analisis penjualan + pemeriksaan ketepatan data terhadap kunci jawaban dan angka acuan |

## Alur pipeline dan struktur folder
Skrip berada di folder repo, keluaran di `dataset_sintetis/` (notebook mencari data di folder yang sama,
`dataset_sintetis/`, atau `../dataset_sintetis/`). Jalankan berurutan:
1. `generate_synthetic.py` (seed 42) -> `transaksi_raw.csv`, `kunci_jawaban_raw.csv`, `transaksi_clean_labeled.csv`, dll.
2. `clean_data.py` membaca `transaksi_raw.csv` + `menu_master.csv` -> `transaksi_clean.csv`, `laporan_cleaning.md`
3. `generate_testset_v2.py` (seed 2026, opsional) -> `testset_v2_clean_labeled.csv`
4. `analisis_penjualan.ipynb`

## Kamus data (`transaksi_clean_labeled.csv`)
| Kolom | Tipe | Format / nilai | Keterangan |
|---|---|---|---|
| `row_id` | integer | 1..N | Nomor urut baris |
| `tanggal` | datetime | `YYYY-MM-DD HH:MM:SS` | Waktu transaksi |
| `invoice` | teks | `INV-YYYYMMDD-NNNN` | Nomor invoice; 1 invoice bisa >1 baris (1 baris = 1 item) |
| `produk` | teks | nama menu persis `menu_master.csv` | |
| `harga` | integer | Rupiah, tanpa "Rp"/titik | Harga satuan |
| `qty` | integer | >= 1 pada data normal | Jumlah item |
| `total` | integer | Rupiah | Seharusnya `harga x qty` |
| `metode_bayar` | teks | `Tunai` / `QRIS` / `Transfer` | Per invoice |
| `is_anomaly` | 0/1 | | 1 = baris sengaja dibuat janggal |
| `jenis_anomali` | teks | lihat tabel bawah | `normal` bila `is_anomaly = 0` |

### Jenis anomali
| Nilai | Cara disisipkan | Pemilik deteksi (usulan) |
|---|---|---|
| `harga_beda_menu` | harga dikali 0.5/0.6/1.5/1.75/2.0 (total ikut konsisten) | AE (model) |
| `qty_tidak_wajar` | qty diacak 12-60 (total ikut konsisten) | AE (model) |
| `duplikat_mirip` | salinan baris: invoice berbeda, waktu +1-3 menit, isi sama | AE (model) |
| `total_tidak_sesuai` | total != harga x qty (lupa kali qty / +10% / dikurangi 2-5 rb) | DS (aturan pasti) |
| `duplikat_persis` | salinan baris identik (invoice, waktu, isi sama) | DS (aturan pasti) |
| `data_kosong` | satu kolom (produk/harga/qty/metode_bayar/total) dikosongkan | DS (aturan pasti) |

Catatan untuk AE: pada baris `data_kosong` nilai kosong tetap ada (NaN) di `clean_labeled`.
Untuk evaluasi model pola, saring `jenis_anomali` ke 3 jenis milik AE + `normal`.
Pada duplikat, **hanya salinannya** yang berlabel anomali; baris aslinya `normal`.

### Format berantakan di `transaksi_raw.csv`
Tanggal: 3 format (acak per invoice) (`YYYY-MM-DD HH:MM:SS` 60%, `DD/MM/YYYY HH:MM:SS` 20%, `DD-MM-YYYY HH:MM:SS` 20%).
Harga/total: `15000`, `Rp 15.000`, atau `15.000`. Produk kadang huruf besar semua / kecil + spasi.
Metode bayar kadang `tunai`, `Cash`, `qris`, `TF`, dst. Nilai kosong berupa string kosong.

## Data uji v2 (`generate_testset_v2.py`)
Dipakai untuk menguji model AE pada data yang **berbeda** dari data training. Parameternya sengaja tidak sama:

| Hal | Data training (`generate_synthetic.py`) | Data uji v2 |
|---|---|---|
| Seed / periode | 42 / 2026-08-01 s/d 2026-10-29 (90 hari) | 2026 / 2026-11-01, 20 hari (bawaan) |
| `harga_beda_menu` | harga dikali 0.5/0.6/1.5/1.75/2.0 | selisih tipis 5-15% (naik/turun) |
| `qty_tidak_wajar` | qty 12-60 | qty 7-10 |
| `duplikat_mirip` | waktu +1-3 menit; invoice di urutan setelah invoice terakhir hari itu | waktu +30 detik-5 menit; semua invoice se-hari diurutkan ulang menurut waktu (salinan dapat nomor berikutnya) |
| Anomali aturan pasti DS | ada (3 jenis) | tidak ada |
| Baris `normal_tapi_aneh` | tidak ada | qty 11-15 tetapi sah, label `normal` |

Perhatian: rentang qty `normal_tapi_aneh` v2 (11-15) beririsan dengan rentang `qty_tidak_wajar` data training (12-60),
sehingga baris itu menguji apakah model tidak sekadar memakai ambang qty. Ubah `--qty-aneh-min` bila tidak diinginkan.

## Struktur `kasirq_backup_sintetis.db` (ASUMSI)
Struktur asli KasirQ belum diketahui; ini tebakan yang masuk akal. Sesuaikan jika ada contoh asli.
- `transaksi(id, invoice, tanggal, metode_bayar, total_bayar)`
- `detail_transaksi(id, invoice, nama_produk, harga, qty, subtotal)`

## Angka acuan (uji akurasi rekap)
Dihitung dari baris `normal` saja. Jika pipeline membuang semua baris yang ditandai,
total di aplikasi harus sama dengan `ringkasan_acuan.json`:
- Total pendapatan acuan: Rp {rev} | invoice: {ref_inv} | total qty: {ref_qty}

## Keterbatasan
- Pola penjualan (jam ramai, bobot menu, porsi metode bayar) adalah asumsi, bukan perilaku pelanggan asli.
- Hanya 1 perangkat kasir; tidak ada transaksi batal/refund, diskon, topping/add-on, atau nama pelanggan.
- Seri smoothie bowl hanya memakai harga 30rb sesuai menu; kemungkinan item menu lain di luar foto belum tercakup.
- Duplikat mirip pada data training memakai nomor invoice di urutan akhir hari (penyederhanaan); data uji v2 memakai penomoran ulang berurutan menurut waktu.
- Struktur .db adalah asumsi. Model yang dilatih di data ini perlu diuji ulang pada data nyata bila ada.
- Harga yang digunakan: harga pada foto menu, bisa berubah sewaktu-waktu.

## Cara pakai
```bash
pip install pandas numpy matplotlib
python generate_synthetic.py --seed 42 --days 90 --rate 0.075 --out dataset_sintetis
python clean_data.py --raw dataset_sintetis/transaksi_raw.csv --menu dataset_sintetis/menu_master.csv --out dataset_sintetis
python generate_testset_v2.py --out dataset_sintetis      # opsional, data uji AE
```
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--days", type=int, default=90)
    ap.add_argument("--start", default="2026-08-01")
    ap.add_argument("--rate", type=float, default=0.075)
    ap.add_argument("--out", default=".")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    rng = np.random.default_rng(a.seed)
    start = datetime.strptime(a.start, "%Y-%m-%d")

    base, last_seq = build_base(rng, start, a.days)
    df = inject(rng, base, last_seq, a.rate)

    # menu master
    pd.DataFrame(MENU, columns=["produk", "harga", "kategori", "bobot_popularitas_sintetis"]) \
        .drop(columns="bobot_popularitas_sintetis").to_csv(f"{a.out}/menu_master.csv", index=False)

    # raw + kunci
    raw = make_raw(rng, df)
    raw.to_csv(f"{a.out}/transaksi_raw.csv", index=False)
    kunci = df.copy()
    kunci["tanggal"] = kunci.tanggal.dt.strftime("%Y-%m-%d %H:%M:%S")
    kunci.to_csv(f"{a.out}/kunci_jawaban_raw.csv", index=False)

    # clean labeled
    cl = df.copy()
    cl["tanggal"] = cl.tanggal.dt.strftime("%Y-%m-%d %H:%M:%S")
    cl.to_csv(f"{a.out}/transaksi_clean_labeled.csv", index=False)

    make_db(df, f"{a.out}/kasirq_backup_sintetis.db")

    # acuan
    n = df[df.jenis_anomali == "normal"].copy()
    n["tgl"] = n.tanggal.dt.strftime("%Y-%m-%d")
    harian = n.groupby("tgl").agg(jumlah_transaksi=("invoice", "nunique"),
                                  total_qty=("qty", "sum"),
                                  total_pendapatan=("total", "sum")).reset_index()
    harian.to_csv(f"{a.out}/rekap_acuan_harian.csv", index=False)
    ringkas = dict(
        total_pendapatan=int(n.total.sum()), jumlah_transaksi=int(n.invoice.nunique()),
        total_qty=int(n.qty.sum()),
        per_produk=n.groupby("produk").agg(qty=("qty", "sum"), pendapatan=("total", "sum"))
        .astype(int).to_dict("index"),
        per_metode_bayar=n.groupby("metode_bayar").agg(
            transaksi=("invoice", "nunique"), pendapatan=("total", "sum")).astype(int).to_dict("index"))
    with open(f"{a.out}/ringkasan_acuan.json", "w", encoding="utf-8") as f:
        json.dump(ringkas, f, indent=2, ensure_ascii=False)

    dist = df.jenis_anomali.value_counts()
    dist_txt = "\n".join(f"  - `{k}`: {v}" for k, v in dist.items())
    with open(f"{a.out}/README_dataset.md", "w", encoding="utf-8") as f:
        f.write(README.format(
            n_menu=len(MENU), start=a.start,
            end=(start + timedelta(days=a.days - 1)).strftime("%Y-%m-%d"),
            days=a.days, seed=a.seed, rate=a.rate, n_rows=len(df),
            n_inv=df.invoice.nunique(), n_anom=int(df.is_anomaly.sum()),
            pct_anom=100 * df.is_anomaly.mean(), dist=dist_txt,
            rev=f'{ringkas["total_pendapatan"]:,}'.replace(",", "."), ref_inv=ringkas["jumlah_transaksi"],
            ref_qty=ringkas["total_qty"]))
    print(f"OK: {len(df)} baris, anomali {int(df.is_anomaly.sum())} ({100*df.is_anomaly.mean():.2f}%)")
    print(dist.to_string())


if __name__ == "__main__":
    main()
