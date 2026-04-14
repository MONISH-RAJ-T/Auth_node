const { getUserById, listUsers } = require('../../database/queries/user.queries');
const { ApiError } = require('../../middleware/error.middleware');

async function getMyProfile(userId) {
  const user = await getUserById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    isActive: user.is_active,
    createdAt: user.created_at,
    updatedAt: user.updated_at
  };
}

async function getUsers() {
  return listUsers();
}

module.exports = {
  getMyProfile,
  getUsers
};