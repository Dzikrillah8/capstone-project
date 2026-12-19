import pandas as pd

from sunorange_ds import (filter_periode, gabung_penanda_ai, rekap_metode_bayar,
                          rekap_periode, rekap_produk, ringkasan)
from sunorange_ds.rekap import menu_terlaris
from conftest import DATA


def test_ringkasan_sama_dengan_acuan(bersih_dengan_ai, acuan):
    r = ringkasan(bersih_dengan_ai)
    assert r["total_pendapatan"] == acuan["total_pendapatan"]
    assert r["jumlah_transaksi"] == acuan["jumlah_transaksi"]
    assert r["total_qty"] == acuan["total_qty"]


def test_rekap_per_produk_sama_dengan_acuan(bersih_dengan_ai, acuan):
    g = rekap_produk(bersih_dengan_ai).set_index("produk")
    assert set(g.index) == set(acuan["per_produk"])
    for p, v in acuan["per_produk"].items():
        assert g.loc[p, "qty"] == v["qty"] and g.loc[p, "pendapatan"] == v["pendapatan"], p


def test_menu_terlaris(bersih_dengan_ai, acuan):
    top = max(acuan["per_produk"].items(), key=lambda kv: (kv[1]["qty"], [-ord(c) for c in kv[0]]))
    assert menu_terlaris(bersih_dengan_ai)["qty"] == top[1]["qty"]


def test_rekap_per_metode_sama_dengan_acuan(bersih_dengan_ai, acuan):
    g = rekap_metode_bayar(bersih_dengan_ai).set_index("metode_bayar")
    for m, v in acuan["per_metode_bayar"].items():
        assert g.loc[m, "transaksi"] == v["transaksi"] and g.loc[m, "pendapatan"] == v["pendapatan"], m


def test_rekap_harian_sama_dengan_acuan(bersih_dengan_ai):
    ref = pd.read_csv(DATA / "rekap_acuan_harian.csv")
    h = rekap_periode(bersih_dengan_ai, "harian")
    assert len(h) == len(ref) == 90
    assert (h["periode"].values == ref["tgl"].values).all()
    for a, b in [("jumlah_transaksi", "jumlah_transaksi"), ("total_qty", "total_qty"),
                 ("total_pendapatan", "total_pendapatan")]:
        assert (h[a].values == ref[b].values).all(), a


def test_mingguan_dan_bulanan_menjumlah_ke_total(bersih_dengan_ai, acuan):
    for p in ("mingguan", "bulanan"):
        g = rekap_periode(bersih_dengan_ai, p)
        assert g["total_pendapatan"].sum() == acuan["total_pendapatan"], p
        assert g["total_qty"].sum() == acuan["total_qty"], p
    assert len(rekap_periode(bersih_dengan_ai, "bulanan")) == 3


def test_awal_minggu_adalah_senin(bersih_dengan_ai):
    g = rekap_periode(bersih_dengan_ai, "mingguan")
    assert (pd.to_datetime(g["periode"]).dt.weekday == 0).all()


def test_filter_periode(bersih_dengan_ai):
    ref = pd.read_csv(DATA / "rekap_acuan_harian.csv").iloc[:7]
    sub = filter_periode(bersih_dengan_ai, "2026-08-01", "2026-08-07")
    r = ringkasan(sub)
    assert r["total_pendapatan"] == ref["total_pendapatan"].sum()
    assert r["jumlah_transaksi"] == ref["jumlah_transaksi"].sum()


def test_baris_perlu_diperiksa_tidak_dihitung(bersih, bersih_dengan_ai):
    # hanya penanda DS vs DS+AI: setelah AI digabung, total harus lebih kecil
    assert ringkasan(bersih_dengan_ai)["total_pendapatan"] < ringkasan(bersih)["total_pendapatan"]


def test_sertakan_perlu_diperiksa(bersih_dengan_ai):
    r = ringkasan(bersih_dengan_ai, sertakan_perlu_diperiksa=True)
    assert r["jumlah_baris"] == 5265
    assert ringkasan(bersih_dengan_ai)["jumlah_perlu_diperiksa"] == 384


def test_gabung_penanda_ai_menambah_satu(bersih):
    asal = bersih[bersih.perlu_diperiksa_ds == 0].iloc[0]
    g = gabung_penanda_ai(bersih, [asal.row_id])
    assert g["perlu_diperiksa"].sum() == bersih["perlu_diperiksa"].sum() + 1
    assert "model AI" in g.loc[g.row_id == asal.row_id, "keterangan_periksa"].iloc[0]


def test_data_kosong_tidak_error(bersih):
    kosong = bersih.iloc[0:0]
    r = ringkasan(kosong)
    assert r["total_pendapatan"] == 0 and r["jumlah_transaksi"] == 0
    assert rekap_produk(kosong).empty and menu_terlaris(kosong) is None
