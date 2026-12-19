const bcrypt = require('bcrypt');
const crypto = require('crypto');
const Joi = require('joi');
const pool = require('../config/db');
const { recordAuditLog } = require('../services/auditLogger');
const { sendSecurityCredentialAlert } = require('../services/emailService');

// Wajib minimal 8 karakter, minimal 1 huruf dan 1 angka
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

const createEmployeeSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required().messages({
    'string.empty': 'Nama lengkap wajib diisi.',
  }),
  username: Joi.string().trim().min(3).max(100).required().messages({
    'string.empty': 'Username atau email wajib diisi.',
  }),
  role: Joi.string().trim().max(50).optional(),
  password: Joi.string()
    .min(8)
    .pattern(PASSWORD_REGEX)
    .required()
    .messages({
      'string.min': 'Kata sandi awal minimal 8 karakter.',
      'string.pattern.base':
        'Kata sandi awal harus kombinasi huruf dan angka (minimal 8 karakter).',
      'string.empty': 'Kata sandi awal wajib diisi.',
      'any.required': 'Kata sandi awal wajib diisi.',
    }),
});

const updatePasswordSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).optional().allow(''),
  email: Joi.string().email().trim().optional().allow(''),
  currentPassword: Joi.string().optional().allow(''),
  newPassword: Joi.string()
    .min(8)
    .pattern(PASSWORD_REGEX)
    .optional()
    .allow('')
    .messages({
      'string.min': 'Kata sandi baru minimal 8 karakter.',
      'string.pattern.base':
        'Kata sandi baru harus kombinasi huruf dan angka (minimal 8 karakter).',
    }),
});

const getAllEmployees = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, username, email, role, shift_role AS "shiftRole", is_active AS active, created_at
       FROM users
       WHERE role = 'staf'
       ORDER BY created_at DESC`
    );

    return res.status(200).json({
      status: 'success',
      data: { employees: result.rows },
    });
  } catch (error) {
    console.error('Get employees error:', error);
    return res
      .status(500)
      .json({ status: 'error', message: 'Gagal memuat daftar staf.' });
  }
};

const createEmployee = async (req, res) => {
  const { error, value } = createEmployeeSchema.validate(req.body);
  if (error) {
    return res.status(400).json({
      status: 'fail',
      message: error.details[0].message,
    });
  }

  const { name, username, role, password } = value;

  try {
    const id = `user-${crypto.randomUUID().slice(0, 12)}`;
    const cleanHandle = username.replace(/^@/, '').split('@')[0].toLowerCase();
    const formattedUsername = username.startsWith('@')
      ? username.toLowerCase()
      : `@${cleanHandle}`;
    const formattedEmail =
      username.includes('@') && !username.startsWith('@')
        ? username.toLowerCase()
        : `${cleanHandle}@sunorangecaravan.id`;

    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO users (id, name, username, email, password, role, shift_role, is_active)
       VALUES ($1, $2, $3, $4, $5, 'staf', $6, TRUE)
       RETURNING id, name, username, email, role, shift_role AS "shiftRole", is_active AS active`,
      [
        id,
        name,
        formattedUsername,
        formattedEmail,
        hashedPassword,
        role || 'Staf',
      ]
    );

    const newEmployee = result.rows[0];

    await recordAuditLog({
      req,
      action: 'CREATE_USER',
      entityType: 'USER',
      entityId: newEmployee.id,
      description: `${req.user.name} membuat akun staf baru "${newEmployee.name}" (${newEmployee.email}).`,
      newData: {
        id: newEmployee.id,
        name: newEmployee.name,
        username: newEmployee.username,
        email: newEmployee.email,
        shift_role: newEmployee.shiftRole,
        active: newEmployee.active,
        created_by: req.user.name,
        created_at: new Date().toISOString(),
      },
    });

    return res.status(201).json({
      status: 'success',
      message: 'Akun staf baru berhasil ditambahkan.',
      data: { employee: newEmployee },
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({
        status: 'fail',
        message: 'Username atau email sudah digunakan.',
      });
    }
    console.error('Create employee error:', err);
    return res
      .status(500)
      .json({ status: 'error', message: 'Gagal membuat akun staf.' });
  }
};

