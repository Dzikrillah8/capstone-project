/* eslint-disable camelcase */

exports.up = (pgm) => {
  pgm.dropConstraint("transactions", "transactions_receipt_unique", {
    ifExists: true,
  });
  pgm.addConstraint("transactions", "transactions_receipt_unique", {
    unique: ["receipt_no", "transaction_date"],
  });
};

exports.down = (pgm) => {
  pgm.dropConstraint("transactions", "transactions_receipt_unique", {
    ifExists: true,
  });
  pgm.addConstraint("transactions", "transactions_receipt_unique", {
    unique: ["receipt_no", "transaction_date", "cashier"],
  });
};
