const { authenticate, authorizeRoles } = require('../../middleware/auth.middleware');
const { ROLES } = require('./auth.constants');

const requireAuth = [authenticate];
const requireSuperAdmin = [authenticate, authorizeRoles(ROLES.SUPER_ADMIN)];
const requireAdminOrSuperAdmin = [
  authenticate,
  authorizeRoles(ROLES.ADMIN, ROLES.SUPER_ADMIN)
];

module.exports = {
  requireAuth,
  requireSuperAdmin,
  requireAdminOrSuperAdmin
};