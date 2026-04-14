const userService = require('./user.service');
const { sendSuccess } = require('../../utils/response.util');

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

const getMyProfile = asyncHandler(async (req, res) => {
  const data = await userService.getMyProfile(req.auth.userId);
  return sendSuccess(res, {
    message: 'Profile fetched successfully',
    data
  });
});

const getUsers = asyncHandler(async (req, res) => {
  const data = await userService.getUsers();
  return sendSuccess(res, {
    message: 'Users fetched successfully',
    data
  });
});

module.exports = {
  getMyProfile,
  getUsers
};