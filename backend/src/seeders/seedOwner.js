const bcrypt = require('bcrypt');
const crypto = require('crypto');
const pool = require('../config/db');

async function seedOwner() {
  const id = `user-${crypto.randomUUID().slice(0, 12)}`;
  const name = 'Owner Sun Orange Caravan';
  const username = '@owner.caravan';
  const email = 'owner@sunorangecaravan.id';
  const plainPassword = 'OwnerPassword123!';
  const hashedPassword = await bcrypt.hash(plainPassword, 10);

  try {
    const query = `
      INSERT INTO users (id, name, username, email, password, role, shift_role, is_active)
      VALUES ($1, $2, $3, $4, $5, 'owner', 'Owner', TRUE)
      ON CONFLICT (email) DO NOTHING
      RETURNING id, name, email, role;
    `;
    const result = await pool.query(query, [
      id,
      name,
      username,
      email,
      hashedPassword,
    ]);

    if (result.rowCount > 0) {
      console.log('Akun Owner berhasil dibuat:', result.rows[0]);
      console.log(`Login menggunakan -> Email: ${email} | Password: ${plainPassword}`);
    } else {
      console.log('Akun Owner sudah ada di database.');
    }
  } catch (error) {
    console.error('Gagal membuat akun Owner:', error.message);
  } finally {
    await pool.end();
  }
}

seedOwner();