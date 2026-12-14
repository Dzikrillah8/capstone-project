const crypto = require("crypto");
const path = require("path");
const Joi = require("joi");
const pool = require("../config/db");
const AppError = require("../utils/appError");
const { parseFile } = require("../services/fileParsers");
const {
  REQUIRED_COLUMNS,
  parseDate,
  normalizeRows,
  filterByDate,
  summarize,
} = require("../services/transactionNormalizer");
const { detectTransactionAnomalies } = require('../services/aiClient');
const { recordAuditLog } = require("../services/auditLogger");

const MAX_ROWS = 100000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const DATE_KEY_SQL = `COALESCE(u.target_date::text,
  to_char(u.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD'))`;

const UPLOAD_SELECT = `
  u.id,
  u.file_name AS "fileName",
  u.file_type AS "fileType",
  ${DATE_KEY_SQL} AS "dateKey",
  u.created_at AS "uploadedAt",
  u.total_transactions AS "rows",
  u.total_value AS "totalValue",
  u.status,
  u.anomaly_count AS "anomalies",
  u.duplicate_count AS "duplicates"
`;

const toUploadDto = (row) => ({ ...row, totalValue: Number(row.totalValue) });

const uploadBodySchema = Joi.object({
  mode: Joi.string().valid("single", "all").required().messages({
    "any.only": 'Mode tanggal harus "single" atau "all".',
    "any.required": "Mode tanggal wajib diisi.",
  }),
  date: Joi.string()
    .pattern(DATE_PATTERN)
    .when("mode", {
      is: "single",
      then: Joi.required(),
      otherwise: Joi.optional(),
    })
    .messages({
      "string.pattern.base": "Format tanggal harus YYYY-MM-DD.",
      "any.required": "Tanggal transaksi wajib dipilih.",
    }),
});

const historyQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(50).default(10),
  search: Joi.string().trim().allow("").max(100).default(""),
  date: Joi.alternatives()
    .try(Joi.string().valid("all"), Joi.string().pattern(DATE_PATTERN))
    .default("all"),
  status: Joi.string()
    .valid("all", "success", "anomaly", "balanced")
    .default("all"),
});

const hasValidSignature = (buffer, ext) => {
  if (ext === "xlsx") return buffer.subarray(0, 2).toString("latin1") === "PK";
  if (ext === "db")
    return buffer.subarray(0, 15).toString("latin1") === "SQLite format 3";
  return !buffer.subarray(0, 8000).includes(0); // csv: tidak boleh berisi byte NUL
};

const handleError = (res, err, label) => {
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
    errorCode: "SERVER_ERROR",
    message: "Terjadi gangguan pada server. Coba beberapa saat lagi.",
  });
};

