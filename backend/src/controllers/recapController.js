const pool = require("../config/db");
const XLSX = require("xlsx");
const PDFDocument = require("pdfkit");
const AppError = require("../utils/appError");
const { isValidDateString } = require("../utils/dateValidation");

function sendRecapError(res, err, label, fallbackMessage) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      status: "fail",
      errorCode: err.errorCode,
      message: err.message,
    });
  }
  console.error(`${label}:`, err);
  return res.status(500).json({
    status: "error",
    message: fallbackMessage,
  });
}

function buildRecapFilters(req) {
  const { period = "daily", startDate, endDate } = req.query;
  const isOwner = req.user.role === "owner";

  // Cegah error cast SQL bila tanggal tidak valid / bukan string.
  if (!isValidDateString(startDate) || !isValidDateString(endDate)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Format tanggal harus YYYY-MM-DD."
    );
  }

  // Hanya transaksi sukses dan tidak ditandai perlu diperiksa
  const conditions = ["t.is_anomaly = FALSE", "t.status = 'sukses'"];
  const params = [];

  if (!isOwner) {
    params.push(req.user.id);
    conditions.push(`u.uploaded_by = $${params.length}`);
  }
  if (startDate) {
    params.push(startDate);
    conditions.push(`t.transaction_date >= $${params.length}::date`);
  }
  if (endDate) {
    params.push(endDate);
    conditions.push(`t.transaction_date <= $${params.length}::date`);
  }

  return {
    period,
    startDate: startDate || "-",
    endDate: endDate || "-",
    whereSql: `WHERE ${conditions.join(" AND ")}`,
    params,
  };
}

// 1. GET /api/v1/recap
const getRecap = async (req, res) => {
  try {
    const { period, whereSql, params } = buildRecapFilters(req);

    // KPI Total Pendapatan, Jumlah Transaksi, Total Qty Terjual
    const kpiRes = await pool.query(
      `SELECT
         COALESCE(SUM(t.total_amount), 0)::bigint AS "totalRevenue",
         COUNT(DISTINCT t.id)::int AS "totalTransactions",
         COALESCE((
           SELECT SUM(ti.qty)
           FROM transaction_items ti
           JOIN transactions t2 ON t2.id = ti.transaction_id
           JOIN transaction_uploads u2 ON u2.id = t2.upload_id
           ${whereSql.replace(/\bt\./g, "t2.").replace(/\bu\./g, "u2.")}
         ), 0)::int AS "totalQtySold"
       FROM transactions t
       JOIN transaction_uploads u ON u.id = t.upload_id
       ${whereSql}`,
      params
    );

    const kpi = {
      totalRevenue: Number(kpiRes.rows[0].totalRevenue || 0),
      totalTransactions: Number(kpiRes.rows[0].totalTransactions || 0),
      totalQtySold: Number(kpiRes.rows[0].totalQtySold || 0),
    };

    // Grafik Penjualan per Periode (Harian / Mingguan / Bulanan)
    const bucketExpr =
      period === "monthly"
        ? `TO_CHAR(DATE_TRUNC('month', t.transaction_date), 'Mon YYYY')`
        : period === "weekly"
        ? `'Mg ' || TO_CHAR(DATE_TRUNC('week', t.transaction_date), 'DD/MM')`
        : `TO_CHAR(t.transaction_date, 'DD/MM')`;

    const orderExpr =
      period === "monthly"
        ? `DATE_TRUNC('month', t.transaction_date)`
        : period === "weekly"
        ? `DATE_TRUNC('week', t.transaction_date)`
        : `t.transaction_date`;

    const chartRes = await pool.query(
      `SELECT
         ${bucketExpr} AS label,
         COALESCE(SUM(t.total_amount), 0)::bigint AS revenue
       FROM transactions t
       JOIN transaction_uploads u ON u.id = t.upload_id
       ${whereSql}
       GROUP BY ${bucketExpr}, ${orderExpr}
       ORDER BY ${orderExpr} ASC`,
      params
    );

    // Rekap per Produk (pakai ti.qty * ti.unit_price karena tidak ada kolom subtotal)
    const productRes = await pool.query(
      `SELECT
         ti.menu_name AS "productName",
         COALESCE(SUM(ti.qty), 0)::int AS qty,
         COALESCE(SUM(ti.qty * ti.unit_price), 0)::bigint AS revenue
       FROM transaction_items ti
       JOIN transactions t ON t.id = ti.transaction_id
       JOIN transaction_uploads u ON u.id = t.upload_id
       ${whereSql}
       GROUP BY ti.menu_name
       ORDER BY qty DESC, revenue DESC`,
      params
    );

    // Per Metode Bayar (Persentase + Nominal)
    const paymentRes = await pool.query(
      `SELECT
         COALESCE(NULLIF(TRIM(t.payment_method), ''), 'lainnya') AS method,
         COALESCE(SUM(t.total_amount), 0)::bigint AS revenue
       FROM transactions t
       JOIN transaction_uploads u ON u.id = t.upload_id
       ${whereSql}
       GROUP BY method
       ORDER BY revenue DESC`,
      params
    );

    const formatMethodLabel = (m) => {
      const lower = String(m).toLowerCase();
      if (lower === "qris") return "QRIS";
      if (lower === "tunai") return "Tunai";
      if (lower === "transfer") return "Transfer";
      if (lower === "debit") return "Debit";
      return m;
    };

    const paymentRecaps = paymentRes.rows.map((row) => {
      const rev = Number(row.revenue || 0);
      const pct =
        kpi.totalRevenue > 0
          ? Number(((rev / kpi.totalRevenue) * 100).toFixed(1))
          : 0;
      return {
        method: formatMethodLabel(row.method),
        revenue: rev,
        percentage: pct,
      };
    });

    return res.status(200).json({
      status: "success",
      data: {
        kpi,
        chartSeries: chartRes.rows.map((r) => ({
          label: r.label,
          revenue: Number(r.revenue || 0),
        })),
        productRecaps: productRes.rows.map((r) => ({
          productName: r.productName,
          qty: Number(r.qty || 0),
          revenue: Number(r.revenue || 0),
        })),
        paymentRecaps,
      },
    });
  } catch (err) {
    return sendRecapError(
      res,
      err,
      "Get recap error",
      "Gagal memuat data rekapitulasi."
    );
  }
};

