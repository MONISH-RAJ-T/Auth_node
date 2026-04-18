const crypto = require('node:crypto');
const config = require('../../config');
const { supabase, supabaseAdmin } = require('../../config/supabase.config');
const { signAccessToken, signRefreshToken, verifyRefreshToken } = require('../../config/jwt.config');
const {
  getUserByEmail,
  getUserById,
  getUserByUsername,
  createAuthProfile,
  updateUserById
} = require('../../database/queries/user.queries');
const {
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
  savePasswordResetToken,
  getPasswordResetUserId,
  deletePasswordResetToken,
  getLoginAttempts,
  incrementLoginAttempts,
  clearLoginAttempts
} = require('../../database/queries/auth.queries');
const { sendOtpEmail } = require('../../services/email.service');
const { generateOtp } = require('../../utils/otp.util');
const { hashValue, compareHash } = require('../../utils/hash.util');
const { ApiError } = require('../../middleware/error.middleware');
const logger = require('../../utils/logger');
const { OTP_TYPES, USER_STATUS } = require('./auth.constants');

function parseDurationToSeconds(duration) {
  const normalized = String(duration).trim();
  const match = /^(\d+)([smhd])$/i.exec(normalized);
  if (!match) {
    const asNumber = Number(normalized);
    return Number.isFinite(asNumber) ? asNumber : 600;
  }

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();

  if (unit === 's') return value;
  if (unit === 'm') return value * 60;
  if (unit === 'h') return value * 3600;
  if (unit === 'd') return value * 86400;
  return 600;
}

function getUserStatus(user) {
  if (user?.status) {
    return user.status;
  }

  return user?.is_active ? USER_STATUS.ACTIVE : USER_STATUS.UNVERIFIED;
}

function mapUserForResponse(user) {
  return {
    id: user.id,
    username: user.username || user.full_name,
    email: user.email
  };
}

function issueAccessToken(user) {
  return signAccessToken({
    sub: user.id,
    email: user.email,
    username: user.username || user.full_name
  });
}

function issueRefreshToken(user) {
  return signRefreshToken({
    sub: user.id,
    email: user.email,
    username: user.username || user.full_name
  });
}

function decodeJwtExp(accessToken) {
  try {
    const parts = accessToken.split('.');
    if (parts.length < 2) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
    return decoded.exp || null;
  } catch (error) {
    logger.debug('Unable to decode access token exp', { error: error.message });
    return null;
  }
}

async function getAuthPasswordHistory(userId) {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error) {
    logger.warn('Failed to read auth user metadata for password history', {
      userId,
      error: error.message
    });
    return [];
  }

  const history = data?.user?.user_metadata?.password_history;
  return Array.isArray(history) ? history.filter((item) => typeof item === 'string' && item.length > 0) : [];
}

async function setAuthPasswordHistory(userId, nextHistory) {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error) {
    logger.warn('Failed to read auth user metadata before password history update', {
      userId,
      error: error.message
    });
    return;
  }

  const existingMetadata = data?.user?.user_metadata || {};
  const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    user_metadata: {
      ...existingMetadata,
      password_history: nextHistory
    }
  });

  if (updateError) {
    logger.warn('Failed to persist password history metadata', {
      userId,
      error: updateError.message
    });
  }
}

async function createAuthUser({ email, password, username, phoneNumber }) {
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: email.toLowerCase(),
    password,
    email_confirm: true,
    user_metadata: {
      username,
      phone_number: phoneNumber
    }
  });

  if (error) {
    if (String(error.message).toLowerCase().includes('already')) {
      throw new ApiError(409, 'Email already exists');
    }

    throw new ApiError(500, error.message || 'Failed to create auth user');
  }

  return data.user;
}

async function sendOtpByType({ email, type }) {
  const otp = generateOtp(6);
  const purpose = type === OTP_TYPES.REGISTER ? 'signup_verification' : 'forgot_password';

  await saveOtp({
    email,
    type,
    otpHash: hashValue(otp),
    ttlSeconds: 5 * 60
  });

  await sendOtpEmail({
    email,
    otp,
    purpose,
    ttlSeconds: 5 * 60
  });
}

