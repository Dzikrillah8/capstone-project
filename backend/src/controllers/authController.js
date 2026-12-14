const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const Joi = require('joi');
const pool = require('../config/db');
const { recordAuditLog } = require('../services/auditLogger');

const loginSchema = Joi.object({
  identifier: Joi.string().trim().required().messages({
    'string.empty': 'Email wajib diisi.',
    'any.required': 'Email wajib diisi.',
  }),
  password: Joi.string().required().messages({
    'string.empty': 'Kata sandi wajib diisi.',
    'any.required': 'Kata sandi wajib diisi.',
  }),
  role: Joi.string().valid('owner', 'staf').optional(),
});

const login = async (req, res) => {
  // validasi format input (joi)
  const { error, value } = loginSchema.validate(req.body);
  if (error) {
    return res.status(400).json({
      status: 'fail',
      errorCode: 'VALIDATION_ERROR',
      message: error.details[0].message,
    });
  }

  const { identifier, password, role } = value;

  try {
    const cleanInput = identifier.toLowerCase();
    const withAt = cleanInput.startsWith('@') ? cleanInput : `@${cleanInput}`;

    // cek akun di database
    const result = await pool.query(
      `SELECT id, name, username, email, password, role, shift_role, is_active
       FROM users
       WHERE LOWER(email) = $1 OR LOWER(username) = $1 OR LOWER(username) = $2
       LIMIT 1`,
      [cleanInput, withAt]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        status: 'fail',
        errorCode: 'USER_NOT_FOUND',
        message: 'Akun belum terdaftar. Periksa kembali email Anda atau hubungi Owner.',
      });
    }

    const user = result.rows[0];

    // cek status akun aktif / tidak
    if (!user.is_active) {
      return res.status(403).json({
        status: 'fail',
        errorCode: 'ACCOUNT_INACTIVE',
        message: 'Akun Anda sedang dinonaktifkan oleh Owner. Hubungi Owner untuk mengaktifkan kembali.',
      });
    }

    // cek kata sandi 
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        status: 'fail',
        errorCode: 'WRONG_PASSWORD',
        message: 'Kata sandi salah. Silakan periksa kembali kata sandi Anda.',
      });
    }

    // cek kecocokan tab role (owner & staf)
    if (role && user.role !== role) {
      const targetTab = user.role === 'owner' ? 'Owner' : 'Staf';

      // Password benar tetapi tab role tidak sesuai: tetap catat sebagai
      // percobaan login gagal untuk audit keamanan.
      await recordAuditLog({
        req,
        actor: { id: user?.id || null, name: identifier, role: user?.role || "unknown" },
        action: "LOGIN_FAILED",
        entityType: "AUTH",
        entityId: user?.id || identifier,
        description: `Percobaan login ditolak untuk akun "${identifier}": memilih tab ${targetTab}, padahal akun terdaftar sebagai ${user.role === 'owner' ? 'Owner' : 'Staf'}.`,
      });

      return res.status(403).json({
        status: 'fail',
        errorCode: 'ROLE_MISMATCH',
        message: `Akun ini terdaftar sebagai ${user.role === 'owner' ? 'Owner' : 'Staf'}. Silakan pindah ke tab "${targetTab}".`,
      });
    }

    // generate JWT Token 
    const accessToken = jwt.sign(
      { id: user.id, role: user.role, name: user.name },
      process.env.ACCESS_TOKEN_KEY,
      { expiresIn: Number(process.env.ACCESS_TOKEN_AGE) || 43200 }
    );

    // Ketika login berhasil:
    await recordAuditLog({
      req,
      actor: user,
      action: "LOGIN_SUCCESS",
      entityType: "AUTH",
      entityId: user.id,
      description: `${user.name} (${user.role}) berhasil login ke sistem.`,
    });

    return res.status(200).json({
      status: 'success',
      message: 'Login berhasil.',
      data: {
        accessToken,
        user: {
          id: user.id,
          name: user.name,
          username: user.username,
          email: user.email,
          role: user.role,
          shiftRole: user.shift_role,
        },
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({
      status: 'error',
      errorCode: 'SERVER_ERROR',
      message: 'Terjadi gangguan pada server. Coba beberapa saat lagi.',
    });
  }
};

module.exports = { login };