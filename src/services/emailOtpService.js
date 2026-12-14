const crypto = require('crypto');
const nodemailer = require('nodemailer');
const ApiError = require('../utils/apiError');
const env = require('../config/env');

let transporter;

function createEmailOtp() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

async function deliverEmailOtp(email, code, expiresAt) {
  const smtpSettings = [env.SMTP_HOST, env.SMTP_USER, env.SMTP_PASS, env.EMAIL_FROM];
  if (smtpSettings.some((value) => !value)) {
    if (smtpSettings.some(Boolean)) throw new ApiError(503, 'SMTP email delivery configuration is incomplete', 'SERVICE_UNAVAILABLE');
    throw new ApiError(503, 'Email delivery is not configured; configure SMTP before requesting an email code', 'EMAIL_DELIVERY_NOT_CONFIGURED');
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE === 'true',
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000
    });
  }
  const minutes = Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 60_000));
  try {
    await transporter.sendMail({
      from: env.EMAIL_FROM,
      to: email,
      subject: 'Verify your email address | FixingMitra',
      text: `Hello,\n\nUse this one-time password (OTP) to verify your email address with FixingMitra:\n\n${code}\n\nThis OTP is valid for ${minutes} minutes. For your security, do not share it with anyone. If you did not request email verification, please ignore this email.\n\nThank you,\nFixingMitra`,
      html: `<div style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.6;max-width:560px;margin:0 auto"><h2 style="color:#1d4ed8">Verify your email address</h2><p>Hello,</p><p>Use this one-time password (OTP) to verify your email address with FixingMitra:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#111827;padding:12px 16px;background:#f3f4f6;display:inline-block;border-radius:8px">${code}</p><p>This OTP is valid for <strong>${minutes} minutes</strong>. For your security, do not share it with anyone.</p><p>If you did not request email verification, please ignore this email.</p><p>Thank you,<br>FixingMitra</p></div>`
    });
  } catch (error) {
    console.error('Customer email OTP delivery failed', { code: error.code, command: error.command, responseCode: error.responseCode });
    throw new ApiError(503, 'SMTP email delivery failed; please try again later', 'EMAIL_DELIVERY_FAILED');
  }
}

module.exports = { createEmailOtp, deliverEmailOtp };
