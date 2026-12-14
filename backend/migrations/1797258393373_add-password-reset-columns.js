/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  pgm.addColumns(
    'users',
    {
      reset_password_token: {
        type: 'text',
      },
      reset_password_expires: {
        type: 'timestamptz',
      },
    },
    {
      ifNotExists: true,
    }
  );
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.down = (pgm) => {
  pgm.dropColumns(
    'users',
    ['reset_password_token', 'reset_password_expires'],
    {
      ifExists: true,
    }
  );
};