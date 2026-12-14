const axios = require("axios");

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8000";
const AI_SERVICE_TIMEOUT_MS = Number(process.env.AI_SERVICE_TIMEOUT_MS) || 60000;

const emptyResult = (warning = null) => ({
  anomalyByInvoice: new Map(),
  flagsByItem: new Map(),
  aiAnomalies: [],
  warning,
});

const detectTransactionAnomalies = async (transactions = []) => {
  try {
    const payload = [];
    const refs = []; // refs[i] = "indexTransaksi:indexItem" untuk baris payload ke-i
    transactions.forEach((trx, ti) => {
      (trx.items || []).forEach((item, ii) => {
        payload.push({
          invoice: String(item.invoice ?? trx.invoice),
          tanggal: String(item.tanggal ?? trx.date),
          produk: String(item.produk),
          harga: Number(item.harga),
          qty: Number(item.qty),
          total: Number(item.total ?? Number(item.qty) * Number(item.harga)),
          metode_bayar: String(item.metode_bayar ?? trx.paymentMethod),
        });
        refs.push(`${ti}:${ii}`);
      });
    });

    if (payload.length === 0) return emptyResult();

    const response = await axios.post(
      `${AI_SERVICE_URL}/detect-anomaly`,
      { transactions: payload },
      { timeout: AI_SERVICE_TIMEOUT_MS }
    );

    const results = response.data?.results || [];
    // ai-service membalas satu hasil per baris, dengan urutan yang sama seperti request.
    if (results.length !== payload.length) {
      throw new Error(
        `Jumlah hasil AI (${results.length}) tidak sama dengan jumlah baris (${payload.length}).`,
      );
    }

    const out = emptyResult();
    results.forEach((res, i) => {
      if (!res.is_anomaly) return;
      const type = res.jenis_anomali || "tidak_diketahui";
      const score = Number(res.score ?? 0);
      out.flagsByItem.set(refs[i], { type, score });

    const prev = out.anomalyByInvoice.get(res.invoice);
      if (!prev || score > prev.score) {
        out.anomalyByInvoice.set(res.invoice, { anomaly_type: type, score });
    }
      out.aiAnomalies.push({
        invoice: res.invoice,
        reason: `Anomali AI (${type}, skor: ${score.toFixed(2)})`,
      });
    });
    return out;
  } catch (err) {
    console.error(
      "AI Detect Anomaly Error:",
      JSON.stringify(err.response?.data || err.message, null, 2),
    );
    return emptyResult(
      "Layanan AI sedang tidak tersedia, pemeriksaan oleh AI dilewati sementara.",
    );
  }
};

async function generateSalesSummaryText(payload) {
  const response = await axios.post(
    `${AI_SERVICE_URL}/summary`,
    {
      periode: payload.periode,
      total_pendapatan: Number(payload.total_pendapatan || 0),
      jumlah_transaksi: Number(payload.jumlah_transaksi || 0),
      menu_terlaris: payload.menu_terlaris || "-",
      rekap_metode_bayar: payload.rekap_metode_bayar || {},
      jumlah_data_perlu_diperiksa: Number(
        payload.jumlah_data_perlu_diperiksa || 0,
      ),
    },
    { timeout: AI_SERVICE_TIMEOUT_MS }
  );

  const text = response.data?.ringkasan;
  if (!text) throw new Error("AI Service tidak mengembalikan field ringkasan.");
  return text;
}

module.exports = { detectTransactionAnomalies, generateSalesSummaryText };
