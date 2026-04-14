const express = require('express');
const authRoutes = require('../modules/auth/auth.routes');
const userRoutes = require('../modules/user/user.routes');

const router = express.Router();

router.get('/', (req, res) => {
	res.status(200).json({
		success: true,
		message: 'API is running',
		data: {
			health: '/health',
			authBase: '/api/auth',
			usersBase: '/api/users'
		}
	});
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);

module.exports = router;