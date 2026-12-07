const bcrypt = require('bcrypt');
const crypto = require('crypto');
const Joi = require('joi');
const pool = require('../config/db');

const createEmployeeSchema = Joi.object({
    name: Joi.string().trim().min(2).max(100).required().messages({
        'string.empty': 'Nama lengkap wajib diisi.',
    }),
    username: Joi.string().trim().min(3).max(100).required().messages({
        'string.empty': 'Username atau email wajib diisi.',
    }),
    role: Joi.string().trim().max(50).optional(),
    password: Joi.string().min(8).required().messages({
        'string.min': 'Kata sandi awal minimal 8 karakter.',
        'string.empty': 'Kata sandi awal wajib diisi.',
    }),
    });

    const updatePasswordSchema = Joi.object({
    email: Joi.string().email().trim().optional().allow(''),
    currentPassword: Joi.string().optional().allow(''),
    newPassword: Joi.string().min(8).required().messages({
        'string.min': 'Kata sandi baru minimal 8 karakter.',
        'string.empty': 'Kata sandi baru wajib diisi.',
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
        return res.status(500).json({ status: 'error', message: 'Gagal memuat daftar staf.' });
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
        [id, name, formattedUsername, formattedEmail, hashedPassword, role || 'Kasir & Shift Lead']
        );

        return res.status(201).json({
        status: 'success',
        message: 'Akun staf baru berhasil ditambahkan.',
        data: { employee: result.rows[0] },
        });
    } catch (err) {
        if (err.code === '23505') {
        return res.status(409).json({
            status: 'fail',
            message: 'Username atau email sudah digunakan.',
        });
        }
        console.error('Create employee error:', err);
        return res.status(500).json({ status: 'error', message: 'Gagal membuat akun staf.' });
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

    const { email, currentPassword, newPassword } = value;

    if (req.user.role !== 'owner' && req.user.id !== id) {
        return res.status(403).json({
        status: 'fail',
        message: 'Anda hanya dapat mengubah kata sandi akun Anda sendiri.',
        });
    }

    try {
        const userRes = await pool.query('SELECT id, email, password FROM users WHERE id = $1', [id]);
        if (userRes.rowCount === 0) {
        return res.status(404).json({ status: 'fail', message: 'Akun tidak ditemukan.' });
        }

        const targetUser = userRes.rows[0];

        // Wajib verifikasi kata sandi lama jika mengubah akun sendiri
        if (req.user.id === id) {
        const validOld = await bcrypt.compare(currentPassword || '', targetUser.password);
        if (!validOld) {
            return res.status(401).json({
            status: 'fail',
            message: 'Kata sandi saat ini tidak sesuai.',
            });
        }
    }

    const hashedNew = await bcrypt.hash(newPassword, 10);
    const updatedEmail = email || targetUser.email;

    await pool.query(
        `UPDATE users
        SET email = $1, password = $2, updated_at = CURRENT_TIMESTAMP
        WHERE id = $3`,
        [updatedEmail, hashedNew, id]
    );

    return res.status(200).json({
        status: 'success',
        message: 'Kata sandi dan email berhasil diperbarui.',
        data: { email: updatedEmail },
    });
    } catch (err) {
        if (err.code === '23505') {
        return res.status(409).json({ status: 'fail', message: 'Email baru sudah dipakai akun lain.' });
    }
    console.error('Update password error:', err);
    return res.status(500).json({ status: 'error', message: 'Gagal memperbarui kata sandi.' });
}
};

const deleteEmployee = async (req, res) => {
    const { id } = req.params;
    try {
        const result = await pool.query(
        `DELETE FROM users WHERE id = $1 AND role = 'staf' RETURNING id`,
        [id]
        );
        if (result.rowCount === 0) {
        return res.status(404).json({ status: 'fail', message: 'Akun staf tidak ditemukan.' });
        }
        return res.status(200).json({
        status: 'success',
        message: 'Akun staf berhasil dihapus.',
        });
    } catch (err) {
        console.error('Delete employee error:', err);
        return res.status(500).json({ status: 'error', message: 'Gagal menghapus akun staf.' });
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

        if (result.rowCount === 0) {
        return res.status(404).json({
            status: 'fail',
            message: 'Akun staf tidak ditemukan.',
        });
        }

        return res.status(200).json({
        status: 'success',
        message: 'Data akun staf berhasil diperbarui.',
        data: { employee: result.rows[0] },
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