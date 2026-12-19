"""Rekapitulasi penjualan. Hanya baris yang TIDAK ditandai `perlu_diperiksa` yang dihitung
(kecuali sertakan_perlu_diperiksa=True). Semua angka dihitung dengan aturan pasti, bukan AI."""
import pandas as pd


def _kolom_penanda(df):
    return "perlu_diperiksa" if "perlu_diperiksa" in df.columns else "perlu_diperiksa_ds"


def _valid(df, sertakan_perlu_diperiksa=False):
    if sertakan_perlu_diperiksa:
        return df
    return df[df[_kolom_penanda(df)] == 0]


def filter_periode(df, mulai=None, selesai=None):
    """Saring berdasarkan tanggal (inklusif). mulai/selesai: 'YYYY-MM-DD' atau date."""
    t = pd.to_datetime(df["tanggal"]).dt.normalize()
    m = pd.Series(True, index=df.index)
    if mulai is not None:
        m &= t >= pd.Timestamp(mulai)
    if selesai is not None:
        m &= t <= pd.Timestamp(selesai)
    return df[m]


def ringkasan(df, sertakan_perlu_diperiksa=False):
    v = _valid(df, sertakan_perlu_diperiksa)
    return {
        "total_pendapatan": int(v["total"].sum()),
        "jumlah_transaksi": int(v["invoice"].nunique()),
        "total_qty": int(v["qty"].sum()),
        "jumlah_baris": int(len(v)),
        "jumlah_perlu_diperiksa": int((df[_kolom_penanda(df)] == 1).sum()),
    }


def rekap_produk(df, sertakan_perlu_diperiksa=False):
    v = _valid(df, sertakan_perlu_diperiksa)
    g = (v.groupby("produk").agg(qty=("qty", "sum"), pendapatan=("total", "sum"))
         .astype(int).reset_index())
    return g.sort_values(["qty", "produk"], ascending=[False, True]).reset_index(drop=True)


def menu_terlaris(df, sertakan_perlu_diperiksa=False):
    g = rekap_produk(df, sertakan_perlu_diperiksa)
    return None if g.empty else g.iloc[0].to_dict()


def rekap_metode_bayar(df, sertakan_perlu_diperiksa=False):
    v = _valid(df, sertakan_perlu_diperiksa)
    g = (v.groupby("metode_bayar").agg(transaksi=("invoice", "nunique"),
                                       pendapatan=("total", "sum"))
         .astype(int).reset_index())
    return g.sort_values("pendapatan", ascending=False).reset_index(drop=True)


def rekap_periode(df, periode="harian", sertakan_perlu_diperiksa=False):
    """periode: 'harian' | 'mingguan' (awal minggu = Senin) | 'bulanan'."""
    v = _valid(df, sertakan_perlu_diperiksa)
    t = pd.to_datetime(v["tanggal"])
    if periode == "harian":
        kunci = t.dt.strftime("%Y-%m-%d")
    elif periode == "mingguan":
        kunci = (t.dt.normalize() - pd.to_timedelta(t.dt.weekday, unit="D")).dt.strftime("%Y-%m-%d")
    elif periode == "bulanan":
        kunci = t.dt.strftime("%Y-%m")
    else:
        raise ValueError("periode harus 'harian', 'mingguan', atau 'bulanan'")
    g = (v.assign(periode=kunci).groupby("periode")
         .agg(jumlah_transaksi=("invoice", "nunique"), total_qty=("qty", "sum"),
              total_pendapatan=("total", "sum")).astype(int).reset_index())
    return g
