const crypto = require('crypto');
const config = require('../../config');
const { supabase, supabaseAdmin } = require('../../config/supabase.config');
const {
  signAccessToken,
  signRefreshToken,
  signResetToken,
  verifyResetToken
} = require('../../config/jwt.config');
const {
  getUserByEmail,
  getUserById,
  createUserProfile,
  updateUserById,
  deleteUserById,
  updateRefreshTokenHash
} = require('../../database/queries/user.queries');
const {
  getOtpRecord,
  saveOtpRecord,
  incrementOtpAttempt,
  consumeOtpRecord,
  invalidateOtpRecord,
  saveResetChallenge,
  consumeResetChallenge
} = require('../../database/queries/auth.queries');
const { sendOtpEmail, sendAdminOnboardingEmail } = require('../../services/email.service');
const { generateOtp } = require('../../utils/otp.util');
const { hashValue, compareHash } = require('../../utils/hash.util');
const logger = require('../../utils/logger');
const { ApiError } = require('../../middleware/error.middleware');
const { OTP_PURPOSES, ROLES } = require('./auth.constants');

function parseDurationToSeconds(duration) {
  const normalized = String(duration).trim();
  const match = normalized.match(/^(\d+)([smhd])$/i);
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

function createTokenPair(user) {
  const payload = {
    sub: user.id,
    email: user.email,
    role: user.role
  };

  return {
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload)
  };
}

async function createAuthUser({ email, password, fullName }) {
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: email.toLowerCase(),
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName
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

async function findAuthUserByEmail(email) {
  const perPage = 200;

  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new ApiError(500, error.message || 'Failed to list auth users');
    }

    const users = data?.users || [];
    const found = users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
    if (found) {
      return found;
    }

    if (users.length < perPage) {
      break;
    }
  }

  return null;
}

async function enforceOtpResendPolicy(email, purpose) {
  const existing = await getOtpRecord(email, purpose);
  if (!existing) {
    return;
  }

  if (existing.resendCount >= existing.maxResends) {
    throw new ApiError(429, 'Maximum OTP resend attempts exceeded');
  }

  const elapsedMs = Date.now() - existing.lastSentAt;
  const cooldownMs = config.otp.resendCooldownSeconds * 1000;
  const retryAfter = Math.ceil((cooldownMs - elapsedMs) / 1000);

  if (retryAfter > 0) {
    throw new ApiError(429, `Please wait ${retryAfter} seconds before requesting OTP again`);
  }
}

async function issueAndSendOtp(email, purpose) {
  const otp = generateOtp(config.otp.length);
  const expiresAt = Date.now() + config.otp.ttlSeconds * 1000;

  await saveOtpRecord({
    email,
    purpose,
    otpHash: hashValue(otp),
    expiresAt,
    maxAttempts: config.otp.maxAttempts,
    maxResends: config.otp.maxResends
  });

  await sendOtpEmail({
    email,
    otp,
    purpose,
    ttlSeconds: config.otp.ttlSeconds
  });
}

async function signup({ email, password, fullName }) {
  const existing = await getUserByEmail(email);
  if (existing) {
    throw new ApiError(409, 'Email already exists');
  }

  const authUser = await createAuthUser({ email, password, fullName });

  await createUserProfile({
    id: authUser.id,
    email,
    fullName,
    role: ROLES.USER,
    isActive: false
  });

  await issueAndSendOtp(email, OTP_PURPOSES.SIGNUP_VERIFICATION);

  return {
    email,
    otpPurpose: OTP_PURPOSES.SIGNUP_VERIFICATION
  };
}

async function login({ email, password }) {
  const { error } = await supabase.auth.signInWithPassword({
    email: email.toLowerCase(),
    password
  });

  if (error) {
    throw new ApiError(401, 'Invalid credentials');
  }

  const user = await getUserByEmail(email);
  if (!user) {
    throw new ApiError(404, 'User profile not found');
  }

  if (!user.is_active) {
    throw new ApiError(403, 'Account is not verified. Verify OTP before login.');
  }

  const { accessToken, refreshToken } = createTokenPair(user);
  await updateRefreshTokenHash(user.id, hashValue(refreshToken));

  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.full_name
    }
  };
}

async function logout({ userId, refreshToken }) {
  const user = await getUserById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  if (user.refresh_token_hash && !compareHash(refreshToken, user.refresh_token_hash)) {
    throw new ApiError(401, 'Invalid refresh token');
  }

  await updateRefreshTokenHash(userId, null);
  return { loggedOut: true };
}

async function verifyOtp({ email, otp, purpose }) {
  const record = await getOtpRecord(email, purpose);

  if (!record) {
    throw new ApiError(410, 'OTP is invalid or expired');
  }

  if (record.consumedAt) {
    throw new ApiError(409, 'OTP already used');
  }

  if (record.attempts >= record.maxAttempts) {
    throw new ApiError(429, 'Maximum OTP verification attempts exceeded');
  }

  if (!compareHash(otp, record.otpHash)) {
    await incrementOtpAttempt(email, purpose);
    throw new ApiError(401, 'Invalid OTP');
  }

  await consumeOtpRecord(email, purpose);

  if (purpose === OTP_PURPOSES.SIGNUP_VERIFICATION) {
    const user = await getUserByEmail(email);
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    await updateUserById(user.id, { is_active: true });
    return {
      email,
      verified: true,
      purpose
    };
  }

  const challengeId = crypto.randomUUID();
  const expiresInSeconds = parseDurationToSeconds(config.jwt.resetExpiresIn);
  const expiresAt = Date.now() + expiresInSeconds * 1000;

  await saveResetChallenge({
    email,
    challengeId,
    expiresAt
  });

  const resetToken = signResetToken({
    sub: email.toLowerCase(),
    purpose: OTP_PURPOSES.FORGOT_PASSWORD,
    challengeId
  });

  return {
    email,
    purpose,
    resetToken,
    expiresIn: expiresInSeconds
  };
}