async function register({ username, email, phoneNumber, password, confirmPassword }) {
  if (password !== confirmPassword) {
    throw new ApiError(400, 'Password and confirmPassword must match');
  }

  const existingByEmail = await getUserByEmail(email);
  if (existingByEmail) {
    throw new ApiError(409, 'Email already exists');
  }

  const existingByUsername = await getUserByUsername(username);
  if (existingByUsername) {
    throw new ApiError(409, 'Username already exists');
  }

  const authUser = await createAuthUser({ email, password, username, phoneNumber });

  await createAuthProfile({
    id: authUser.id,
    email,
    username,
    phoneNumber,
    status: USER_STATUS.UNVERIFIED
  });

  await sendOtpByType({
    email,
    type: OTP_TYPES.REGISTER
  });

  return { sent: true };
}

async function verifyOtp({ email, otp }) {
  const user = await getUserByEmail(email);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const otpHash = await getOtpHash({ email, type: OTP_TYPES.REGISTER });
  if (!otpHash) {
    throw new ApiError(410, 'OTP is invalid or expired');
  }

  if (!compareHash(otp, otpHash)) {
    const attempts = await incrementOtpAttempts(email);
    if (attempts >= 5) {
      await deleteOtp({ email, type: OTP_TYPES.REGISTER });
      await clearOtpAttempts(email);
      throw new ApiError(429, 'Maximum OTP attempts exceeded. Request a new OTP.');
    }

    throw new ApiError(401, 'Invalid OTP');
  }

  await updateUserById(user.id, {
    status: USER_STATUS.ACTIVE,
    is_active: true
  });

  await deleteOtp({ email, type: OTP_TYPES.REGISTER });
  await clearOtpAttempts(email);
}

async function resendOtp({ email, type }) {
  const user = await getUserByEmail(email);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const resendCount = await incrementOtpResendCount(email);
  if (resendCount > 3) {
    throw new ApiError(429, 'Maximum resend attempts exceeded. Please wait 15 minutes.');
  }

  if (type === OTP_TYPES.REGISTER && getUserStatus(user) === USER_STATUS.ACTIVE) {
    throw new ApiError(409, 'Email is already verified');
  }

  await sendOtpByType({
    email: user.email,
    type
  });
}

async function login({ email, password, ip }) {
  const attempts = await getLoginAttempts({ ip, email });
  if (attempts >= 5) {
    throw new ApiError(429, 'Too many failed login attempts. Try again after 15 minutes.');
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: email.toLowerCase(),
    password
  });

  if (error) {
    await incrementLoginAttempts({ ip, email });
    throw new ApiError(401, 'Invalid credentials');
  }

  const user = await getUserByEmail(email);
  if (!user) {
    throw new ApiError(404, 'User profile not found');
  }

  if (getUserStatus(user) !== USER_STATUS.ACTIVE) {
    throw new ApiError(403, 'Account not active');
  }

  await clearLoginAttempts({ ip, email });

  const accessToken = issueAccessToken(user);
  const refreshToken = issueRefreshToken(user);

  await saveRefreshTokenHash({
    userId: user.id,
    refreshTokenHash: hashValue(refreshToken),
    ttlSeconds: parseDurationToSeconds(config.jwt.refreshExpiresIn)
  });

  return {
    accessToken,
    refreshToken,
    user: mapUserForResponse(user)
  };
}

