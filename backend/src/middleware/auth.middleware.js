const { verifyAccessToken } = require('../config/jwt.config');
const { ApiError } = require('./error.middleware');
const { isAccessTokenBlacklisted } = require('../database/queries/auth.queries');

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return null;
  }

  return token;
}

async function authenticate(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return next(new ApiError(401, 'Authorization token is required'));
  }

  try {
    const blacklisted = await isAccessTokenBlacklisted(token);
    if (blacklisted) {
      return next(new ApiError(401, 'Access token is blacklisted'));
    }

    const decoded = verifyAccessToken(token);
    req.auth = {
      userId: decoded.sub,
      email: decoded.email,
      username: decoded.username
    };
    return next();
  } catch {
    return next(new ApiError(401, 'Invalid or expired access token'));
  }
}

module.exports = {
  authenticate
};