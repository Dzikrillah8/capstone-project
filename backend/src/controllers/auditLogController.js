const pool = require("../config/db");

// GET /api/v1/audit-logs
const getAuditLogs = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 15,
      search = "",
      action = "",
      entityType = "",
      startDate = "",
      endDate = "",
    } = req.query;

    const offset = (Math.max(Number(page), 1) - 1) * Number(limit);
    const conditions = [];
    const params = [];

    if (search.trim()) {
      params.push(`%${search.trim()}%`);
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
        [...params, Number(limit), offset]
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
          page: Number(page),
          limit: Number(limit),
          total,
          totalPages: Math.max(Math.ceil(total / Number(limit)), 1),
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