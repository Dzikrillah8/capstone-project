const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const Joi = require('joi');
const pool = require('../config/db');
const { recordAuditLog } = require('../services/auditLogger');
const crypto = require("crypto");
const { sendResetPasswordEmail } = require("../utils/mailer");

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
      await recordAuditLog({
        req,
        actor: user,
        action: 'LOGIN_FAILED',
        entityType: 'AUTH',
        entityId: user.id,
        description: `${user.name} (${user.role}) gagal login karena status akun nonaktif.`,
      });
    
      return res.status(403).json({
        status: 'fail',
        errorCode: 'ACCOUNT_INACTIVE',
        message: 'Akun Anda sedang dinonaktifkan oleh Owner. Hubungi Owner untuk mengaktifkan kembali.',
      });
    }

    // cek kata sandi 
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      await recordAuditLog({
        req,
        actor: user,
        action: 'LOGIN_FAILED',
        entityType: 'AUTH',
        entityId: user.id,
        description: `Percobaan login gagal untuk ${user.name} (${user.role}): kata sandi salah.`,
      });

      return res.status(401).json({
        status: 'fail',
        errorCode: 'WRONG_PASSWORD',
        message: 'Kata sandi salah. Silakan periksa kembali kata sandi Anda.',
      });
    }

    // cek kecocokan tab role (owner & staf)
    if (role && user.role !== role) {
      const chosenTab = role === 'owner' ? 'Owner' : 'Staf';
      const targetTab = user.role === 'owner' ? 'Owner' : 'Staf';

      // Password benar tetapi tab role tidak sesuai: tetap catat sebagai
      // percobaan login gagal untuk audit keamanan.
      await recordAuditLog({
        req,
        actor: user,
        action: 'LOGIN_FAILED',
        entityType: 'AUTH',
        entityId: user.id,
        description: `Percobaan login ditolak untuk ${user.name}: memilih tab ${chosenTab}, padahal akun terdaftar sebagai ${targetTab}.`,
      });

      return res.status(403).json({
        status: 'fail',
        errorCode: 'ROLE_MISMATCH',
        message: `Akun ini terdaftar sebagai ${targetTab}. Silakan pindah ke tab "${targetTab}".`,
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

const forgotPassword = async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!email) {
    return res.status(400).json({
      status: "fail",
      message: "Email Owner wajib diisi.",
    });
  }

  try {
    const result = await pool.query(
      `SELECT id, name, email, role, is_active
       FROM users
       WHERE LOWER(email) = $1 AND role = 'owner'
       LIMIT 1`,
      [email]
    );

    // cek jika email tidak ditemukan atau bukan owner
    if (result.rowCount === 0) {
      return res.status(404).json({
        status: "fail",
        message: "Email tidak terdaftar sebagai akun Owner.",
      });
    }

    const owner = result.rows[0];

    // Cek jika akun Owner dinonaktifkan
    if (!owner.is_active) {
      return res.status(403).json({
        status: "fail",
        message: "Akun Owner ini sedang dinonaktifkan.",
      });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const hashedToken = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 menit

    await pool.query(
      `UPDATE users
       SET reset_password_token = $1, reset_password_expires = $2
       WHERE id = $3`,
      [hashedToken, expiresAt, owner.id]
    );

    const frontendUrl = process.env.FRONTEND_URL || req.headers.origin || `${req.protocol}://${req.get("host")}`;
    const resetUrl = `${frontendUrl}/reset-password?token=${rawToken}`;

    await sendResetPasswordEmail({
      to: owner.email,
      name: owner.name,
      resetUrl,
    });

    await recordAuditLog({
      req,
      actor: owner,
      action: "UPDATE_USER",
      entityType: "AUTH",
      entityId: owner.id,
      description: `${owner.name} meminta tautan reset kata sandi Owner melalui email (${owner.email}).`,
    });

    return res.status(200).json({
      status: "success",
      message:
        `Tautan reset kata sandi telah dikirim ke ${owner.email}. Silakan periksa kotak masuk atau folder spam Anda.`,
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return res.status(500).json({
      status: "error",
      message: "Gagal mengirim email reset kata sandi. Periksa konfigurasi SMTP server.",
    });
  }
};

const resetPassword = async (req, res) => {
  const { token, newPassword } = req.body || {};
  const passwordStr = String(newPassword || "");
  const isStrongPassword = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(passwordStr);
  if (!token || !isStrongPassword) {
    return res.status(400).json({
      status: "fail",
      message: "Token tidak valid atau kata sandi baru minimal 6 karakter.",
    });
  }

  try {
    const hashedToken = crypto
      .createHash("sha256")
      .update(String(token))
      .digest("hex");

    const result = await pool.query(
      `SELECT id, name, role
       FROM users
       WHERE reset_password_token = $1
         AND reset_password_expires > NOW()
         AND role = 'owner'
       LIMIT 1`,
      [hashedToken]
    );

    if (result.rowCount === 0) {
      return res.status(400).json({
        status: "fail",
        message: "Tautan reset kata sandi tidak valid atau sudah kedaluwarsa.",
      });
    }

    const owner = result.rows[0];
    const hashedPassword = await bcrypt.hash(String(newPassword), 10);

    await pool.query(
      `UPDATE users
        SET password = $1,
          reset_password_token = NULL,
          reset_password_expires = NULL
        WHERE id = $2`,
      [hashedPassword, owner.id]
    );

    await recordAuditLog({
      req,
      actor: owner,
      action: "UPDATE_USER",
      entityType: "AUTH",
      entityId: owner.id,
      description: `${owner.name} berhasil mengatur ulang kata sandi Owner melalui tautan email.`,
    });

    return res.status(200).json({
      status: "success",
      message: "Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru.",
    });
  } catch (err) {
    console.error("Reset password error:", err);
    return res.status(500).json({
      status: "error",
      message: "Terjadi gangguan saat memperbarui kata sandi.",
    });
  }
};

module.exports = { login, forgotPassword, resetPassword };