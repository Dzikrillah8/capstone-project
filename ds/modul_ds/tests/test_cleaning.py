import pandas as pd

from sunorange_ds import KOLOM, bersihkan, parse_rupiah, parse_tanggal


def _teks(s):
    return s.astype(object).where(s.notna(), "").astype(str).str.replace(r"\.0$", "", regex=True)


def test_tidak_ada_baris_hilang(bersih, kunci):
    assert len(bersih) == len(kunci) == 5265


def test_tujuh_kolom_sama_dengan_kunci(bersih, kunci):
    for c in KOLOM:
        assert (_teks(bersih[c]) == _teks(kunci[c])).all(), c


def test_penanda_aturan_pasti_tepat(bersih, kunci):
    for flag, jenis in [("flag_data_kosong", "data_kosong"),
                        ("flag_duplikat_persis", "duplikat_persis"),
                        ("flag_total_tidak_sesuai", "total_tidak_sesuai")]:
        assert ((bersih[flag] == 1) == (kunci["jenis_anomali"] == jenis)).all(), flag


def test_baris_normal_tidak_pernah_ditandai(bersih, kunci):
    assert bersih.loc[kunci.jenis_anomali == "normal", "perlu_diperiksa_ds"].sum() == 0


def test_jumlah_perlu_diperiksa_ds(bersih):
    assert bersih["perlu_diperiksa_ds"].sum() == 192
    assert bersih["flag_format_tidak_valid"].sum() == 0


def test_keterangan_terisi_untuk_baris_ditandai(bersih):
    ditandai = bersih[bersih.perlu_diperiksa == 1]
    assert (ditandai.keterangan_periksa != "").all()
    assert (bersih[bersih.perlu_diperiksa == 0].keterangan_periksa == "").all()


def test_parse_rupiah():
    assert parse_rupiah("15000") == 15000
    assert parse_rupiah("Rp 15.000") == 15000
    assert parse_rupiah("15.000") == 15000
    assert parse_rupiah("Rp 1.250.000") == 1250000
    assert parse_rupiah("15000.0") == 15000      # float dari Excel, bukan 150000
    assert parse_rupiah("") is None
    assert parse_rupiah("abc") is None


def test_parse_tanggal():
    assert parse_tanggal("2026-08-01 10:33:25").day == 1
    assert parse_tanggal("01/08/2026 10:33:25").month == 8
    assert parse_tanggal("01-08-2026 10:33:25").year == 2026
    assert parse_tanggal("2026-08-01") is not None
    assert parse_tanggal("bukan tanggal") is None
    assert parse_tanggal("") is None


def _mini(**ubah):
    base = dict(tanggal="2026-08-01 10:00:00", invoice="INV-1", produk="Pure Local",
                harga="15000", qty="1", total="15000", metode_bayar="Tunai")
    base.update(ubah)
    return pd.DataFrame([base])


def test_standarisasi_teks():
    r = bersihkan(_mini(produk="  PURE LOCAL ", metode_bayar="cash"))
    assert r.loc[0, "produk"] == "Pure Local" and r.loc[0, "metode_bayar"] == "Tunai"
    assert bersihkan(_mini(metode_bayar="tf")).loc[0, "metode_bayar"] == "Transfer"
    assert bersihkan(_mini(metode_bayar="qris")).loc[0, "metode_bayar"] == "QRIS"


def test_nilai_kosong_ditandai():
    r = bersihkan(_mini(qty=""))
    assert r.loc[0, "flag_data_kosong"] == 1 and r.loc[0, "perlu_diperiksa"] == 1


def test_format_tidak_valid_ditandai_bukan_dihapus():
    r = bersihkan(pd.concat([_mini(), _mini(invoice="INV-2", tanggal="kemarin sore")],
                            ignore_index=True))
    assert len(r) == 2
    assert r.loc[1, "flag_format_tidak_valid"] == 1 and r.loc[1, "perlu_diperiksa"] == 1


def test_total_tidak_sesuai_ditandai():
    r = bersihkan(_mini(qty="2", total="15000"))
    assert r.loc[0, "flag_total_tidak_sesuai"] == 1


def test_duplikat_persis_hanya_salinan_yang_ditandai():
    r = bersihkan(pd.concat([_mini(), _mini()], ignore_index=True))
    assert list(r["flag_duplikat_persis"]) == [0, 1]


def test_produk_tidak_dikenal_hanya_info():
    r = bersihkan(_mini(produk="Jus Durian"))
    assert r.loc[0, "flag_produk_tidak_dikenal"] == 1 and r.loc[0, "perlu_diperiksa"] == 0
