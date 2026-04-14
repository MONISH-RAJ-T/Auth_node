const { verifyAccessToken } = require('../config/jwt.config');
const { ApiError } = require('./error.middleware');

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return null;
  }

  return token;
}

function authenticate(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return next(new ApiError(401, 'Authorization token is required'));
  }

  try {
    const decoded = verifyAccessToken(token);
    req.auth = {
      userId: decoded.sub,
      email: decoded.email,
      role: decoded.role
    };
    return next();
  } catch (error) {
    return next(new ApiError(401, 'Invalid or expired access token'));
  }
}

function authorizeRoles(...roles) {
  return (req, res, next) => {
    if (!req.auth || !req.auth.role) {
      return next(new ApiError(401, 'Unauthorized'));
    }

    if (!roles.includes(req.auth.role)) {
      return next(new ApiError(403, 'Insufficient role permissions'));
    }

    return next();
  };
}

module.exports = {
  authenticate,
  authorizeRoles
};