async function resendOtp({ email, purpose }) {
  const user = await getUserByEmail(email);

  if (purpose === OTP_PURPOSES.SIGNUP_VERIFICATION) {
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    if (user.is_active) {
      throw new ApiError(409, 'Account already verified');
    }
  }

  if (purpose === OTP_PURPOSES.FORGOT_PASSWORD && !user) {
    return {
      email,
      purpose,
      delivered: true
    };
  }

  await enforceOtpResendPolicy(email, purpose);
  await issueAndSendOtp(email, purpose);

  return {
    email,
    purpose,
    delivered: true
  };
}

async function forgotPassword({ email }) {
  const user = await getUserByEmail(email);

  if (!user) {
    return {
      message: 'If the account exists, an OTP has been sent to the email.'
    };
  }

  await enforceOtpResendPolicy(email, OTP_PURPOSES.FORGOT_PASSWORD);
  await issueAndSendOtp(email, OTP_PURPOSES.FORGOT_PASSWORD);

  return {
    message: 'If the account exists, an OTP has been sent to the email.'
  };
}

async function resetPassword({ email, newPassword, resetToken }) {
  let decoded;

  try {
    decoded = verifyResetToken(resetToken);
  } catch (error) {
    throw new ApiError(401, 'Invalid or expired reset token');
  }

  if (
    decoded.purpose !== OTP_PURPOSES.FORGOT_PASSWORD ||
    decoded.sub?.toLowerCase() !== email.toLowerCase() ||
    !decoded.challengeId
  ) {
    throw new ApiError(409, 'Reset token purpose or email mismatch');
  }

  const allowed = await consumeResetChallenge({
    email,
    challengeId: decoded.challengeId
  });

  if (!allowed) {
    throw new ApiError(401, 'Reset authorization is invalid or already used');
  }

  const user = await getUserByEmail(email);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
    password: newPassword
  });

  if (error) {
    throw new ApiError(500, error.message || 'Failed to reset password');
  }

  await updateRefreshTokenHash(user.id, null);
  await invalidateOtpRecord(email, OTP_PURPOSES.FORGOT_PASSWORD);

  return {
    reset: true
  };
}

async function createAdmin({ email, password, fullName }) {
  const existing = await getUserByEmail(email);
  if (existing) {
    throw new ApiError(409, 'Email already exists');
  }

  const authUser = await createAuthUser({ email, password, fullName });

  const adminProfile = await createUserProfile({
    id: authUser.id,
    email,
    fullName,
    role: ROLES.ADMIN,
    isActive: true
  });

  await sendAdminOnboardingEmail({ email, fullName });

  return {
    id: adminProfile.id,
    email: adminProfile.email,
    role: adminProfile.role
  };
}

async function deleteByRole({ targetId, expectedRole }) {
  const user = await getUserById(targetId);

  if (!user) {
    throw new ApiError(404, 'Target account not found');
  }

  if (user.role !== expectedRole) {
    throw new ApiError(409, `Target account is not a ${expectedRole}`);
  }

  if (user.role === ROLES.SUPER_ADMIN || user.email === config.superAdmin.email) {
    throw new ApiError(409, 'Protected account cannot be deleted');
  }

  await deleteUserById(user.id);

  const { error } = await supabaseAdmin.auth.admin.deleteUser(user.id);
  if (error) {
    throw new ApiError(500, error.message || 'Failed to remove auth identity');
  }

  return { deleted: true };
}

async function deleteUser(targetId) {
  return deleteByRole({ targetId, expectedRole: ROLES.USER });
}

async function deleteAdmin(targetId) {
  return deleteByRole({ targetId, expectedRole: ROLES.ADMIN });
}

async function ensureSuperAdmin() {
  const { email, password, fullName } = config.superAdmin;

  const profile = await getUserByEmail(email);
  if (profile) {
    if (profile.role !== ROLES.SUPER_ADMIN || !profile.is_active) {
      await updateUserById(profile.id, {
        role: ROLES.SUPER_ADMIN,
        is_active: true
      });
    }

    logger.info('Super admin profile already available', { email });
    return;
  }

  let authUser = await findAuthUserByEmail(email);
  if (!authUser) {
    authUser = await createAuthUser({ email, password, fullName });
  }

  await createUserProfile({
    id: authUser.id,
    email,
    fullName,
    role: ROLES.SUPER_ADMIN,
    isActive: true
  });

  logger.info('Super admin bootstrapped successfully', { email });
}

module.exports = {
  signup,
  login,
  logout,
  verifyOtp,
  resendOtp,
  forgotPassword,
  resetPassword,
  createAdmin,
  deleteUser,
  deleteAdmin,
  ensureSuperAdmin
};