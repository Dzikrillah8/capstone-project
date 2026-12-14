const axios = require("axios");

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8000";
const AI_SERVICE_TIMEOUT_MS = Number(process.env.AI_SERVICE_TIMEOUT_MS) || 60000;

const detectTransactionAnomalies = async (transactions = []) => {
  try {
    // Susun payload tepat sesuai model Pydantic Transaction & DetectRequest
    const payloadTransactions = [];
    for (const trx of transactions) {
      for (const item of trx.items || []) {
        payloadTransactions.push({
          invoice: String(item.invoice ?? trx.invoice),
          tanggal: String(item.tanggal ?? trx.tanggal),
          produk: String(item.produk),
          harga: Number(item.harga),
          qty: Number(item.qty),
          total: Number(item.total ?? Number(item.qty) * Number(item.harga)),
          metode_bayar: String(item.metode_bayar ?? trx.paymentMethod),
        });
      }
    }

    if (payloadTransactions.length === 0) {
      return { anomalyByInvoice: new Map(), aiAnomalies: [], warning: null };
    }

    const response = await axios.post(
      `${AI_SERVICE_URL}/detect-anomaly`,
      { transactions: payloadTransactions },
      { timeout: AI_SERVICE_TIMEOUT_MS }
    );

    const results = response.data?.results || [];
    const anomalyByInvoice = new Map();
    const aiAnomalies = [];

    for (const resItem of results) {
      if (resItem.is_anomaly) {
        const invoice = resItem.invoice;
        const jenisAnomali = resItem.jenis_anomali || "tidak_diketahui";
        const score = Number(resItem.score ?? 0);

        const existing = anomalyByInvoice.get(invoice);
        if (!existing || score > existing.score) {
          anomalyByInvoice.set(invoice, {
            anomaly_type: jenisAnomali,
            score,
          });
        }

        aiAnomalies.push({
          invoice,
          reason: `Anomali AI (${jenisAnomali}, skor: ${score.toFixed(2)})`,
        });
      }
    }

    return { anomalyByInvoice, aiAnomalies, warning: null };
  } catch (err) {
    console.error(
      "AI Detect Anomaly Error:",
      JSON.stringify(err.response?.data || err.message, null, 2)
    );
    return {
      anomalyByInvoice: new Map(),
      aiAnomalies: [],
      warning: "Layanan AI sedang tidak tersedia, audit anomali AI dilewati sementara.",
    };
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
      jumlah_data_perlu_diperiksa: Number(payload.jumlah_data_perlu_diperiksa || 0),
    },
    { timeout: AI_SERVICE_TIMEOUT_MS }
  );

  const text = response.data?.ringkasan;
  if (!text) {
    throw new Error("AI Service tidak mengembalikan field ringkasan.");
  }

  return text;
}

module.exports = { detectTransactionAnomalies, generateSalesSummaryText };