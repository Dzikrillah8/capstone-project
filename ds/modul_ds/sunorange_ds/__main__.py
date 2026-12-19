"""Pakai: python -m sunorange_ds <file .db/.csv/.xlsx> [--out folder]"""
import argparse
import json

from .pipeline import proses_file
from .readers import FileStructureError
from .rekap import ringkasan


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("file")
    ap.add_argument("--out", default=".")
    a = ap.parse_args()
    try:
        h = proses_file(a.file)
    except FileStructureError as e:
        raise SystemExit(f"[{e.kode}] {e.pesan}")
    h["data"].to_csv(f"{a.out}/transaksi_clean.csv", index=False)
    print(json.dumps({"laporan": h["laporan"], "ringkasan": ringkasan(h["data"])},
                     indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