// Dipakai bersama oleh /validate dan /upload
const prepareUpload = async (req) => {
  const { error, value } = uploadBodySchema.validate({ ...req.body });
  if (error)
    throw new AppError(400, "VALIDATION_ERROR", error.details[0].message);

  const { mode, date } = value;
  if (mode === "single" && !parseDate(date)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Tanggal transaksi tidak valid.",
    );
  }

  const file = req.file;
  if (!file) throw new AppError(400, "FILE_REQUIRED", "Berkas belum dipilih.");

  const fileName = Buffer.from(file.originalname, "latin1").toString("utf8");
  const ext = path.extname(fileName).slice(1).toLowerCase();
  if (!hasValidSignature(file.buffer, ext)) {
    throw new AppError(
      400,
      "INVALID_FILE",
      "Isi berkas tidak sesuai dengan ekstensinya.",
    );
  }

  let rawRows;
  try {
    rawRows = await parseFile(file.buffer, ext);
  } catch (err) {
    console.error("Parse file error:", err);
    throw new AppError(
      422,
      "FILE_UNREADABLE",
      "Berkas tidak dapat dibaca. Pastikan formatnya sesuai skema KasirQ.",
    );
  }

  if (rawRows.length === 0) {
    throw new AppError(
      422,
      "EMPTY_FILE",
      "Berkas tidak berisi data transaksi.",
    );
  }
  if (rawRows.length > MAX_ROWS) {
    throw new AppError(
      422,
      "TOO_MANY_ROWS",
      `Berkas melebihi ${MAX_ROWS} baris.`,
    );
  }

  const columns = Object.keys(rawRows[0]);
  const missing = REQUIRED_COLUMNS.filter((c) => !columns.includes(c));
  if (missing.length > 0) {
    throw new AppError(
      422,
      "SCHEMA_MISMATCH",
      `Kolom wajib tidak ditemukan: ${missing.join(", ")}.`,
    );
  }

  const { transactions, anomalies } = normalizeRows(rawRows);

  let scoped = transactions;
  let skippedOtherDates = 0;
  if (mode === "single") {
    ({ kept: scoped, skipped: skippedOtherDates } = filterByDate(
      transactions,
      date,
    ));
  }
  if (scoped.length === 0) {
    throw new AppError(
      422,
      "NO_TRANSACTIONS",
      mode === "single"
        ? `Tidak ada transaksi pada tanggal ${date} di dalam berkas.`
        : "Tidak ada transaksi valid di dalam berkas.",
    );
  }

  return {
    file: {
      name: fileName,
      ext,
      size: file.size,
      hash: crypto.createHash("sha256").update(file.buffer).digest("hex"),
    },
    mode,
    date: mode === "single" ? date : null,
    transactions: scoped,
    anomalies,
    skippedOtherDates,
    summary: summarize(scoped),
  };
};

// POST /transactions/validate : hanya membaca dan meringkas, tidak menyimpan
const validateTransactionFile = async (req, res) => {
  try {
    const { summary, anomalies, skippedOtherDates } = await prepareUpload(req);
    return res.status(200).json({
      status: "success",
      message: "Berkas valid dan siap diproses.",
      data: {
        summary,
        anomalyCount: anomalies.length,
        anomalies: anomalies.slice(0, 20),
        skippedOtherDates,
      },
    });
  } catch (err) {
    return handleError(res, err, "Validate upload error");
  }
};

