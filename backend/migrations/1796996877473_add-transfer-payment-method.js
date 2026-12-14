/* eslint-disable camelcase */

exports.up = (pgm) => {
  // 1. Hapus constraint lama
  pgm.dropConstraint("transactions", "transactions_payment_method_check", {
    ifExists: true,
  });

  // 2. Normalkan data lama di tabel transactions (rapikan spasi, ubah ke huruf kecil,
  //    dan isi nilai kosong/tidak dikenal ke 'tunai' atau sesuaikan)
  pgm.sql(`
    UPDATE transactions
    SET payment_method = CASE
      WHEN LOWER(TRIM(payment_method)) IN ('tunai', 'cash') THEN 'tunai'
      WHEN LOWER(TRIM(payment_method)) = 'qris' THEN 'qris'
      WHEN LOWER(TRIM(payment_method)) IN ('debit', 'edc') THEN 'debit'
      WHEN LOWER(TRIM(payment_method)) = 'transfer' THEN 'transfer'
      ELSE 'tunai'
    END;
  `);

  // 3. Pasang constraint baru setelah semua baris bersih
  pgm.addConstraint("transactions", "transactions_payment_method_check", {
    check: "payment_method IN ('tunai', 'qris', 'debit', 'transfer')",
  });
};

exports.down = (pgm) => {
  pgm.dropConstraint("transactions", "transactions_payment_method_check", {
    ifExists: true,
  });
  pgm.addConstraint("transactions", "transactions_payment_method_check", {
    check: "payment_method IN ('tunai', 'qris', 'debit')",
  });
};