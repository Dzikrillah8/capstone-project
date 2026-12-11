/* eslint-disable camelcase */

exports.up = (pgm) => {
  pgm.createTable("audit_logs", {
    id: { type: "BIGSERIAL", primaryKey: true },
    actor_id: {
      type: "VARCHAR(50)",
      references: '"users"(id)',
      onDelete: "SET NULL",
    },
    actor_name: { type: "VARCHAR(100)", notNull: true },
    actor_role: { type: "VARCHAR(20)", notNull: true },
    action: {
      type: "VARCHAR(50)",
      notNull: true,
      // Contoh: 'LOGIN_SUCCESS', 'LOGIN_FAILED', 'UPLOAD_POS', 'UPDATE_TRANSACTION', 'RESOLVE_ANOMALY', 'DELETE_UPLOAD', 'CREATE_USER', 'UPDATE_USER', 'EXPORT_REPORT'
    },
    entity_type: {
      type: "VARCHAR(50)",
      notNull: true,
      // Contoh: 'AUTH', 'TRANSACTION', 'UPLOAD', 'USER', 'REPORT'
    },
    entity_id: { type: "VARCHAR(100)" },
    description: { type: "TEXT", notNull: true },
    old_data: { type: "JSONB" }, // Nilai sebelum diubah (audit trail)
    new_data: { type: "JSONB" }, // Nilai sesudah diubah (edit_by / edit_at tercatat)
    ip_address: { type: "VARCHAR(64)" },
    user_agent: { type: "TEXT" },
    created_at: {
      type: "TIMESTAMPTZ",
      notNull: true,
      default: pgm.func("current_timestamp"),
    },
  });

  pgm.createIndex("audit_logs", "created_at");
  pgm.createIndex("audit_logs", "actor_id");
  pgm.createIndex("audit_logs", "action");
  pgm.createIndex("audit_logs", "entity_type");
};

exports.down = (pgm) => {
  pgm.dropTable("audit_logs");
};