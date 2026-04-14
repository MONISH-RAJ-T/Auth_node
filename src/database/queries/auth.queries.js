const { getRedisClient } = require('../../services/redis.service');

const memoryStore = new Map();

function otpKey(email, purpose) {
  return `otp:${purpose}:${email.toLowerCase()}`;
}

function resetKey(email, challengeId) {
  return `reset:${email.toLowerCase()}:${challengeId}`;
}

async function getStoreValue(key) {
  const redis = await getRedisClient();
  if (redis) {
    const value = await redis.get(key);
    return value ? JSON.parse(value) : null;
  }

  return memoryStore.has(key) ? memoryStore.get(key) : null;
}

async function setStoreValue(key, value, ttlSeconds) {
  const redis = await getRedisClient();
  if (redis) {
    await redis.setEx(key, Math.max(1, ttlSeconds), JSON.stringify(value));
    return;
  }

  memoryStore.set(key, value);
  setTimeout(() => memoryStore.delete(key), ttlSeconds * 1000).unref();
}

async function deleteStoreValue(key) {
  const redis = await getRedisClient();
  if (redis) {
    await redis.del(key);
    return;
  }

  memoryStore.delete(key);
}

async function getOtpRecord(email, purpose) {
  const record = await getStoreValue(otpKey(email, purpose));
  if (!record) {
    return null;
  }

  if (Date.now() > record.expiresAt) {
    await deleteStoreValue(otpKey(email, purpose));
    return null;
  }

  return record;
}

async function saveOtpRecord({ email, purpose, otpHash, expiresAt, maxAttempts, maxResends }) {
  const existing = await getOtpRecord(email, purpose);
  const record = {
    email: email.toLowerCase(),
    purpose,
    otpHash,
    expiresAt,
    attempts: 0,
    maxAttempts,
    maxResends,
    resendCount: existing ? existing.resendCount + 1 : 1,
    lastSentAt: Date.now(),
    consumedAt: null
  };

  const ttlSeconds = Math.ceil((expiresAt - Date.now()) / 1000);
  await setStoreValue(otpKey(email, purpose), record, ttlSeconds);
  return record;
}

async function incrementOtpAttempt(email, purpose) {
  const record = await getOtpRecord(email, purpose);
  if (!record) {
    return null;
  }

  record.attempts += 1;
  const ttlSeconds = Math.ceil((record.expiresAt - Date.now()) / 1000);
  await setStoreValue(otpKey(email, purpose), record, ttlSeconds);
  return record;
}

async function consumeOtpRecord(email, purpose) {
  const record = await getOtpRecord(email, purpose);
  if (!record) {
    return null;
  }

  record.consumedAt = Date.now();
  const ttlSeconds = Math.ceil((record.expiresAt - Date.now()) / 1000);
  await setStoreValue(otpKey(email, purpose), record, ttlSeconds);
  return record;
}

async function invalidateOtpRecord(email, purpose) {
  await deleteStoreValue(otpKey(email, purpose));
}

async function saveResetChallenge({ email, challengeId, expiresAt }) {
  const payload = {
    email: email.toLowerCase(),
    challengeId,
    expiresAt,
    usedAt: null
  };

  const ttlSeconds = Math.ceil((expiresAt - Date.now()) / 1000);
  await setStoreValue(resetKey(email, challengeId), payload, ttlSeconds);
  return payload;
}

async function consumeResetChallenge({ email, challengeId }) {
  const key = resetKey(email, challengeId);
  const challenge = await getStoreValue(key);

  if (!challenge || challenge.usedAt || Date.now() > challenge.expiresAt) {
    return false;
  }

  challenge.usedAt = Date.now();
  const ttlSeconds = Math.ceil((challenge.expiresAt - Date.now()) / 1000);
  await setStoreValue(key, challenge, ttlSeconds);
  return true;
}

module.exports = {
  getOtpRecord,
  saveOtpRecord,
  incrementOtpAttempt,
  consumeOtpRecord,
  invalidateOtpRecord,
  saveResetChallenge,
  consumeResetChallenge
};