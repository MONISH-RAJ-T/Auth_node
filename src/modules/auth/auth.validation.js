const { z } = require('zod');
const { ApiError } = require('../../middleware/error.middleware');
const { OTP_PURPOSES } = require('./auth.constants');

const emailSchema = z.string().email().transform((value) => value.toLowerCase());

const signupSchema = z.object({
  email: emailSchema,
  password: z.string().min(8),
  fullName: z.string().min(2).max(100)
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(8)
});

const logoutSchema = z.object({
  refreshToken: z.string().min(20)
});

const verifyOtpSchema = z.object({
  email: emailSchema,
  otp: z.string().regex(/^\d{4,8}$/),
  purpose: z.enum([OTP_PURPOSES.SIGNUP_VERIFICATION, OTP_PURPOSES.FORGOT_PASSWORD])
});

const resendOtpSchema = z.object({
  email: emailSchema,
  purpose: z.enum([OTP_PURPOSES.SIGNUP_VERIFICATION, OTP_PURPOSES.FORGOT_PASSWORD])
});

const forgotPasswordSchema = z.object({
  email: emailSchema
});

const resetPasswordSchema = z.object({
  email: emailSchema,
  newPassword: z.string().min(8),
  resetToken: z.string().min(20)
});

const createAdminSchema = z.object({
  email: emailSchema,
  password: z.string().min(8),
  fullName: z.string().min(2).max(100)
});

const userIdParamSchema = z.object({
  userId: z.string().uuid()
});

const adminIdParamSchema = z.object({
  adminId: z.string().uuid()
});

function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(new ApiError(400, 'Invalid request body', result.error.flatten()));
    }

    req.body = result.data;
    return next();
  };
}

function validateParams(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      return next(new ApiError(400, 'Invalid route parameters', result.error.flatten()));
    }

    req.params = result.data;
    return next();
  };
}

module.exports = {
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
};