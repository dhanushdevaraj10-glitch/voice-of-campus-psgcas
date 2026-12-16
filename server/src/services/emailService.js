const nodemailer = require('nodemailer');
const env = require('../config/env');

let transporter = null;

function isEmailConfigured() {
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
}

function getTransporter() {
  if (!isEmailConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.pass,
      },
    });
  }
  return transporter;
}

async function sendNotificationEmail({ to, subject, text, html }) {
  if (!to || !isEmailConfigured()) {
    return { sent: false, configured: isEmailConfigured() };
  }
  try {
    const client = getTransporter();
    await client.sendMail({
      from: env.smtp.from,
      to,
      subject,
      text,
      html,
    });
    return { sent: true, configured: true };
  } catch (err) {
    console.error('[EmailService] Failed to send email:', err.message);
    return { sent: false, configured: true, error: err.message };
  }
}

module.exports = {
  isEmailConfigured,
  sendNotificationEmail,
};
