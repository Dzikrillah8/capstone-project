"""Ringkasan naratif pakai Gemini.

Angka dihitung sistem (backend), Gemini HANYA menyusun kalimat.
Saran juga dipilih dengan aturan di build_saran(), bukan dikarang Gemini.
Semua angka dan tanggal diformat ke gaya Indonesia di sini, sebelum masuk prompt,
supaya Gemini tinggal menyalin angka yang sudah rapi.
"""
import logging
import os
from datetime import date

from app.schemas import SummaryRequest

logger = logging.getLogger("uvicorn.error")

BULAN = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]


class GeminiUnavailable(Exception):
    """Dipakai saat API key kosong, API lambat, atau kuota habis."""


# ---------- Format gaya Indonesia ----------
def format_angka(n: float) -> str:
    """1100 -> '1.100'"""
    return f"{round(n):,}".replace(",", ".")


def format_rupiah(n: float) -> str:
    """52000000 -> 'Rp52.000.000'"""
    return "Rp" + format_angka(n)


def format_persen(p: float) -> str:
    """46.0 -> '46%', 46.5 -> '46,5%'"""
    p = round(p, 1)
    teks = str(int(p)) if p == int(p) else str(p).replace(".", ",")
    return teks + "%"


def _tanggal(teks: str) -> date:
    return date.fromisoformat(teks.strip())


def format_periode(periode: str) -> str:
    """'2026-08-01 s/d 2026-08-31' -> '1–31 Agustus 2026'.

    Bila formatnya tidak dikenali, teks asli dipakai apa adanya.
    """
    try:
        awal_teks, akhir_teks = periode.split("s/d")
        awal, akhir = _tanggal(awal_teks), _tanggal(akhir_teks)
    except ValueError:
        try:
            satu = _tanggal(periode)
            return f"{satu.day} {BULAN[satu.month - 1]} {satu.year}"
        except ValueError:
            return periode

    if awal == akhir:
        return f"{awal.day} {BULAN[awal.month - 1]} {awal.year}"
    if (awal.year, awal.month) == (akhir.year, akhir.month):
        return f"{awal.day}–{akhir.day} {BULAN[awal.month - 1]} {awal.year}"
    if awal.year == akhir.year:
        return f"{awal.day} {BULAN[awal.month - 1]} – {akhir.day} {BULAN[akhir.month - 1]} {akhir.year}"
    return (f"{awal.day} {BULAN[awal.month - 1]} {awal.year} – "
            f"{akhir.day} {BULAN[akhir.month - 1]} {akhir.year}")


def format_metode_bayar(rekap: dict) -> str:
    """{'Tunai': 42, 'QRIS': 46} -> 'QRIS 46%, Tunai 42%' (urut terbesar)"""
    urut = sorted(rekap.items(), key=lambda x: x[1], reverse=True)
    return ", ".join(f"{metode} {format_persen(p)}" for metode, p in urut)


# ---------- Bahan saran (ditentukan aturan, bukan dikarang Gemini) ----------
BATAS_DOMINAN = 50  # persen; metode bayar dianggap dominan bila >= angka ini


def build_saran(data: SummaryRequest) -> str:
    """Menyusun bahan saran praktis dari data yang ada.

    Saran dipilih dengan aturan sederhana supaya selalu berdasar data:
    - Belum ada transaksi -> minta unggah data.
    - Ada menu terlaris -> jaga stok bahan menu itu.
    - Satu metode bayar >= 50% -> siapkan sarana pembayaran itu.
    Gemini hanya merangkai bahan ini menjadi satu kalimat.
    """
    if data.jumlah_transaksi <= 0:
        return "unggah data transaksi kasir agar ringkasan bisa dibuat"

    saran = []
    menu = (data.menu_terlaris or "").strip()
    if menu and menu.lower() != "belum ada penjualan":
        saran.append(f"pastikan stok bahan {menu} selalu cukup karena paling banyak dipesan")

    if data.rekap_metode_bayar:
        metode, persen = max(data.rekap_metode_bayar.items(), key=lambda x: x[1])
        if persen >= BATAS_DOMINAN:
            m = metode.strip().lower()
            if m == "qris":
                saran.append("pastikan kode QRIS dan koneksi internet di kasir lancar")
            elif m == "tunai":
                saran.append("siapkan uang kembalian yang cukup")
            elif m == "transfer":
                saran.append("cek mutasi rekening secara rutin agar transfer cepat terkonfirmasi")

    return "; ".join(saran) if saran else "-"


