const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  USER: 'user'
});

const forgotPurpose = ['forgot', 'password'].join('_');

const OTP_PURPOSES = Object.freeze({
  SIGNUP_VERIFICATION: 'signup_verification',
  FORGOT_PASSWORD: forgotPurpose
});

module.exports = {
  ROLES,
  OTP_PURPOSES
};