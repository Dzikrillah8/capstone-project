const pool = require("../config/db");
const { generateSalesSummaryText } = require("../services/aiClient");

async function computeDashboardMetrics(user) {
  const isOwner = user.role === "owner";
  const userFilter = isOwner ? "" : "WHERE u.uploaded_by = $1";
  const params = isOwner ? [] : [user.id];

  // 1. KPI Agregat + Rentang Tanggal (periode)
  const kpiQuery = await pool.query(
    `SELECT
       COALESCE(SUM(t.total_amount), 0)::bigint AS "totalRevenue",
       COUNT(DISTINCT t.id)::int AS "totalTransactions",
       COALESCE((
         SELECT SUM(ti.qty)
         FROM transaction_items ti
         JOIN transactions t2 ON t2.id = ti.transaction_id
         JOIN transaction_uploads u2 ON u2.id = t2.upload_id
         ${isOwner ? "" : "WHERE u2.uploaded_by = $1"}
       ), 0)::int AS "totalQtySold",
       COUNT(DISTINCT t.id) FILTER (WHERE t.is_anomaly = TRUE)::int AS "anomalyCount",
       MIN(t.transaction_date)::text AS "minDate",
       MAX(t.transaction_date)::text AS "maxDate"
     FROM transactions t
     JOIN transaction_uploads u ON u.id = t.upload_id
     ${userFilter}`,
    params
  );

  const row = kpiQuery.rows[0];
  const totalRevenue = Number(row.totalRevenue || 0);
  const totalTransactions = Number(row.totalTransactions || 0);
  const totalQtySold = Number(row.totalQtySold || 0);
  const anomalyCount = Number(row.anomalyCount || 0);

  // Format periode sesuai parser format_periode() di Python ('YYYY-MM-DD s/d YYYY-MM-DD' atau 'YYYY-MM-DD')
  let periode = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  if (row.minDate && row.maxDate) {
    periode =
      row.minDate === row.maxDate
        ? row.minDate
        : `${row.minDate} s/d ${row.maxDate}`;
  }

  // 2. Menu terlaris berdasarkan total qty terjual
  const topMenuRes = await pool.query(
    `SELECT ti.menu_name AS "menuName", SUM(ti.qty)::int AS qty
     FROM transaction_items ti
     JOIN transactions t ON t.id = ti.transaction_id
     JOIN transaction_uploads u ON u.id = t.upload_id
     ${userFilter}
     GROUP BY ti.menu_name
     ORDER BY qty DESC
     LIMIT 1`,
    params
  );
  const menuTerlaris = topMenuRes.rows[0]?.menuName || "Belum ada penjualan";

  // 3. Persentase metode pembayaran (misal: { QRIS: 68.0, Tunai: 32.0 })
  const paymentRes = await pool.query(
    `SELECT t.payment_method AS method, COUNT(*)::int AS cnt
     FROM transactions t
     JOIN transaction_uploads u ON u.id = t.upload_id
     ${userFilter}
     GROUP BY t.payment_method`,
    params
  );

  const rekapMetodeBayar = {};
  if (totalTransactions > 0) {
    for (const p of paymentRes.rows) {
      const label = p.method
        ? p.method.toLowerCase() === "qris"
          ? "QRIS"
          : p.method.charAt(0).toUpperCase() + p.method.slice(1).toLowerCase()
        : "Lainnya";
      const pct = Number(((p.cnt / totalTransactions) * 100).toFixed(1));
      rekapMetodeBayar[label] = (rekapMetodeBayar[label] || 0) + pct;
    }
  }

  // 4. Breakdown anomali file unggahan terakhir
  const latestUploadRes = await pool.query(
    `SELECT
       u.id,
       u.file_name AS "fileName",
       u.total_transactions AS "totalRows",
       u.anomaly_count AS "totalAnomalies",
       u.duplicate_count AS "duplicateCount"
     FROM transaction_uploads u
     ${userFilter}
     ORDER BY u.created_at DESC
     LIMIT 1`,
    params
  );

  let latestAnomalyBreakdown = {
    uploadId: null,
    fileName: null,
    totalAnomalies: 0,
    totalRows: 0,
    duplicateCount: 0,
    emptyDataCount: 0,
    mismatchTotalCount: 0,
    aiPatternCount: 0,
  };

  if (latestUploadRes.rowCount > 0) {
    const latest = latestUploadRes.rows[0];
    const typeCountsRes = await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE anomaly_type ILIKE '%kosong%' OR anomaly_type ILIKE '%empty%')::int AS "emptyDataCount",
         COUNT(*) FILTER (WHERE anomaly_type ILIKE '%tidak cocok%' OR anomaly_type ILIKE '%mismatch%')::int AS "mismatchTotalCount",
         COUNT(*) FILTER (
           WHERE is_anomaly = TRUE
             AND (anomaly_type IS NULL OR (
               anomaly_type NOT ILIKE '%kosong%'
               AND anomaly_type NOT ILIKE '%empty%'
               AND anomaly_type NOT ILIKE '%tidak cocok%'
               AND anomaly_type NOT ILIKE '%mismatch%'
             ))
         )::int AS "aiPatternCount"
       FROM transactions
       WHERE upload_id = $1 AND is_anomaly = TRUE`,
      [latest.id]
    );

    latestAnomalyBreakdown = {
      uploadId: latest.id,
      fileName: latest.fileName,
      totalAnomalies: Number(latest.totalAnomalies || 0),
      totalRows: Number(latest.totalRows || 0),
      duplicateCount: Number(latest.duplicateCount || 0),
      ...typeCountsRes.rows[0],
    };
  }

  return {
    kpi: {
      totalRevenue,
      totalTransactions,
      totalQtySold,
      anomalyCount,
    },
    latestAnomalyBreakdown,
    aiPayload: {
      periode,
      total_pendapatan: totalRevenue,
      jumlah_transaksi: totalTransactions,
      menu_terlaris: menuTerlaris,
      rekap_metode_bayar: rekapMetodeBayar,
      jumlah_data_perlu_diperiksa: anomalyCount,
    },
  };
}

// GET /api/v1/dashboard/summary
const getDashboardSummary = async (req, res) => {
  try {
    const { kpi, latestAnomalyBreakdown } = await computeDashboardMetrics(req.user);

    const savedAi = await pool.query(
      `SELECT summary_text AS text,
              period_label AS "periodLabel",
              created_at AS "generatedAt"
       FROM ai_summaries
       ${req.user.role === "owner" ? "" : "WHERE created_by = $1"}
       ORDER BY created_at DESC
       LIMIT 1`,
      req.user.role === "owner" ? [] : [req.user.id]
    );

    return res.status(200).json({
      status: "success",
      data: {
        kpi,
        latestAnomalyBreakdown,
        aiSummary: savedAi.rows[0] || { text: "", periodLabel: null, generatedAt: null },
      },
    });
  } catch (err) {
    console.error("Get dashboard summary error:", err);
    return res.status(500).json({
      status: "error",
      message: "Gagal memuat ringkasan dashboard.",
    });
  }
};

// POST /api/v1/dashboard/summary/generate
const generateDashboardSummary = async (req, res) => {
  try {
    const { kpi, latestAnomalyBreakdown, aiPayload } = await computeDashboardMetrics(req.user);

    let summaryText = "";
    let warning = null;

    try {
      summaryText = await generateSalesSummaryText(aiPayload);
    } catch (aiErr) {
      console.warn("AI summary fallback:", aiErr.response?.data || aiErr.message);
      warning =
        "Layanan Gemini AI sedang tidak tersedia atau mencapai batas kuota. Ringkasan disusun dari sistem.";
      summaryText = `Selama ${aiPayload.periode}, penjualan tercatat Rp${kpi.totalRevenue.toLocaleString(
        "id-ID"
      )} dari ${kpi.totalTransactions} transaksi dengan ${
        aiPayload.menu_terlaris
      } sebagai menu terlaris. ${
        kpi.anomalyCount > 0
          ? `Ada ${kpi.anomalyCount} data yang perlu diperiksa, Kak, sebaiknya dicek sebelum laporan dikirim.`
          : "Semua data aman, tidak ada yang perlu diperiksa."
      }`;
    }

    const inserted = await pool.query(
      `INSERT INTO ai_summaries (period_label, summary_text, created_by)
       VALUES ($1, $2, $3)
       RETURNING summary_text AS text,
                 period_label AS "periodLabel",
                 created_at AS "generatedAt"`,
      [aiPayload.periode, summaryText, req.user.id]
    );

    return res.status(201).json({
      status: "success",
      warning,
      data: {
        kpi,
        latestAnomalyBreakdown,
        aiSummary: inserted.rows[0],
      },
    });
  } catch (err) {
    console.error("Generate dashboard summary error:", err);
    return res.status(500).json({
      status: "error",
      message: "Gagal menyusun ringkasan penjualan AI.",
    });
  }
};

module.exports = {
  getDashboardSummary,
  generateDashboardSummary,
};