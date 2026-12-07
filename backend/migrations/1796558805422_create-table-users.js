export const up = (pgm) => {
  pgm.createTable('users', {
    id: { type: 'VARCHAR(50)', primaryKey: true },
    name: { type: 'VARCHAR(100)', notNull: true },
    username: { type: 'VARCHAR(50)', notNull: true, unique: true },
    email: { type: 'VARCHAR(100)', notNull: true, unique: true },
    password: { type: 'TEXT', notNull: true },
    role: {
      type: 'VARCHAR(20)',
      notNull: true,
      check: "role IN ('owner', 'karyawan')",
    },
    shift_role: { type: 'VARCHAR(50)', default: 'Kasir' },
    is_active: { type: 'BOOLEAN', default: true },
    created_at: {
      type: 'TIMESTAMP',
      notNull: true,
      default: pgm.func('current_timestamp'),
    },
    updated_at: {
      type: 'TIMESTAMP',
      notNull: true,
      default: pgm.func('current_timestamp'),
    },
  });

  pgm.createTable('authentications', {
    token: { type: 'TEXT', notNull: true },
  });
};

export const down = (pgm) => {
  pgm.dropTable('authentications');
  pgm.dropTable('users');
};