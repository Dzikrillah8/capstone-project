/* eslint-disable camelcase */

exports.up = (pgm) => {
  // 1. Tambah kolom penanda anomali di tabel transactions
    pgm.addColumns('transactions', {
        is_anomaly: {
            type: 'boolean',
            default: false,
        },
        anomaly_type: {
        type: 'varchar(100)',
        },
        anomaly_note: {
        type: 'text',
        },
    });

  // 2. Buat tabel riwayat hasil Gen AI
    pgm.createTable('ai_summaries', {
        id: {
        type: 'serial',
        primaryKey: true,
        },
        period_label: {
        type: 'varchar(100)',
        },
        summary_text: {
        type: 'text',
        notNull: true,
        },
        created_by: {
        type: 'varchar(50)',
        references: '"users"(id)',
        onDelete: 'SET NULL',
        },
        created_at: {
        type: 'timestamp',
        notNull: true,
        default: pgm.func('current_timestamp'),
        },
    });
    };

exports.down = (pgm) => {
  // Urutan rollback dibalik: hapus tabel baru dulu, baru hapus kolom
    pgm.dropTable('ai_summaries');
    pgm.dropColumns('transactions', ['is_anomaly', 'anomaly_type', 'anomaly_note']);
    };