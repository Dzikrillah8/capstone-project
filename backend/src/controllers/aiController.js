// menghitung seluruh angka dari postgresql
// angka dihitung backend, dan gemini cuma nyusun kalimat

const pool = require('../config/db');
const { generateSalesSummaryText } = require('../services/aiClient');

// POST /api/v1/ai/summary -> Hitung agregat DB, panggil Gemini, simpan ke ai_summaries
const createAiSummary = async (req, res) => {
  const { startDate, endDate, periodeLabel } = req.body;
  // Staf hanya boleh meringkas data dari unggahannya sendiri.
  const scopedUserId = req.user?.role === "owner" ? null : req.user?.id || null;
  const periodParams = [
    startDate || null,
    endDate || null,
    scopedUserId,
  ];

  try {
    // 1. Ambil agregat pendapatan, jumlah transaksi, dan jumlah anomali
    const statsResult = await pool.query(
      `SELECT
         COALESCE(SUM(t.total_amount), 0)::bigint AS total_pendapatan,
         COUNT(DISTINCT t.id)::int AS jumlah_transaksi,
         COUNT(*) FILTER (WHERE t.is_anomaly = TRUE)::int AS jumlah_anomali
       FROM transactions t
       JOIN transaction_uploads u ON u.id = t.upload_id
       WHERE ($1::date IS NULL OR t.transaction_date >= $1::date)
         AND ($2::date IS NULL OR t.transaction_date <= $2::date)
         AND ($3::text IS NULL OR u.uploaded_by = $3)
         AND t.status = 'sukses'`,
      periodParams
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

    // 2. Ambil menu terlaris (dari tabel item)
    const topMenuResult = await pool.query(
      `SELECT ti.menu_name, SUM(ti.qty)::int AS total_qty
       FROM transaction_items ti
       JOIN transactions t ON t.id = ti.transaction_id
       JOIN transaction_uploads u ON u.id = t.upload_id
       WHERE ($1::date IS NULL OR t.transaction_date >= $1::date)
         AND ($2::date IS NULL OR t.transaction_date <= $2::date)
         AND ($3::text IS NULL OR u.uploaded_by = $3)
         AND t.status = 'sukses'
       GROUP BY ti.menu_name
       ORDER BY total_qty DESC
       LIMIT 1`,
      periodParams
    );
    const menuTerlaris = topMenuResult.rows[0]?.menu_name || '-';

    // 3. Hitung persentase metode bayar
    const paymentResult = await pool.query(
      `SELECT t.payment_method, SUM(t.total_amount)::bigint AS total_per_method
       FROM transactions t
       JOIN transaction_uploads u ON u.id = t.upload_id
       WHERE ($1::date IS NULL OR t.transaction_date >= $1::date)
         AND ($2::date IS NULL OR t.transaction_date <= $2::date)
         AND ($3::text IS NULL OR u.uploaded_by = $3)
         AND t.status = 'sukses'
       GROUP BY t.payment_method`,
      periodParams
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
    let ringkasan;
    try {
      ringkasan = await generateSalesSummaryText({
        periode,
        total_pendapatan: totalPendapatan,
        jumlah_transaksi: jumlahTransaksi,
        menu_terlaris: menuTerlaris,
        rekap_metode_bayar: rekapMetodeBayar,
        jumlah_data_perlu_diperiksa: jumlahAnomali,
      });
    } catch (aiErr) {
      console.error(
        'AI summary error:',
        aiErr.response?.data || aiErr.message
      );
      return res.status(503).json({
        status: 'fail',
        message:
          'Layanan AI sedang tidak tersedia atau mencapai batas kuota. Coba beberapa saat lagi.',
      });
    }

    // 5. Simpan hasil ke tabel ai_summaries (persisten sesuai checklist)
    const saved = await pool.query(
      `INSERT INTO ai_summaries (period_label, summary_text, created_by)
       VALUES ($1, $2, $3)
       RETURNING id, period_label, summary_text, created_at`,
      [periode, ringkasan, req.user?.id || null]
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
    const scopedUserId = req.user?.role === "owner" ? null : req.user?.id || null;
    const result = await pool.query(
      `SELECT id, period_label, summary_text, created_at
       FROM ai_summaries
       WHERE ($1::text IS NULL OR created_by = $1)
       ORDER BY created_at DESC
       LIMIT 1`,
      [scopedUserId]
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