const updateUserPassword = async (req, res) => {
  const { id } = req.params;
  const { error, value } = updatePasswordSchema.validate(req.body);
  if (error) {
    return res.status(400).json({
      status: 'fail',
      message: error.details[0].message,
    });
  }

  const { name, email, currentPassword, newPassword } = value;

  if (req.user.role !== 'owner' && req.user.id !== id) {
    return res.status(403).json({
      status: 'fail',
      message: 'Anda hanya dapat mengubah profil atau kata sandi akun Anda sendiri.',
    });
  }

  try {
    const userRes = await pool.query(
      'SELECT id, name, email, password FROM users WHERE id = $1',
      [id]
    );
    if (userRes.rowCount === 0) {
      return res
        .status(404)
        .json({ status: 'fail', message: 'Akun tidak ditemukan.' });
    }

    const targetUser = userRes.rows[0];
    const updatedName = name?.trim() || targetUser.name;
    const updatedEmail = email?.trim().toLowerCase() || targetUser.email;

    const isNameChanged = updatedName !== targetUser.name;
    const isEmailChanged = updatedEmail !== targetUser.email;
    const isPasswordChanged = Boolean(newPassword && newPassword.length > 0);

    if (!isNameChanged && !isEmailChanged && !isPasswordChanged) {
      return res.status(400).json({
        status: 'fail',
        message: 'Tidak ada perubahan data yang dikirimkan.',
      });
    }

    // Wajib verifikasi kata sandi saat ini jika mengubah email atau password akun sendiri
    if (req.user.id === id && (isEmailChanged || isPasswordChanged)) {
      if (!currentPassword) {
        return res.status(400).json({
          status: 'fail',
          message:
            'Kata sandi saat ini wajib diisi untuk mengubah email atau kata sandi.',
        });
      }
      const validOld = await bcrypt.compare(
        currentPassword,
        targetUser.password
      );
      if (!validOld) {
        return res.status(400).json({
          status: 'fail',
          message: 'Kata sandi saat ini tidak sesuai.',
        });
      }
    }

    const finalPasswordHash = isPasswordChanged
      ? await bcrypt.hash(newPassword, 10)
      : targetUser.password;

    await pool.query(
      `UPDATE users
       SET name = $1, email = $2, password = $3, updated_at = CURRENT_TIMESTAMP
       WHERE id = $4`,
      [updatedName, updatedEmail, finalPasswordHash, id]
    );

    const changedParts = [];
    if (isNameChanged) changedParts.push('nama');
    if (isEmailChanged) changedParts.push('email');
    if (isPasswordChanged) changedParts.push('kata sandi');

    await recordAuditLog({
      req,
      action: 'UPDATE_USER',
      entityType: 'USER',
      entityId: targetUser.id,
      description: `${req.user.name} memperbarui ${changedParts.join(', ')} akun "${updatedName}".`,
      oldData: {
        name: targetUser.name,
        email: targetUser.email,
        ...(isPasswordChanged ? { password: '[REDACTED]' } : {}),
      },
      newData: {
        name: updatedName,
        email: updatedEmail,
        ...(isPasswordChanged ? { password: '[UPDATED]' } : {}),
        edited_by: req.user.name,
        edited_at: new Date().toISOString(),
      },
    });

    // Kirim notifikasi email keamanan hanya jika email atau kata sandi berubah
    let emailSent = false;
    if (isEmailChanged || isPasswordChanged) {
      const clientIp =
        String(req.headers['x-forwarded-for'] || req.ip || '-')
          .split(',')[0]
          .trim()
          .replace(/^::ffff:/i, '');

      emailSent = await sendSecurityCredentialAlert({
        name: updatedName,
        oldEmail: targetUser.email,
        newEmail: updatedEmail,
        ipAddress: clientIp === '::1' ? '127.0.0.1' : clientIp,
      });
    }

    return res.status(200).json({
      status: 'success',
      message: emailSent
        ? `Perubahan (${changedParts.join(', ')}) berhasil disimpan. Notifikasi keamanan dikirim ke ${updatedEmail}.`
        : `Perubahan (${changedParts.join(', ')}) berhasil disimpan.`,
      data: {
        name: updatedName,
        email: updatedEmail,
        emailSent,
      },
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({
        status: 'fail',
        message: 'Email baru sudah dipakai akun lain.',
      });
    }
    console.error('Update profile/password error:', err);
    return res
      .status(500)
      .json({ status: 'error', message: 'Gagal memperbarui profil & keamanan.' });
  }
};

const deleteEmployee = async (req, res) => {
  const { id } = req.params;
  const actorName = req.user?.name || 'Owner';

  try {
    const result = await pool.query(
      `DELETE FROM users WHERE id = $1 AND role = 'staf'
       RETURNING id, name, username, email, shift_role AS "shiftRole"`,
      [id]
    );

    if (result.rowCount === 0) {
      return res
        .status(404)
        .json({ status: 'fail', message: 'Akun staf tidak ditemukan.' });
    }

    const deletedUser = result.rows[0];

    try {
    await recordAuditLog({
      req,
      action: 'DELETE_USER',
      entityType: 'USER',
      entityId: deletedUser.id,
      description: `${req.user.name} menghapus akun staf "${deletedUser.name}" (${deletedUser.email}).`,
      oldData: {
        id: deletedUser.id,
        name: deletedUser.name,
        username: deletedUser.username,
        email: deletedUser.email,
        shift_role: deletedUser.shiftRole,
      },
      newData: {
        deleted_by: req.user.name,
        deleted_at: new Date().toISOString(),
      },
    });
    } catch (auditErr) {
      console.error('Audit log error on deleteEmployee:', auditErr);
    }

    return res.status(200).json({
      status: 'success',
      message: 'Akun staf berhasil dihapus.',
    });
  } catch (err) {
    console.error('Delete employee error:', err);

    if (err?.code === '22P02') {
      return res
        .status(400)
        .json({ status: 'fail', message: 'Format ID akun staf tidak valid.' });
    }

    if (err?.code === '23503') {
      return res.status(409).json({
        status: 'fail',
        message:
          'Akun staf tidak dapat dihapus karena masih terhubung dengan data operasional.',
      });
    }
    
    return res
      .status(500)
      .json({ status: 'error', message: 'Gagal menghapus akun staf.' });
  }
};

const updateEmployeeSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required().messages({
    'string.empty': 'Nama lengkap wajib diisi.',
  }),
  username: Joi.string().trim().min(3).max(100).required().messages({
    'string.empty': 'Username atau email wajib diisi.',
  }),
  role: Joi.string().trim().max(50).optional().default('Staf'),
  active: Joi.boolean().required(),
});

