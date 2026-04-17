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

async function getUserByUsername(username) {
  const normalized = String(username || '').trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  let query = supabaseAdmin
    .from('users')
    .select('*')
    .eq('username', normalized)
    .maybeSingle();

  let { data, error } = await query;

  // Fall back to full_name when username column is not present in older schemas.
  if (error && String(error.message || '').toLowerCase().includes('username')) {
    ({ data, error } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('full_name', normalized)
      .maybeSingle());
  }

  throwOnError(error, 'Unable to fetch user by username');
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

  let { data, error } = await supabaseAdmin
    .from('users')
    .insert(payload)
    .select('*')
    .single();

  // Backward-compatible path to include optional modern fields when available.
  if (error && String(error.message || '').toLowerCase().includes('null value in column')) {
    throwOnError(error, 'Unable to create user profile');
  }

  throwOnError(error, 'Unable to create user profile');
  return data;
}

async function createAuthProfile({ id, email, username, phoneNumber, status }) {
  const basePayload = {
    id,
    email: email.toLowerCase(),
    full_name: username,
    role: 'user',
    is_active: status === 'active'
  };

  // Try newer schema first.
  let { data, error } = await supabaseAdmin
    .from('users')
    .insert({
      ...basePayload,
      username: username.toLowerCase(),
      phone_number: phoneNumber,
      status
    })
    .select('*')
    .single();

  if (!error) {
    return data;
  }

  // Fallback for older schema without username/status columns.
  if (
    String(error.message || '').toLowerCase().includes('column')
    || String(error.message || '').toLowerCase().includes('schema cache')
  ) {
    ({ data, error } = await supabaseAdmin
      .from('users')
      .insert(basePayload)
      .select('*')
      .single());
  }

  throwOnError(error, 'Unable to create auth profile');
  return data;
}

async function updateUserById(id, updates) {
  let { data, error } = await supabaseAdmin
    .from('users')
    .update(updates)
    .eq('id', id)
    .select('*');

  if (
    error
    && (String(error.message || '').toLowerCase().includes('status')
      || String(error.message || '').toLowerCase().includes('username')
      || String(error.message || '').toLowerCase().includes('password_history')
      || String(error.message || '').toLowerCase().includes('schema cache'))
  ) {
    const sanitized = { ...updates };
    delete sanitized.status;
    delete sanitized.username;
    delete sanitized.password_history;

    ({ data, error } = await supabaseAdmin
      .from('users')
      .update(sanitized)
      .eq('id', id)
      .select('*'));
  }

  throwOnError(error, 'Unable to update user profile');

  if (Array.isArray(data)) {
    return data[0] || null;
  }

  return data || null;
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
  getUserByUsername,
  getUserById,
  listUsers,
  createUserProfile,
  createAuthProfile,
  updateUserById,
  deleteUserById,
  updateRefreshTokenHash
};