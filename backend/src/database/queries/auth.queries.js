const { getRedisClient } = require('../../services/redis.service');

const memoryStore = new Map();

function setMemoryValue(key, value, ttlSeconds) {
  memoryStore.set(key, value);
  setTimeout(() => memoryStore.delete(key), Math.max(1, ttlSeconds) * 1000).unref();
}

async function getStoreValue(key) {
  const redis = await getRedisClient();
  if (redis) {
    return redis.get(key);
  }

  return memoryStore.has(key) ? String(memoryStore.get(key)) : null;
}

async function setStoreValue(key, value, ttlSeconds) {
  const redis = await getRedisClient();
  if (redis) {
    await redis.setEx(key, Math.max(1, ttlSeconds), String(value));
    return;
  }

  setMemoryValue(key, value, ttlSeconds);
}

async function deleteStoreValue(key) {
  const redis = await getRedisClient();
  if (redis) {
    await redis.del(key);
    return;
  }

  memoryStore.delete(key);
}

async function incrementStoreValue(key, ttlSeconds) {
  const redis = await getRedisClient();
  if (redis) {
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, Math.max(1, ttlSeconds));
    }

    return count;
  }

  const current = Number(memoryStore.get(key) || 0) + 1;
  setMemoryValue(key, current, ttlSeconds);
  return current;
}

function otpKey(type, email) {
  return `otp:${type}:${String(email).toLowerCase()}`;
}

function otpAttemptKey(email) {
  return `otp:attempts:${String(email).toLowerCase()}`;
}

function otpResendKey(email) {
  return `otp:resend:${String(email).toLowerCase()}`;
}

function refreshKey(userId) {
  return `refresh:${userId}`;
}

function blacklistKey(accessToken) {
  return `blacklist:${accessToken}`;
}

function passwordResetKey(resetToken) {
  return `pwd:reset:${resetToken}`;
}

function loginAttemptsKey(ip, email) {
  return `login:attempts:${ip}:${email.toLowerCase()}`;
}

async function saveOtp({ email, type, otpHash, ttlSeconds }) {
  await setStoreValue(otpKey(type, email), otpHash, ttlSeconds);
}

async function getOtpHash({ email, type }) {
  return getStoreValue(otpKey(type, email));
}

async function deleteOtp({ email, type }) {
  await deleteStoreValue(otpKey(type, email));
}

async function incrementOtpAttempts(email) {
  return incrementStoreValue(otpAttemptKey(email), 15 * 60);
}

async function clearOtpAttempts(email) {
  await deleteStoreValue(otpAttemptKey(email));
}

async function incrementOtpResendCount(email) {
  return incrementStoreValue(otpResendKey(email), 15 * 60);
}

async function saveRefreshTokenHash({ userId, refreshTokenHash, ttlSeconds }) {
  await setStoreValue(refreshKey(userId), refreshTokenHash, ttlSeconds);
}

async function getRefreshTokenHash(userId) {
  return getStoreValue(refreshKey(userId));
}

async function deleteRefreshToken(userId) {
  await deleteStoreValue(refreshKey(userId));
}

async function blacklistAccessToken({ accessToken, ttlSeconds }) {
  await setStoreValue(blacklistKey(accessToken), '1', ttlSeconds);
}

async function isAccessTokenBlacklisted(accessToken) {
  const value = await getStoreValue(blacklistKey(accessToken));
  return value === '1';
}

async function savePasswordResetToken({ resetToken, userId, ttlSeconds }) {
  await setStoreValue(passwordResetKey(resetToken), userId, ttlSeconds);
}

async function getPasswordResetUserId(resetToken) {
  return getStoreValue(passwordResetKey(resetToken));
}

async function deletePasswordResetToken(resetToken) {
  await deleteStoreValue(passwordResetKey(resetToken));
}

async function getLoginAttempts({ ip, email }) {
  const value = await getStoreValue(loginAttemptsKey(ip, email));
  return Number(value || 0);
}

async function incrementLoginAttempts({ ip, email }) {
  return incrementStoreValue(loginAttemptsKey(ip, email), 15 * 60);
}

async function clearLoginAttempts({ ip, email }) {
  await deleteStoreValue(loginAttemptsKey(ip, email));
}

module.exports = {
  saveOtp,
  getOtpHash,
  deleteOtp,
  incrementOtpAttempts,
  clearOtpAttempts,
  incrementOtpResendCount,
  saveRefreshTokenHash,
  getRefreshTokenHash,
  deleteRefreshToken,
  blacklistAccessToken,
  isAccessTokenBlacklisted,
  savePasswordResetToken,
  getPasswordResetUserId,
  deletePasswordResetToken,
  getLoginAttempts,
  incrementLoginAttempts,
  clearLoginAttempts
};
