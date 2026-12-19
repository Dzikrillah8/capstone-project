import json
from pathlib import Path

import pandas as pd
import pytest

from sunorange_ds import proses_file

DATA = Path(__file__).parent / "data"
AI_JENIS = ["harga_beda_menu", "qty_tidak_wajar", "duplikat_mirip"]  # jatah model AE


@pytest.fixture(scope="module")
def hasil():
    return proses_file(DATA / "transaksi_raw.csv")


@pytest.fixture(scope="module")
def bersih(hasil):
    return hasil["data"]


@pytest.fixture(scope="module")
def kunci():
    return pd.read_csv(DATA / "kunci_jawaban_raw.csv")


@pytest.fixture(scope="module")
def acuan():
    return json.loads((DATA / "ringkasan_acuan.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def bersih_dengan_ai(bersih, kunci):
    """Simulasi: model AE menandai 3 jenis pola janggal secara sempurna."""
    from sunorange_ds import gabung_penanda_ai
    return gabung_penanda_ai(bersih, kunci.loc[kunci.jenis_anomali.isin(AI_JENIS), "row_id"])