# ---------- Prompt (template + few-shot) ----------
PROMPT_TEMPLATE = """Kamu adalah asisten yang menulis ringkasan penjualan untuk pemilik
Sun Orange Caravan, usaha jus dan smoothies di Surabaya.

Aturan:
- Tulis 3-4 kalimat dalam bahasa Indonesia yang ramah, sopan, dan mudah dipahami.
- Sapa pemilik dengan "Kak" atau tanpa sapaan. Jangan memakai "Bos" atau tanda seru berlebihan.
- Salin angka PERSIS seperti tertulis di data. Jangan menghitung, membulatkan, atau menambah angka baru.
- Bila ada data perlu diperiksa, sebutkan jumlahnya dan sarankan untuk dicek. Bila 0, katakan semua data aman.
- Akhiri dengan SATU kalimat saran yang diambil dari "Bahan saran". Boleh menggabungkan dua bahan
  dalam satu kalimat. Jangan menambah saran lain di luar bahan. Bila bahan saran "-", lewati kalimat saran.
- Jangan menyimpulkan tren, penyebab, atau perbandingan dengan periode lain.
- Jangan memakai format Markdown, daftar, atau emoji.

Contoh 1
Data:
Periode: 1–7 September 2026
Total pendapatan: Rp12.450.000
Jumlah transaksi: 268
Menu terlaris: Mango Sky
Metode pembayaran: QRIS 51%, Tunai 39%, Transfer 10%
Data perlu diperiksa: 3
Bahan saran: pastikan stok bahan Mango Sky selalu cukup karena paling banyak dipesan; pastikan kode QRIS dan koneksi internet di kasir lancar
Ringkasan:
Selama 1–7 September 2026, penjualan mencapai Rp12.450.000 dari 268 transaksi, dengan Mango Sky sebagai menu terlaris. Pembayaran paling banyak lewat QRIS (51%), disusul Tunai (39%) dan Transfer (10%). Ada 3 data yang perlu diperiksa, Kak, sebaiknya dicek sebelum laporan dikirim. Ke depannya, pastikan stok bahan Mango Sky selalu cukup dan koneksi QRIS di kasir tetap lancar.

Contoh 2
Data:
Periode: 14 Oktober 2026
Total pendapatan: Rp1.875.000
Jumlah transaksi: 41
Menu terlaris: Pure Local
Metode pembayaran: Tunai 56%, QRIS 44%
Data perlu diperiksa: 0
Bahan saran: pastikan stok bahan Pure Local selalu cukup karena paling banyak dipesan; siapkan uang kembalian yang cukup
Ringkasan:
Pada 14 Oktober 2026, penjualan tercatat Rp1.875.000 dari 41 transaksi, dan Pure Local paling banyak dipesan. Sebagian besar pembeli membayar Tunai (56%), sisanya QRIS (44%). Semua data aman, tidak ada yang perlu diperiksa. Sebaiknya siapkan uang kembalian yang cukup dan jaga stok bahan Pure Local, Kak.

Sekarang tulis ringkasan untuk data berikut.
Data:
Periode: {periode}
Total pendapatan: {total_pendapatan}
Jumlah transaksi: {jumlah_transaksi}
Menu terlaris: {menu_terlaris}
Metode pembayaran: {metode_bayar}
Data perlu diperiksa: {data_diperiksa}
Bahan saran: {saran}
Ringkasan:
"""


def build_prompt(data: SummaryRequest) -> str:
    return PROMPT_TEMPLATE.format(
        periode=format_periode(data.periode),
        total_pendapatan=format_rupiah(data.total_pendapatan),
        jumlah_transaksi=format_angka(data.jumlah_transaksi),
        menu_terlaris=data.menu_terlaris,
        metode_bayar=format_metode_bayar(data.rekap_metode_bayar),
        data_diperiksa=format_angka(data.jumlah_data_perlu_diperiksa),
        saran=build_saran(data),
    )


def generate_summary(data: SummaryRequest) -> str:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        logger.warning("Gemini gagal: GEMINI_API_KEY belum diisi di .env")
        raise GeminiUnavailable("GEMINI_API_KEY belum diisi")

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
            contents=build_prompt(data),
        )
        text = (response.text or "").strip()
        if not text:
            raise GeminiUnavailable("Gemini tidak mengembalikan teks")
        return text
    except GeminiUnavailable as e:
        logger.warning("Gemini gagal: %s", e)
        raise
    except Exception as e:  # timeout, rate limit, kuota habis, dll.
        # Pesan asli dicatat di terminal server; pengguna cukup menerima 503.
        logger.warning("Gemini gagal: %s: %s", type(e).__name__, e)
        raise GeminiUnavailable(str(e)) from e
