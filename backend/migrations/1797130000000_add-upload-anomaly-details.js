/* eslint-disable camelcase */

exports.up = (pgm) => {
  pgm.addColumn("transaction_uploads", {
    anomaly_details: {
      type: "JSONB",
      notNull: true,
      default: pgm.func("'[]'::jsonb"),
    },
  });
};

exports.down = (pgm) => {
  pgm.dropColumn("transaction_uploads", "anomaly_details");
};
