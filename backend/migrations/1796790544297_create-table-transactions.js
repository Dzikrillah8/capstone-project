export const up = (pgm) => {
  pgm.createTable("transaction_uploads", {
    id: { type: "VARCHAR(50)", primaryKey: true },
    file_name: { type: "VARCHAR(255)", notNull: true },
    file_type: {
      type: "VARCHAR(10)",
      notNull: true,
      check: "file_type IN ('db', 'xlsx', 'csv')",
    },
    file_size: { type: "INTEGER", notNull: true },
    file_hash: { type: "CHAR(64)", notNull: true },
    uploaded_by: {
      type: "VARCHAR(50)",
      notNull: true,
      references: "users",
      onDelete: "RESTRICT",
    },
    date_mode: {
      type: "VARCHAR(10)",
      notNull: true,
      check: "date_mode IN ('single', 'all')",
    },
    target_date: { type: "DATE" },
    cashier: { type: "VARCHAR(255)" },
    shift: { type: "VARCHAR(255)" },
    total_transactions: { type: "INTEGER", notNull: true, default: 0 },
    total_value: { type: "BIGINT", notNull: true, default: 0 },
    duplicate_count: { type: "INTEGER", notNull: true, default: 0 },
    anomaly_count: { type: "INTEGER", notNull: true, default: 0 },
    status: {
      type: "VARCHAR(20)",
      notNull: true,
      default: "success",
      check: "status IN ('success', 'anomaly', 'balanced')",
    },
    created_at: {
      type: "TIMESTAMPTZ",
      notNull: true,
      default: pgm.func("current_timestamp"),
    },
  });
  pgm.createIndex("transaction_uploads", "created_at");
  pgm.createIndex("transaction_uploads", ["file_hash", "date_mode"]);

  pgm.createTable("transactions", {
    id: { type: "BIGSERIAL", primaryKey: true },
    upload_id: {
      type: "VARCHAR(50)",
      notNull: true,
      references: "transaction_uploads",
      onDelete: "CASCADE",
    },
    receipt_no: { type: "VARCHAR(50)", notNull: true },
    transaction_date: { type: "DATE", notNull: true },
    transaction_time: { type: "TIME", notNull: true },
    cashier: { type: "VARCHAR(100)", notNull: true },
    shift: { type: "VARCHAR(100)" },
    payment_method: {
      type: "VARCHAR(10)",
      notNull: true,
      check: "payment_method IN ('tunai', 'qris', 'debit')",
    },
    status: {
      type: "VARCHAR(10)",
      notNull: true,
      default: "sukses",
      check: "status IN ('sukses', 'void')",
    },
    total_amount: { type: "BIGINT", notNull: true, default: 0 },
    created_at: {
      type: "TIMESTAMPTZ",
      notNull: true,
      default: pgm.func("current_timestamp"),
    },
  });
  pgm.addConstraint("transactions", "transactions_receipt_unique", {
    unique: ["receipt_no", "transaction_date", "cashier"],
  });
  pgm.createIndex("transactions", "transaction_date");
  pgm.createIndex("transactions", "upload_id");

  pgm.createTable("transaction_items", {
    id: { type: "BIGSERIAL", primaryKey: true },
    transaction_id: {
      type: "BIGINT",
      notNull: true,
      references: "transactions",
      onDelete: "CASCADE",
    },
    menu_name: { type: "VARCHAR(150)", notNull: true },
    qty: { type: "INTEGER", notNull: true, check: "qty > 0" },
    unit_price: { type: "BIGINT", notNull: true, check: "unit_price >= 0" },
  });
  pgm.createIndex("transaction_items", "transaction_id");
};

export const down = (pgm) => {
  pgm.dropTable("transaction_items");
  pgm.dropTable("transactions");
  pgm.dropTable("transaction_uploads");
};
