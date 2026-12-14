const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT) || 465,
  secure: true,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

/**
 * Mengirim notifikasi keamanan ketika email atau kata sandi akun diperbarui.
 */
async function sendSecurityCredentialAlert({
  name,
  oldEmail,
  newEmail,
  ipAddress = "-",
  changedAt = new Date(),
}) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.warn("SMTP belum dikonfigurasi di .env, email notifikasi dilewati.");
    return false;
  }

  const formattedTime = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "full",
    timeStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(changedAt);

  const recipients =
    oldEmail && newEmail && oldEmail !== newEmail
      ? [oldEmail, newEmail] // Kirim ke email lama (peringatan pengambilalihan) & email baru (konfirmasi)
      : [newEmail || oldEmail];

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #fed7aa; border-radius: 12px; overflow: hidden;">
      <div style="background: #f97316; color: #ffffff; padding: 16px 24px;">
        <h2 style="margin: 0; font-size: 18px;">Sun Orange Caravan — Peringatan Keamanan Akun</h2>
      </div>
      <div style="padding: 24px; color: #0b1c30; font-size: 14px; line-height: 1.6;">
        <p>Halo <strong>${name}</strong>,</p>
        <p>Kami memberitahukan bahwa <strong>email dan/atau kata sandi</strong> akun Anda pada sistem POS <strong>Sun Orange Caravan</strong> baru saja diperbarui.</p>
        <table style="width: 100%; background: #fff8f3; border-radius: 8px; padding: 12px; margin: 16px 0; font-size: 13px;">
          <tr>
            <td style="padding: 4px 8px; color: #584237;"><strong>Waktu Perubahan</strong></td>
            <td style="padding: 4px 8px;">${formattedTime} WIB</td>
          </tr>
          <tr>
            <td style="padding: 4px 8px; color: #584237;"><strong>Email Sebelumnya</strong></td>
            <td style="padding: 4px 8px;">${oldEmail}</td>
          </tr>
          <tr>
            <td style="padding: 4px 8px; color: #584237;"><strong>Email Saat Ini</strong></td>
            <td style="padding: 4px 8px;">${newEmail}</td>
          </tr>
          <tr>
            <td style="padding: 4px 8px; color: #584237;"><strong>Alamat IP</strong></td>
            <td style="padding: 4px 8px;">${ipAddress}</td>
          </tr>
        </table>
        <p style="color: #93000a; font-size: 13px;">
          Jika Anda <strong>tidak merasa</strong> melakukan perubahan ini, segera hubungi Administrator atau periksa Log Audit sistem.
        </p>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"Sun Orange Caravan Security" <${process.env.SMTP_USER}>`,
      to: recipients.join(", "),
      subject: "[Peringatan Keamanan] Email / Kata Sandi Akun Diperbarui",
      html: htmlContent,
    });
    return true;
  } catch (err) {
    console.error("Gagal mengirim email notifikasi keamanan:", err.message);
    return false;
  }
}

module.exports = { sendSecurityCredentialAlert };