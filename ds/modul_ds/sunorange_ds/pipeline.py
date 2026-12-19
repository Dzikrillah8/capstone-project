from .cleaning import bersihkan
from .readers import read_file


def proses_file(source, filename=None, menu=None):
    """Baca file (.db/.csv/.xlsx) -> bersihkan + tandai. Mengembalikan dict:
    {'data': DataFrame, 'laporan': {...}}. Error file -> FileStructureError."""
    raw = read_file(source, filename)
    df = bersihkan(raw, menu)
    laporan = {
        "baris_masuk": int(len(raw)),
        "baris_keluar": int(len(df)),
        "jumlah_perlu_diperiksa": int(df["perlu_diperiksa"].sum()),
        "rincian": {c: int(df[c].sum()) for c in
                    ["flag_data_kosong", "flag_format_tidak_valid",
                     "flag_duplikat_persis", "flag_total_tidak_sesuai"]},
        "info_produk_tidak_dikenal": int(df["flag_produk_tidak_dikenal"].sum()),
    }
    return {"data": df, "laporan": laporan}
