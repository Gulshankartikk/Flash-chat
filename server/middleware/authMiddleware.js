const authService = require('../services/auth/authService');
const redisService = require('../services/redisService');
const User = require('../models/User');

const authMiddleware = async (req, res, next) => {
  try {
    let token = null;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      const parts = req.headers.authorization.split(' ');
      if (parts[1] && parts[1] !== 'null' && parts[1] !== 'undefined') {
        token = parts[1];
      }
    } else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        code: 'AUTH_REQUIRED',
        message: 'Authentication required. No token provided.'
      });
    }

    let decoded = null;
    try {
      decoded = authService.verifyAccessToken(token);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          code: 'TOKEN_EXPIRED',
          message: 'Access token expired. Please refresh token.'
        });
      }
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Invalid authorization token.'
      });
    }

    const isRevoked = await redisService.isTokenBlacklisted(token);
    if (isRevoked) {
      return res.status(401).json({
        success: false,
        code: 'TOKEN_REVOKED',
        message: 'Session has been revoked. Please log in again.'
      });
    }

    const user = await User.findById(decoded.id).select('-passwordHash').lean();

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid session: User not found.'
      });
    }

    req.user = user;
    req.token = token;
    req.sessionId = decoded.sid || null;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        code: 'TOKEN_EXPIRED',
        message: 'Session expired. Please log in again.'
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Invalid authorization token.'
    });
  }
};

const optionalAuth = async (req, res, next) => {
  try {
    let token = null;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      const parts = req.headers.authorization.split(' ');
      if (parts[1] && parts[1] !== 'null' && parts[1] !== 'undefined') {
        token = parts[1];
      }
    } else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (!token) {
      return next();
    }

    let decoded = null;
    try {
      decoded = authService.verifyAccessToken(token);
    } catch (_) {
      decoded = null;
    }

    if (decoded?.id) {
      const isRevoked = await redisService.isTokenBlacklisted(token);
      if (!isRevoked) {
        const user = await User.findById(decoded.id).select('-passwordHash').lean();
        if (user) {
          req.user = user;
          req.token = token;
        }
      }
    }

    next();
  } catch (_) {
    next();
  }
};

authMiddleware.optional = optionalAuth;
module.exports = authMiddleware;