// 2. GET /api/v1/recap/export/excel
const exportRecapExcel = async (req, res) => {
  try {
    const { startDate, endDate, whereSql, params } = buildRecapFilters(req);

    const [productRes, paymentRes] = await Promise.all([
      pool.query(
        `SELECT
           ROW_NUMBER() OVER (ORDER BY SUM(ti.qty) DESC) AS "No",
           ti.menu_name AS "Produk",
           SUM(ti.qty)::int AS "Qty Terjual",
           SUM(ti.qty * ti.unit_price)::bigint AS "Pendapatan (Rp)"
         FROM transaction_items ti
         JOIN transactions t ON t.id = ti.transaction_id
         JOIN transaction_uploads u ON u.id = t.upload_id
         ${whereSql}
         GROUP BY ti.menu_name
         ORDER BY "Qty Terjual" DESC`,
        params
      ),
      pool.query(
        `SELECT
           UPPER(t.payment_method) AS "Metode Bayar",
           COUNT(DISTINCT t.id)::int AS "Jumlah Transaksi",
           COALESCE(SUM(t.total_amount), 0)::bigint AS "Total (Rp)"
         FROM transactions t
         JOIN transaction_uploads u ON u.id = t.upload_id
         ${whereSql}
         GROUP BY UPPER(t.payment_method)
         ORDER BY "Total (Rp)" DESC`,
        params
      ),
    ]);

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(productRes.rows),
      "Rekap Produk"
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(paymentRes.rows),
      "Metode Bayar"
    );

    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Rekap_Penjualan_${startDate}_sd_${endDate}.xlsx"`
    );
    return res.send(buffer);
  } catch (err) {
    return sendRecapError(
      res,
      err,
      "Export Excel error",
      "Gagal mengekspor laporan Excel."
    );
  }
};

// 3. GET /api/v1/recap/export/csv
const exportRecapCsv = async (req, res) => {
  try {
    const { startDate, endDate, whereSql, params } = buildRecapFilters(req);

    const rawRes = await pool.query(
      `SELECT
         t.receipt_no AS "No_Struk",
         TO_CHAR(t.transaction_date, 'YYYY-MM-DD') AS "Tanggal",
         COALESCE(TO_CHAR(t.transaction_time, 'HH24:MI:SS'), '-') AS "Waktu",
         ti.menu_name AS "Produk",
         ti.qty AS "Qty",
         ti.unit_price AS "Harga_Satuan",
         (ti.qty * ti.unit_price) AS "Subtotal",
         t.total_amount AS "Total_Transaksi",
         UPPER(t.payment_method) AS "Metode_Bayar"
       FROM transactions t
       JOIN transaction_uploads u ON u.id = t.upload_id
       LEFT JOIN transaction_items ti ON ti.transaction_id = t.id
       ${whereSql}
       ORDER BY t.transaction_date ASC, t.transaction_time ASC, t.id ASC`,
      params
    );

    const ws = XLSX.utils.json_to_sheet(rawRes.rows);
    const csvContent = XLSX.utils.sheet_to_csv(ws);

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Slip_Raw_POS_${startDate}_sd_${endDate}.csv"`
    );
    return res.send("\uFEFF" + csvContent);
  } catch (err) {
    return sendRecapError(
      res,
      err,
      "Export CSV error",
      "Gagal mengekspor Slip Raw POS (CSV)."
    );
  }
};

