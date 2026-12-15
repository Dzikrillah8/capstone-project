const crypto = require("crypto");
const path = require("path");
const Joi = require("joi");
const pool = require("../config/db");
const AppError = require("../utils/appError");
const { parseFile } = require("../services/fileParsers");
const {
  missingColumns,
  parseDate,
  normalizeRows,
  filterByDate,
  summarize,
} = require("../services/transactionNormalizer");
const { detectTransactionAnomalies } = require("../services/aiClient");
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

// Riwayat unggahan dihitung langsung dari isi tabel transaksi + rincian baris
// ditolak, sehingga angka pada riwayat tidak pernah basi setelah ada perubahan.
const UPLOAD_STATS_LATERAL = `
  LEFT JOIN LATERAL (
    SELECT COUNT(*)::int AS trx_rows,
           COALESCE(SUM(t.total_amount), 0)::bigint AS trx_value,
           COUNT(*) FILTER (WHERE t.is_anomaly)::int AS trx_flagged
    FROM transactions t
    WHERE t.upload_id = u.id
  ) s ON TRUE
`;

const UPLOAD_ANOMALY_COUNT_SQL = `s.trx_flagged
  + COALESCE(jsonb_array_length(u.anomaly_details), 0)`;

const UPLOAD_SELECT_LIVE = `
  u.id,
  u.file_name AS "fileName",
  u.file_type AS "fileType",
  ${DATE_KEY_SQL} AS "dateKey",
  u.created_at AS "uploadedAt",
  s.trx_rows AS "rows",
  s.trx_value AS "totalValue",
  ${UPLOAD_ANOMALY_COUNT_SQL} AS "anomalies",
  u.duplicate_count AS "duplicates",
  CASE
    WHEN ${UPLOAD_ANOMALY_COUNT_SQL} > 0 THEN 'anomaly'
    WHEN u.status = 'success' THEN 'success'
    ELSE 'balanced'
  END AS "status"
`;