const updateEmployee = async (req, res) => {
  const { id } = req.params;
  const { error, value } = updateEmployeeSchema.validate(req.body);
  if (error) {
    return res.status(400).json({
      status: 'fail',
      message: error.details[0].message,
    });
  }

  const { name, username, role, active } = value;

  try {
    // Ambil data lama terlebih dahulu untuk perbandingan Audit Diff
    const oldRes = await pool.query(
      `SELECT id, name, username, email, shift_role AS "shiftRole", is_active AS active
       FROM users
       WHERE id = $1 AND role = 'staf'`,
      [id]
    );
    if (oldRes.rowCount === 0) {
      return res.status(404).json({
        status: 'fail',
        message: 'Akun staf tidak ditemukan.',
      });
    }
    const oldEmployee = oldRes.rows[0];

    const cleanHandle = username.replace(/^@/, '').split('@')[0].toLowerCase();
    const formattedUsername = username.startsWith('@')
      ? username.toLowerCase()
      : `@${cleanHandle}`;
    const formattedEmail =
      username.includes('@') && !username.startsWith('@')
        ? username.toLowerCase()
        : `${cleanHandle}@sunorangecaravan.id`;

    const result = await pool.query(
      `UPDATE users
       SET name = $1,
           username = $2,
           email = $3,
           shift_role = $4,
           is_active = $5,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $6 AND role = 'staf'
       RETURNING id, name, username, email, role, shift_role AS "shiftRole", is_active AS active`,
      [name, formattedUsername, formattedEmail, role || 'Staf', active, id]
    );

    const updatedEmployee = result.rows[0];

    await recordAuditLog({
      req,
      action: 'UPDATE_USER',
      entityType: 'USER',
      entityId: updatedEmployee.id,
      description: `${req.user.name} mengubah data akun staf "${updatedEmployee.name}" (status: ${
        updatedEmployee.active ? 'Aktif' : 'Nonaktif'
      }).`,
      oldData: {
        name: oldEmployee.name,
        username: oldEmployee.username,
        email: oldEmployee.email,
        shift_role: oldEmployee.shiftRole,
        active: oldEmployee.active,
      },
      newData: {
        name: updatedEmployee.name,
        username: updatedEmployee.username,
        email: updatedEmployee.email,
        shift_role: updatedEmployee.shiftRole,
        active: updatedEmployee.active,
        edited_by: req.user.name,
        edited_at: new Date().toISOString(),
      },
    });

    return res.status(200).json({
      status: 'success',
      message: 'Data akun staf berhasil diperbarui.',
      data: { employee: updatedEmployee },
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({
        status: 'fail',
        message: 'Username atau email sudah digunakan oleh akun lain.',
      });
    }
    console.error('Update employee error:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Gagal memperbarui data akun staf.',
    });
  }
};

module.exports = {
  getAllEmployees,
  createEmployee,
  updateUserPassword,
  deleteEmployee,
  updateEmployee,
};