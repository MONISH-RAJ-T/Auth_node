const authService = require('./auth.service');
const { sendSuccess } = require('../../utils/response.util');

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

const signup = asyncHandler(async (req, res) => {
  const data = await authService.signup(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Signup initiated. Verify OTP sent to email.',
    data
  });
});

const login = asyncHandler(async (req, res) => {
  const data = await authService.login(req.body);
  return sendSuccess(res, {
    message: 'Login successful',
    data
  });
});

const logout = asyncHandler(async (req, res) => {
  await authService.logout({
    userId: req.auth.userId,
    refreshToken: req.body.refreshToken
  });

  return sendSuccess(res, {
    message: 'Logout successful'
  });
});

const verifyOtp = asyncHandler(async (req, res) => {
  const data = await authService.verifyOtp(req.body);
  const message = req.body.purpose === 'signup_verification'
    ? 'Account verified successfully'
    : 'OTP verified. You can reset password now.';

  return sendSuccess(res, {
    message,
    data
  });
});

const resendOtp = asyncHandler(async (req, res) => {
  const data = await authService.resendOtp(req.body);
  return sendSuccess(res, {
    message: 'OTP resent successfully',
    data
  });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const data = await authService.forgotPassword(req.body);
  return sendSuccess(res, {
    message: data.message,
    data: null
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPassword(req.body);
  return sendSuccess(res, {
    message: 'Password reset successful'
  });
});

const createAdmin = asyncHandler(async (req, res) => {
  const data = await authService.createAdmin(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Admin created successfully',
    data
  });
});

const deleteUser = asyncHandler(async (req, res) => {
  await authService.deleteUser(req.params.userId);
  return sendSuccess(res, {
    message: 'User deleted successfully'
  });
});

const deleteAdmin = asyncHandler(async (req, res) => {
  await authService.deleteAdmin(req.params.adminId);
  return sendSuccess(res, {
    message: 'Admin deleted successfully'
  });
});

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
  deleteAdmin
};