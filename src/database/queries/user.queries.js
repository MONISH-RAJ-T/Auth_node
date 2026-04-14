const { supabaseAdmin } = require('../../config/supabase.config');

function throwOnError(error, fallbackMessage) {
  if (error) {
    throw new Error(error.message || fallbackMessage);
  }
}

async function getUserByEmail(email) {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('*')
    .eq('email', email.toLowerCase())
    .maybeSingle();

  throwOnError(error, 'Unable to fetch user by email');
  return data;
}

async function getUserById(id) {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  throwOnError(error, 'Unable to fetch user by id');
  return data;
}

async function listUsers() {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('id,email,full_name,role,is_active,created_at,updated_at')
    .order('created_at', { ascending: false });

  throwOnError(error, 'Unable to list users');
  return data || [];
}

async function createUserProfile({ id, email, fullName, role, isActive }) {
  const payload = {
    id,
    email: email.toLowerCase(),
    full_name: fullName,
    role,
    is_active: isActive
  };

  const { data, error } = await supabaseAdmin
    .from('users')
    .insert(payload)
    .select('*')
    .single();

  throwOnError(error, 'Unable to create user profile');
  return data;
}

async function updateUserById(id, updates) {
  const { data, error } = await supabaseAdmin
    .from('users')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  throwOnError(error, 'Unable to update user profile');
  return data;
}

async function deleteUserById(id) {
  const { error } = await supabaseAdmin.from('users').delete().eq('id', id);
  throwOnError(error, 'Unable to delete user profile');
}

async function updateRefreshTokenHash(id, refreshTokenHash) {
  return updateUserById(id, { refresh_token_hash: refreshTokenHash });
}

module.exports = {
  getUserByEmail,
  getUserById,
  listUsers,
  createUserProfile,
  updateUserById,
  deleteUserById,
  updateRefreshTokenHash
};