// 4. GET /api/v1/recap/export/pdf
const exportRecapPdf = async (req, res) => {
  try {
    const { startDate, endDate, whereSql, params } = buildRecapFilters(req);

    const [kpiRes, productRes, paymentRes] = await Promise.all([
      pool.query(
        `SELECT
           COALESCE(SUM(t.total_amount), 0)::bigint AS "totalRevenue",
           COUNT(DISTINCT t.id)::int AS "totalTransactions",
           COALESCE((
             SELECT SUM(ti.qty)
             FROM transaction_items ti
             JOIN transactions t2 ON t2.id = ti.transaction_id
             JOIN transaction_uploads u2 ON u2.id = t2.upload_id
             ${whereSql.replace(/\bt\./g, "t2.").replace(/\bu\./g, "u2.")}
           ), 0)::int AS "totalQtySold"
         FROM transactions t
         JOIN transaction_uploads u ON u.id = t.upload_id
         ${whereSql}`,
        params
      ),
      pool.query(
        `SELECT
           ti.menu_name AS "productName",
           SUM(ti.qty)::int AS qty,
           SUM(ti.qty * ti.unit_price)::bigint AS revenue
         FROM transaction_items ti
         JOIN transactions t ON t.id = ti.transaction_id
         JOIN transaction_uploads u ON u.id = t.upload_id
         ${whereSql}
         GROUP BY ti.menu_name
         ORDER BY qty DESC`,
        params
      ),
      pool.query(
        `SELECT
           UPPER(t.payment_method) AS method,
           COALESCE(SUM(t.total_amount), 0)::bigint AS revenue
         FROM transactions t
         JOIN transaction_uploads u ON u.id = t.upload_id
         ${whereSql}
         GROUP BY UPPER(t.payment_method)
         ORDER BY revenue DESC`,
        params
      ),
    ]);

    const kpi = kpiRes.rows[0];
    const fmtRp = (v) => `Rp ${Number(v || 0).toLocaleString("id-ID")}`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Laporan_Penjualan_${startDate}_sd_${endDate}.pdf"`
    );

    const doc = new PDFDocument({ margin: 40, size: "A4" });
    doc.pipe(res);

    doc
      .fontSize(16)
      .font("Helvetica-Bold")
      .text("Sun Orange Caravan — Rekapitulasi Penjualan");
    doc
      .fontSize(10)
      .font("Helvetica")
      .fillColor("#555555")
      .text(`Periode: ${startDate} s/d ${endDate}`);
    doc.moveDown(1);

    doc
      .fillColor("#000000")
      .fontSize(11)
      .font("Helvetica-Bold")
      .text("Ringkasan Utama");
    doc
      .font("Helvetica")
      .fontSize(10)
      .text(`• Total Pendapatan  : ${fmtRp(kpi.totalRevenue)}`)
      .text(
        `• Jumlah Transaksi  : ${Number(kpi.totalTransactions).toLocaleString("id-ID")} transaksi`
      )
      .text(
        `• Total Qty Terjual : ${Number(kpi.totalQtySold).toLocaleString("id-ID")} cup`
      );
    doc.moveDown(1);

    doc.fontSize(11).font("Helvetica-Bold").text("Per Metode Bayar");
    doc.font("Helvetica").fontSize(10);
    if (paymentRes.rows.length === 0) {
      doc.text("- Tidak ada data");
    } else {
      paymentRes.rows.forEach((p) => {
        doc.text(`• ${p.method}: ${fmtRp(p.revenue)}`);
      });
    }
    doc.moveDown(1);

    doc
      .fontSize(11)
      .font("Helvetica-Bold")
      .text("Rekap per Produk (Menu Terlaris)");
    doc.moveDown(0.4);
    doc.font("Helvetica").fontSize(10);
    if (productRes.rows.length === 0) {
      doc.text("- Tidak ada data penjualan produk");
    } else {
      productRes.rows.forEach((item, idx) => {
        doc.text(
          `${idx + 1}. ${item.productName} — ${item.qty} cup (${fmtRp(item.revenue)})`
        );
      });
    }

    doc.moveDown(1.5);
    doc
      .fontSize(8)
      .fillColor("#666666")
      .text(
        '* Hanya transaksi yang tidak ditandai "perlu diperiksa" yang dihitung.'
      );

    doc.end();
  } catch (err) {
    return sendRecapError(
      res,
      err,
      "Export PDF error",
      "Gagal mengekspor laporan PDF."
    );
  }
};

module.exports = {
  getRecap,
  exportRecapExcel,
  exportRecapCsv,
  exportRecapPdf,
};