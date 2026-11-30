"""Ringkasan naratif pakai Gemini.

Angka dihitung sistem (backend), Gemini HANYA menyusun kalimat.
"""
import os

from app.schemas import SummaryRequest


class GeminiUnavailable(Exception):
    """Dipakai saat API key kosong, API lambat, atau kuota habis."""


PROMPT_TEMPLATE = """Kamu adalah asisten untuk pemilik UMKM jus dan smoothies.
Tulis ringkasan penjualan dalam 2-3 kalimat, bahasa Indonesia yang santai dan mudah dipahami.
Gunakan HANYA angka di bawah ini, jangan menambah atau menghitung angka baru.

Periode: {periode}
Total pendapatan: Rp{total_pendapatan:,.0f}
Jumlah transaksi: {jumlah_transaksi}
Menu terlaris: {menu_terlaris}
Metode pembayaran (%): {rekap_metode_bayar}
Data perlu diperiksa: {jumlah_data_perlu_diperiksa}
"""


def generate_summary(data: SummaryRequest) -> str:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise GeminiUnavailable("GEMINI_API_KEY belum diisi")

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        prompt = PROMPT_TEMPLATE.format(**data.model_dump())
        response = client.models.generate_content(
            model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
            contents=prompt,
        )
        text = (response.text or "").strip()
        if not text:
            raise GeminiUnavailable("Gemini tidak mengembalikan teks")
        return text
    except GeminiUnavailable:
        raise
    except Exception as e:  # timeout, rate limit, kuota habis, dll.
        raise GeminiUnavailable(str(e)) from e
