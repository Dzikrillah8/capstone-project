/* eslint-disable camelcase */
// Menyimpan total tercatat dan penanda "perlu diperiksa" per baris item,
// sesuai halaman Data Transaksi (satu baris = satu item di satu invoice).
exports.up = (pgm) => {
  pgm.addColumns("transaction_items", {
    line_total: { type: "BIGINT" },
    is_anomaly: { type: "BOOLEAN", notNull: true, default: false },
    anomaly_type: { type: "VARCHAR(100)" },
    anomaly_note: { type: "TEXT" },
    anomaly_score: { type: "NUMERIC(4,3)" },
  });

  // Data lama: total tercatat tidak pernah disimpan, pakai harga x qty.
  pgm.sql(
    `UPDATE transaction_items SET line_total = qty * unit_price WHERE line_total IS NULL`,
  );
  // Data lama: tandai semua item pada invoice yang sudah ditandai AI.
  pgm.sql(`
    UPDATE transaction_items ti
    SET is_anomaly = TRUE, anomaly_type = t.anomaly_type, anomaly_note = t.anomaly_note
    FROM transactions t
    WHERE t.id = ti.transaction_id AND t.is_anomaly = TRUE
  `);

  pgm.createIndex("transaction_items", "is_anomaly");
  pgm.createIndex("transaction_items", "menu_name");
};

exports.down = (pgm) => {
  pgm.dropIndex("transaction_items", "menu_name");
  pgm.dropIndex("transaction_items", "is_anomaly");
  pgm.dropColumns("transaction_items", [
    "line_total",
    "is_anomaly",
    "anomaly_type",
    "anomaly_note",
    "anomaly_score",
  ]);
};
