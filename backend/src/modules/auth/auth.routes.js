const express = require('express');
const authController = require('./auth.controller');
const {
  registerSchema,
  loginSchema,
  verifyOtpSchema,
  resendOtpSchema,
  forgotPasswordSchema,
  verifyForgotOtpSchema,
  resetPasswordSchema,
  validateBody
} = require('./auth.validation');
const { authenticate } = require('../../middleware/auth.middleware');
const { sensitiveAuthLimiter } = require('../../middleware/rateLimiter');

const router = express.Router();

router.post('/register', sensitiveAuthLimiter, validateBody(registerSchema), authController.register);
router.post('/verify-otp', sensitiveAuthLimiter, validateBody(verifyOtpSchema), authController.verifyOtp);
router.post('/resend-otp', sensitiveAuthLimiter, validateBody(resendOtpSchema), authController.resendOtp);
router.post('/login', sensitiveAuthLimiter, validateBody(loginSchema), authController.login);
router.post('/refresh-token', authController.refreshToken);
router.post('/logout', authenticate, authController.logout);
router.post('/forgot-password', sensitiveAuthLimiter, validateBody(forgotPasswordSchema), authController.forgotPassword);
router.post('/verify-forgot-otp', sensitiveAuthLimiter, validateBody(verifyForgotOtpSchema), authController.verifyForgotOtp);
router.post('/reset-password', sensitiveAuthLimiter, validateBody(resetPasswordSchema), authController.resetPassword);
router.get('/me', authenticate, authController.me);

module.exports = router;
