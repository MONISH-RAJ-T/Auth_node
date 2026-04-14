const express = require('express');
const authController = require('./auth.controller');
const {
  signupSchema,
  loginSchema,
  logoutSchema,
  verifyOtpSchema,
  resendOtpSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  createAdminSchema,
  userIdParamSchema,
  adminIdParamSchema,
  validateBody,
  validateParams
} = require('./auth.validation');
const { authenticate, authorizeRoles } = require('../../middleware/auth.middleware');
const { sensitiveAuthLimiter } = require('../../middleware/rateLimiter');
const { ROLES } = require('./auth.constants');

const router = express.Router();

router.post('/signup', sensitiveAuthLimiter, validateBody(signupSchema), authController.signup);
router.post('/login', sensitiveAuthLimiter, validateBody(loginSchema), authController.login);
router.post('/logout', authenticate, validateBody(logoutSchema), authController.logout);

router.post('/verify-otp', sensitiveAuthLimiter, validateBody(verifyOtpSchema), authController.verifyOtp);
router.post('/resend-otp', sensitiveAuthLimiter, validateBody(resendOtpSchema), authController.resendOtp);

router.post('/forgot-password', sensitiveAuthLimiter, validateBody(forgotPasswordSchema), authController.forgotPassword);
router.post('/reset-password', sensitiveAuthLimiter, validateBody(resetPasswordSchema), authController.resetPassword);

router.post(
  '/admin/create',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN),
  validateBody(createAdminSchema),
  authController.createAdmin
);

router.delete(
  '/user/:userId',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN),
  validateParams(userIdParamSchema),
  authController.deleteUser
);

router.delete(
  '/admin/:adminId',
  authenticate,
  authorizeRoles(ROLES.SUPER_ADMIN),
  validateParams(adminIdParamSchema),
  authController.deleteAdmin
);

module.exports = router;