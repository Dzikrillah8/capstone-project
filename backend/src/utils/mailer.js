const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
    },
});

async function sendResetPasswordEmail({ to, name, resetUrl }) {
    const from = process.env.SMTP_FROM || `"Sun Orange Caravan" <${process.env.SMTP_USER}>`;

    await transporter.sendMail({
        from,
        to,
        subject: "Reset Kata Sandi Akun Owner — Sun Orange Caravan",
        html: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #0b1c30;">
            <h2 style="color: #f97316; margin-bottom: 8px;">Sun Orange Caravan</h2>
            <p>Halo, <strong>${name}</strong>,</p>
            <p>Kami menerima permintaan untuk mengatur ulang kata sandi akun <strong>Owner</strong> Anda. Klik tombol di bawah ini untuk membuat kata sandi baru (tautan berlaku selama <strong>15 menit</strong>):</p>
            <p style="margin: 24px 0;">
            <a href="${resetUrl}" style="background-color: #f97316; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">
                Atur Ulang Kata Sandi
            </a>
            </p>
            <p style="font-size: 12px; color: #584237;">Jika tombol tidak berfungsi, salin tautan berikut ke browser Anda:<br/>${resetUrl}</p>
            <p style="font-size: 12px; color: #584237;">Abaikan email ini jika Anda tidak merasa meminta reset kata sandi.</p>
        </div>
        `,
    });
}

module.exports = { sendResetPasswordEmail };