const rupiah = (n) => "Rp" + Number(n).toLocaleString("id-ID");
const AI_REASON = {
  harga_beda_menu: "Harga berbeda dari harga menu",
  qty_tidak_wajar: "Jumlah (qty) tidak wajar",
  duplikat_mirip: "Mirip dengan baris lain yang masuk dalam waktu berdekatan",
};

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
  const missing = missingColumns(columns);
  if (missing.length > 0) {
    throw new AppError(
      422,
      "SCHEMA_MISMATCH",
      `Kolom wajib tidak ditemukan: ${missing.join(", ")}.`,
    );
  }

  const { transactions, anomalies, duplicateCount } = normalizeRows(rawRows);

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
    duplicateCount,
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
    const { file, mode, date, transactions, anomalies, duplicateCount, skippedOtherDates } =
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
         (id, file_name, file_type, file_size, file_hash, uploaded_by, date_mode,
          target_date, anomaly_details)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
      [
        uploadId,
        file.name,
        file.ext,
        file.size,
        file.hash,
        req.user.id,
        mode,
        date,
        // Rincian baris yang ditolak saat normalisasi (tidak masuk ke transactions).
        JSON.stringify(anomalies),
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
        transactions.map((t) => t.paymentMethod.toLowerCase()), // constraint DB memakai huruf kecil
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

    // Pemeriksaan per baris item: model AI + aturan "total tidak cocok".
    const aiCheck = await detectTransactionAnomalies(newTransactions);
    const itemRows = [];
    const itemAnomalies = [];
    let inFileDuplicateCount = 0;

    newTransactions.forEach((t, ti) => {
      const trxId = idByKey.get(`${t.invoice}|${t.date}`);
      t.items.forEach((item, ii) => {
        const reasons = [];
        let type = null;
        const expected = item.harga * item.qty;
        if (item.total !== expected) {
          type = "Total tidak cocok";
          reasons.push(
            `Total tercatat ${rupiah(item.total)} tidak sama dengan harga x qty (${rupiah(expected)}).`,
          );
        }

        if (item.is_duplicate) {
        inFileDuplicateCount += 1;
        type = type || "Duplikat persis";
        reasons.push(
          `Baris item dobel persis dalam satu struk (${item.produk}, qty ${item.qty}, ${rupiah(item.harga)}).`,
        );
      }

        const ai = aiCheck.flagsByItem.get(`${ti}:${ii}`);
        if (ai) {
          type = type || ai.type;
          reasons.push(
            `${AI_REASON[ai.type] || ai.type} (skor AI ${ai.score.toFixed(2)}).`,
          );
        }
        itemRows.push({
          trxId,
          item,
          flagged: reasons.length > 0,
          type,
          note: reasons.join(" ") || null,
          score: ai ? ai.score : null,
        });
        if (reasons.length > 0)
          itemAnomalies.push({ invoice: t.invoice, reason: reasons.join(" ") });
      });
    });

    await client.query(
      `INSERT INTO transaction_items
         (transaction_id, menu_name, qty, unit_price, line_total,
          is_anomaly, anomaly_type, anomaly_note, anomaly_score)
       SELECT * FROM UNNEST($1::bigint[], $2::text[], $3::int[], $4::bigint[], $5::bigint[],
                            $6::boolean[], $7::text[], $8::text[], $9::numeric[])`,
      [
        itemRows.map((r) => r.trxId),
        itemRows.map((r) => r.item.produk),
        itemRows.map((r) => r.item.qty),
        itemRows.map((r) => r.item.harga),
        itemRows.map((r) => r.item.total),
        itemRows.map((r) => r.flagged),
        itemRows.map((r) => r.type),
        itemRows.map((r) => r.note),
        itemRows.map((r) => r.score),
      ],
    );

    // Tandai transaksi (invoice) yang punya minimal satu item bermasalah.
    await client.query(
      `UPDATE transactions t
       SET is_anomaly = TRUE, anomaly_type = x.anomaly_type, anomaly_note = x.anomaly_note
       FROM (
         SELECT DISTINCT ON (transaction_id) transaction_id, anomaly_type, anomaly_note
         FROM transaction_items
         WHERE transaction_id = ANY($1::bigint[]) AND is_anomaly = TRUE
         ORDER BY transaction_id, anomaly_score DESC NULLS LAST, id
       ) x
       WHERE t.id = x.transaction_id`,
      [[...new Set(itemRows.map((r) => r.trxId))]],
    );

    // Jumlah baris anomali yang akan tampil di modal "Perbaiki":
    // 1 baris per transaksi beranomali + 1 baris per baris berkas yang ditolak.
    const anomalyTransactionCount = new Set(
      itemRows.filter((r) => r.flagged).map((r) => r.trxId),
    ).size;
    const anomalyRowCount = anomalies.length + anomalyTransactionCount;

    const combinedAnomalies = [...anomalies, ...itemAnomalies];
    const summary = summarize(newTransactions);
    const duplicatesSkipped = transactions.length - newTransactions.length + inFileDuplicateCount;
    const status = anomalyRowCount > 0 ? "anomaly" : "success";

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
        anomalyRowCount,
        status,
      ],
    );

    await recordAuditLog({
      req,
      action: "UPLOAD_POS",
      entityType: "UPLOAD",
      entityId: uploadId,
      description: `${req.user.name} mengunggah berkas POS "${file.name}" (${summary.total} transaksi valid, ${anomalyRowCount} perlu diperiksa).`,
      newData: {
        upload_id: uploadId,
        file_name: file.name,
        date_mode: mode,
        target_date: date,
        total_transactions: summary.total,
        total_value: summary.totalValue,
        anomaly_count: anomalyRowCount,
        duplicates_skipped: duplicatesSkipped,
        uploaded_by: req.user.name,
        uploaded_at: new Date().toISOString(),
      },
    });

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
    if (status !== "all")
      addCondition(
        `(CASE
            WHEN ${UPLOAD_ANOMALY_COUNT_SQL} > 0 THEN 'anomaly'
            WHEN u.status IN ('success', 'balanced') THEN 'success'
            ELSE 'balanced'
          END) = ?`,
        status,
      );

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM transaction_uploads u
       ${UPLOAD_STATS_LATERAL}
       ${where}`,
      params,
    );
    const listResult = await pool.query(
      `SELECT ${UPLOAD_SELECT_LIVE}
       FROM transaction_uploads u
       ${UPLOAD_STATS_LATERAL}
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
      `SELECT id, file_name AS "fileName", status, anomaly_count AS "anomalies",
              anomaly_details AS "anomalyDetails", uploaded_by
       FROM transaction_uploads
       WHERE id = $1`,
      [uploadId],
    );
    if (uploadCheck.rowCount === 0) {
      throw new AppError(404, "NOT_FOUND", "Data unggahan tidak ditemukan.");
    }
    if (
      req.user.role !== "owner" &&
      uploadCheck.rows[0].uploaded_by !== req.user.id
    ) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Anda hanya dapat melihat transaksi dari unggahan Anda sendiri.",
      );
    }
    // Jangan bocorkan ID internal pemilik pada response.
    const upload = uploadCheck.rows[0];
    const rowAnomalies = Array.isArray(upload.anomalyDetails)
      ? upload.anomalyDetails
      : [];
    delete upload.uploaded_by;
    delete upload.anomalyDetails;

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
        upload,
        transactions: trxResult.rows,
        // Baris yang gagal divalidasi saat unggah (tidak tersimpan di DB).
        rowAnomalies: onlyAnomaly ? rowAnomalies : [],
      },
    });
  } catch (err) {
    return handleError(res, err, "Get upload transactions error");
  }
};

