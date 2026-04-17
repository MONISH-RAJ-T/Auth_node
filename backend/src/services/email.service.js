const nodemailer = require('nodemailer');
const config = require('../config');
const logger = require('../utils/logger');

const transporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: config.smtp.secure,
  auth: {
    user: config.smtp.user,
    pass: config.smtp.pass
  }
});

async function sendEmail({ to, subject, html, text }) {
  const fromHeader = config.smtp.fromName
    ? `${config.smtp.fromName} <${config.smtp.from}>`
    : config.smtp.from;

  const info = await transporter.sendMail({
    from: fromHeader,
    to,
    subject,
    text,
    html
  });

  logger.info('Email dispatched', { to, messageId: info.messageId });
}

async function sendOtpEmail({ email, otp, purpose, ttlSeconds }) {
  const purposeLabel = purpose === 'signup_verification' ? 'signup verification' : 'password reset';
  const subject = `Your OTP for ${purposeLabel}`;
  const text = `Your OTP is ${otp}. It expires in ${Math.ceil(ttlSeconds / 60)} minutes.`;
  const html = `<p>Your OTP is <strong>${otp}</strong>.</p><p>It expires in ${Math.ceil(ttlSeconds / 60)} minutes.</p>`;

  await sendEmail({ to: email, subject, text, html });
}

async function sendAdminOnboardingEmail({ email, fullName }) {
  const subject = 'Admin account created';
  const text = `Hello ${fullName}, your admin account has been created. Please login and change your password if needed.`;
  const html = `<p>Hello ${fullName},</p><p>Your admin account has been created. Please login and change your password if needed.</p>`;

  await sendEmail({ to: email, subject, text, html });
}

module.exports = {
  sendEmail,
  sendOtpEmail,
  sendAdminOnboardingEmail
};