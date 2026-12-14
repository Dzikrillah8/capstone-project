const pool = require("../config/db");

function getClientIp(req) {
  if (!req) return "-";

  const forwarded = req.headers?.["x-forwarded-for"];
  const rawIp = forwarded
    ? String(forwarded).split(",")[0].trim()
    : req.headers?.["x-real-ip"] ||
      req.headers?.["cf-connecting-ip"] ||
      req.ip ||
      req.socket?.remoteAddress ||
      "";

  if (!rawIp) return "-";

  // Hapus prefix IPv6-mapped IPv4 (contoh: "::ffff:192.168.1.10" -> "192.168.1.10")
  const cleaned = rawIp.replace(/^::ffff:/i, "");

  // Normalkan IPv6 localhost ("::1") menjadi IPv4 localhost agar mudah dibaca di audit log
  if (cleaned === "::1") return "127.0.0.1";

  return cleaned;
}

/**
 * Mencatat aktivitas sistem untuk kebutuhan Audit Keamanan Sistem Informasi.
 */
async function recordAuditLog({
  req,
  actor = null,
  action,
  entityType,
  entityId = null,
  description,
  oldData = null,
  newData = null,
}) {
  try {
    const user = actor || req?.user || {};
    const actorId = user.id || null;
    const actorName = user.name || user.username || user.email || "Sistem / Anonim";
    const actorRole = user.role || "guest";
    const ipAddress = getClientIp(req);
    const userAgent = req?.headers?.["user-agent"] || "-";

    await pool.query(
      `INSERT INTO audit_logs (
         actor_id, actor_name, actor_role, action,
         entity_type, entity_id, description,
         old_data, new_data, ip_address, user_agent
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        actorId,
        actorName,
        actorRole,
        action,
        entityType,
        entityId ? String(entityId) : null,
        description,
        oldData ? JSON.stringify(oldData) : null,
        newData ? JSON.stringify(newData) : null,
        ipAddress,
        userAgent,
      ]
    );
  } catch (err) {
    console.error("Audit log gagal dicatat:", err.message);
  }
}

module.exports = { recordAuditLog };