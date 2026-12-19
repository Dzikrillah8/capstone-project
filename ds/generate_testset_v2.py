"""
Data uji tambahan v2 untuk model AE - Sun Orange Caravan (A26-CS024)
Data SINTETIS, dibangkitkan dengan build_base() dari generate_synthetic.py (harus satu folder).

Pakai:  python generate_testset_v2.py --out dataset_sintetis
Keluaran: testset_v2_clean_labeled.csv (seed 2026, mulai 2026-11-01, 20 hari; tidak tumpang tindih dengan data training)
Perbedaan parameter terhadap data training dijelaskan di README_dataset.md (bagian "Data uji v2").

Isi (semua baris punya is_anomaly & jenis_anomali):
  harga_beda_menu   : harga selisih tipis 5-15% dari harga menu (naik/turun), total ikut konsisten
  qty_tidak_wajar   : qty 7-10 ("nanggung"), total ikut konsisten
  duplikat_mirip    : salinan 1 baris, selisih waktu ACAK 30 detik-5 menit, nomor invoice BERURUTAN
                      (nomor invoice se-hari diurutkan ulang menurut waktu, seperti POS sungguhan)
  normal (catatan_uji = normal_tapi_aneh): qty besar tetapi sah, label normal

Catatan: tidak ada anomali aturan-pasti DS (kosong, duplikat persis, total salah) di set ini,
karena fokusnya menguji model pola janggal.

Perhatian: qty 'normal_tapi_aneh' (11-15) beririsan dengan qty_tidak_wajar data training (12-60).
Itu menguji apakah model tidak hanya memakai ambang qty; ubah --qty-aneh-min bila tidak diinginkan.
"""
import argparse
import os
from datetime import datetime, timedelta

import numpy as np
import pandas as pd

from generate_synthetic import build_base

OUT_FILE = "testset_v2_clean_labeled.csv"


def selisih_harga(rng, h):
    """Harga baru dengan selisih 5-15% (setelah pembulatan ke Rp100), naik atau turun."""
    while True:
        pct = rng.uniform(0.05, 0.15) * rng.choice([-1, 1])
        baru = int(round(h * (1 + pct) / 100) * 100)
        if 0.05 <= abs(baru / h - 1) <= 0.15:
            return baru


def make_testset(seed, start, days, n_harga, n_qty, n_dup, n_normal_aneh, qty_aneh_min):
    rng = np.random.default_rng(seed)
    df, _ = build_base(rng, start, days)
    df = df.reset_index(drop=True)
    df["is_anomaly"] = 0
    df["jenis_anomali"] = "normal"
    df["catatan_uji"] = ""
    df["_did"] = 0  # 0 = transaksi asli; >0 = id salinan duplikat

    idx = rng.choice(len(df), size=n_harga + n_qty + n_dup + n_normal_aneh, replace=False)
    a, b = n_harga, n_harga + n_qty
    c = b + n_dup
    g_h, g_q, g_d, g_n = idx[:a], idx[a:b], idx[b:c], idx[c:]

    for i in g_h:
        h = selisih_harga(rng, int(df.at[i, "harga"]))
        df.loc[i, ["harga", "total"]] = [h, h * int(df.at[i, "qty"])]
        df.loc[i, ["is_anomaly", "jenis_anomali", "catatan_uji"]] = [1, "harga_beda_menu", "harga_selisih_tipis"]
    for i in g_q:
        q = int(rng.integers(7, 11))
        df.loc[i, ["qty", "total"]] = [q, q * int(df.at[i, "harga"])]
        df.loc[i, ["is_anomaly", "jenis_anomali", "catatan_uji"]] = [1, "qty_tidak_wajar", "qty_nanggung"]
    for i in g_n:
        q = int(rng.integers(qty_aneh_min, 16))
        df.loc[i, ["qty", "total"]] = [q, q * int(df.at[i, "harga"])]
        df.loc[i, "catatan_uji"] = "normal_tapi_aneh"

    salinan = []
    for n, i in enumerate(g_d, start=1):
        r = df.loc[i].copy()
        r["tanggal"] = r["tanggal"] + timedelta(seconds=int(rng.integers(30, 301)))
        r[["is_anomaly", "jenis_anomali", "catatan_uji"]] = [1, "duplikat_mirip", "duplikat_waktu_acak_invoice_berurutan"]
        r["_did"] = n
        salinan.append(r)
    df = pd.concat([df, pd.DataFrame(salinan)], ignore_index=True)

    # nomor invoice diurutkan ulang per hari menurut waktu -> duplikat dapat nomor "berikutnya"
    df["tgl"] = df["tanggal"].dt.strftime("%Y%m%d")
    inv = (df.groupby(["tgl", "invoice", "_did"], as_index=False).agg(t=("tanggal", "min"))
           .sort_values(["tgl", "t", "_did", "invoice"], kind="stable"))
    inv["seq"] = inv.groupby("tgl").cumcount() + 1
    inv["baru"] = "INV-" + inv["tgl"] + "-" + inv["seq"].astype(str).str.zfill(4)
    df = df.merge(inv[["tgl", "invoice", "_did", "baru"]], on=["tgl", "invoice", "_did"])
    df["invoice"] = df["baru"]

    df = df.sort_values(["tanggal", "invoice"], kind="stable").reset_index(drop=True)
    df.insert(0, "row_id", np.arange(1, len(df) + 1))
    df["tanggal"] = df["tanggal"].dt.strftime("%Y-%m-%d %H:%M:%S")
    for col in ("harga", "qty", "total", "is_anomaly"):
        df[col] = df[col].astype(int)
    return df[["row_id", "tanggal", "invoice", "produk", "harga", "qty", "total",
               "metode_bayar", "is_anomaly", "jenis_anomali", "catatan_uji"]]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=2026)       # beda dari data training (42)
    ap.add_argument("--start", default="2026-11-01")        # setelah periode training (s.d. 2026-10-29)
    ap.add_argument("--days", type=int, default=20)
    ap.add_argument("--n-harga", type=int, default=30)
    ap.add_argument("--n-qty", type=int, default=30)
    ap.add_argument("--n-dup", type=int, default=38)
    ap.add_argument("--n-normal-aneh", type=int, default=30)
    ap.add_argument("--qty-aneh-min", type=int, default=11,
                    help="batas bawah qty normal-tapi-aneh; 11 agar tidak bertumpuk dengan qty anomali (7-10)")
    ap.add_argument("--out", default=".")
    a = ap.parse_args()
    df = make_testset(a.seed, datetime.strptime(a.start, "%Y-%m-%d"), a.days, a.n_harga,
                      a.n_qty, a.n_dup, a.n_normal_aneh, a.qty_aneh_min)
    os.makedirs(a.out, exist_ok=True)
    df.to_csv(f"{a.out}/{OUT_FILE}", index=False)
    print(f"OK: {len(df)} baris, anomali {int(df.is_anomaly.sum())} ({100 * df.is_anomaly.mean():.1f}%)")
    print(df.jenis_anomali.value_counts().to_string())
    print(df.catatan_uji.replace("", "-").value_counts().to_string())


if __name__ == "__main__":
    main()
