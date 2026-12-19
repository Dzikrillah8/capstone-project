const pool = require("../config/db");
const { generateSalesSummaryText } = require("../services/aiClient");

const VALID_TX_FILTER = "t.is_anomaly = FALSE AND t.status = 'sukses'";
const VALID_TX2_FILTER = "t2.is_anomaly = FALSE AND t2.status = 'sukses'";

function appendAndWhere(baseWhere, extraCondition) {
  if (!baseWhere) return `WHERE ${extraCondition}`;
  return `${baseWhere} AND ${extraCondition}`;
}

async function computeDashboardMetrics(user) {
  const isOwner = user.role === "owner";
  const userFilter = isOwner ? "" : "WHERE u.uploaded_by = $1";
  const userFilter2 = isOwner ? "" : "WHERE u2.uploaded_by = $1";
  const params = isOwner ? [] : [user.id];

  // 1. KPI Agregat + Rentang Tanggal (periode) — hanya transaksi sukses & non-anomali
  const kpiWhere = appendAndWhere(userFilter, VALID_TX_FILTER);
  const qtySubqueryWhere = appendAndWhere(
    userFilter2,
    `${VALID_TX2_FILTER} AND t2.transaction_date IS NOT NULL`
  );

  const kpiQuery = await pool.query(
    `SELECT
       COALESCE(SUM(t.total_amount), 0)::bigint AS "totalRevenue",
       COUNT(DISTINCT t.id)::int AS "totalTransactions",
       COALESCE((
         SELECT SUM(ti.qty)
         FROM transaction_items ti
         JOIN transactions t2 ON t2.id = ti.transaction_id
         JOIN transaction_uploads u2 ON u2.id = t2.upload_id
         ${qtySubqueryWhere}
       ), 0)::int AS "totalQtySold",
       (
         SELECT COUNT(DISTINCT t3.id)::int
         FROM transactions t3
         JOIN transaction_uploads u3 ON u3.id = t3.upload_id
         ${isOwner ? "WHERE t3.is_anomaly = TRUE" : "WHERE u3.uploaded_by = $1 AND t3.is_anomaly = TRUE"}
       ) AS "anomalyCount",
       MIN(t.transaction_date)::text AS "minDate",
       MAX(t.transaction_date)::text AS "maxDate"
     FROM transactions t
     JOIN transaction_uploads u ON u.id = t.upload_id
     ${kpiWhere}`,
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

  // 2. Menu terlaris berdasarkan total qty terjual (transaksi valid saja)
  const topMenuWhere = appendAndWhere(userFilter, VALID_TX_FILTER);
  const topMenuRes = await pool.query(
    `SELECT ti.menu_name AS "menuName", SUM(ti.qty)::int AS qty
     FROM transaction_items ti
     JOIN transactions t ON t.id = ti.transaction_id
     JOIN transaction_uploads u ON u.id = t.upload_id
     ${topMenuWhere}
     GROUP BY ti.menu_name
     ORDER BY qty DESC
     LIMIT 1`,
    params
  );
  const menuTerlaris = topMenuRes.rows[0]?.menuName || "Belum ada penjualan";

  // 3. Persentase metode pembayaran (transaksi valid saja)
  const paymentWhere = appendAndWhere(userFilter, VALID_TX_FILTER);
  const paymentRes = await pool.query(
    `SELECT t.payment_method AS method, COUNT(*)::int AS cnt
     FROM transactions t
     JOIN transaction_uploads u ON u.id = t.upload_id
     ${paymentWhere}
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

  // 4. Breakdown anomali file unggahan terakhir (sumber diseragamkan)
  const latestUploadRes = await pool.query(
    `SELECT
       u.id,
       u.file_name AS "fileName",
       u.total_transactions AS "totalRows",
       u.anomaly_count AS "uploadAnomalyCount",
       u.duplicate_count AS "uploadDuplicateCount",
       CASE
         WHEN u.anomaly_details IS NOT NULL AND jsonb_typeof(u.anomaly_details) = 'array'
         THEN jsonb_array_length(u.anomaly_details)::int
         ELSE 0
       END AS "validationErrorCount"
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
    validationErrorCount: 0,
    duplicateCount: 0,
    emptyDataCount: 0,
    mismatchTotalCount: 0,
    aiPatternCount: 0,
  };

  if (latestUploadRes.rowCount > 0) {
    const latest = latestUploadRes.rows[0];
    const typeCountsRes = await pool.query(
      `SELECT
         COUNT(*) FILTER (
           WHERE anomaly_type ILIKE '%duplikat persis%'
              OR anomaly_type ILIKE '%duplicate_exact%'
              OR anomaly_type = 'Duplikat persis'
         )::int AS "duplicateCount",
         COUNT(*) FILTER (
           WHERE anomaly_type ILIKE '%kosong%'
              OR anomaly_type ILIKE '%empty%'
         )::int AS "emptyDataCount",
         COUNT(*) FILTER (
           WHERE anomaly_type ILIKE '%tidak cocok%'
              OR anomaly_type ILIKE '%mismatch%'
              OR anomaly_type ILIKE '%selisih%'
         )::int AS "mismatchTotalCount",
         COUNT(*) FILTER (
           WHERE anomaly_type NOT ILIKE '%duplikat persis%'
             AND anomaly_type NOT ILIKE '%duplicate_exact%'
             AND COALESCE(anomaly_type, '') <> 'Duplikat persis'
             AND anomaly_type NOT ILIKE '%kosong%'
             AND anomaly_type NOT ILIKE '%empty%'
             AND anomaly_type NOT ILIKE '%tidak cocok%'
             AND anomaly_type NOT ILIKE '%mismatch%'
             AND anomaly_type NOT ILIKE '%selisih%'
         )::int AS "aiPatternCount"
       FROM transactions
       WHERE upload_id = $1 AND is_anomaly = TRUE`,
      [latest.id]
    );

    const counts = typeCountsRes.rows[0] || {};
    const validationErrorCount = Number(latest.validationErrorCount || 0);
    const emptyDataCount = Number(counts.emptyDataCount || 0);
    const mismatchTotalCount = Number(counts.mismatchTotalCount || 0);
    const aiPatternCount = Number(counts.aiPatternCount || 0);

    // Prioritaskan hitungan transaksi duplikat persis; fallback ke u.duplicate_count jika belum ada di transactions
    const txDuplicateCount = Number(counts.duplicateCount || 0);
    const duplicateCount =
      txDuplicateCount > 0
        ? txDuplicateCount
        : Number(latest.uploadDuplicateCount || 0);

    const breakdownSum =
      validationErrorCount +
      emptyDataCount +
      mismatchTotalCount +
      duplicateCount +
      aiPatternCount;

    latestAnomalyBreakdown = {
      uploadId: latest.id,
      fileName: latest.fileName,
      totalAnomalies: breakdownSum,
      totalRows: Number(latest.totalRows || 0),
      validationErrorCount,
      duplicateCount,
      emptyDataCount,
      mismatchTotalCount,
      aiPatternCount,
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
       WHERE created_by = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [req.user.id]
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