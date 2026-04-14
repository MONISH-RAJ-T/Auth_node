const crypto = require('crypto');

function hashValue(value) {
  const pepper = process.env.HASH_PEPPER || '';
  return crypto.createHash('sha256').update(`${value}:${pepper}`).digest('hex');
}

function compareHash(plainValue, hashedValue) {
  const computed = hashValue(plainValue);
  const left = Buffer.from(computed);
  const right = Buffer.from(String(hashedValue || ''));

  if (left.length !== right.length) {
    return false;
  }

  return crypto.timingSafeEqual(left, right);
}

module.exports = {
  hashValue,
  compareHash
};