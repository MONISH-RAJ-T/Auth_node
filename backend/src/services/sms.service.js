const logger = require('../utils/logger');

async function sendSmsOtp() {
  logger.warn('SMS OTP service is not configured in this implementation.');
  return { delivered: false };
}

module.exports = {
  sendSmsOtp
};