// POST /transactions/upload : menyimpan ke database dalam satu transaksi SQL
const uploadTransactions = async (req, res) => {
  let client;
  try {
    const { file, mode, date, transactions, anomalies, skippedOtherDates } =
      await prepareUpload(req);

    const sameFile = await pool.query(
      `SELECT id FROM transaction_uploads
       WHERE file_hash = $1 AND date_mode = $2
         AND target_date IS NOT DISTINCT FROM $3::date
       LIMIT 1`,
      [file.hash, mode, date],
    );
    if (sameFile.rowCount > 0) {
      throw new AppError(
        409,
        "DUPLICATE_FILE",
        "Berkas yang sama sudah pernah diunggah untuk pilihan tanggal ini.",
      );
    }

    client = await pool.connect();
    await client.query("BEGIN");

    const uploadId = `upl-${crypto.randomUUID().slice(0, 12)}`;
    await client.query(
      `INSERT INTO transaction_uploads
         (id, file_name, file_type, file_size, file_hash, uploaded_by, date_mode, target_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        uploadId,
        file.name,
        file.ext,
        file.size,
        file.hash,
        req.user.id,
        mode,
        date,
      ],
    );

    // invoice + tanggal dilewati
    const inserted = await client.query(
      `INSERT INTO transactions
         (upload_id, receipt_no, transaction_date, transaction_time,
          payment_method, status, total_amount)
       SELECT $1::varchar, t.receipt_no, t.transaction_date, t.transaction_time,
              t.payment_method, t.status, t.total_amount
       FROM UNNEST($2::text[], $3::date[], $4::time[],
                   $5::text[], $6::text[], $7::bigint[])
         AS t(receipt_no, transaction_date, transaction_time,
              payment_method, status, total_amount)
       ON CONFLICT (receipt_no, transaction_date) DO NOTHING
       RETURNING id, receipt_no AS "receiptNo", transaction_date::text AS "date"`,
      [
        uploadId,
        transactions.map((t) => t.invoice),
        transactions.map((t) => t.date),
        transactions.map((t) => t.time),
        transactions.map((t) => t.paymentMethod),
        transactions.map((t) => t.status ?? "sukses"),
        transactions.map((t) => t.totalAmount),
      ],
    );

    const idByKey = new Map(
      inserted.rows.map((r) => [`${r.receiptNo}|${r.date}`, r.id]),
    );
    const newTransactions = transactions.filter((t) =>
      idByKey.has(`${t.invoice}|${t.date}`),
    );
    if (newTransactions.length === 0) {
      throw new AppError(
        409,
        "NO_NEW_TRANSACTIONS",
        "Semua transaksi di berkas ini sudah pernah diimpor sebelumnya.",
      );
    }

    const itemTrxIds = [];
    const itemMenus = [];
    const itemQtys = [];
    const itemPrices = [];
    newTransactions.forEach((t) => {
      const id = idByKey.get(`${t.invoice}|${t.date}`);
      t.items.forEach((item) => {
        itemTrxIds.push(id);
        itemMenus.push(item.produk);
        itemQtys.push(item.qty);
        itemPrices.push(item.harga);
      });
    });
    await client.query(
      `INSERT INTO transaction_items (transaction_id, menu_name, qty, unit_price)
       SELECT * FROM UNNEST($1::bigint[], $2::text[], $3::int[], $4::bigint[])`,
      [itemTrxIds, itemMenus, itemQtys, itemPrices],
    );

    // Panggil AI Service untuk deteksi anomali
    const aiCheck = await detectTransactionAnomalies(newTransactions);

    const flaggedInvoices = Array.from(aiCheck.anomalyByInvoice.keys());
    if (flaggedInvoices.length > 0) {
      for (const [receiptNo, info] of aiCheck.anomalyByInvoice.entries()) {
        await client.query(
          `UPDATE transactions
           SET is_anomaly = TRUE,
               anomaly_type = $1,
               anomaly_note = $2
           WHERE upload_id = $3 AND receipt_no = $4`,
          [
            info.anomaly_type,
            `Terdeteksi AI (${info.anomaly_type}, skor: ${info.score})`,
            uploadId,
            receiptNo,
          ]
        );
      }
    }

    const combinedAnomalies = [...anomalies, ...aiCheck.aiAnomalies];
    const summary = summarize(newTransactions);
    const duplicatesSkipped = transactions.length - newTransactions.length;
    const status = combinedAnomalies.length > 0 ? "anomaly" : "success";

    const updated = await client.query(
      `UPDATE transaction_uploads u
       SET total_transactions = $2,
           total_value = $3,
           duplicate_count = $4,
           anomaly_count = $5,
           status = $6
       WHERE u.id = $1
       RETURNING ${UPLOAD_SELECT}`,
      [
        uploadId,
        summary.total,
        summary.totalValue,
        duplicatesSkipped,
        combinedAnomalies.length,
        status,
      ],
    );

    await recordAuditLog({
      req,
      action: "UPLOAD_POS",
      entityType: "UPLOAD",
      entityId: uploadId,
      description: `${req.user.name} mengunggah berkas POS "${file.name}" (${summary.total} transaksi valid, ${combinedAnomalies.length} perlu diperiksa).`,
      newData: {
        upload_id: uploadId,
        file_name: file.name,
        date_mode: mode,
        target_date: date,
        total_transactions: summary.total,
        total_value: summary.totalValue,
        anomaly_count: combinedAnomalies.length,
        duplicates_skipped: duplicatesSkipped,
        uploaded_by: req.user.name,
        uploaded_at: new Date().toISOString(),
      },
    });

    await client.query("COMMIT");

    await client.query("COMMIT");

    return res.status(201).json({
      status: "success",
      message: "Berkas berhasil disimpan & rekap sedang diproses.",
      warning: aiCheck.warning || null,
      data: {
        upload: toUploadDto(updated.rows[0]),
        summary,
        duplicatesSkipped,
        skippedOtherDates,
        anomalies: combinedAnomalies.slice(0, 20),
      },
    });
  } catch (err) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    return handleError(res, err, "Upload transactions error");
  } finally {
    client?.release();
  }
};

// GET /transactions/uploads : riwayat unggahan dengan filter dan paginasi
const getUploadHistory = async (req, res) => {
  const { error, value } = historyQuerySchema.validate(req.query);
  if (error) {
    return res.status(400).json({
      status: "fail",
      errorCode: "VALIDATION_ERROR",
      message: error.details[0].message,
    });
  }

  const { page, limit, search, date, status } = value;

  try {
    const conditions = [];
    const params = [];
    const addCondition = (sql, param) => {
      params.push(param);
      conditions.push(sql.replaceAll("?", `$${params.length}`));
    };

    if (req.user.role !== "owner")
      addCondition("u.uploaded_by = ?", req.user.id);
    if (search) {
      const escaped = search.replace(/[\\%_]/g, "\\$&");
      addCondition("u.file_name ILIKE ?", `%${escaped}%`);
    }
    if (date !== "all") addCondition(`${DATE_KEY_SQL} = ?`, date);
    if (status !== "all") addCondition("u.status = ?", status);

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total FROM transaction_uploads u ${where}`,
      params,
    );
    const listResult = await pool.query(
      `SELECT ${UPLOAD_SELECT}
       FROM transaction_uploads u
       ${where}
       ORDER BY u.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, (page - 1) * limit],
    );

    const totalItems = countResult.rows[0].total;
    return res.status(200).json({
      status: "success",
      data: {
        uploads: listResult.rows.map(toUploadDto),
        pagination: {
          page,
          limit,
          totalItems,
          totalPages: Math.max(1, Math.ceil(totalItems / limit)),
        },
      },
    });
  } catch (err) {
    return handleError(res, err, "Get upload history error");
  }
};

// GET /transactions/uploads/:uploadId/transactions?onlyAnomaly=true|false
const getUploadTransactions = async (req, res) => {
  const { uploadId } = req.params;
  const onlyAnomaly = req.query.onlyAnomaly === "true";

  try {
    const uploadCheck = await pool.query(
      `SELECT id, file_name AS "fileName", status, anomaly_count AS "anomalies"
       FROM transaction_uploads
       WHERE id = $1`,
      [uploadId],
    );
    if (uploadCheck.rowCount === 0) {
      throw new AppError(404, "NOT_FOUND", "Data unggahan tidak ditemukan.");
    }
    if (req.user.role !== "owner" && uploadCheck.rows[0].uploaded_by && uploadCheck.rows[0].uploaded_by !== req.user.id) {
      // pastikan kolom uploaded_by ikut di-SELECT jika dipakai cek kepemilikan
    }

    const whereAnomaly = onlyAnomaly ? "AND t.is_anomaly = TRUE" : "";

    const trxResult = await pool.query(
      `SELECT
         t.id,
         t.receipt_no AS "invoice",
         t.transaction_date::text AS "tanggal",
         t.transaction_time::text AS "waktu",
         t.payment_method AS "metode_bayar",
         t.total_amount AS "total",
         t.is_anomaly AS "isAnomaly",
         t.anomaly_type AS "anomalyType",
         t.anomaly_note AS "anomalyNote",
         COALESCE(
           json_agg(
             json_build_object(
               'id', ti.id,
               'produk', ti.menu_name,
               'qty', ti.qty,
               'harga', ti.unit_price
             ) ORDER BY ti.id
           ) FILTER (WHERE ti.id IS NOT NULL),
           '[]'::json
         ) AS items
          FROM transactions t
       LEFT JOIN transaction_items ti ON ti.transaction_id = t.id
       WHERE t.upload_id = $1 ${whereAnomaly}
       GROUP BY t.id
       ORDER BY t.transaction_date ASC, t.transaction_time ASC, t.id ASC`,
      [uploadId],
    );

    return res.status(200).json({
      status: "success",
      data: {
        upload: uploadCheck.rows[0],
        transactions: trxResult.rows,
      },
    });
  } catch (err) {
    return handleError(res, err, "Get upload transactions error");
  }
};

module.exports = {
  validateTransactionFile,
  uploadTransactions,
  getUploadHistory,
  getUploadTransactions,
};
