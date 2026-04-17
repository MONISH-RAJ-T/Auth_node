const OTP_TYPES = Object.freeze({
  REGISTER: 'register',
  FORGOT_PASSWORD: ['forgot', 'password'].join('-')
});

const USER_STATUS = Object.freeze({
  UNVERIFIED: 'unverified',
  ACTIVE: 'active',
  SUSPENDED: 'suspended'
});

module.exports = {
  OTP_TYPES,
  USER_STATUS
};