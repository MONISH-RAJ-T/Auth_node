const crypto = require('crypto');

function generateOtp(length = 6) {
  const min = Math.pow(10, length - 1);
  const max = Math.pow(10, length);
  return String(crypto.randomInt(min, max));
}

function maskEmail(email) {
  const [localPart, domain] = email.split('@');
  if (!localPart || !domain) {
    return email;
  }

  const visible = localPart.slice(0, 2);
  const hidden = '*'.repeat(Math.max(localPart.length - 2, 1));
  return `${visible}${hidden}@${domain}`;
}

module.exports = {
  generateOtp,
  maskEmail
};