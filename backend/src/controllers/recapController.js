const { recordAuditLog } = require("../services/auditLogger");
const pool = require("../config/db");
const XLSX = require("xlsx");
const PDFDocument = require("pdfkit");
const path = require("path");
const fs = require("fs");
const AppError = require("../utils/appError");
const { isValidDateString } = require("../utils/dateValidation");

function getPeriodNameIndo(period) {
  const map = {
    daily: "Harian",
    weekly: "Mingguan",
    monthly: "Bulanan",
    yearly: "Tahunan",
  };
  return map[period] || period;
}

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

// helper ekspor pdf
const BULAN_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function formatTanggalIndo(isoDate) {
  if (!isoDate || isoDate === "-") return "-";
  const clean = String(isoDate).slice(0, 10);
  const [y, m, d] = clean.split("-").map(Number);
  if (!y || !m || !d || !BULAN_ID[m - 1]) return clean;
  return `${d} ${BULAN_ID[m - 1]} ${y}`;
}

function formatPeriodeIndo(startDate, endDate) {
  const startLabel = formatTanggalIndo(startDate);
  const endLabel = formatTanggalIndo(endDate);
  if (startDate === endDate) return startLabel;
  return `${startLabel} – ${endLabel}`;
}

function getPeriodBadgeLabel(period) {
  const map = {
    daily: "LAPORAN HARIAN",
    weekly: "LAPORAN MINGGUAN",
    monthly: "LAPORAN BULANAN",
    yearly: "LAPORAN TAHUNAN",
  };
  return map[period] || "LAPORAN PENJUALAN";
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

    // Grafik Penjualan per Periode (Harian / Mingguan / Bulanan / Tahunan)
    const bucketExpr =
      period === "yearly"
        ? `TO_CHAR(DATE_TRUNC('year', t.transaction_date), 'YYYY')`
        : period === "monthly"
        ? `TO_CHAR(DATE_TRUNC('month', t.transaction_date), 'Mon YYYY')`
        : period === "weekly"
        ? `'Mg ' || TO_CHAR(DATE_TRUNC('week', t.transaction_date), 'DD/MM')`
        : `TO_CHAR(t.transaction_date, 'DD/MM')`;

    const orderExpr =
      period === "yearly"
        ? `DATE_TRUNC('year', t.transaction_date)`
        : period === "monthly"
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

function assertCanExportRecap(req, period, startDate, endDate) {
  if (req.user.role !== "owner" && (period !== "daily" || startDate !== endDate)) {
    throw new AppError(
      403,
      "FORBIDDEN_EXPORT",
      "Akun staf hanya diizinkan mengekspor laporan periode Harian (1 tanggal)."
    );
  }
}

// 2. GET /api/v1/recap/export/excel
const exportRecapExcel = async (req, res) => {
  try {
    const { period = "daily", startDate, endDate, whereSql, params } =
      buildRecapFilters(req);
    assertCanExportRecap(req, period, startDate, endDate);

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

    const filename = `Rekap_Penjualan_${startDate}_sd_${endDate}.xlsx`;

    await recordAuditLog({
      req,
      actor: req.user,
      action: "EXPORT_REPORT",
      entityType: "REPORT",
      entityId: filename,
      description: `${req.user.name} (${req.user.role}) mengekspor laporan Excel (${getPeriodNameIndo(period)}) untuk periode ${formatPeriodeIndo(startDate, endDate)}.`,
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`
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
    const { period = "daily", startDate, endDate, whereSql, params } =
      buildRecapFilters(req);
    assertCanExportRecap(req, period, startDate, endDate);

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

    const filename = `Slip_Raw_POS_${startDate}_sd_${endDate}.csv`;

    await recordAuditLog({
      req,
      actor: req.user,
      action: "EXPORT_REPORT",
      entityType: "REPORT",
      entityId: filename,
      description: `${req.user.name} (${req.user.role}) mengekspor laporan Slip Raw POS CSV (${getPeriodNameIndo(period)}) untuk periode ${formatPeriodeIndo(startDate, endDate)}.`,
    });

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`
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
    const { period = "daily", startDate, endDate, whereSql, params } =
      buildRecapFilters(req);
    assertCanExportRecap(req, period, startDate, endDate);

    const bucketExpr =
      period === "yearly"
        ? `TO_CHAR(DATE_TRUNC('year', t.transaction_date), 'YYYY')`
        : period === "monthly"
        ? `TO_CHAR(DATE_TRUNC('month', t.transaction_date), 'Mon YYYY')`
        : period === "weekly"
        ? `'Mg ' || TO_CHAR(DATE_TRUNC('week', t.transaction_date), 'DD/MM')`
        : `TO_CHAR(t.transaction_date, 'DD/MM')`;

    const orderExpr =
      period === "yearly"
        ? `DATE_TRUNC('year', t.transaction_date)`
        : period === "monthly"
        ? `DATE_TRUNC('month', t.transaction_date)`
        : period === "weekly"
        ? `DATE_TRUNC('week', t.transaction_date)`
        : `t.transaction_date`;

    const [kpiRes, chartRes, productRes, paymentRes] = await Promise.all([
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
           ${bucketExpr} AS label,
           COALESCE(SUM(t.total_amount), 0)::bigint AS revenue
         FROM transactions t
         JOIN transaction_uploads u ON u.id = t.upload_id
         ${whereSql}
         GROUP BY ${bucketExpr}, ${orderExpr}
         ORDER BY ${orderExpr} ASC`,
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
           COUNT(DISTINCT t.id)::int AS "txCount",
           COALESCE(SUM(t.total_amount), 0)::bigint AS revenue
         FROM transactions t
         JOIN transaction_uploads u ON u.id = t.upload_id
         ${whereSql}
         GROUP BY UPPER(t.payment_method)
         ORDER BY revenue DESC`,
        params
      ),
    ]);

    const kpi = {
      totalRevenue: Number(kpiRes.rows[0]?.totalRevenue || 0),
      totalTransactions: Number(kpiRes.rows[0]?.totalTransactions || 0),
      totalQtySold: Number(kpiRes.rows[0]?.totalQtySold || 0),
    };
    const fmtRp = (v) => `Rp ${Number(v || 0).toLocaleString("id-ID")}`;
    const fmtNum = (v) => Number(v || 0).toLocaleString("id-ID");

    const formatMethodLabel = (m) => {
      const lower = String(m).toLowerCase();
      if (lower === "qris") return "QRIS";
      if (lower === "tunai") return "Tunai";
      if (lower === "transfer") return "Transfer";
      if (lower === "debit") return "Debit";
      return m;
    };

    const COLORS = {
      navy: "#0b1c30",
      orange: "#f97316",
      orangeSoft: "#ffedd5",
      orangeDark: "#9d4300",
      brownText: "#584237",
      surfaceBg: "#eff4ff",
      zebraBg: "#f8f9ff",
      border: "#e2e8f0",
      emerald: "#006c49",
      emeraldSoft: "#ecfdf5",
      sky: "#006591",
      skySoft: "#f0f9ff",
      white: "#ffffff",
    };

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Laporan_Penjualan_${startDate}_sd_${endDate}.pdf"`
    );

    const doc = new PDFDocument({ margin: 40, size: "A4", font: null });
    const regularFontBuffer = fs.readFileSync(
  path.join(__dirname, "../fonts/Sans-Regular.ttf")
);
const boldFontBuffer = fs.readFileSync(
  path.join(__dirname, "../fonts/Sans-Bold.ttf")
);
    doc.registerFont("Helvetica", regularFontBuffer);
doc.registerFont("Helvetica-Bold", boldFontBuffer);
doc.registerFont("Helvetica-Oblique", regularFontBuffer);

    doc.font("Helvetica");
    doc.pipe(res);

    const pageLeft = 40;
    const pageRight = doc.page.width - 40;
    const contentWidth = pageRight - pageLeft; // 515.28 pt
    let y = 40;

    doc
      .roundedRect(pageLeft, y, contentWidth, 74, 10)
      .fillAndStroke(COLORS.white, COLORS.border);

    // Strip aksen oranye di sisi kiri header
    doc.rect(pageLeft, y, 6, 74).fill(COLORS.orange);

    // Badge Jenis Laporan di pojok kanan atas header
    const badgeText = getPeriodBadgeLabel(period);
    doc
      .roundedRect(pageRight - 132, y + 14, 118, 20, 6)
      .fill(COLORS.orangeSoft);
    doc
      .fillColor(COLORS.orangeDark)
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(badgeText, pageRight - 132, y + 20, {
        width: 118,
        align: "center",
      });

      // Judul & Subjudul
    doc
      .fillColor(COLORS.navy)
      .font("Helvetica-Bold")
      .fontSize(15)
      .text("Sun Orange Caravan", pageLeft + 18, y + 14);

    doc
      .fillColor(COLORS.brownText)
      .font("Helvetica")
      .fontSize(9.5)
      .text("Rekapitulasi Penjualan & Performa Menu", pageLeft + 18, y + 34);

    doc
      .fillColor(COLORS.navy)
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text(
        `Periode: ${formatPeriodeIndo(startDate, endDate)}`,
        pageLeft + 18,
        y + 51
      );

    // Info pencetak di kanan bawah header
    const printedAt = new Date().toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    doc
      .fillColor(COLORS.brownText)
      .font("Helvetica")
      .fontSize(7.5)
      .text(`Dicetak: ${printedAt} WIB`, pageRight - 190, y + 52, {
        width: 176,
        align: "right",
      });

    y += 90;

    // =========================================================
    // 2. KARTU KPI UTAMA (3 KOLOM SEJAJAR SEPERTI WEB)
    // =========================================================
    const gap = 10;
    const cardW = (contentWidth - gap * 2) / 3;
    const cardH = 64;

    const kpiCards = [
      {
        title: "TOTAL PENDAPATAN",
        value: fmtRp(kpi.totalRevenue),
        accent: COLORS.emerald,
        bg: COLORS.emeraldSoft,
      },
      {
        title: "JUMLAH TRANSAKSI",
        value: `${fmtNum(kpi.totalTransactions)}`,
        accent: COLORS.sky,
        bg: COLORS.skySoft,
      },
      {
        title: "TOTAL QTY TERJUAL",
        value: `${fmtNum(kpi.totalQtySold)}`,
        accent: COLORS.orange,
        bg: COLORS.orangeSoft,
      },
    ];

    kpiCards.forEach((card, i) => {
      const cx = pageLeft + i * (cardW + gap);
      doc
        .roundedRect(cx, y, cardW, cardH, 8)
        .fillAndStroke(COLORS.white, COLORS.border);

      // Garis aksen atas tipis
      doc.rect(cx + 12, y + 10, 22, 3).fill(card.accent);

      doc
        .fillColor(COLORS.brownText)
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .text(card.title, cx + 12, y + 19, { width: cardW - 24 });

      doc
        .fillColor(COLORS.navy)
        .font("Helvetica-Bold")
        .fontSize(13.5)
        .text(card.value, cx + 12, y + 34, { width: cardW - 24 });
    });

    y += cardH + 18;

    // =========================================================
    // 2.5 GRAFIK TREN PENJUALAN (BAR CHART NATIVE PDFKIT)
    // =========================================================
    const chartSeries = chartRes.rows.map((r) => ({
      label: r.label,
      revenue: Number(r.revenue || 0),
    }));

    doc
      .fillColor(COLORS.navy)
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(`Grafik Tren Penjualan (${getPeriodNameIndo(period)})`, pageLeft, y);
    y += 16;

    const chartBoxH = 148;
    doc
      .roundedRect(pageLeft, y, contentWidth, chartBoxH, 8)
      .fillAndStroke(COLORS.white, COLORS.border);

    if (chartSeries.length === 0) {
      doc
        .fillColor(COLORS.brownText)
        .font("Helvetica")
        .fontSize(8.5)
        .text("Belum ada data grafik penjualan pada periode ini.", pageLeft, y + 66, {
          width: contentWidth,
          align: "center",
        });
    } else {
      const plotLeft = pageLeft + 58;
      const plotRight = pageRight - 16;
      const plotTop = y + 18;
      const plotBottom = y + chartBoxH - 26;
      const plotWidth = plotRight - plotLeft;
      const plotHeight = plotBottom - plotTop;

      const maxVal = Math.max(...chartSeries.map((d) => d.revenue), 1);
      // Bulatkan batas atas sumbu Y agar rapi
      const niceMax = Math.ceil(maxVal / 10000) * 10000 || maxVal;

      const formatShortRp = (rawVal) => {
        const val = Number(rawVal || 0);
        if (val >= 1_000) {
          return `${Math.round(val / 1_000).toLocaleString("id-ID")}rb`;
        }
        return String(val);
      };

      // Grid horizontal & label sumbu Y (0%, 50%, 100%)
      [0, 0.5, 1].forEach((ratio) => {
        const gy = plotBottom - plotHeight * ratio;
        const val = Math.round(niceMax * ratio);

        doc
          .moveTo(plotLeft, gy)
          .lineTo(plotRight, gy)
          .strokeColor(COLORS.border)
          .lineWidth(0.5)
          .stroke();

        doc
          .fillColor(COLORS.brownText)
          .font("Helvetica")
          .fontSize(7)
          .text(formatShortRp(val), pageLeft + 8, gy - 4, {
            width: 44,
            align: "right",
          });
      });

      // Batang (Bars) & Label Sumbu X
      const count = chartSeries.length;
      const slotW = plotWidth / count;
      const barW = Math.min(28, Math.max(8, slotW * 0.55));
      const labelStep = count > 14 ? Math.ceil(count / 10) : 1;

      chartSeries.forEach((item, idx) => {
        const barH = Math.max(2, (item.revenue / niceMax) * plotHeight);
        const bx = plotLeft + idx * slotW + (slotW - barW) / 2;
        const by = plotBottom - barH;

        doc
          .roundedRect(bx, by, barW, barH, 3)
          .fill(COLORS.orange);

        // Tampilkan nominal di atas batang jika jumlah bar tidak terlalu rapat
        if (count <= 10 && item.revenue > 0) {
          doc
            .fillColor(COLORS.navy)
            .font("Helvetica-Bold")
            .fontSize(6.5)
            .text(formatShortRp(item.revenue), bx - 8, by - 10, {
              width: barW + 16,
              align: "center",
            });
        }

        // Label sumbu X
        if (idx % labelStep === 0) {
          doc
            .fillColor(COLORS.brownText)
            .font("Helvetica")
            .fontSize(6.8)
            .text(item.label, bx - 12, plotBottom + 6, {
              width: barW + 24,
              align: "center",
            });
        }
      });
    }

    y += chartBoxH + 18;

    // =========================================================
    // 3. TABEL PER METODE BAYAR
    // =========================================================
    doc
      .fillColor(COLORS.navy)
      .font("Helvetica-Bold")
      .fontSize(11)
      .text("Ringkasan per Metode Pembayaran", pageLeft, y);
    y += 16;

    // Header Tabel Metode Bayar
    const payRowH = 24;
    doc.rect(pageLeft, y, contentWidth, payRowH).fill(COLORS.surfaceBg);
    doc
      .fillColor(COLORS.brownText)
      .font("Helvetica-Bold")
      .fontSize(8)
      .text("METODE BAYAR", pageLeft + 12, y + 8, { width: 180 })
      .text("TRANSAKSI", pageLeft + 200, y + 8, { width: 80, align: "center" })
      .text("PROPORSI", pageLeft + 290, y + 8, { width: 80, align: "center" })
      .text("PENDAPATAN", pageLeft + 380, y + 8, {
        width: contentWidth - 392,
        align: "right",
      });
    y += payRowH;

    if (paymentRes.rows.length === 0) {
      doc
        .rect(pageLeft, y, contentWidth, 26)
        .fillAndStroke(COLORS.white, COLORS.border);
      doc
        .fillColor(COLORS.brownText)
        .font("Helvetica")
        .fontSize(8.5)
        .text("Belum ada data metode pembayaran.", pageLeft + 12, y + 8);
      y += 26;
    } else {
      paymentRes.rows.forEach((p, idx) => {
        const rev = Number(p.revenue || 0);
        const pct =
          kpi.totalRevenue > 0
            ? ((rev / kpi.totalRevenue) * 100).toFixed(1)
            : "0.0";
        const rowBg = idx % 2 === 1 ? COLORS.zebraBg : COLORS.white;

        doc.rect(pageLeft, y, contentWidth, payRowH).fill(rowBg);
        doc
          .moveTo(pageLeft, y + payRowH)
          .lineTo(pageRight, y + payRowH)
          .strokeColor(COLORS.border)
          .lineWidth(0.5)
          .stroke();

        doc
          .fillColor(COLORS.navy)
          .font("Helvetica-Bold")
          .fontSize(8.5)
          .text(formatMethodLabel(p.method), pageLeft + 12, y + 7, {
            width: 180,
          });

        doc
          .fillColor(COLORS.brownText)
          .font("Helvetica")
          .fontSize(8.5)
          .text(`${fmtNum(p.txCount)}x`, pageLeft + 200, y + 7, {
            width: 80,
            align: "center",
          })
          .text(`${pct}%`, pageLeft + 290, y + 7, {
            width: 80,
            align: "center",
          });

        doc
          .fillColor(COLORS.navy)
          .font("Helvetica-Bold")
          .fontSize(8.5)
          .text(fmtRp(rev), pageLeft + 380, y + 7, {
            width: contentWidth - 392,
            align: "right",
          });

        y += payRowH;
      });
    }

    y += 18;

    // =========================================================
    // 4. TABEL REKAP PER PRODUK (MENU TERLARIS)
    // =========================================================
    const drawProductTableHeader = (topY) => {
      doc
        .fillColor(COLORS.navy)
        .font("Helvetica-Bold")
        .fontSize(11)
        .text("Rekap per Produk (Menu Terlaris)", pageLeft, topY);

      const headerY = topY + 16;
      doc.rect(pageLeft, headerY, contentWidth, 24).fill(COLORS.surfaceBg);
      doc
        .fillColor(COLORS.brownText)
        .font("Helvetica-Bold")
        .fontSize(8)
        .text("#", pageLeft + 10, headerY + 8, { width: 26, align: "center" })
        .text("NAMA PRODUK", pageLeft + 46, headerY + 8, { width: 230 })
        .text("QTY TERJUAL", pageLeft + 285, headerY + 8, {
          width: 85,
          align: "center",
        })
        .text("PENDAPATAN", pageLeft + 380, headerY + 8, {
          width: contentWidth - 392,
          align: "right",
        });

      return headerY + 24;
    };

    y = drawProductTableHeader(y);

    if (productRes.rows.length === 0) {
      doc
        .rect(pageLeft, y, contentWidth, 26)
        .fillAndStroke(COLORS.white, COLORS.border);
      doc
        .fillColor(COLORS.brownText)
        .font("Helvetica")
        .fontSize(8.5)
        .text("Tidak ada data penjualan produk pada periode ini.", pageLeft + 12, y + 8);
      y += 26;
    } else {
      const prodRowH = 24;
      productRes.rows.forEach((item, idx) => {
        // Pindah halaman otomatis jika mendekati batas bawah A4
        if (y + prodRowH > doc.page.height - 65) {
          doc.addPage();
          y = 40;
          y = drawProductTableHeader(y);
        }

        const rank = idx + 1;
        const rowBg = idx % 2 === 1 ? COLORS.zebraBg : COLORS.white;
        doc.rect(pageLeft, y, contentWidth, prodRowH).fill(rowBg);
        doc
          .moveTo(pageLeft, y + prodRowH)
          .lineTo(pageRight, y + prodRowH)
          .strokeColor(COLORS.border)
          .lineWidth(0.5)
          .stroke();

        // Badge bulat peringkat 1, 2, 3 seperti di Web
        let badgeFill = COLORS.surfaceBg;
        let badgeTextFill = COLORS.brownText;
        if (rank === 1) {
          badgeFill = COLORS.orange;
          badgeTextFill = COLORS.white;
        } else if (rank === 2) {
          badgeFill = "#c9e6ff";
          badgeTextFill = "#001e2f";
        } else if (rank === 3) {
          badgeFill = "#6ffbbe";
          badgeTextFill = "#002113";
        }

        doc.circle(pageLeft + 23, y + 12, 8).fill(badgeFill);
        doc
          .fillColor(badgeTextFill)
          .font("Helvetica-Bold")
          .fontSize(7.5)
          .text(String(rank), pageLeft + 10, y + 8.5, {
            width: 26,
            align: "center",
          });

        // Nama produk
        doc
          .fillColor(COLORS.navy)
          .font("Helvetica-Bold")
          .fontSize(8.5)
          .text(item.productName, pageLeft + 46, y + 7.5, { width: 230 });

        // Qty
        doc
          .fillColor(COLORS.navy)
          .font("Helvetica")
          .fontSize(8.5)
          .text(`${fmtNum(item.qty)} cup`, pageLeft + 285, y + 7.5, {
            width: 85,
            align: "center",
          });

        // Pendapatan
        doc
          .fillColor(COLORS.orangeDark)
          .font("Helvetica-Bold")
          .fontSize(8.5)
          .text(fmtRp(item.revenue), pageLeft + 380, y + 7.5, {
            width: contentWidth - 392,
            align: "right",
          });

        y += prodRowH;
      });
    }

    // =========================================================
    // 5. FOOTER DISCLAIMER
    // =========================================================
    if (y + 35 > doc.page.height - 40) {
      doc.addPage();
      y = 40;
    } else {
      y += 14;
    }

    doc
      .fillColor(COLORS.brownText)
      .font("Helvetica-Oblique")
      .fontSize(8)
      .text(
        '* Hanya transaksi tervalidasi (tidak ditandai "Perlu Diperiksa") yang dihitung dalam laporan ini.',
        pageLeft,
        y
      );

      const filename = `Laporan_Penjualan_${startDate}_sd_${endDate}.pdf`;

    await recordAuditLog({
      req,
      actor: req.user,
      action: "EXPORT_REPORT",
      entityType: "REPORT",
      entityId: filename,
      description: `${req.user.name} (${req.user.role}) mengekspor laporan PDF (${getPeriodNameIndo(period)}) untuk periode ${formatPeriodeIndo(startDate, endDate)}.`,
    });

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

//     doc
//       .fontSize(16)
//       .font("Helvetica-Bold")
//       .text("Sun Orange Caravan — Rekapitulasi Penjualan");
//     doc
//       .fontSize(10)
//       .font("Helvetica")
//       .fillColor("#555555")
//       .text(`Periode: ${startDate} s/d ${endDate}`);
//     doc.moveDown(1);

//     doc
//       .fillColor("#000000")
//       .fontSize(11)
//       .font("Helvetica-Bold")
//       .text("Ringkasan Utama");
//     doc
//       .font("Helvetica")
//       .fontSize(10)
//       .text(`• Total Pendapatan  : ${fmtRp(kpi.totalRevenue)}`)
//       .text(
//         `• Jumlah Transaksi  : ${Number(kpi.totalTransactions).toLocaleString("id-ID")} transaksi`
//       )
//       .text(
//         `• Total Qty Terjual : ${Number(kpi.totalQtySold).toLocaleString("id-ID")} cup`
//       );
//     doc.moveDown(1);

//     doc.fontSize(11).font("Helvetica-Bold").text("Per Metode Bayar");
//     doc.font("Helvetica").fontSize(10);
//     if (paymentRes.rows.length === 0) {
//       doc.text("- Tidak ada data");
//     } else {
//       paymentRes.rows.forEach((p) => {
//         doc.text(`• ${p.method}: ${fmtRp(p.revenue)}`);
//       });
//     }
//     doc.moveDown(1);

//     doc
//       .fontSize(11)
//       .font("Helvetica-Bold")
//       .text("Rekap per Produk (Menu Terlaris)");
//     doc.moveDown(0.4);
//     doc.font("Helvetica").fontSize(10);
//     if (productRes.rows.length === 0) {
//       doc.text("- Tidak ada data penjualan produk");
//     } else {
//       productRes.rows.forEach((item, idx) => {
//         doc.text(
//           `${idx + 1}. ${item.productName} — ${item.qty} cup (${fmtRp(item.revenue)})`
//         );
//       });
//     }

//     doc.moveDown(1.5);
//     doc
//       .fontSize(8)
//       .fillColor("#666666")
//       .text(
//         '* Hanya transaksi yang tidak ditandai "perlu diperiksa" yang dihitung.'
//       );

//     doc.end();
//   } catch (err) {
//     return sendRecapError(
//       res,
//       err,
//       "Export PDF error",
//       "Gagal mengekspor laporan PDF."
//     );
//   }
// };

module.exports = {
  getRecap,
  exportRecapExcel,
  exportRecapCsv,
  exportRecapPdf,
};