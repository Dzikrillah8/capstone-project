exports.up = (pgm) => {
  // constraint ke (receipt_no, transaction_date)
  pgm.dropConstraint('transactions', 'transactions_receipt_unique', {
    ifExists: true,
  });
  pgm.addConstraint('transactions', 'transactions_receipt_unique', {
    unique: ['receipt_no', 'transaction_date'],
  });

// hapus kolom cashier dan shift secara aman
  pgm.sql(`
    ALTER TABLE transactions
    DROP COLUMN IF EXISTS cashier,
    DROP COLUMN IF EXISTS shift;
  `);

  // perbarui check constraint payment_method agar tidak sensitif huruf besar/kecil
  pgm.dropConstraint('transactions', 'transactions_payment_method_check', {
    ifExists: true,
  });
  pgm.addConstraint('transactions', 'transactions_payment_method_check', {
    check: "LOWER(payment_method) IN ('tunai', 'qris', 'debit', 'transfer')",
  });
};

exports.down = (pgm) => {
  pgm.dropConstraint('transactions', 'transactions_payment_method_check', {
    ifExists: true,
  });
  pgm.dropConstraint('transactions', 'transactions_receipt_unique', {
    ifExists: true,
  });
  pgm.sql(`
    ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS cashier VARCHAR(100),
    ADD COLUMN IF NOT EXISTS shift VARCHAR(50);
  `);
};