async function refreshToken({ refreshToken }) {
  if (!refreshToken) {
    throw new ApiError(401, 'Refresh token is required');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (error) {
    logger.debug('Refresh token verification failed', { error: error.message });
    throw new ApiError(401, 'Invalid or expired refresh token');
  }

  const userId = decoded.sub;
  const user = await getUserById(userId);
  if (!user) {
    throw new ApiError(401, 'Invalid refresh session');
  }

  const storedHash = await getRefreshTokenHash(userId);
  if (!storedHash || !compareHash(refreshToken, storedHash)) {
    throw new ApiError(401, 'Refresh token revoked or invalid');
  }

  const newAccessToken = issueAccessToken(user);
  const newRefreshToken = issueRefreshToken(user);

  await saveRefreshTokenHash({
    userId,
    refreshTokenHash: hashValue(newRefreshToken),
    ttlSeconds: parseDurationToSeconds(config.jwt.refreshExpiresIn)
  });

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken
  };
}

async function logout({ userId, refreshToken, accessToken }) {
  if (accessToken) {
    const exp = decodeJwtExp(accessToken);
    if (exp) {
      const ttlSeconds = Math.max(1, exp - Math.floor(Date.now() / 1000));
      await blacklistAccessToken({ accessToken, ttlSeconds });
    }
  }

  if (refreshToken) {
    try {
      const decoded = verifyRefreshToken(refreshToken);
      await deleteRefreshToken(decoded.sub);
    } catch (error) {
      logger.debug('Refresh token decode failed during logout; fallback to auth user id', {
        error: error.message
      });
      await deleteRefreshToken(userId);
    }
  } else {
    await deleteRefreshToken(userId);
  }
}

async function forgotPassword({ email }) {
  const user = await getUserByEmail(email);

  if (!user) {
    return { sent: false };
  }

  await sendOtpByType({
    email: user.email,
    type: OTP_TYPES.FORGOT_PASSWORD
  });

  return { sent: true };
}

async function verifyForgotOtp({ email, otp }) {
  const user = await getUserByEmail(email);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const otpHash = await getOtpHash({ email, type: OTP_TYPES.FORGOT_PASSWORD });
  if (!otpHash) {
    throw new ApiError(410, 'OTP is invalid or expired');
  }

  if (!compareHash(otp, otpHash)) {
    const attempts = await incrementOtpAttempts(email);
    if (attempts >= 5) {
      await deleteOtp({ email, type: OTP_TYPES.FORGOT_PASSWORD });
      await clearOtpAttempts(email);
      throw new ApiError(429, 'Maximum OTP attempts exceeded. Request a new OTP.');
    }

    throw new ApiError(401, 'Invalid OTP');
  }

  await deleteOtp({ email, type: OTP_TYPES.FORGOT_PASSWORD });
  await clearOtpAttempts(email);

  const resetToken = crypto.randomUUID();
  await savePasswordResetToken({
    resetToken,
    userId: user.id,
    ttlSeconds: 10 * 60
  });

  return {
    resetToken
  };
}

async function resetPassword({ resetToken, newPassword, confirmPassword }) {
  if (newPassword !== confirmPassword) {
    throw new ApiError(400, 'newPassword and confirmPassword must match');
  }

  const userId = await getPasswordResetUserId(resetToken);
  if (!userId) {
    throw new ApiError(401, 'Invalid or expired reset token');
  }

  const user = await getUserById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const passwordHistory = await getAuthPasswordHistory(user.id);
  const newPasswordHash = hashValue(newPassword);

  if (passwordHistory.includes(newPasswordHash)) {
    throw new ApiError(409, 'Cannot reuse one of the last 3 passwords');
  }

  const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
    password: newPassword
  });

  if (error) {
    throw new ApiError(500, error.message || 'Failed to reset password');
  }

  const nextHistory = [newPasswordHash, ...passwordHistory].slice(0, 3);
  await setAuthPasswordHistory(user.id, nextHistory);

  await deletePasswordResetToken(resetToken);
  await deleteRefreshToken(user.id);
}

async function me({ userId }) {
  const user = await getUserById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  return mapUserForResponse(user);
}

module.exports = {
  register,
  verifyOtp,
  resendOtp,
  login,
  refreshToken,
  logout,
  forgotPassword,
  verifyForgotOtp,
  resetPassword,
  me
};
