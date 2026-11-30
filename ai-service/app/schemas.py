"""Format request & response sesuai kontrak API (draft, menunggu konfirmasi DS & FS)."""
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field

# 3 jenis anomali milik AE (3 lainnya ditangani aturan DS)
JenisAnomali = Literal[
    "harga_beda_menu",
    "qty_tidak_wajar",
    "duplikat_mirip",
]


# ---------- /detect-anomaly ----------
class Transaction(BaseModel):
    invoice: str
    tanggal: str = Field(..., examples=["2026-08-01 10:33:25"])  # YYYY-MM-DD HH:MM:SS
    produk: str
    harga: float = Field(..., ge=0)
    qty: int = Field(..., ge=0)
    total: float = Field(..., ge=0)
    metode_bayar: str  # Tunai / QRIS / Transfer


class DetectRequest(BaseModel):
    transactions: List[Transaction] = Field(..., min_length=1)


class DetectResult(BaseModel):
    invoice: str
    is_anomaly: bool
    score: float  # 0-1, makin besar makin janggal
    jenis_anomali: Optional[JenisAnomali] = None


class DetectResponse(BaseModel):
    results: List[DetectResult]
    total_anomali: int


# ---------- /summary ----------
class SummaryRequest(BaseModel):
    periode: str
    total_pendapatan: float
    jumlah_transaksi: int
    menu_terlaris: str
    rekap_metode_bayar: Dict[str, float]  # persentase per metode
    jumlah_data_perlu_diperiksa: int


class SummaryResponse(BaseModel):
    ringkasan: str


class ErrorResponse(BaseModel):
    error: str
