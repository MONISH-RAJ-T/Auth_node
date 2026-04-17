const authService = require('./auth.service');
const config = require('../../config');

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function parseCookieHeader(cookieHeader) {
  const out = {};
  if (!cookieHeader) {
    return out;
  }

  const pairs = String(cookieHeader).split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx <= 0) {
      continue;
    }

    const key = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    out[key] = decodeURIComponent(value);
  }

  return out;
}

function getRefreshTokenFromCookie(req) {
  const cookies = parseCookieHeader(req.headers.cookie || '');
  return cookies.refreshToken || null;
}

function setRefreshTokenCookie(res, refreshToken) {
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

function clearRefreshTokenCookie(res) {
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'strict',
    path: '/api/auth'
  });
}

const register = asyncHandler(async (req, res) => {
  const data = await authService.register(req.body);

  return res.status(201).json({
    success: true,
    message: 'OTP sent to your email',
    userId: data.userId
  });
});

const verifyOtp = asyncHandler(async (req, res) => {
  await authService.verifyOtp(req.body);

  return res.status(200).json({
    success: true,
    message: 'Email verified. Please login.'
  });
});

const resendOtp = asyncHandler(async (req, res) => {
  await authService.resendOtp(req.body);

  return res.status(200).json({
    success: true,
    message: 'New OTP sent'
  });
});

const login = asyncHandler(async (req, res) => {
  const data = await authService.login({
    ...req.body,
    ip: req.ip
  });

  setRefreshTokenCookie(res, data.refreshToken);

  return res.status(200).json({
    success: true,
    accessToken: data.accessToken,
    user: data.user
  });
});

const refreshToken = asyncHandler(async (req, res) => {
  const token = getRefreshTokenFromCookie(req);
  const data = await authService.refreshToken({ refreshToken: token });

  setRefreshTokenCookie(res, data.refreshToken);

  return res.status(200).json({
    accessToken: data.accessToken
  });
});

const logout = asyncHandler(async (req, res) => {
  const refreshTokenValue = getRefreshTokenFromCookie(req);
  const authHeader = req.headers.authorization || '';
  const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  await authService.logout({
    userId: req.auth.userId,
    refreshToken: refreshTokenValue,
    accessToken
  });

  clearRefreshTokenCookie(res);

  return res.status(200).json({
    success: true,
    message: 'Logged out'
  });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const data = await authService.forgotPassword(req.body);

  return res.status(200).json({
    success: true,
    message: 'OTP sent if email exists',
    userId: data.userId
  });
});

const verifyForgotOtp = asyncHandler(async (req, res) => {
  const data = await authService.verifyForgotOtp(req.body);

  return res.status(200).json({
    success: true,
    resetToken: data.resetToken
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPassword(req.body);

  return res.status(200).json({
    success: true,
    message: 'Password updated. Please login.'
  });
});

const me = asyncHandler(async (req, res) => {
  const data = await authService.me({ userId: req.auth.userId });

  return res.status(200).json({
    success: true,
    user: data
  });
});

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
