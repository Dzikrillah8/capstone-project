const pool = require("../config/db");
const { isValidDateString } = require("../utils/dateValidation");

// GET /api/v1/audit-logs
const getAuditLogs = async (req, res) => {
  try {
    const search = String(req.query.search ?? "").trim();
    const action = String(req.query.action ?? "");
    const entityType = String(req.query.entityType ?? "");
    const startDate = String(req.query.startDate ?? "");
    const endDate = String(req.query.endDate ?? "");

    // Tolak tanggal yang tidak valid agar tidak menjadi error 500 saat cast SQL.
    if (!isValidDateString(startDate) || !isValidDateString(endDate)) {
      return res.status(400).json({
        status: "fail",
        errorCode: "VALIDATION_ERROR",
        message: "Format tanggal harus YYYY-MM-DD.",
      });
    }

    const pageNum = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limitNum = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 15, 1),
      100
    );
    const offset = (pageNum - 1) * limitNum;
    const conditions = [];
    const params = [];

    if (search) {
      // Escape karakter wildcard agar pencarian diperlakukan sebagai teks biasa.
      const escaped = search.replace(/[\\%_]/g, "\\$&");
      params.push(`%${escaped}%`);
      conditions.push(
        `(actor_name ILIKE $${params.length} OR description ILIKE $${params.length} OR entity_id ILIKE $${params.length} OR ip_address ILIKE $${params.length})`
      );
    }
    if (action) {
      params.push(action);
      conditions.push(`action = $${params.length}`);
    }
    if (entityType) {
      params.push(entityType);
      conditions.push(`entity_type = $${params.length}`);
    }
    if (startDate) {
      params.push(startDate);
      conditions.push(`(created_at AT TIME ZONE 'Asia/Jakarta')::date >= $${params.length}::date`);
    }
    if (endDate) {
      params.push(endDate);
      conditions.push(`(created_at AT TIME ZONE 'Asia/Jakarta')::date <= $${params.length}::date`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const [logsRes, countRes, statsRes] = await Promise.all([
      pool.query(
        `SELECT
           id,
           actor_id AS "actorId",
           actor_name AS "actorName",
           actor_role AS "actorRole",
           action,
           entity_type AS "entityType",
           entity_id AS "entityId",
           description,
           old_data AS "oldData",
           new_data AS "newData",
           ip_address AS "ipAddress",
           user_agent AS "userAgent",
           created_at AS "createdAt"
         FROM audit_logs
         ${whereSql}
         ORDER BY created_at DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limitNum, offset]
      ),
      pool.query(`SELECT COUNT(*)::int AS total FROM audit_logs ${whereSql}`, params),
      pool.query(`
        SELECT
          COUNT(*)::int AS "totalEvents",
          COUNT(*) FILTER (WHERE action = 'LOGIN_SUCCESS')::int AS "loginSuccessCount",
          COUNT(*) FILTER (WHERE action = 'LOGIN_FAILED')::int AS "loginFailedCount",
          COUNT(*) FILTER (WHERE action LIKE 'UPDATE_%' OR action LIKE 'DELETE_%')::int AS "dataMutationCount"
        FROM audit_logs
        WHERE (created_at AT TIME ZONE 'Asia/Jakarta')::date = (NOW() AT TIME ZONE 'Asia/Jakarta')::date
      `),
    ]);

    const total = countRes.rows[0]?.total || 0;

    return res.status(200).json({
      status: "success",
      data: {
        logs: logsRes.rows,
        todayStats: statsRes.rows[0],
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.max(Math.ceil(total / limitNum), 1),
        },
      },
    });
  } catch (err) {
    console.error("Get audit logs error:", err);
    return res.status(500).json({
      status: "error",
      message: "Gagal memuat data audit log.",
    });
  }
};

module.exports = { getAuditLogs };