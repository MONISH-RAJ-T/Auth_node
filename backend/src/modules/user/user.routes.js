const express = require('express');
const userController = require('./user.controller');
const { authenticate, authorizeRoles } = require('../../middleware/auth.middleware');
const { ROLES } = require('../auth/auth.constants');

const router = express.Router();

router.get('/me', authenticate, userController.getMyProfile);
router.get('/', authenticate, authorizeRoles(ROLES.ADMIN, ROLES.SUPER_ADMIN), userController.getUsers);

module.exports = router;