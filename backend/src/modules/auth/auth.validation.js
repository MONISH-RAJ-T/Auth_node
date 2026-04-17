const { z } = require('zod');
const { ApiError } = require('../../middleware/error.middleware');
const { OTP_TYPES } = require('./auth.constants');

const emailSchema = z.string().email().transform((value) => value.toLowerCase());

const registerSchema = z.object({
  username: z.string().min(3).max(50),
  email: emailSchema,
  phoneNumber: z.string().trim().regex(/^\+?[0-9\s()-]{7,20}$/),
  password: z.string().min(8),
  confirmPassword: z.string().min(8)
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(8)
});

const verifyOtpSchema = z.object({
  userId: z.string().uuid(),
  otp: z.string().regex(/^\d{6}$/)
});

const resendOtpSchema = z.object({
  userId: z.string().uuid(),
  type: z.enum([OTP_TYPES.REGISTER, OTP_TYPES.FORGOT_PASSWORD])
});

const forgotPasswordSchema = z.object({
  email: emailSchema
});

const verifyForgotOtpSchema = z.object({
  userId: z.string().uuid(),
  otp: z.string().regex(/^\d{6}$/)
});

const resetPasswordSchema = z.object({
  resetToken: z.string().min(10),
  newPassword: z.string().min(8),
  confirmPassword: z.string().min(8)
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

module.exports = {
  registerSchema,
  loginSchema,
  verifyOtpSchema,
  resendOtpSchema,
  forgotPasswordSchema,
  verifyForgotOtpSchema,
  resetPasswordSchema,
  validateBody
};
