// menghitung seluruh angka dari postgresql
// angka dihitung backend, dan gemini cuma nyusun kalimat

const pool = require('../config/db');
const { generateNarrativeSummary } = require('../services/aiClient');

// POST /api/v1/ai/summary -> Hitung agregat DB, panggil Gemini, simpan ke ai_summaries
const createAiSummary = async (req, res) => {
  const { startDate, endDate, periodeLabel } = req.body;

  try {
    // 1. Ambil agregat pendapatan, jumlah transaksi, dan jumlah anomali
    const statsResult = await pool.query(
      `SELECT
         COALESCE(SUM(subtotal), 0) AS total_pendapatan,
         COUNT(DISTINCT receipt_number) AS jumlah_transaksi,
         COUNT(*) FILTER (WHERE is_anomaly = TRUE) AS jumlah_anomali
       FROM transactions
       WHERE ($1::date IS NULL OR DATE(transaction_date) >= $1::date)
         AND ($2::date IS NULL OR DATE(transaction_date) <= $2::date)`,
      [startDate || null, endDate || null]
    );

    const stats = statsResult.rows[0];
    const totalPendapatan = Number(stats.total_pendapatan);
    const jumlahTransaksi = Number(stats.jumlah_transaksi);
    const jumlahAnomali = Number(stats.jumlah_anomali);

    if (jumlahTransaksi === 0) {
      return res.status(400).json({
        status: 'fail',
        message: 'Belum ada data transaksi pada periode ini untuk diringkas.',
      });
    }

    // 2. Ambil menu terlaris
    const topMenuResult = await pool.query(
      `SELECT item_name, SUM(quantity) AS total_qty
       FROM transactions
       WHERE ($1::date IS NULL OR DATE(transaction_date) >= $1::date)
         AND ($2::date IS NULL OR DATE(transaction_date) <= $2::date)
       GROUP BY item_name
       ORDER BY total_qty DESC
       LIMIT 1`,
      [startDate || null, endDate || null]
    );
    const menuTerlaris = topMenuResult.rows[0]?.item_name || '-';

    // 3. Hitung persentase metode bayar
    const paymentResult = await pool.query(
      `SELECT payment_method, SUM(subtotal) AS total_per_method
       FROM transactions
       WHERE ($1::date IS NULL OR DATE(transaction_date) >= $1::date)
         AND ($2::date IS NULL OR DATE(transaction_date) <= $2::date)
       GROUP BY payment_method`,
      [startDate || null, endDate || null]
    );

    const rekapMetodeBayar = {};
    for (const row of paymentResult.rows) {
      const pct = totalPendapatan > 0
        ? Number(((Number(row.total_per_method) / totalPendapatan) * 100).toFixed(1))
        : 0;
      rekapMetodeBayar[row.payment_method] = pct;
    }

    const periode = periodeLabel || (startDate && endDate ? `${startDate} s/d ${endDate}` : 'Semua Periode');

    // 4. Kirim ke FastAPI /summary
    const aiResult = await generateNarrativeSummary({
      periode,
      total_pendapatan: totalPendapatan,
      jumlah_transaksi: jumlahTransaksi,
      menu_terlaris: menuTerlaris,
      rekap_metode_bayar: rekapMetodeBayar,
      jumlah_data_perlu_diperiksa: jumlahAnomali,
    });

    if (!aiResult.success) {
      return res.status(aiResult.statusCode || 503).json({
        status: 'fail',
        message: aiResult.message,
      });
    }

    // 5. Simpan hasil ke tabel ai_summaries (persisten sesuai checklist)
    const saved = await pool.query(
      `INSERT INTO ai_summaries (period_label, summary_text, created_by)
       VALUES ($1, $2, $3)
       RETURNING id, period_label, summary_text, created_at`,
      [periode, aiResult.ringkasan, req.user?.id || null]
    );

    return res.status(201).json({
      status: 'success',
      data: saved.rows[0],
    });
  } catch (err) {
    console.error('Create AI Summary Error:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Terjadi kesalahan saat memproses ringkasan AI.',
    });
  }
};

// GET /api/v1/ai/summary/latest -> Untuk ditampilkan di Dashboard saat halaman dibuka
const getLatestAiSummary = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, period_label, summary_text, created_at
       FROM ai_summaries
       ORDER BY created_at DESC
       LIMIT 1`
    );

    return res.status(200).json({
      status: 'success',
      data: result.rows[0] || null,
    });
  } catch (err) {
    console.error('Get Latest AI Summary Error:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal mengambil riwayat ringkasan AI.',
    });
  }
};

module.exports = { createAiSummary, getLatestAiSummary };