// ---------- Data Transaksi (satu baris = satu item) ----------
const itemListSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  search: Joi.string().allow("").max(100).default(""),
  date: Joi.string().pattern(DATE_PATTERN).allow("").default(""),
  produk: Joi.string().allow("").max(150).default(""),
  metode: Joi.string().valid("", "tunai", "qris", "transfer").default(""),
  status: Joi.string().valid("", "ok", "perlu_diperiksa").default(""),
});

const ITEM_FROM = `
  FROM transaction_items ti
  JOIN transactions t ON t.id = ti.transaction_id
  JOIN transaction_uploads u ON u.id = t.upload_id`;

// Staf hanya melihat unggahannya sendiri, owner melihat semua (sama seperti dashboard).
const scopeFilter = (req) => {
  const params = [];
  const where = [];
  const add = (sql, ...values) => {
    let s = sql;
    for (const v of values) {
      params.push(v);
      s = s.replace("?", `$${params.length}`);
    }
    where.push(s);
  };
  if (req.user.role !== "owner") add("u.uploaded_by = ?", req.user.id);
  return { params, where, add };
};

const listTransactionItems = async (req, res) => {
  try {
    const { error, value: q } = itemListSchema.validate(req.query);
    if (error)
      throw new AppError(400, "VALIDATION_ERROR", error.details[0].message);

    const { params, where, add } = scopeFilter(req);
    if (q.search) {
      const like = `%${q.search.replace(/[\\%_]/g, "\\$&")}%`;
      add("(t.receipt_no ILIKE ? OR ti.menu_name ILIKE ?)", like, like);
    }
    if (q.date) add("t.transaction_date = ?::date", q.date);
    if (q.produk) add("ti.menu_name = ?", q.produk);
    if (q.metode) add("LOWER(t.payment_method) = ?", q.metode);
    if (q.status === "ok") where.push("ti.is_anomaly = FALSE");
    if (q.status === "perlu_diperiksa") where.push("ti.is_anomaly = TRUE");
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows, count] = await Promise.all([
      pool.query(
        `SELECT ti.id,
                t.receipt_no AS "invoice",
                t.transaction_date::text AS "tanggal",
                t.transaction_time::text AS "waktu",
                ti.menu_name AS "produk",
                ti.unit_price AS "harga",
                ti.qty,
                COALESCE(ti.line_total, ti.qty * ti.unit_price) AS "total",
                t.payment_method AS "metode",
                ti.is_anomaly AS "perluDiperiksa"
         ${ITEM_FROM} ${whereSql}
         ORDER BY t.transaction_date DESC, t.transaction_time DESC, ti.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, q.limit, (q.page - 1) * q.limit],
      ),
      pool.query(
        `SELECT COUNT(*)::int AS "totalRows",
                COUNT(*) FILTER (WHERE ti.is_anomaly)::int AS "totalAnomali"
         ${ITEM_FROM} ${whereSql}`,
        params,
      ),
    ]);

    const { totalRows, totalAnomali } = count.rows[0];
    return res.status(200).json({
      status: "success",
      data: {
        items: rows.rows.map((r) => ({
          ...r,
          harga: Number(r.harga),
          total: Number(r.total),
        })),
        meta: {
          page: q.page,
          limit: q.limit,
          totalRows,
          totalAnomali,
          totalPages: Math.max(1, Math.ceil(totalRows / q.limit)),
        },
      },
    });
  } catch (err) {
    return handleError(res, err, "List transaction items error");
  }
};

const getTransactionItemDetail = async (req, res) => {
  try {
    const itemId = Number(req.params.itemId);
    if (!Number.isInteger(itemId) || itemId < 1) {
      throw new AppError(400, "VALIDATION_ERROR", "ID item tidak valid.");
    }
    const { params, where, add } = scopeFilter(req);
    add("ti.id = ?", itemId);

    const found = await pool.query(
      `SELECT ti.id, ti.transaction_id AS "transactionId",
              t.receipt_no AS "invoice",
              t.transaction_date::text AS "tanggal", t.transaction_time::text AS "waktu",
              ti.menu_name AS "produk", ti.unit_price AS "harga", ti.qty,
              COALESCE(ti.line_total, ti.qty * ti.unit_price) AS "total",
              t.payment_method AS "metode",
              ti.is_anomaly AS "perluDiperiksa",
              ti.anomaly_type AS "jenisAnomali", ti.anomaly_note AS "alasan",
              ti.anomaly_score AS "skor"
       ${ITEM_FROM} WHERE ${where.join(" AND ")}`,
      params,
    );
    if (found.rowCount === 0)
      throw new AppError(404, "NOT_FOUND", "Item transaksi tidak ditemukan.");
    const d = found.rows[0];

    const others = await pool.query(
      `SELECT id, menu_name AS "produk", unit_price AS "harga", qty,
              COALESCE(line_total, qty * unit_price) AS "total", is_anomaly AS "perluDiperiksa"
       FROM transaction_items WHERE transaction_id = $1 AND id <> $2 ORDER BY id`,
      [d.transactionId, d.id],
    );

    return res.status(200).json({
      status: "success",
      data: {
        ...d,
        harga: Number(d.harga),
        total: Number(d.total),
        hargaXQty: Number(d.harga) * d.qty,
        skor: d.skor === null ? null : Number(d.skor),
        itemLain: others.rows.map((o) => ({
          ...o,
          harga: Number(o.harga),
          total: Number(o.total),
        })),
      },
    });
  } catch (err) {
    return handleError(res, err, "Get transaction item detail error");
  }
};

const listTransactionProducts = async (req, res) => {
  try {
    const { params, where } = scopeFilter(req);
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const result = await pool.query(
      `SELECT DISTINCT ti.menu_name AS "produk" ${ITEM_FROM} ${whereSql} ORDER BY 1`,
      params,
    );
    return res
      .status(200)
      .json({ status: "success", data: result.rows.map((r) => r.produk) });
  } catch (err) {
    return handleError(res, err, "List transaction products error");
  }
};

// ---------- Aksi rekonsiliasi anomali (modal "Perbaiki") ----------
const findTransactionForUser = async (transactionId, user) => {
  if (!Number.isInteger(transactionId) || transactionId < 1) {
    throw new AppError(400, "VALIDATION_ERROR", "ID transaksi tidak valid.");
  }
  const found = await pool.query(
    `SELECT t.id,
            t.upload_id AS "uploadId",
            t.receipt_no AS "invoice",
            t.transaction_date::text AS "tanggal",
            t.total_amount AS "total",
            t.is_anomaly AS "isAnomaly",
            u.uploaded_by AS "uploadedBy",
            u.file_name AS "fileName"
     FROM transactions t
     JOIN transaction_uploads u ON u.id = t.upload_id
     WHERE t.id = $1`,
    [transactionId],
  );
  if (found.rowCount === 0) {
    throw new AppError(404, "NOT_FOUND", "Transaksi tidak ditemukan.");
  }
  const trx = found.rows[0];
  if (user.role !== "owner" && trx.uploadedBy !== user.id) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Anda hanya dapat mengubah transaksi dari unggahan Anda sendiri.",
    );
  }
  return trx;
};

// Hitung ulang ringkasan unggahan setelah ada baris yang dihapus / dibersihkan.
const refreshUploadStats = async (client, uploadId) => {
  const result = await client.query(
    `UPDATE transaction_uploads u
     SET total_transactions = s.total_transactions,
         total_value = s.total_value,
         anomaly_count = s.anomaly_count
           + COALESCE(jsonb_array_length(u.anomaly_details), 0),
         status = CASE
           WHEN s.anomaly_count
                + COALESCE(jsonb_array_length(u.anomaly_details), 0) > 0
           THEN 'anomaly'
           ELSE 'balanced'
         END
     FROM (
       SELECT COUNT(*)::int AS total_transactions,
              COALESCE(SUM(t.total_amount), 0)::bigint AS total_value,
              COUNT(*) FILTER (WHERE t.is_anomaly)::int AS anomaly_count
       FROM transactions t
       WHERE t.upload_id = $1
     ) s
     WHERE u.id = $1
     RETURNING u.total_transactions AS "rows",
               u.total_value AS "totalValue",
               u.anomaly_count AS "anomalies",
               u.status`,
    [uploadId],
  );
  return result.rows[0];
};

// PATCH /transactions/:transactionId/anomaly  { isAnomaly: boolean }
const updateTransactionAnomaly = async (req, res) => {
  const transactionId = Number(req.params.transactionId);
  let client;
  try {
    const { error, value } = Joi.object({
      isAnomaly: Joi.boolean().required(),
    }).validate(req.body);
    if (error)
      throw new AppError(400, "VALIDATION_ERROR", error.details[0].message);

    const trx = await findTransactionForUser(transactionId, req.user);

    client = await pool.connect();
    await client.query("BEGIN");

    if (value.isAnomaly) {
      await client.query(
        `UPDATE transactions SET is_anomaly = TRUE WHERE id = $1`,
        [transactionId],
      );
    } else {
      // Konfirmasi "bukan anomali": bersihkan penanda pada transaksi & itemnya.
      await client.query(
        `UPDATE transactions
         SET is_anomaly = FALSE, anomaly_type = NULL, anomaly_note = NULL
         WHERE id = $1`,
        [transactionId],
      );
      await client.query(
        `UPDATE transaction_items
         SET is_anomaly = FALSE, anomaly_type = NULL,
             anomaly_note = NULL, anomaly_score = NULL
         WHERE transaction_id = $1`,
        [transactionId],
      );
    }

    const upload = await refreshUploadStats(client, trx.uploadId);
    await client.query("COMMIT");

    await recordAuditLog({
      req,
      action: "UPDATE_TRANSACTION",
      entityType: "TRANSACTION",
      entityId: trx.id,
      description: value.isAnomaly
        ? `${req.user.name} menandai transaksi ${trx.invoice} sebagai anomali pada berkas "${trx.fileName}".`
        : `${req.user.name} menandai transaksi ${trx.invoice} sebagai bukan anomali pada berkas "${trx.fileName}".`,
      oldData: { is_anomaly: trx.isAnomaly },
      newData: { is_anomaly: value.isAnomaly },
    });

    return res.status(200).json({
      status: "success",
      message: value.isAnomaly
        ? "Transaksi ditandai sebagai anomali."
        : "Transaksi ditandai sebagai bukan anomali.",
      data: { uploadId: trx.uploadId, upload },
    });
  } catch (err) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    return handleError(res, err, "Update transaction anomaly error");
  } finally {
    if (client) client.release();
  }
};

// DELETE /transactions/:transactionId
const deleteTransactionRow = async (req, res) => {
  const transactionId = Number(req.params.transactionId);
  let client;
  try {
    const trx = await findTransactionForUser(transactionId, req.user);

    client = await pool.connect();
    await client.query("BEGIN");
    // Baris ditandai anomali (audit log menyimpannya) lalu dihapus dari data.
    await client.query(`DELETE FROM transactions WHERE id = $1`, [
      transactionId,
    ]);
    const upload = await refreshUploadStats(client, trx.uploadId);
    await client.query("COMMIT");

    await recordAuditLog({
      req,
      action: "UPDATE_TRANSACTION",
      entityType: "TRANSACTION",
      entityId: trx.id,
      description: `${req.user.name} menandai transaksi ${trx.invoice} sebagai anomali dan menghapus barisnya dari berkas "${trx.fileName}".`,
      oldData: {
        id: trx.id,
        receipt_no: trx.invoice,
        transaction_date: trx.tanggal,
        total_amount: Number(trx.total),
        is_anomaly: trx.isAnomaly,
      },
      newData: { deleted: true, ditandai_anomali: true },
    });

    return res.status(200).json({
      status: "success",
      message: "Baris anomali ditandai dan dihapus.",
      data: { uploadId: trx.uploadId, upload },
    });
  } catch (err) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    return handleError(res, err, "Delete transaction row error");
  } finally {
    if (client) client.release();
  }
};

module.exports = {
  listTransactionItems,
  getTransactionItemDetail,
  listTransactionProducts,
  validateTransactionFile,
  uploadTransactions,
  getUploadHistory,
  getUploadTransactions,
  updateTransactionAnomaly,
  deleteTransactionRow,
};
